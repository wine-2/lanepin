import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  DEFAULT_SHORTCUT_STATUS,
  type AppData,
  type ChampionMemo,
  type MatchState,
  type MatchupNote,
  type MemoScope,
  type OverlaySettings,
  type ShortcutRegistrationStatus,
  type ShortcutSlotStatus,
} from '../types';
import { championMatchesQuery, normalizeChampionName, toCanonicalChampionName } from './champions';
import { mapCsvToSheetEntries, type ColumnMapping } from './sheetParser';

export type ShortcutDisplayState = 'unset' | 'active' | 'duplicate' | 'conflict';

/**
 * Distinguishes in-app duplicate shortcuts from OS / third-party app conflicts.
 */
export function classifyShortcutSlotState(
  rawValue: string | null | undefined,
  slotStatus: ShortcutSlotStatus | null | undefined,
): ShortcutDisplayState {
  const trimmed = (rawValue ?? '').trim();
  if (!trimmed) {
    return 'unset';
  }
  if (slotStatus?.registered) {
    return 'active';
  }
  if (slotStatus?.error && /duplicate/i.test(slotStatus.error)) {
    return 'duplicate';
  }
  return 'conflict';
}

export type CompactStackBlockKind = 'matchup' | 'enemy' | 'self' | 'sheet' | 'empty';

export interface CompactStackInput {
  hasMatchupContent: boolean;
  enemyBody: string;
  selfBody: string;
  sheetCount: number;
}

/**
 * Resolves which blocks render in the standard `compact_stack` overlay layout.
 * Always shows every non-empty personal slot in semantic order:
 * Matchup (Gold) -> Enemy Counter (Red) -> Self Champion (Blue).
 * Falls back to public sheet reference (or empty hint) when all personal slots are empty.
 */
export function resolveCompactStackBlocks(input: CompactStackInput): CompactStackBlockKind[] {
  const blocks: CompactStackBlockKind[] = [];
  if (input.hasMatchupContent) blocks.push('matchup');
  if (input.enemyBody.trim()) blocks.push('enemy');
  if (input.selfBody.trim()) blocks.push('self');

  if (blocks.length === 0) {
    if (input.sheetCount > 0) {
      return ['sheet'];
    }
    return ['empty'];
  }
  return blocks;
}

export interface CrossCategorySearchResult {
  matchups: MatchupNote[];
  enemies: ChampionMemo[];
  selfs: ChampionMemo[];
  counts: {
    matchup: number;
    enemy: number;
    self: number;
  };
}

/**
 * Searches all three memo categories simultaneously so sidebar badges reflect
 * real-time hit counts across every scope.
 */
export function searchAllCategories(
  notesMap: Record<string, MatchupNote>,
  enemyNotesMap: Record<string, ChampionMemo>,
  selfNotesMap: Record<string, ChampionMemo>,
  query: string,
): CrossCategorySearchResult {
  const q = query.trim().toLowerCase();

  const matchups = Object.values(notesMap)
    .filter((n): n is MatchupNote => Boolean(n && typeof n === 'object'))
    .filter((n) => {
      if (!q) return true;
      const quickNotes = Array.isArray(n.quickNotes) ? n.quickNotes : [];
      return (
        championMatchesQuery(n.myChampion ?? '', query) ||
        championMatchesQuery(n.enemyChampion ?? '', query) ||
        (n.body ?? '').toLowerCase().includes(q) ||
        (n.lv1_3 ?? '').toLowerCase().includes(q) ||
        (n.keyThreat ?? '').toLowerCase().includes(q) ||
        (n.winCon ?? '').toLowerCase().includes(q) ||
        quickNotes.some((qn) => (qn?.text ?? '').toLowerCase().includes(q))
      );
    })
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));

  const enemies = Object.values(enemyNotesMap)
    .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object'))
    .filter((n) => {
      if (!q) return true;
      return (
        championMatchesQuery(n.champion ?? '', query) ||
        (n.body ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));

  const selfs = Object.values(selfNotesMap)
    .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object'))
    .filter((n) => {
      if (!q) return true;
      return (
        championMatchesQuery(n.champion ?? '', query) ||
        (n.body ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));

  return {
    matchups,
    enemies,
    selfs,
    counts: {
      matchup: matchups.length,
      enemy: enemies.length,
      self: selfs.length,
    },
  };
}

/**
 * Returns saved matchup notes associated with a single champion as either `self` or `enemy`,
 * sorted by most recently updated first.
 */
export function getRelatedMatchupsForChampion(
  notesMap: Record<string, MatchupNote>,
  champion: string,
  role: 'self' | 'enemy',
): MatchupNote[] {
  const targetNorm = normalizeChampionName(toCanonicalChampionName(champion));
  if (!targetNorm) return [];

  return Object.values(notesMap)
    .filter((n): n is MatchupNote => Boolean(n && typeof n === 'object'))
    .filter((n) => {
      const champ = role === 'self' ? n.myChampion : n.enemyChampion;
      return normalizeChampionName(toCanonicalChampionName(champ ?? '')) === targetNorm;
    })
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
}

/**
 * Chooses initial champion selection on startup without forcing Renekton vs Sett
 * when the user has 0 saved notes.
 */
export function getInitialChampionSelection(
  data: AppData,
  matchState: MatchState,
): { myChamp: string; enemyChamp: string } {
  if (matchState.status === 'in_game' || matchState.status === 'champ_select') {
    return {
      myChamp: matchState.myChampion ? toCanonicalChampionName(matchState.myChampion) : '',
      enemyChamp: matchState.selectedEnemy
        ? toCanonicalChampionName(matchState.selectedEnemy)
        : matchState.matchedEnemy
          ? toCanonicalChampionName(matchState.matchedEnemy)
          : '',
    };
  }

  const latestMatchup = Object.values(data.notes ?? {})
    .filter((n): n is MatchupNote => Boolean(n && typeof n === 'object' && n.myChampion && n.enemyChampion))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0];

  if (latestMatchup) {
    return {
      myChamp: toCanonicalChampionName(latestMatchup.myChampion),
      enemyChamp: toCanonicalChampionName(latestMatchup.enemyChampion),
    };
  }

  const latestEnemy = Object.values(data.enemyNotes ?? {})
    .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object' && n.champion))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0];

  const latestSelf = Object.values(data.selfNotes ?? {})
    .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object' && n.champion))
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0];

  return {
    myChamp: latestSelf ? toCanonicalChampionName(latestSelf.champion) : '',
    enemyChamp: latestEnemy ? toCanonicalChampionName(latestEnemy.champion) : '',
  };
}

export interface SheetPreviewRow {
  enemyChampion: string;
  myChampion: string;
  difficulty: string;
  notes: string;
}

/**
 * Builds up to `maxRows` parsed preview rows for the external sheet import UI.
 */
export function buildSheetPreviewRows(
  parsedRows: string[][],
  mapping: ColumnMapping,
  defaultMyChampion: string,
  maxRows = 5,
): SheetPreviewRow[] {
  const entries = mapCsvToSheetEntries(parsedRows, mapping, defaultMyChampion);
  return entries.slice(0, maxRows).map((entry) => ({
    enemyChampion: entry.enemyChampion,
    myChampion: entry.myChampion ?? '',
    difficulty: entry.difficulty ?? '',
    notes: entry.notes,
  }));
}

export interface OverlayEmptyCheckInput {
  hasMatchupContent: boolean;
  enemyBody: string;
  selfBody: string;
  sheetCount: number;
}

/**
 * Returns true if at least one memo slot or imported sheet reference has displayable content.
 */
export function hasAnyOverlayMemoContent(input: OverlayEmptyCheckInput): boolean {
  return (
    input.hasMatchupContent ||
    input.enemyBody.trim().length > 0 ||
    input.selfBody.trim().length > 0 ||
    input.sheetCount > 0
  );
}

/**
 * Returns true only for brand-new users (tutorial not completed AND 0 saved notes/sheets)
 * so existing users upgrading with saved memos are never interrupted.
 */
export function shouldAutoOpenTutorial(data: AppData): boolean {
  if (data.settings?.tutorialCompleted) {
    return false;
  }
  const noteCount =
    Object.keys(data.notes ?? {}).length +
    Object.keys(data.enemyNotes ?? {}).length +
    Object.keys(data.selfNotes ?? {}).length +
    (Array.isArray(data.sheets) ? data.sheets.length : 0);
  return noteCount === 0;
}

/**
 * Computes background-only RGBA color (keeping text 100% opaque) and whether
 * a subtle legibility text-shadow should be applied (< 90% opacity).
 * Always honors the user's configured opacity (never forces translucency on empty memos).
 */
export function computeOverlayAppearance(
  rawOpacity: number | null | undefined,
  unlocked: boolean,
): {
  backgroundColor: string;
  opacity: number;
  effectiveOpacity: number;
  needsTextShadow: boolean;
} {
  const opacity = Math.min(1, Math.max(0.3, rawOpacity ?? 0.96));
  const effectiveOpacity = unlocked
    ? Math.min(1, Number((opacity + 0.04).toFixed(2)))
    : opacity;
  // Modern Hextech Deep Navy: locked #0C121C (12, 18, 28), unlocked slightly brighter #131D2B (19, 29, 43)
  const backgroundColor = unlocked
    ? `rgba(19, 29, 43, ${effectiveOpacity})`
    : `rgba(12, 18, 28, ${effectiveOpacity})`;
  return {
    backgroundColor,
    opacity,
    effectiveOpacity,
    needsTextShadow: opacity < 0.9,
  };
}

export interface StartupLoaderDeps {
  getAppData: () => Promise<AppData>;
  getMatchState: () => Promise<MatchState>;
  getShortcutStatus: () => Promise<ShortcutRegistrationStatus>;
  delay?: (ms: number) => Promise<void>;
  onError?: (context: string, err: unknown) => void;
}

export interface StartupLoadResult {
  data: AppData;
  dataLoaded: boolean;
  matchState: MatchState;
  shortcutStatus: ShortcutRegistrationStatus;
  recoveredFromError: boolean;
}

/**
 * Loads initial desktop state with bounded retry and fault isolation so transient
 * startup IPC/bridge races never surface raw error toasts on fresh install.
 * Distinguishes `dataLoaded: false` when all `getAppData` attempts fail so callers
 * avoid overwriting persisted settings with fallback defaults.
 */
export async function loadInitialStartupState(
  deps: StartupLoaderDeps,
): Promise<StartupLoadResult> {
  const delay = deps.delay ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retryDelaysMs = [150, 350];

  let data: AppData | null = null;
  let dataLoaded = false;
  let recoveredFromError = false;
  let lastDataError: unknown = null;

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    try {
      data = await deps.getAppData();
      dataLoaded = true;
      if (attempt > 0) {
        recoveredFromError = true;
      }
      break;
    } catch (err) {
      lastDataError = err;
      if (attempt < retryDelaysMs.length) {
        await delay(retryDelaysMs[attempt]);
      }
    }
  }

  if (!data) {
    recoveredFromError = true;
    deps.onError?.('startup:getAppData', lastDataError);
    data = structuredClone(DEFAULT_APP_DATA);
  }

  const [matchState, shortcutStatus] = await Promise.all([
    deps.getMatchState().catch((err) => {
      recoveredFromError = true;
      deps.onError?.('startup:getMatchState', err);
      return structuredClone(DEFAULT_MATCH_STATE);
    }),
    deps.getShortcutStatus().catch((err) => {
      recoveredFromError = true;
      deps.onError?.('startup:getShortcutStatus', err);
      return structuredClone(DEFAULT_SHORTCUT_STATUS);
    }),
  ]);

  return { data, dataLoaded, matchState, shortcutStatus, recoveredFromError };
}

/**
 * Generates a crisp 2-character monogram for a champion badge when no portrait image is loaded.
 */
export function getChampionMonogram(canonicalName: string): string {
  const cleaned = canonicalName.trim();
  if (!cleaned) return '?';
  const words = cleaned.split(/[\s'.&-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export type LockHintResolution =
  | { kind: 'active'; shortcut: string }
  | { kind: 'unset' }
  | { kind: 'unavailable'; shortcut: string };

/**
 * Resolves the accurate shortcut hint for the Click-through Lock setting.
 * Never claims a duplicated, conflicted, or unset shortcut will unlock move/edit mode.
 */
export function resolveLockHintDisplay(
  lockShortcut: string | null | undefined,
  lockStatus: ShortcutSlotStatus | null | undefined,
): LockHintResolution {
  const trimmed = (lockShortcut ?? '').trim();
  if (!trimmed) {
    return { kind: 'unset' };
  }
  if (lockStatus && !lockStatus.registered) {
    return { kind: 'unavailable', shortcut: trimmed };
  }
  return { kind: 'active', shortcut: trimmed };
}

/**
 * Accumulates debounced settings slider patches (e.g. fontSize + opacity adjusted
 * within the same debounce window) so earlier fields are never dropped.
 */
export function createPendingPatchAccumulator<T extends Partial<OverlaySettings>>() {
  let pending: Partial<OverlaySettings> = {};
  return {
    add(patch: T): Partial<OverlaySettings> {
      pending = { ...pending, ...patch };
      return pending;
    },
    peek(): Partial<OverlaySettings> {
      return pending;
    },
    take(): Partial<OverlaySettings> {
      const current = pending;
      pending = {};
      return current;
    },
    clear(): void {
      pending = {};
    },
    has(key: keyof OverlaySettings): boolean {
      return Object.prototype.hasOwnProperty.call(pending, key);
    },
  };
}

export interface DraftTarget {
  my: string;
  enemy: string;
}

export interface SlotFlushSnapshot {
  slot: MemoScope;
  target: DraftTarget;
  body: string;
}

/**
 * Serialized auto-save queue for the 3 memo slots.
 * - Captures target champions at edit time so external match changes can never overwrite or misdirect saves.
 * - Preserves `dirty` on persist failure and returns `false` so callers can abort navigation/transitions and retry.
 */
export function createNoteAutoSaveQueue(onError?: (slot: MemoScope, err: unknown) => void) {
  const dirty: Record<MemoScope, boolean> = { matchup: false, enemy: false, self: false };
  const lastOk: Record<MemoScope, boolean> = { matchup: true, enemy: true, self: true };
  const drafts: Record<MemoScope, string> = { matchup: '', enemy: '', self: '' };
  const targets: Record<MemoScope, DraftTarget> = {
    matchup: { my: '', enemy: '' },
    enemy: { my: '', enemy: '' },
    self: { my: '', enemy: '' },
  };
  let chain: Promise<void> = Promise.resolve();

  function sameTarget(a: DraftTarget, b: DraftTarget): boolean {
    return a.my === b.my && a.enemy === b.enemy;
  }

  async function flushSlot(
    slot: MemoScope,
    persist: (snap: SlotFlushSnapshot) => Promise<void>,
  ): Promise<boolean> {
    if (!dirty[slot]) {
      await chain;
      return !dirty[slot] && lastOk[slot];
    }

    dirty[slot] = false;
    const snap: SlotFlushSnapshot = {
      slot,
      target: { ...targets[slot] },
      body: drafts[slot],
    };

    let succeeded = true;
    const run = async () => {
      try {
        await persist(snap);
        lastOk[slot] = true;
      } catch (err) {
        succeeded = false;
        lastOk[slot] = false;
        if (sameTarget(targets[slot], snap.target) && drafts[slot] === snap.body) {
          dirty[slot] = true;
        }
        onError?.(slot, err);
      }
    };

    const next = chain.then(run, run);
    chain = next;
    await next;
    return succeeded;
  }

  return {
    markDirty(slot: MemoScope, body: string, target: DraftTarget) {
      drafts[slot] = body;
      targets[slot] = { ...target };
      dirty[slot] = true;
    },
    syncLoaded(slot: MemoScope, body: string, target: DraftTarget) {
      drafts[slot] = body;
      targets[slot] = { ...target };
      if (!dirty[slot]) {
        lastOk[slot] = true;
      }
    },
    clearDirty(slot: MemoScope) {
      dirty[slot] = false;
      lastOk[slot] = true;
    },
    isDirty(slot: MemoScope): boolean {
      return dirty[slot];
    },
    getDraft(slot: MemoScope): string {
      return drafts[slot];
    },
    flushSlot,
    async flushAll(persist: (snap: SlotFlushSnapshot) => Promise<void>): Promise<boolean> {
      const mOk = await flushSlot('matchup', persist);
      const eOk = await flushSlot('enemy', persist);
      const sOk = await flushSlot('self', persist);
      return mOk && eOk && sOk;
    },
  };
}


