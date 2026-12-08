import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  type AppData,
  type ChampionMemo,
  type FetchCsvResult,
  type ImportedSheet,
  type MatchEndedPayload,
  type MatchState,
  type MatchupNote,
  type OverlaySettings,
  type ShortcutRegistrationStatus,
  type ShortcutSlotStatus,
} from '../types';
import { makeMatchupKey, normalizeChampionName } from './champions';

const LOCAL_PREVIEW_KEY = 'lanepin_browser_preview_data';
const LOCAL_MATCH_KEY = 'lanepin_browser_preview_match';
const LOCAL_DATA_EVENT = 'lanepin:preview-data-updated';
const LOCAL_MATCH_EVENT = 'lanepin:preview-match-updated';
const LOCAL_SHORTCUT_EVENT = 'lanepin:preview-shortcut-status';
const LOCAL_CYCLE_SCOPE_EVENT = 'lanepin:preview-cycle-scope';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function buildPreviewShortcutStatus(settings: OverlaySettings): ShortcutRegistrationStatus {
  const seen = new Set<string>();
  const evalSlot = (raw: string): ShortcutSlotStatus => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) {
      return { shortcut: '', registered: false, error: null };
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      return { shortcut: trimmed, registered: false, error: `Duplicate shortcut '${trimmed}'` };
    }
    seen.add(key);
    return { shortcut: trimmed, registered: true, error: null };
  };

  return {
    peek: evalSlot(settings.peekShortcut),
    lock: evalSlot(settings.lockShortcut),
    cycleScope: evalSlot(settings.cycleScopeShortcut),
  };
}

function loadBrowserFallback(): AppData {
  try {
    const raw = localStorage.getItem(LOCAL_PREVIEW_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppData>;
      const settings = { ...DEFAULT_APP_DATA.settings, ...parsed.settings };
      if (settings.x === 24 && settings.y === 120) {
        settings.x = DEFAULT_APP_DATA.settings.x;
        settings.y = DEFAULT_APP_DATA.settings.y;
      }
      if (parsed.settings?.clickThroughLock === undefined) {
        settings.locked = false;
        if (settings.opacity === 0.88 && settings.preset !== 'custom') {
          settings.opacity = DEFAULT_APP_DATA.settings.opacity;
        }
      }
      return {
        ...structuredClone(DEFAULT_APP_DATA),
        ...parsed,
        notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
        selfNotes: parsed.selfNotes && typeof parsed.selfNotes === 'object' ? parsed.selfNotes : {},
        enemyNotes:
          parsed.enemyNotes && typeof parsed.enemyNotes === 'object' ? parsed.enemyNotes : {},
        sheets: Array.isArray(parsed.sheets) ? parsed.sheets : [],
        settings,
      };
    }
  } catch {
    // ignore
  }
  return structuredClone(DEFAULT_APP_DATA);
}

function saveBrowserFallback(data: AppData): AppData {
  try {
    localStorage.setItem(LOCAL_PREVIEW_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent<AppData>(LOCAL_DATA_EVENT, { detail: data }));
    window.dispatchEvent(
      new CustomEvent<ShortcutRegistrationStatus>(LOCAL_SHORTCUT_EVENT, {
        detail: buildPreviewShortcutStatus(data.settings),
      }),
    );
  } catch {
    // ignore
  }
  return data;
}

function loadBrowserMatchFallback(): MatchState {
  try {
    const raw = localStorage.getItem(LOCAL_MATCH_KEY);
    if (raw) return JSON.parse(raw) as MatchState;
  } catch {
    // ignore
  }
  return structuredClone(DEFAULT_MATCH_STATE);
}

function saveBrowserMatchFallback(state: MatchState): MatchState {
  try {
    localStorage.setItem(LOCAL_MATCH_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent<MatchState>(LOCAL_MATCH_EVENT, { detail: state }));
  } catch {
    // ignore
  }
  return state;
}

export const api = {
  async setShortcutCapture(active: boolean): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke('set_shortcut_capture', { active });
  },

  async getAppData(): Promise<AppData> {
    if (!isTauriRuntime()) return loadBrowserFallback();
    return invoke<AppData>('get_app_data');
  },

  async getShortcutStatus(): Promise<ShortcutRegistrationStatus> {
    if (!isTauriRuntime()) {
      return buildPreviewShortcutStatus(loadBrowserFallback().settings);
    }
    return invoke<ShortcutRegistrationStatus>('get_shortcut_status');
  },

  async saveMatchupNote(note: MatchupNote): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      data.notes[makeMatchupKey(note.myChampion, note.enemyChampion)] = {
        ...note,
        updatedAt: String(Math.floor(Date.now() / 1000)),
      };
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('save_matchup_note', { note });
  },

  async deleteMatchupNote(myChampion: string, enemyChampion: string): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      delete data.notes[makeMatchupKey(myChampion, enemyChampion)];
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('delete_matchup_note', { myChampion, enemyChampion });
  },

  async appendQuickNote(
    myChampion: string,
    enemyChampion: string,
    text: string,
  ): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      const key = makeMatchupKey(myChampion, enemyChampion);
      const ts = String(Math.floor(Date.now() / 1000));
      const existing = data.notes[key] ?? {
        myChampion,
        enemyChampion,
        body: '',
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes: [],
        updatedAt: ts,
      };
      existing.quickNotes = [{ text: text.trim(), createdAt: ts }, ...existing.quickNotes];
      existing.updatedAt = ts;
      data.notes[key] = existing;
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('append_quick_note', { myChampion, enemyChampion, text });
  },

  async saveSelfNote(memo: ChampionMemo): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      const key = normalizeChampionName(memo.champion);
      data.selfNotes[key] = {
        ...memo,
        champion: memo.champion.trim(),
        updatedAt: String(Math.floor(Date.now() / 1000)),
      };
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('save_self_note', { memo });
  },

  async deleteSelfNote(champion: string): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      delete data.selfNotes[normalizeChampionName(champion)];
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('delete_self_note', { champion });
  },

  async saveEnemyNote(memo: ChampionMemo): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      const key = normalizeChampionName(memo.champion);
      data.enemyNotes[key] = {
        ...memo,
        champion: memo.champion.trim(),
        updatedAt: String(Math.floor(Date.now() / 1000)),
      };
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('save_enemy_note', { memo });
  },

  async deleteEnemyNote(champion: string): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      delete data.enemyNotes[normalizeChampionName(champion)];
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('delete_enemy_note', { champion });
  },

  async saveImportedSheet(sheet: ImportedSheet): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      const idx = data.sheets.findIndex((s) => s.id === sheet.id);
      if (idx >= 0) data.sheets[idx] = sheet;
      else data.sheets.push(sheet);
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('save_imported_sheet', { sheet });
  },

  async deleteImportedSheet(sheetId: string): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      data.sheets = data.sheets.filter((s) => s.id !== sheetId);
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('delete_imported_sheet', { sheetId });
  },

  async importJsonPack(
    notes: MatchupNote[],
    selfNotes: ChampionMemo[] = [],
    enemyNotes: ChampionMemo[] = [],
  ): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      const ts = String(Math.floor(Date.now() / 1000));
      for (const note of notes) {
        data.notes[makeMatchupKey(note.myChampion, note.enemyChampion)] = {
          ...note,
          updatedAt: note.updatedAt || ts,
        };
      }
      for (const memo of selfNotes) {
        data.selfNotes[normalizeChampionName(memo.champion)] = {
          ...memo,
          updatedAt: memo.updatedAt || ts,
        };
      }
      for (const memo of enemyNotes) {
        data.enemyNotes[normalizeChampionName(memo.champion)] = {
          ...memo,
          updatedAt: memo.updatedAt || ts,
        };
      }
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('import_json_pack', { notes, selfNotes, enemyNotes });
  },

  async updateSettings(settings: OverlaySettings, resizeOverlay = false): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      data.settings = {
        ...settings,
        locked: settings.clickThroughLock === data.settings.clickThroughLock
          ? data.settings.locked
          : settings.clickThroughLock,
      };
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('update_settings', { settings, resizeOverlay });
  },

  async getMatchState(): Promise<MatchState> {
    if (!isTauriRuntime()) return loadBrowserMatchFallback();
    return invoke<MatchState>('get_match_state');
  },

  async getLastMatchEnded(): Promise<MatchEndedPayload | null> {
    if (!isTauriRuntime()) return null;
    return invoke<MatchEndedPayload | null>('get_last_match_ended');
  },

  async selectEnemy(enemyChampion: string): Promise<MatchState> {
    if (!isTauriRuntime()) {
      const prev = loadBrowserMatchFallback();
      return saveBrowserMatchFallback({ ...prev, selectedEnemy: enemyChampion });
    }
    return invoke<MatchState>('select_enemy', { enemyChampion });
  },

  async startDemoMatch(myChampion?: string, enemyChampion?: string): Promise<MatchState> {
    if (!isTauriRuntime()) {
      const my = myChampion || 'Renekton';
      const en = enemyChampion || 'Sett';
      return saveBrowserMatchFallback({
        status: 'in_game',
        isDemo: true,
        myChampion: my,
        myPosition: 'TOP',
        enemies: [
          { championName: en, position: 'TOP', summonerName: 'DemoTop', team: 'CHAOS', isActivePlayer: false },
          { championName: 'Lee Sin', position: 'JUNGLE', summonerName: 'DemoJg', team: 'CHAOS', isActivePlayer: false },
          { championName: 'Orianna', position: 'MIDDLE', summonerName: 'DemoMid', team: 'CHAOS', isActivePlayer: false },
          { championName: 'Jinx', position: 'BOTTOM', summonerName: 'DemoBot', team: 'CHAOS', isActivePlayer: false },
          { championName: 'Thresh', position: 'UTILITY', summonerName: 'DemoSup', team: 'CHAOS', isActivePlayer: false },
        ],
        matchedEnemy: en,
        selectedEnemy: en,
        gameTime: 185,
      });
    }
    return invoke<MatchState>('start_demo_match', { myChampion, enemyChampion });
  },

  async endDemoMatch(): Promise<MatchEndedPayload | null> {
    if (!isTauriRuntime()) {
      const prev = loadBrowserMatchFallback();
      const my = prev.myChampion || 'Renekton';
      const en = prev.selectedEnemy || prev.matchedEnemy || 'Sett';
      saveBrowserMatchFallback({ ...prev, status: 'post_game', isDemo: false });
      return { myChampion: my, enemyChampion: en, isDemo: true };
    }
    return invoke<MatchEndedPayload | null>('end_demo_match');
  },

  async setOverlayLocked(locked: boolean): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      data.settings.locked = data.settings.clickThroughLock && locked;
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('set_overlay_locked', { locked });
  },

  async resetOverlayBounds(): Promise<AppData> {
    if (!isTauriRuntime()) {
      const data = loadBrowserFallback();
      data.settings.x = DEFAULT_APP_DATA.settings.x;
      data.settings.y = DEFAULT_APP_DATA.settings.y;
      data.settings.width = DEFAULT_APP_DATA.settings.width;
      data.settings.height = DEFAULT_APP_DATA.settings.height;
      return saveBrowserFallback(data);
    }
    return invoke<AppData>('reset_overlay_bounds');
  },

  async setOverlayVisible(visible: boolean): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('set_overlay_visible', { visible });
  },

  async triggerOverlayPeek(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('trigger_overlay_peek');
  },

  async fetchCsvUrl(url: string): Promise<FetchCsvResult> {
    if (!isTauriRuntime()) {
      throw new Error('Remote CSV fetch runs via Rust TLS backend inside LanePin desktop app.');
    }
    return invoke<FetchCsvResult>('fetch_csv_url', { url });
  },

  async showPostgamePopup(myChampion: string, enemyChampion: string, isDemo = true): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('show_postgame_popup', { myChampion, enemyChampion, isDemo });
  },

  async hidePostgamePopup(): Promise<void> {
    if (!isTauriRuntime()) return;
    return invoke<void>('hide_postgame_popup');
  },

  async logClientError(message: string): Promise<void> {
    if (!isTauriRuntime()) {
      console.error('[LanePin ClientError]', message);
      return;
    }
    try {
      await invoke<void>('log_client_error', { message });
    } catch {
      // Never allow error reporting itself to throw or crash the UI
    }
  },

  async isMsixPackage(): Promise<boolean> {
    if (!isTauriRuntime()) return false;
    return invoke<boolean>('is_msix_package');
  },

  async openReleasesPage(): Promise<void> {
    if (!isTauriRuntime()) {
      window.open('https://github.com/wine-2/lanepin/releases/latest', '_blank', 'noopener,noreferrer');
      return;
    }
    return invoke<void>('open_releases_page');
  },

  async listenDataUpdated(cb: (data: AppData) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      const onCustom = (ev: Event) => {
        const detail = (ev as CustomEvent<AppData>).detail;
        if (detail) cb(detail);
      };
      const onStorage = (ev: StorageEvent) => {
        if (ev.key === LOCAL_PREVIEW_KEY) {
          cb(loadBrowserFallback());
        }
      };
      window.addEventListener(LOCAL_DATA_EVENT, onCustom);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener(LOCAL_DATA_EVENT, onCustom);
        window.removeEventListener('storage', onStorage);
      };
    }
    return listen<AppData>('data-updated', (ev) => cb(ev.payload));
  },

  async listenMatchState(cb: (state: MatchState) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      const onCustom = (ev: Event) => {
        const detail = (ev as CustomEvent<MatchState>).detail;
        if (detail) cb(detail);
      };
      const onStorage = (ev: StorageEvent) => {
        if (ev.key === LOCAL_MATCH_KEY) {
          cb(loadBrowserMatchFallback());
        }
      };
      window.addEventListener(LOCAL_MATCH_EVENT, onCustom);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener(LOCAL_MATCH_EVENT, onCustom);
        window.removeEventListener('storage', onStorage);
      };
    }
    return listen<MatchState>('match-state-updated', (ev) => cb(ev.payload));
  },

  async listenShortcutStatus(
    cb: (status: ShortcutRegistrationStatus) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      const onCustom = (ev: Event) => {
        const detail = (ev as CustomEvent<ShortcutRegistrationStatus>).detail;
        if (detail) cb(detail);
      };
      window.addEventListener(LOCAL_SHORTCUT_EVENT, onCustom);
      return () => window.removeEventListener(LOCAL_SHORTCUT_EVENT, onCustom);
    }
    return listen<ShortcutRegistrationStatus>('shortcut-status-updated', (ev) => cb(ev.payload));
  },

  async listenMatchEnded(cb: (payload: MatchEndedPayload) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) return () => {};
    return listen<MatchEndedPayload>('match-ended', (ev) => cb(ev.payload));
  },

  async listenCycleScope(cb: () => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      const onCustom = () => cb();
      window.addEventListener(LOCAL_CYCLE_SCOPE_EVENT, onCustom);
      return () => window.removeEventListener(LOCAL_CYCLE_SCOPE_EVENT, onCustom);
    }
    return listen('overlay-cycle-scope', () => cb());
  },
};
