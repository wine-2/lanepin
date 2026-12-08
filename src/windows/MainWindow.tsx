import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import appIcon from '../assets/icon-32.png';
import { ChampionPicker } from '../components/ChampionPicker';
import { TutorialModal } from '../components/TutorialModal';
import {
  formatChampionName,
  makeMatchupKey,
  normalizeChampionName,
  toCanonicalChampionName,
} from '../lib/champions';
import { reportClientError } from '../lib/errorLogger';
import { fmt, getMemoScopeLabels, getMessages, localizeKnownError, resolveLanguage } from '../lib/i18n';
import {
  exportJsonPack,
  getMatchupNoteBody,
  insertThreeLineTemplate,
  parseJsonPack,
  resolveMatchupDisplay,
} from '../lib/notesLogic';
import { applyPresetToSettings, PRESET_ORDER } from '../lib/presets';
import {
  detectColumns,
  mapCsvToSheetEntries,
  normalizeGoogleSheetUrl,
  parseCsv,
  type ColumnMapping,
} from '../lib/sheetParser';
import {
  beginShortcutCapture,
  captureShortcutFromKeyEvent,
  detectActiveShortcutPreset,
  hasPracticeToolConflictRisk,
  SHORTCUT_PRESET_ORDER,
  SHORTCUT_PRESETS,
  type ShortcutPresetId,
} from '../lib/shortcuts';
import { api } from '../lib/tauriBridge';
import {
  buildSheetPreviewRows,
  classifyShortcutSlotState,
  createNoteAutoSaveQueue,
  createPendingPatchAccumulator,
  getInitialChampionSelection,
  getRelatedMatchupsForChampion,
  loadInitialStartupState,
  resolveLockHintDisplay,
  searchAllCategories,
  shouldAutoOpenTutorial,
  type SlotFlushSnapshot,
} from '../lib/uiLogic';
import {
  APP_VERSION,
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  DEFAULT_OVERLAY_SETTINGS,
  DEFAULT_SHORTCUT_STATUS,
  RIOT_LEGAL_JIBBER_JABBER,
  type AppData,
  type ChampionMemo,
  type ImportedSheet,
  type Language,
  type MatchState,
  type MatchupNote,
  type MemoScope,
  type OverlayLayout,
  type OverlaySettings,
  type PresetId,
  type ShortcutRegistrationStatus,
  type ShortcutSlotStatus,
} from '../types';

type TabKey = 'matchups' | 'sheets' | 'pack' | 'settings';
type ShortcutSlotKey = 'peek' | 'lock' | 'cycleScope';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type SheetSourceMode = 'url' | 'csv';

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.5L6.5 11.5L12.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GuideHelpIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M6.2 6.2C6.2 5.2 7 4.6 8 4.6C9 4.6 9.8 5.2 9.8 6.1C9.8 6.9 9.2 7.3 8.5 7.7C8.1 7.9 8 8.2 8 8.8V9.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.4" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function MainWindow() {
  const [tab, setTab] = useState<TabKey>('matchups');
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [shortcutStatus, setShortcutStatus] =
    useState<ShortcutRegistrationStatus>(DEFAULT_SHORTCUT_STATUS);
  const [overlayVisible, setOverlayVisible] = useState(false);

  // Unified single scope state (matchup | enemy | self)
  const [activeScope, setActiveScope] = useState<MemoScope>('matchup');

  // Selected champions (empty on first launch when 0 notes exist)
  const [myChamp, setMyChamp] = useState('');
  const [enemyChamp, setEnemyChamp] = useState('');
  const [matchupBody, setMatchupBody] = useState('');
  const [selfBody, setSelfBody] = useState('');
  const [enemyBody, setEnemyBody] = useState('');
  const [newQuickLine, setNewQuickLine] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Auto-save status per slot
  const [saveState, setSaveState] = useState<Record<MemoScope, SaveStatus>>({
    matchup: 'idle',
    enemy: 'idle',
    self: 'idle',
  });

  // Two-step inline delete confirmation
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<MemoScope | null>(null);

  // Picker open triggers for "+ New" and empty-state buttons
  const [myPickerSignal, setMyPickerSignal] = useState(0);
  const [enemyPickerSignal, setEnemyPickerSignal] = useState(0);

  const matchupTextareaRef = useRef<HTMLTextAreaElement>(null);
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const dataLoadedRef = useRef(false);

  const autoSaveQueueRef = useRef<ReturnType<typeof createNoteAutoSaveQueue> | null>(null);
  if (!autoSaveQueueRef.current) {
    autoSaveQueueRef.current = createNoteAutoSaveQueue((slot, err) => {
      setSaveState((prev) => ({ ...prev, [slot]: 'error' }));
      const activeLang = resolveLanguage(dataRef.current.settings?.language);
      toast.error(
        fmt(getMessages(activeLang).toastAutoSaveFailed, {
          error: localizeKnownError(err, activeLang),
        }),
      );
    });
  }
  const targetChampsRef = useRef({ my: '', enemy: '' });
  const debounceTimersRef = useRef<Partial<Record<MemoScope, number>>>({});
  const flushAllDirtyRef = useRef<() => Promise<boolean>>(async () => true);
  const matchSyncChainRef = useRef<Promise<void>>(Promise.resolve());

  // Public Sheet import state
  const [sheetSourceMode, setSheetSourceMode] = useState<SheetSourceMode>('url');
  const [sheetUrl, setSheetUrl] = useState('');
  const [rawCsv, setRawCsv] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);
  const [fetchingCsv, setFetchingCsv] = useState(false);
  const [parsedRows, setParsedRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    enemyCol: 0,
    notesCol: 1,
    difficultyCol: null,
    myChampionCol: null,
  });
  const [sheetName, setSheetName] = useState('');
  const [sheetAuthor, setSheetAuthor] = useState('');
  const [sheetPatch, setSheetPatch] = useState('');
  const [sheetDefaultChamp, setSheetDefaultChamp] = useState('');

  // JSON pack state
  const [packName, setPackName] = useState('');
  const [packAuthor, setPackAuthor] = useState('');
  const [packPatch, setPackPatch] = useState('');
  const [importPackText, setImportPackText] = useState('');
  const [packError, setPackError] = useState<string | null>(null);

  // Settings live sliders & shortcut recorder state (auto-saved directly)
  const [sliderOpacity, setSliderOpacity] = useState<number>(DEFAULT_OVERLAY_SETTINGS.opacity);
  const [sliderFontSize, setSliderFontSize] = useState<number>(DEFAULT_OVERLAY_SETTINGS.fontSize);
  const pendingSliderPatchRef = useRef(createPendingPatchAccumulator());
  const sliderSaveTimerRef = useRef<number | undefined>(undefined);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [recordingSlot, setRecordingSlot] = useState<ShortcutSlotKey | null>(null);
  const [captureReady, setCaptureReady] = useState(false);
  const captureRef = useRef<ReturnType<typeof beginShortcutCapture> | null>(null);
  const captureStopped = useRef(Promise.resolve());
  const [shortcutWarn, setShortcutWarn] = useState<string | null>(null);

  // Demo mode inputs
  const [demoMy, setDemoMy] = useState('Renekton');
  const [demoEnemy, setDemoEnemy] = useState('Sett');

  // Single-card onboarding modal & distribution channel state
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [isMsix, setIsMsix] = useState(false);
  const tutorialCheckedRef = useRef(false);

  const lang = resolveLanguage(data.settings?.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Keep local slider mirrors synced when settings change externally (without clobbering active debounced drags)
  useEffect(() => {
    if (!pendingSliderPatchRef.current.has('opacity')) {
      setSliderOpacity(data.settings.opacity);
    }
    if (!pendingSliderPatchRef.current.has('fontSize')) {
      setSliderFontSize(data.settings.fontSize ?? DEFAULT_OVERLAY_SETTINGS.fontSize);
    }
  }, [data.settings.opacity, data.settings.fontSize]);

  useEffect(() => {
    document.body.className = 'window-main';
    let disposed = false;
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;
    let unlistenShortcuts: (() => void) | undefined;
    let reloadTimer: number | undefined;
    let matchSnapshot: MatchState = DEFAULT_MATCH_STATE;

    const hydrateLoadedData = (loaded: AppData, currentMatch: MatchState) => {
      const firstHydration = !dataLoadedRef.current;
      dataLoadedRef.current = true;
      dataRef.current = loaded;
      setData(loaded);
      if (firstHydration) {
        const initialSel = getInitialChampionSelection(loaded, currentMatch);
        setMyChamp(initialSel.myChamp);
        setEnemyChamp(initialSel.enemyChamp);
      }
      if (!tutorialCheckedRef.current) {
        tutorialCheckedRef.current = true;
        if (shouldAutoOpenTutorial(loaded)) {
          setTutorialOpen(true);
        }
      }
    };

    const scheduleBackgroundDataRefetch = () => {
      if (disposed || dataLoadedRef.current) return;
      window.clearTimeout(reloadTimer);
      reloadTimer = window.setTimeout(() => {
        void api
          .getAppData()
          .then((loaded) => {
            if (!disposed) {
              hydrateLoadedData(loaded, matchSnapshot);
            }
          })
          .catch(() => {
            // Will retry on next window focus if IPC is still unavailable
          });
      }, 1500);
    };

    const onWindowFocusRefetch = () => {
      if (!dataLoadedRef.current) {
        void api
          .getAppData()
          .then((loaded) => {
            if (!disposed) {
              hydrateLoadedData(loaded, matchSnapshot);
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('focus', onWindowFocusRefetch);

    const applyMatchChampions = (state: MatchState) => {
      if (state.status !== 'in_game' && state.status !== 'champ_select') {
        return;
      }
      const nextMy = state.myChampion
        ? toCanonicalChampionName(state.myChampion)
        : targetChampsRef.current.my;
      const nextEnemy = state.selectedEnemy
        ? toCanonicalChampionName(state.selectedEnemy)
        : state.matchedEnemy
          ? toCanonicalChampionName(state.matchedEnemy)
          : targetChampsRef.current.enemy;

      matchSyncChainRef.current = matchSyncChainRef.current.then(async () => {
        if (disposed) return;
        const willChange =
          nextMy !== targetChampsRef.current.my || nextEnemy !== targetChampsRef.current.enemy;
        if (willChange) {
          // Flush any pending unsaved draft to the OLD champions before switching selection.
          const flushed = await flushAllDirtyRef.current();
          if (disposed || !flushed) return;
        }
        if (state.myChampion) setMyChamp(nextMy);
        if (state.selectedEnemy || state.matchedEnemy) setEnemyChamp(nextEnemy);
        setOverlayVisible(true);
      });
    };

    void (async () => {
      try {
        unlistenData = await api.listenDataUpdated((updated) => {
          if (!disposed) {
            hydrateLoadedData(updated, matchSnapshot);
          }
        });
        unlistenMatch = await api.listenMatchState((updated) => {
          if (!disposed) {
            matchSnapshot = updated;
            setMatchState(updated);
            applyMatchChampions(updated);
          }
        });
        unlistenShortcuts = await api.listenShortcutStatus((status) => {
          if (!disposed) {
            setShortcutStatus(status);
          }
        });
      } catch (err) {
        reportClientError('startup:listeners', err);
      }

      const [startup, packagedMsix] = await Promise.all([
        loadInitialStartupState({
          getAppData: api.getAppData,
          getMatchState: api.getMatchState,
          getShortcutStatus: api.getShortcutStatus,
          onError: (context, err) => reportClientError(context, err),
        }),
        api.isMsixPackage().catch(() => false),
      ]);

      if (!disposed) {
        const {
          data: initialData,
          dataLoaded,
          matchState: initialMatch,
          shortcutStatus: initialShortcuts,
        } = startup;
        matchSnapshot = initialMatch;
        setIsMsix(packagedMsix);
        setMatchState(initialMatch);
        setShortcutStatus(initialShortcuts);
        if (initialMatch.status === 'in_game' || initialMatch.status === 'champ_select') {
          setOverlayVisible(true);
        }
        if (dataLoaded) {
          hydrateLoadedData(initialData, initialMatch);
        } else {
          // Keep fallback read-only until real persisted data loads; never auto-open
          // onboarding or overwrite saved settings against fallback defaults.
          scheduleBackgroundDataRefetch();
        }
      }
    })();

    return () => {
      disposed = true;
      window.clearTimeout(reloadTimer);
      window.removeEventListener('focus', onWindowFocusRefetch);
      window.clearTimeout(sliderSaveTimerRef.current);
      window.clearTimeout(debounceTimersRef.current.matchup);
      window.clearTimeout(debounceTimersRef.current.enemy);
      window.clearTimeout(debounceTimersRef.current.self);
      unlistenData?.();
      unlistenMatch?.();
      unlistenShortcuts?.();
    };
  }, []);

  // ==================== SAFE ACCESSORS ====================
  const notesMap = data?.notes && typeof data.notes === 'object' ? data.notes : {};
  const selfNotesMap = data?.selfNotes && typeof data.selfNotes === 'object' ? data.selfNotes : {};
  const enemyNotesMap =
    data?.enemyNotes && typeof data.enemyNotes === 'object' ? data.enemyNotes : {};
  const sheetsList = Array.isArray(data?.sheets) ? data.sheets : [];
  const isActiveMatch =
    matchState.status === 'in_game' || matchState.status === 'champ_select';
  const liveEnemies =
    isActiveMatch && Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const canonicalMy = myChamp ? toCanonicalChampionName(myChamp) : '';
  const canonicalEnemy = enemyChamp ? toCanonicalChampionName(enemyChamp) : '';
  const myNormKey = canonicalMy ? normalizeChampionName(canonicalMy) : '';
  const enemyNormKey = canonicalEnemy ? normalizeChampionName(canonicalEnemy) : '';
  const currentKey =
    canonicalMy && canonicalEnemy ? makeMatchupKey(canonicalMy, canonicalEnemy) : '';

  targetChampsRef.current = { my: canonicalMy, enemy: canonicalEnemy };

  const existingNote = currentKey ? (notesMap[currentKey] ?? null) : null;
  const existingQuickNotes = Array.isArray(existingNote?.quickNotes) ? existingNote.quickNotes : [];
  const existingSelfNote = myNormKey ? (selfNotesMap[myNormKey] ?? null) : null;
  const existingEnemyNote = enemyNormKey ? (enemyNotesMap[enemyNormKey] ?? null) : null;

  // ==================== AUTO-SAVE ENGINE ====================
  const persistSlotSnapshot = useCallback(async (snap: SlotFlushSnapshot): Promise<void> => {
    const { slot, target, body } = snap;
    const { my, enemy } = target;
    const trimmedBody = body.trim();
    if (!dataLoadedRef.current) {
      const fresh = await api.getAppData();
      dataLoadedRef.current = true;
      dataRef.current = fresh;
      setData(fresh);
    }
    const latestData = dataRef.current;
    let updated: AppData | null = null;

    if (slot === 'matchup') {
      if (!my || !enemy) return;
      const key = makeMatchupKey(my, enemy);
      const existing = latestData.notes?.[key] ?? null;
      const quickNotes = Array.isArray(existing?.quickNotes) ? existing.quickNotes : [];
      if (!trimmedBody && !existing) {
        setSaveState((prev) => ({ ...prev, matchup: 'idle' }));
        return;
      }
      updated = await api.saveMatchupNote({
        myChampion: my,
        enemyChampion: enemy,
        body: trimmedBody,
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes,
        updatedAt: '',
      });
    } else if (slot === 'enemy') {
      if (!enemy) return;
      const key = normalizeChampionName(enemy);
      const existing = latestData.enemyNotes?.[key] ?? null;
      if (!trimmedBody && !existing) {
        setSaveState((prev) => ({ ...prev, enemy: 'idle' }));
        return;
      }
      updated = await api.saveEnemyNote({
        champion: enemy,
        body: trimmedBody,
        updatedAt: '',
      });
    } else {
      if (!my) return;
      const key = normalizeChampionName(my);
      const existing = latestData.selfNotes?.[key] ?? null;
      if (!trimmedBody && !existing) {
        setSaveState((prev) => ({ ...prev, self: 'idle' }));
        return;
      }
      updated = await api.saveSelfNote({
        champion: my,
        body: trimmedBody,
        updatedAt: '',
      });
    }

    if (updated) {
      dataRef.current = updated;
      setData(updated);
      setSaveState((prev) => ({ ...prev, [slot]: 'saved' }));
    }
  }, []);

  const flushSlot = useCallback(
    (slot: MemoScope): Promise<boolean> => {
      window.clearTimeout(debounceTimersRef.current[slot]);
      delete debounceTimersRef.current[slot];
      return autoSaveQueueRef.current!.flushSlot(slot, persistSlotSnapshot);
    },
    [persistSlotSnapshot],
  );

  const flushAllDirty = useCallback((): Promise<boolean> => {
    window.clearTimeout(debounceTimersRef.current.matchup);
    window.clearTimeout(debounceTimersRef.current.enemy);
    window.clearTimeout(debounceTimersRef.current.self);
    delete debounceTimersRef.current.matchup;
    delete debounceTimersRef.current.enemy;
    delete debounceTimersRef.current.self;
    return autoSaveQueueRef.current!.flushAll(persistSlotSnapshot);
  }, [persistSlotSnapshot]);

  flushAllDirtyRef.current = flushAllDirty;

  function scheduleSlotAutoSave(slot: MemoScope, nextText: string) {
    autoSaveQueueRef.current!.markDirty(slot, nextText, targetChampsRef.current);
    setSaveState((prev) => ({ ...prev, [slot]: 'saving' }));
    window.clearTimeout(debounceTimersRef.current[slot]);
    debounceTimersRef.current[slot] = window.setTimeout(() => {
      void flushSlot(slot);
    }, 600);
  }

  // Sync loaded texts from store when champion key changes or external update arrives (only when not dirty)
  const prevMatchupKeyRef = useRef(currentKey);
  useEffect(() => {
    const queue = autoSaveQueueRef.current!;
    const keyChanged = prevMatchupKeyRef.current !== currentKey;
    prevMatchupKeyRef.current = currentKey;
    if (keyChanged) {
      if (queue.isDirty('matchup')) {
        void flushSlot('matchup');
      }
      setConfirmDeleteSlot((prev) => (prev === 'matchup' ? null : prev));
      setSaveState((prev) => ({ ...prev, matchup: 'idle' }));
    }
    if (keyChanged || !queue.isDirty('matchup')) {
      const loaded = existingNote ? getMatchupNoteBody(existingNote, lang) : '';
      queue.syncLoaded('matchup', loaded, { my: canonicalMy, enemy: canonicalEnemy });
      setMatchupBody(loaded);
    }
  }, [currentKey, existingNote?.updatedAt, lang, canonicalMy, canonicalEnemy, flushSlot]);

  const prevSelfKeyRef = useRef(myNormKey);
  useEffect(() => {
    const queue = autoSaveQueueRef.current!;
    const keyChanged = prevSelfKeyRef.current !== myNormKey;
    prevSelfKeyRef.current = myNormKey;
    if (keyChanged) {
      if (queue.isDirty('self')) {
        void flushSlot('self');
      }
      setConfirmDeleteSlot((prev) => (prev === 'self' ? null : prev));
      setSaveState((prev) => ({ ...prev, self: 'idle' }));
    }
    if (keyChanged || !queue.isDirty('self')) {
      const loaded = existingSelfNote?.body ?? '';
      queue.syncLoaded('self', loaded, { my: canonicalMy, enemy: canonicalEnemy });
      setSelfBody(loaded);
    }
  }, [myNormKey, existingSelfNote?.updatedAt, canonicalMy, canonicalEnemy, flushSlot]);

  const prevEnemyKeyRef = useRef(enemyNormKey);
  useEffect(() => {
    const queue = autoSaveQueueRef.current!;
    const keyChanged = prevEnemyKeyRef.current !== enemyNormKey;
    prevEnemyKeyRef.current = enemyNormKey;
    if (keyChanged) {
      if (queue.isDirty('enemy')) {
        void flushSlot('enemy');
      }
      setConfirmDeleteSlot((prev) => (prev === 'enemy' ? null : prev));
      setSaveState((prev) => ({ ...prev, enemy: 'idle' }));
    }
    if (keyChanged || !queue.isDirty('enemy')) {
      const loaded = existingEnemyNote?.body ?? '';
      queue.syncLoaded('enemy', loaded, { my: canonicalMy, enemy: canonicalEnemy });
      setEnemyBody(loaded);
    }
  }, [enemyNormKey, existingEnemyNote?.updatedAt, canonicalMy, canonicalEnemy, flushSlot]);

  // Safe transition wrappers that flush pending edits and abort if autosave fails
  async function switchTab(nextTab: TabKey) {
    if (nextTab === tab) return;
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    setTab(nextTab);
  }

  async function switchScope(nextScope: MemoScope) {
    if (nextScope === activeScope) return;
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    setActiveScope(nextScope);
  }

  async function selectMyChamp(nextMy: string) {
    const canon = nextMy ? toCanonicalChampionName(nextMy) : '';
    if (canon === canonicalMy) return;
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    setMyChamp(canon);
  }

  async function selectEnemyChamp(nextEnemy: string) {
    const canon = nextEnemy ? toCanonicalChampionName(nextEnemy) : '';
    if (canon === canonicalEnemy) return;
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    setEnemyChamp(canon);
  }

  async function selectMatchupPair(nextMy: string, nextEnemy: string) {
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    setMyChamp(toCanonicalChampionName(nextMy));
    setEnemyChamp(toCanonicalChampionName(nextEnemy));
    setActiveScope('matchup');
  }

  async function handleSwapChampions() {
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    const oldMy = canonicalMy;
    const oldEnemy = canonicalEnemy;
    setMyChamp(oldEnemy);
    setEnemyChamp(oldMy);
  }

  async function handleNewMemoClick() {
    if (!(await flushAllDirty())) return;
    setConfirmDeleteSlot(null);
    if (activeScope === 'enemy') {
      setEnemyPickerSignal((n) => n + 1);
    } else if (activeScope === 'self') {
      setMyPickerSignal((n) => n + 1);
    } else {
      if (!canonicalMy) {
        setMyPickerSignal((n) => n + 1);
      } else {
        setEnemyPickerSignal((n) => n + 1);
      }
    }
  }

  // ==================== SETTINGS AUTO-SAVE ====================
  const commitSettingsPatch = useCallback(
    async (
      patch: Partial<OverlaySettings>,
      options?: {
        resizeOverlay?: boolean;
        refreshShortcuts?: boolean;
        toastMessage?: string;
        discardPendingSliders?: boolean;
      },
    ) => {
      setSettingsError(null);
      window.clearTimeout(sliderSaveTimerRef.current);
      const pendingSliders = options?.discardPendingSliders
        ? (pendingSliderPatchRef.current.clear(), {})
        : pendingSliderPatchRef.current.take();
      const mergedPatch = { ...pendingSliders, ...patch };
      // Never write settings merged onto fallback defaults if initial load failed;
      // reload the real persisted data first.
      if (!dataLoadedRef.current) {
        try {
          const fresh = await api.getAppData();
          dataLoadedRef.current = true;
          dataRef.current = fresh;
          setData(fresh);
        } catch (err) {
          setSettingsError(
            localizeKnownError(err, resolveLanguage(dataRef.current.settings.language)),
          );
          return;
        }
      }
      const current = dataRef.current.settings;
      const nextSettings: OverlaySettings = {
        ...current,
        ...mergedPatch,
        language:
          mergedPatch.language !== undefined
            ? mergedPatch.language
            : (current.language ?? resolveLanguage(current.language)),
      };
      try {
        const updated = await api.updateSettings(nextSettings, options?.resizeOverlay ?? false);
        dataRef.current = updated;
        setData(updated);
        if (options?.refreshShortcuts) {
          const latestStatus = await api.getShortcutStatus();
          setShortcutStatus(latestStatus);
        }
        if (options?.toastMessage) {
          toast.success(options.toastMessage);
        }
      } catch (err) {
        setSettingsError(localizeKnownError(err, resolveLanguage(dataRef.current.settings.language)));
      }
    },
    [],
  );

  function scheduleSliderSettingSave(patch: Partial<OverlaySettings>) {
    pendingSliderPatchRef.current.add(patch);
    window.clearTimeout(sliderSaveTimerRef.current);
    sliderSaveTimerRef.current = window.setTimeout(() => {
      const merged = pendingSliderPatchRef.current.take();
      if (Object.keys(merged).length > 0) {
        void commitSettingsPatch({ ...merged, preset: 'custom' }, { discardPendingSliders: true });
      }
    }, 180);
  }

  // ==================== SHORTCUT CAPTURE ====================
  const capturingShortcut = recordingSlot !== null && tab === 'settings';

  useEffect(() => {
    if (!capturingShortcut) return;

    const capture = beginShortcutCapture(api.setShortcutCapture, captureStopped.current);
    captureRef.current = capture;
    void capture.ready.then(
      () => {
        if (captureRef.current === capture) setCaptureReady(true);
      },
      (err) => {
        if (captureRef.current !== capture) return;
        setRecordingSlot(null);
        setShortcutWarn(localizeKnownError(err, lang));
      },
    );
    const cancelOnBlur = () => {
      setRecordingSlot(null);
      setShortcutWarn(null);
    };
    window.addEventListener('blur', cancelOnBlur);

    return () => {
      window.removeEventListener('blur', cancelOnBlur);
      captureRef.current = null;
      setCaptureReady(false);
      captureStopped.current = capture.stop();
      void captureStopped.current.catch((err) => setShortcutWarn(localizeKnownError(err, lang)));
    };
  }, [capturingShortcut, lang]);

  useEffect(() => {
    if (tab !== 'settings') {
      setRecordingSlot(null);
      setShortcutWarn(null);
    }
  }, [tab]);

  function commitShortcutChange(slot: ShortcutSlotKey, nextShortcut: string) {
    return commitSettingsPatch(
      {
        ...(slot === 'peek' ? { peekShortcut: nextShortcut } : {}),
        ...(slot === 'lock' ? { lockShortcut: nextShortcut } : {}),
        ...(slot === 'cycleScope' ? { cycleScopeShortcut: nextShortcut } : {}),
      },
      { refreshShortcuts: true, toastMessage: m.toastShortcutUpdated },
    );
  }

  useEffect(() => {
    if (!capturingShortcut || !recordingSlot) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.repeat) return;
      const res = captureShortcutFromKeyEvent(e);
      if (res.status === 'modifier_only') {
        return;
      }
      if (res.status === 'cancel') {
        setRecordingSlot(null);
        setShortcutWarn(null);
        return;
      }
      const capture = captureRef.current;
      if (!captureReady || !capture) return;
      if (res.status === 'reserved') {
        setShortcutWarn(res.reason === 'os_f12' ? m.shortcutWarnF12 : m.shortcutWarnWinKey);
        return;
      }
      if (res.status === 'need_modifier') {
        setShortcutWarn(m.shortcutWarnNeedModifier);
        return;
      }
      if (res.status === 'unsupported') {
        setShortcutWarn(m.shortcutWarnUnsupported);
        return;
      }

      captureRef.current = null;
      setRecordingSlot(null);
      setShortcutWarn(null);
      void capture.stop().then(
        () => commitShortcutChange(recordingSlot, res.shortcut),
        () => {},
      );
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [capturingShortcut, captureReady, recordingSlot, lang]);

  // ==================== DERIVED SEARCH & RELATED DATA ====================
  const resolved = useMemo(
    () => resolveMatchupDisplay(data, canonicalMy, canonicalEnemy),
    [data, canonicalMy, canonicalEnemy],
  );

  const searchResults = useMemo(
    () => searchAllCategories(notesMap, enemyNotesMap, selfNotesMap, searchQuery),
    [notesMap, enemyNotesMap, selfNotesMap, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;
  const totalCounts = {
    matchup: Object.keys(notesMap).length,
    enemy: Object.keys(enemyNotesMap).length,
    self: Object.keys(selfNotesMap).length,
  };
  const totalMemoCount = totalCounts.matchup + totalCounts.enemy + totalCounts.self;

  const relatedForEnemy = useMemo(
    () => getRelatedMatchupsForChampion(notesMap, canonicalEnemy, 'enemy'),
    [notesMap, canonicalEnemy],
  );
  const relatedForSelf = useMemo(
    () => getRelatedMatchupsForChampion(notesMap, canonicalMy, 'self'),
    [notesMap, canonicalMy],
  );

  const sheetPreviewRows = useMemo(
    () => buildSheetPreviewRows(parsedRows, mapping, sheetDefaultChamp, 5),
    [parsedRows, mapping, sheetDefaultChamp],
  );

  function presetTitle(id: PresetId): string {
    if (id === 'recommended') return m.presetRecommendedTitle;
    if (id === 'minimal') return m.presetMinimalTitle;
    return m.presetStudyTitle;
  }

  async function handleLanguageChange(nextLang: Language) {
    if (nextLang === lang && data.settings.language === nextLang) return;
    await commitSettingsPatch({ language: nextLang });
    toast.info(getMessages(nextLang).toastLanguageChanged);
  }

  function shortcutPresetTitle(id: ShortcutPresetId): string {
    return id === 'standard' ? m.shortcutPresetStandard : m.shortcutPresetConflictAvoid;
  }

  async function handleApplyShortcutPreset(presetId: ShortcutPresetId) {
    const spec = SHORTCUT_PRESETS[presetId];
    setShortcutWarn(null);
    setRecordingSlot(null);
    await commitSettingsPatch(
      {
        peekShortcut: spec.peekShortcut,
        lockShortcut: spec.lockShortcut,
        cycleScopeShortcut: spec.cycleScopeShortcut,
      },
      {
        refreshShortcuts: true,
        toastMessage: fmt(m.toastShortcutPresetApplied, { name: shortcutPresetTitle(presetId) }),
      },
    );
  }

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    if (dataLoadedRef.current && !dataRef.current.settings.tutorialCompleted) {
      void commitSettingsPatch({ tutorialCompleted: true });
    }
  }, [commitSettingsPatch]);

  function handleOpenTutorial() {
    setTutorialOpen(true);
  }

  async function handleTutorialTryDemo() {
    setTutorialOpen(false);
    if (dataLoadedRef.current && !dataRef.current.settings.tutorialCompleted) {
      await commitSettingsPatch({ tutorialCompleted: true });
    }
    await handleStartDemo(canonicalMy || demoMy, canonicalEnemy || demoEnemy);
  }

  async function handleApplyPreset(presetId: PresetId) {
    const applied = applyPresetToSettings(
      { ...dataRef.current.settings, language: dataRef.current.settings.language ?? lang },
      presetId,
    );
    await commitSettingsPatch(applied, {
      resizeOverlay: true,
      discardPendingSliders: true,
      toastMessage: fmt(m.toastPresetApplied, { name: presetTitle(presetId) }),
    });
  }

  // ==================== DELETE WITH 2-STEP + 5s UNDO ====================
  async function handleConfirmDelete(slot: MemoScope) {
    window.clearTimeout(debounceTimersRef.current[slot]);
    delete debounceTimersRef.current[slot];
    autoSaveQueueRef.current!.clearDirty(slot);
    setConfirmDeleteSlot(null);

    if (slot === 'matchup' && existingNote) {
      const snapshot: MatchupNote = structuredClone(existingNote);
      const updated = await api.deleteMatchupNote(snapshot.myChampion, snapshot.enemyChampion);
      dataRef.current = updated;
      setData(updated);
      autoSaveQueueRef.current!.syncLoaded('matchup', '', targetChampsRef.current);
      setMatchupBody('');
      setSaveState((prev) => ({ ...prev, matchup: 'idle' }));
      toast.info(
        fmt(m.toastNoteDeleted, {
          my: formatChampionName(snapshot.myChampion, lang, 'compact'),
          enemy: formatChampionName(snapshot.enemyChampion, lang, 'compact'),
        }),
        {
          duration: 5000,
          action: {
            label: m.btnUndo,
            onClick: () => {
              void api.saveMatchupNote(snapshot).then((restored) => {
                dataRef.current = restored;
                setData(restored);
                toast.success(m.toastNoteRestored);
              });
            },
          },
        },
      );
    } else if (slot === 'enemy' && existingEnemyNote) {
      const snapshot: ChampionMemo = structuredClone(existingEnemyNote);
      const updated = await api.deleteEnemyNote(snapshot.champion);
      dataRef.current = updated;
      setData(updated);
      autoSaveQueueRef.current!.syncLoaded('enemy', '', targetChampsRef.current);
      setEnemyBody('');
      setSaveState((prev) => ({ ...prev, enemy: 'idle' }));
      toast.info(
        fmt(m.toastEnemyMemoDeleted, {
          champ: formatChampionName(snapshot.champion, lang, 'compact'),
        }),
        {
          duration: 5000,
          action: {
            label: m.btnUndo,
            onClick: () => {
              void api.saveEnemyNote(snapshot).then((restored) => {
                dataRef.current = restored;
                setData(restored);
                toast.success(m.toastNoteRestored);
              });
            },
          },
        },
      );
    } else if (slot === 'self' && existingSelfNote) {
      const snapshot: ChampionMemo = structuredClone(existingSelfNote);
      const updated = await api.deleteSelfNote(snapshot.champion);
      dataRef.current = updated;
      setData(updated);
      autoSaveQueueRef.current!.syncLoaded('self', '', targetChampsRef.current);
      setSelfBody('');
      setSaveState((prev) => ({ ...prev, self: 'idle' }));
      toast.info(
        fmt(m.toastSelfMemoDeleted, {
          champ: formatChampionName(snapshot.champion, lang, 'compact'),
        }),
        {
          duration: 5000,
          action: {
            label: m.btnUndo,
            onClick: () => {
              void api.saveSelfNote(snapshot).then((restored) => {
                dataRef.current = restored;
                setData(restored);
                toast.success(m.toastNoteRestored);
              });
            },
          },
        },
      );
    }
  }

  function handleInsertTemplate() {
    const next = insertThreeLineTemplate(autoSaveQueueRef.current!.getDraft('matchup'), lang);
    setMatchupBody(next);
    scheduleSlotAutoSave('matchup', next);
    window.setTimeout(() => {
      matchupTextareaRef.current?.focus();
    }, 10);
  }

  async function handleAddQuickNote(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newQuickLine.trim();
    if (!trimmed || !canonicalMy || !canonicalEnemy) return;
    if (!(await flushSlot('matchup'))) return;
    const updated = await api.appendQuickNote(canonicalMy, canonicalEnemy, trimmed);
    dataRef.current = updated;
    setData(updated);
    setNewQuickLine('');
    toast.success(m.toastQuickNoteAdded);
  }

  async function handleRemoveQuickNote(index: number) {
    if (!existingNote) return;
    if (!(await flushSlot('matchup'))) return;
    const nextQuick = existingQuickNotes.filter((_, i) => i !== index);
    const updated = await api.saveMatchupNote({
      ...existingNote,
      body: existingNote.body ?? '',
      lv1_3: existingNote.lv1_3 ?? '',
      keyThreat: existingNote.keyThreat ?? '',
      winCon: existingNote.winCon ?? '',
      quickNotes: nextQuick,
    });
    dataRef.current = updated;
    setData(updated);
  }

  async function handleSelectLiveEnemy(enemyName: string) {
    if (!(await flushAllDirty())) return;
    const canon = toCanonicalChampionName(enemyName);
    setEnemyChamp(canon);
    if (matchState.status === 'in_game' || matchState.status === 'champ_select') {
      const updated = await api.selectEnemy(canon);
      setMatchState(updated);
      toast.info(
        fmt(m.toastSwitchedOpponent, {
          enemy: formatChampionName(canon, lang, 'compact'),
        }),
      );
    }
  }

  async function handleStartDemo(my = demoMy, enemy = demoEnemy) {
    if (!(await flushAllDirty())) return;
    const canonMy = toCanonicalChampionName(my || 'Renekton') || 'Renekton';
    const canonEnemy = toCanonicalChampionName(enemy || 'Sett') || 'Sett';
    const state = await api.startDemoMatch(canonMy, canonEnemy);
    setMatchState(state);
    if (state.myChampion) setMyChamp(toCanonicalChampionName(state.myChampion));
    if (state.selectedEnemy) setEnemyChamp(toCanonicalChampionName(state.selectedEnemy));
    setOverlayVisible(true);
    toast.success(m.toastDemoStarted);
  }

  async function handleEndDemo() {
    const ended = await api.endDemoMatch();
    if (ended) {
      setMatchState((prev) => ({ ...prev, status: 'post_game', isDemo: false }));
      toast.info(m.toastDemoEnded);
    } else {
      await api.showPostgamePopup(canonicalMy || 'Renekton', canonicalEnemy || 'Sett', true);
      toast.info(m.toastPopupOpened);
    }
  }

  async function handleQuickToggleOverlayVisible() {
    const nextVisible = !overlayVisible;
    await api.setOverlayVisible(nextVisible);
    setOverlayVisible(nextVisible);
    toast.info(nextVisible ? m.toastOverlayShown : m.toastOverlayHidden);
  }

  async function handleQuickToggleOverlayLock() {
    const currentlyLocked = data.settings.locked;
    if (!currentlyLocked) {
      if (!data.settings.clickThroughLock) {
        await commitSettingsPatch({ clickThroughLock: true });
      } else {
        const updated = await api.setOverlayLocked(true);
        dataRef.current = updated;
        setData(updated);
      }
      toast.info(m.toastOverlayLocked);
    } else {
      const updated = await api.setOverlayLocked(false);
      dataRef.current = updated;
      setData(updated);
      toast.info(m.toastOverlayUnlocked);
    }
  }

  async function handleResetBounds() {
    const updated = await api.resetOverlayBounds();
    dataRef.current = updated;
    setData(updated);
    toast.success(m.toastBoundsReset);
  }

  // ==================== PUBLIC SHEET IMPORT ====================
  function loadCsvIntoPreview(text: string) {
    const rows = parseCsv(text);
    if (rows.length < 2) {
      setCsvError(m.errCsvNeedRows);
      setParsedRows([]);
      return;
    }
    setCsvError(null);
    setParsedRows(rows);
    setMapping(detectColumns(rows[0]));
  }

  async function handleFetchSheetUrl() {
    setCsvError(null);
    let normalized: string;
    try {
      normalized = normalizeGoogleSheetUrl(sheetUrl);
    } catch (err) {
      setCsvError(localizeKnownError(err, lang));
      return;
    }
    setFetchingCsv(true);
    try {
      const res = await api.fetchCsvUrl(normalized);
      setRawCsv(res.csvText);
      loadCsvIntoPreview(res.csvText);
      toast.success(m.toastCsvFetched);
    } catch (err) {
      setCsvError(localizeKnownError(err, lang));
    } finally {
      setFetchingCsv(false);
    }
  }

  async function handleSaveSheet() {
    if (parsedRows.length < 2) {
      setCsvError(m.errCsvFetchBeforeSave);
      return;
    }
    const defaultCanon = sheetDefaultChamp ? toCanonicalChampionName(sheetDefaultChamp) : '';
    const entries = mapCsvToSheetEntries(parsedRows, mapping, defaultCanon).map((entry) => ({
      ...entry,
      enemyChampion: toCanonicalChampionName(entry.enemyChampion),
      myChampion: entry.myChampion ? toCanonicalChampionName(entry.myChampion) : null,
    }));
    if (entries.length === 0) {
      setCsvError(m.errCsvNoValidRows);
      return;
    }
    const sheet: ImportedSheet = {
      id: `sheet-${Date.now()}`,
      name: sheetName.trim() || m.defaultSheetName,
      author: sheetAuthor.trim() || m.defaultSheetAuthor,
      patch: sheetPatch.trim() || m.defaultPatchUnknown,
      sourceUrl: sheetUrl.trim(),
      myChampion: defaultCanon || null,
      importedAt: String(Math.floor(Date.now() / 1000)),
      entries,
    };
    const updated = await api.saveImportedSheet(sheet);
    dataRef.current = updated;
    setData(updated);
    setParsedRows([]);
    setRawCsv('');
    setSheetName('');
    setSheetAuthor('');
    setSheetPatch('');
    setSheetUrl('');
    setSheetDefaultChamp('');
    toast.success(fmt(m.toastSheetImported, { count: entries.length, name: sheet.name }));
  }

  async function handleDeleteSheet(sheetId: string) {
    const updated = await api.deleteImportedSheet(sheetId);
    dataRef.current = updated;
    setData(updated);
    toast.info(m.toastSheetRemoved);
  }

  // ==================== JSON PACK ====================
  function buildExportJson(): string {
    return exportJsonPack(
      Object.values(notesMap),
      {
        name: packName.trim() || m.defaultPackName,
        author: packAuthor,
        patch: packPatch,
      },
      {
        selfNotes: Object.values(selfNotesMap),
        enemyNotes: Object.values(enemyNotesMap),
      },
    );
  }

  function handleDownloadPack() {
    if (totalMemoCount === 0) {
      toast.error(m.toastExportEmpty);
      return;
    }
    const json = buildExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (packName.trim() || 'lanepin-pack')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    a.download = `${slug || 'lanepin-pack'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(fmt(m.toastExportDownloaded, { count: totalMemoCount }));
  }

  async function handleCopyPack() {
    if (totalMemoCount === 0) {
      toast.error(m.toastExportEmpty);
      return;
    }
    await navigator.clipboard.writeText(buildExportJson());
    toast.success(fmt(m.toastExportCopied, { count: totalMemoCount }));
  }

  async function handleImportPack() {
    setPackError(null);
    try {
      const parsed = parseJsonPack(importPackText);
      const normalizedNotes = parsed.notes.map((n) => ({
        ...n,
        myChampion: toCanonicalChampionName(n.myChampion),
        enemyChampion: toCanonicalChampionName(n.enemyChampion),
      }));
      const normalizedSelf = parsed.selfNotes.map((s) => ({
        ...s,
        champion: toCanonicalChampionName(s.champion),
      }));
      const normalizedEnemy = parsed.enemyNotes.map((e) => ({
        ...e,
        champion: toCanonicalChampionName(e.champion),
      }));
      const updated = await api.importJsonPack(normalizedNotes, normalizedSelf, normalizedEnemy);
      dataRef.current = updated;
      setData(updated);
      setImportPackText('');
      const importedTotal =
        normalizedNotes.length + normalizedSelf.length + normalizedEnemy.length;
      toast.success(
        fmt(m.toastPackImported, {
          count: importedTotal,
          name: parsed.meta.name,
        }),
      );
    } catch (err) {
      setPackError(localizeKnownError(err, lang));
    }
  }

  function handlePackFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportPackText(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // ==================== VIEW HELPERS ====================
  const isDemoActive = matchState.status === 'in_game' && matchState.isDemo;
  const myCompactLabel = canonicalMy ? formatChampionName(canonicalMy, lang, 'compact') : '';
  const enemyCompactLabel = canonicalEnemy
    ? formatChampionName(canonicalEnemy, lang, 'compact')
    : '';
  const memoLabels = getMemoScopeLabels(lang, myCompactLabel, enemyCompactLabel);

  const statusKind =
    matchState.status === 'in_game'
      ? matchState.isDemo
        ? 'demo'
        : 'live'
      : matchState.status === 'champ_select'
        ? 'champ-select'
        : 'idle';

  const statusText =
    matchState.status === 'in_game'
      ? matchState.isDemo
        ? m.statusDemo
        : m.statusInGame
      : matchState.status === 'champ_select'
        ? m.statusChampSelect
        : m.statusIdle;

  const enemyStripLabel =
    matchState.status === 'champ_select'
      ? m.badgeChampSelectEnemies
      : matchState.isDemo
        ? m.badgeDemoEnemies
        : m.badgeLiveEnemies;

  const shortcutRows: Array<{
    key: ShortcutSlotKey;
    label: string;
    value: string;
    slotStatus: ShortcutSlotStatus;
  }> = [
    {
      key: 'peek',
      label: m.labelPeekHotkey,
      value: data.settings.peekShortcut,
      slotStatus: shortcutStatus.peek,
    },
    {
      key: 'lock',
      label: m.labelLockHotkey,
      value: data.settings.lockShortcut,
      slotStatus: shortcutStatus.lock,
    },
    {
      key: 'cycleScope',
      label: m.labelCycleScopeHotkey,
      value: data.settings.cycleScopeShortcut,
      slotStatus: shortcutStatus.cycleScope,
    },
  ];

  function renderSaveBadge(slot: MemoScope) {
    const st = saveState[slot];
    if (st === 'saving') {
      return <span className="autosave-badge autosave-saving">{m.autosaveSaving}</span>;
    }
    if (st === 'saved') {
      return (
        <span className="autosave-badge autosave-saved">
          <CheckIcon />
          <span>{m.autosaveSaved}</span>
        </span>
      );
    }
    if (st === 'error') {
      return (
        <span className="autosave-badge autosave-error" role="alert">
          {m.autosaveFailed}
        </span>
      );
    }
    return null;
  }

  function renderDeleteControl(slot: MemoScope, exists: boolean) {
    if (!exists) return null;
    if (confirmDeleteSlot === slot) {
      return (
        <span className="delete-confirm-inline" role="group" aria-label={m.deleteConfirmPrompt}>
          <span className="delete-confirm-label">{m.deleteConfirmPrompt}</span>
          <button
            type="button"
            className="btn btn-xs btn-danger-solid"
            onClick={() => void handleConfirmDelete(slot)}
          >
            {m.btnConfirmDelete}
          </button>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => setConfirmDeleteSlot(null)}
          >
            {m.btnCancel}
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        className="btn btn-xs btn-danger"
        onClick={() => setConfirmDeleteSlot(slot)}
      >
        {m.btnDelete}
      </button>
    );
  }

  const activeCategoryListCount =
    activeScope === 'matchup'
      ? searchResults.counts.matchup
      : activeScope === 'enemy'
        ? searchResults.counts.enemy
        : searchResults.counts.self;

  return (
    <div className="app-shell">
      <Toaster
        position="bottom-center"
        theme="dark"
        offset={16}
        toastOptions={{
          duration: 2400,
          className: 'lanepin-toast',
        }}
      />

      {/* Single-Row Modern Hextech Navigation Bar */}
      <header className="navbar">
        <div className="navbar-left">
          <img src={appIcon} alt="LanePin" className="navbar-icon" width={20} height={20} />
          <nav className="nav-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'matchups'}
              className={`nav-tab ${tab === 'matchups' ? 'active' : ''}`}
              onClick={() => void switchTab('matchups')}
            >
              {m.tabMatchups}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sheets'}
              className={`nav-tab ${tab === 'sheets' ? 'active' : ''}`}
              onClick={() => void switchTab('sheets')}
            >
              {m.tabSheets}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pack'}
              className={`nav-tab ${tab === 'pack' ? 'active' : ''}`}
              onClick={() => void switchTab('pack')}
            >
              {m.tabPack}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'settings'}
              className={`nav-tab ${tab === 'settings' ? 'active' : ''}`}
              onClick={() => void switchTab('settings')}
            >
              {m.tabSettings}
            </button>
          </nav>
        </div>

        <div className="navbar-right">
          <div className="navbar-overlay-controls">
            <button
              type="button"
              className={`btn btn-sm ${overlayVisible ? 'btn-active-subtle' : ''}`}
              onClick={() => void handleQuickToggleOverlayVisible()}
            >
              {overlayVisible ? m.btnOverlayHide : m.btnOverlayShow}
            </button>
            {overlayVisible && (
              <button
                type="button"
                className={`btn btn-sm ${data.settings.locked ? 'btn-active-subtle' : ''}`}
                onClick={() => void handleQuickToggleOverlayLock()}
              >
                {data.settings.locked ? m.btnOverlayQuickEdit : m.btnOverlayQuickLock}
              </button>
            )}
            <button
              type="button"
              className={`btn btn-sm ${isDemoActive ? 'btn-primary' : ''}`}
              onClick={() =>
                isDemoActive
                  ? void handleEndDemo()
                  : void handleStartDemo(canonicalMy || demoMy, canonicalEnemy || demoEnemy)
              }
            >
              {isDemoActive ? m.btnDemoEnd : m.btnDemoStart}
            </button>
          </div>

          <span className={`status-indicator status-${statusKind}`}>
            <span className="status-dot" />
            <span>{statusText}</span>
          </span>

          <button
            type="button"
            className="btn btn-sm btn-guide"
            onClick={handleOpenTutorial}
          >
            <GuideHelpIcon />
            <span>{m.btnOpenGuide}</span>
          </button>

          <div className="lang-switch" role="group" aria-label={m.langSwitchAria}>
            <button
              type="button"
              className={`lang-btn ${lang === 'ja' ? 'active' : ''}`}
              onClick={() => void handleLanguageChange('ja')}
              aria-pressed={lang === 'ja'}
            >
              {m.langJaLabel}
            </button>
            <span className="lang-sep" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => void handleLanguageChange('en')}
              aria-pressed={lang === 'en'}
            >
              {m.langEnLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className={`main-content ${tab === 'matchups' ? 'main-content-split' : ''}`}>
        {tab === 'matchups' && (
          <div className="matchups-shell">
            {liveEnemies.length > 0 && (
              <div className="enemy-strip">
                <span className="enemy-strip-label">{enemyStripLabel}</span>
                <div className="enemy-strip-list">
                  {liveEnemies.map((e) => {
                    const canon = toCanonicalChampionName(e.championName);
                    return (
                      <button
                        key={e.championName}
                        type="button"
                        className={`enemy-btn ${canon === canonicalEnemy ? 'selected' : ''}`}
                        onClick={() => void handleSelectLiveEnemy(canon)}
                      >
                        {e.position ? `${e.position} ` : ''}
                        {formatChampionName(canon, lang, 'compact')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="matchup-workspace">
              {/* Left Sidebar: Vertical 3-Category Nav + Cross-Search + "+ New" */}
              <aside className="notes-sidebar">
                <div className="sidebar-category-group">
                  <div className="sidebar-section-label">{m.sidebarCategoryTitle}</div>
                  <nav className="category-nav" role="tablist" aria-label={m.sidebarCategoryTitle}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeScope === 'matchup'}
                      className={`category-nav-item category-matchup ${activeScope === 'matchup' ? 'active' : ''}`}
                      onClick={() => void switchScope('matchup')}
                    >
                      <span className="category-nav-left">
                        <span className="category-dot dot-matchup" aria-hidden="true" />
                        <span className="category-nav-label">{m.sidebarNavMatchup}</span>
                      </span>
                      <span
                        className={`category-count-badge ${isSearching && searchResults.counts.matchup > 0 ? 'has-hit hit-matchup' : ''}`}
                      >
                        {isSearching ? searchResults.counts.matchup : totalCounts.matchup}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeScope === 'enemy'}
                      className={`category-nav-item category-enemy ${activeScope === 'enemy' ? 'active' : ''}`}
                      onClick={() => void switchScope('enemy')}
                    >
                      <span className="category-nav-left">
                        <span className="category-dot dot-enemy" aria-hidden="true" />
                        <span className="category-nav-label">{m.sidebarNavEnemy}</span>
                      </span>
                      <span
                        className={`category-count-badge ${isSearching && searchResults.counts.enemy > 0 ? 'has-hit hit-enemy' : ''}`}
                      >
                        {isSearching ? searchResults.counts.enemy : totalCounts.enemy}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeScope === 'self'}
                      className={`category-nav-item category-self ${activeScope === 'self' ? 'active' : ''}`}
                      onClick={() => void switchScope('self')}
                    >
                      <span className="category-nav-left">
                        <span className="category-dot dot-self" aria-hidden="true" />
                        <span className="category-nav-label">{m.sidebarNavSelf}</span>
                      </span>
                      <span
                        className={`category-count-badge ${isSearching && searchResults.counts.self > 0 ? 'has-hit hit-self' : ''}`}
                      >
                        {isSearching ? searchResults.counts.self : totalCounts.self}
                      </span>
                    </button>
                  </nav>
                </div>

                <div className="sidebar-search-wrap">
                  <input
                    className="input sidebar-search"
                    placeholder={m.searchNotesPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="sidebar-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label={m.btnClearFields}
                    >
                      ×
                    </button>
                  )}
                </div>

                <div className="sidebar-header">
                  <span className="sidebar-title">
                    {m.savedNotesTitle} <span className="num-count">{activeCategoryListCount}</span>
                  </span>
                  <button
                    type="button"
                    className={`btn btn-xs btn-new-memo btn-new-${activeScope}`}
                    onClick={() => void handleNewMemoClick()}
                  >
                    {m.btnNewMemo}
                  </button>
                </div>

                <div className="sidebar-list">
                  {activeScope === 'matchup' &&
                    (searchResults.matchups.length === 0 ? (
                      <div className="empty-state">{m.emptyNotesHint}</div>
                    ) : (
                      searchResults.matchups.map((n) => {
                        const key = makeMatchupKey(n.myChampion ?? '', n.enemyChampion ?? '');
                        const firstQuickText = Array.isArray(n.quickNotes)
                          ? n.quickNotes[0]?.text
                          : '';
                        const previewText =
                          firstQuickText || getMatchupNoteBody(n, lang).replace(/\n+/g, ' ');
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-item note-item-matchup ${
                              key === currentKey ? 'active' : ''
                            }`}
                            onClick={() =>
                              void selectMatchupPair(n.myChampion ?? '', n.enemyChampion ?? '')
                            }
                          >
                            <div className="note-item-title">
                              {formatChampionName(n.myChampion ?? '', lang, 'compact')}{' '}
                              <span className="vs-sep">vs</span>{' '}
                              {formatChampionName(n.enemyChampion ?? '', lang, 'compact')}
                            </div>
                            <div className="note-item-sub">{previewText || m.emptyNoteSub}</div>
                          </button>
                        );
                      })
                    ))}

                  {activeScope === 'enemy' &&
                    (searchResults.enemies.length === 0 ? (
                      <div className="empty-state">{m.emptyEnemyNotesHint}</div>
                    ) : (
                      searchResults.enemies.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-item note-item-enemy ${
                              key === enemyNormKey ? 'active' : ''
                            }`}
                            onClick={() => void selectEnemyChamp(memo.champion)}
                          >
                            <div className="note-item-title">
                              {formatChampionName(memo.champion, lang, 'compact')}
                            </div>
                            <div className="note-item-sub">
                              {memo.body.replace(/\n+/g, ' ') || m.emptyNoteSub}
                            </div>
                          </button>
                        );
                      })
                    ))}

                  {activeScope === 'self' &&
                    (searchResults.selfs.length === 0 ? (
                      <div className="empty-state">{m.emptySelfNotesHint}</div>
                    ) : (
                      searchResults.selfs.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-item note-item-self ${
                              key === myNormKey ? 'active' : ''
                            }`}
                            onClick={() => void selectMyChamp(memo.champion)}
                          >
                            <div className="note-item-title">
                              {formatChampionName(memo.champion, lang, 'compact')}
                            </div>
                            <div className="note-item-sub">
                              {memo.body.replace(/\n+/g, ' ') || m.emptyNoteSub}
                            </div>
                          </button>
                        );
                      })
                    ))}
                </div>
              </aside>

              {/* Right Editor Pane — Scope-Dedicated UI */}
              <section className="editor-pane">
                {/* ========== MATCHUP SCOPE: Symmetric Face-off + 3 Color-Anchored Direct-Edit Frames ========== */}
                {activeScope === 'matchup' && (
                  <>
                    <div className="faceoff-header">
                      <div className="faceoff-side faceoff-side-self">
                        <span className="faceoff-role-label role-self">{m.faceoffSelfLabel}</span>
                        <ChampionPicker
                          value={canonicalMy}
                          onChange={(c) => void selectMyChamp(c)}
                          lang={lang}
                          accent="self"
                          openSignal={myPickerSignal}
                          ariaLabel={m.myChampionLabel}
                        />
                      </div>

                      <div className="faceoff-center">
                        <div className="vs-hextech-badge" aria-hidden="true">
                          VS
                        </div>
                        <button
                          type="button"
                          className="btn btn-xs swap-btn-compact"
                          title={m.swapChampionsTitle}
                          aria-label={m.swapChampionsTitle}
                          disabled={!canonicalMy && !canonicalEnemy}
                          onClick={() => void handleSwapChampions()}
                        >
                          ⇄
                        </button>
                      </div>

                      <div className="faceoff-side faceoff-side-enemy">
                        <span className="faceoff-role-label role-enemy">{m.faceoffEnemyLabel}</span>
                        <ChampionPicker
                          value={canonicalEnemy}
                          onChange={(c) => void selectEnemyChamp(c)}
                          lang={lang}
                          accent="enemy"
                          openSignal={enemyPickerSignal}
                          ariaLabel={m.enemyChampionLabel}
                        />
                      </div>
                    </div>

                    {!canonicalMy || !canonicalEnemy ? (
                      <div className="welcome-empty-card">
                        <h2 className="welcome-empty-title">{m.welcomeEmptyTitle}</h2>
                        <p className="welcome-empty-desc">
                          {totalMemoCount === 0
                            ? m.welcomeEmptyMatchupDesc
                            : m.matchupPickBothHint}
                        </p>
                        <div className="welcome-empty-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => void handleNewMemoClick()}
                          >
                            {m.btnStartWriting}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void handleStartDemo(demoMy, demoEnemy)}
                          >
                            {m.tutorialBtnDemo}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* 3-Slot Color-Anchored Direct Edit Stack */}
                        <div className="three-slot-stack">
                          {/* Slot 1: Matchup Exclusive (Gold #E0B86A) */}
                          <div className="memo-anchor-card memo-card-matchup">
                            <div className="memo-card-header">
                              <div className="memo-card-title-group">
                                <span className="scope-chip scope-chip-matchup">
                                  {m.slotChipMatchup}
                                </span>
                                <span className="memo-card-subject">{memoLabels.matchup}</span>
                              </div>
                              <div className="memo-card-actions">
                                {renderSaveBadge('matchup')}
                                <button
                                  type="button"
                                  className="btn btn-xs"
                                  onClick={handleInsertTemplate}
                                >
                                  {m.btnInsertTemplate}
                                </button>
                                {renderDeleteControl('matchup', Boolean(existingNote))}
                              </div>
                            </div>
                            <textarea
                              ref={matchupTextareaRef}
                              className="textarea memo-textarea memo-textarea-primary"
                              aria-label={memoLabels.matchup}
                              value={matchupBody}
                              onChange={(e) => {
                                setMatchupBody(e.target.value);
                                scheduleSlotAutoSave('matchup', e.target.value);
                              }}
                              onBlur={() => void flushSlot('matchup')}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault();
                                  void flushSlot('matchup');
                                }
                              }}
                              placeholder={m.matchupBodyPlaceholder}
                            />
                          </div>

                          {/* Slot 2: Enemy Counter (Red #E86570, auto-synced with enemyNotes) */}
                          <div className="memo-anchor-card memo-card-enemy">
                            <div className="memo-card-header">
                              <div className="memo-card-title-group">
                                <span className="scope-chip scope-chip-enemy">
                                  {m.slotChipEnemy}
                                </span>
                                <span className="memo-card-subject">{memoLabels.enemy}</span>
                              </div>
                              <div className="memo-card-actions">
                                {renderSaveBadge('enemy')}
                                <button
                                  type="button"
                                  className="btn-link"
                                  onClick={() => void switchScope('enemy')}
                                >
                                  {m.slotLinkOpenScope}
                                </button>
                                {renderDeleteControl('enemy', Boolean(existingEnemyNote))}
                              </div>
                            </div>
                            <textarea
                              className="textarea memo-textarea memo-textarea-secondary"
                              aria-label={memoLabels.enemy}
                              value={enemyBody}
                              onChange={(e) => {
                                setEnemyBody(e.target.value);
                                scheduleSlotAutoSave('enemy', e.target.value);
                              }}
                              onBlur={() => void flushSlot('enemy')}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault();
                                  void flushSlot('enemy');
                                }
                              }}
                              placeholder={m.enemyMemoPlaceholder}
                            />
                          </div>

                          {/* Slot 3: Self Champion (Blue #4CA6EE, auto-synced with selfNotes) */}
                          <div className="memo-anchor-card memo-card-self">
                            <div className="memo-card-header">
                              <div className="memo-card-title-group">
                                <span className="scope-chip scope-chip-self">
                                  {m.slotChipSelf}
                                </span>
                                <span className="memo-card-subject">{memoLabels.self}</span>
                              </div>
                              <div className="memo-card-actions">
                                {renderSaveBadge('self')}
                                <button
                                  type="button"
                                  className="btn-link"
                                  onClick={() => void switchScope('self')}
                                >
                                  {m.slotLinkOpenScope}
                                </button>
                                {renderDeleteControl('self', Boolean(existingSelfNote))}
                              </div>
                            </div>
                            <textarea
                              className="textarea memo-textarea memo-textarea-secondary"
                              aria-label={memoLabels.self}
                              value={selfBody}
                              onChange={(e) => {
                                setSelfBody(e.target.value);
                                scheduleSlotAutoSave('self', e.target.value);
                              }}
                              onBlur={() => void flushSlot('self')}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault();
                                  void flushSlot('self');
                                }
                              }}
                              placeholder={m.selfMemoPlaceholder}
                            />
                          </div>
                        </div>

                        {/* Post-Game 1-Line Notes (Matchup scope only) */}
                        <div className="editor-section">
                          <div className="section-header">
                            <h2 className="section-heading">{m.quickNotesTitle}</h2>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                void api.showPostgamePopup(canonicalMy, canonicalEnemy, true);
                                toast.info(m.toastPopupOpened);
                              }}
                            >
                              {m.btnTestPopup}
                            </button>
                          </div>

                          <form className="inline-form" onSubmit={handleAddQuickNote}>
                            <input
                              className="input"
                              value={newQuickLine}
                              onChange={(e) => setNewQuickLine(e.target.value)}
                              placeholder={m.quickNotePlaceholder}
                            />
                            <button type="submit" className="btn btn-primary btn-shrink">
                              {m.btnAddQuickNote}
                            </button>
                          </form>

                          {existingNote && existingQuickNotes.length > 0 ? (
                            <div className="quick-note-list">
                              {existingQuickNotes.map((q, idx) => (
                                <div key={`${q?.createdAt ?? ''}-${idx}`} className="quick-note-row">
                                  <span className="quick-note-text">
                                    {idx === 0 && (
                                      <span className="quick-note-tag">{m.badgeNewest}</span>
                                    )}
                                    {q?.text ?? ''}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-icon"
                                    onClick={() => void handleRemoveQuickNote(idx)}
                                    aria-label={m.btnDelete}
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="muted-text">{m.emptyQuickNotesHint}</div>
                          )}
                        </div>

                        {/* Imported Public Sheet References (Matchup scope only) */}
                        <div className="editor-section">
                          <div className="section-header">
                            <h2 className="section-heading">{m.sheetRefTitle}</h2>
                          </div>

                          {resolved.sheetReferences.length === 0 ? (
                            <div className="muted-text">
                              {fmt(m.emptySheetRefHint, {
                                my: myCompactLabel,
                                enemy: enemyCompactLabel,
                              })}
                            </div>
                          ) : (
                            <div className="sheet-ref-list">
                              {resolved.sheetReferences.map((ref) => (
                                <div
                                  key={`${ref.sheetId}-${ref.entry.enemyChampion}`}
                                  className="sheet-ref-item"
                                >
                                  <div className="sheet-ref-meta">
                                    <span className="sheet-ref-name">{ref.sheetName}</span>
                                    <span>{fmt(m.sheetMetaBy, { author: ref.author })}</span>
                                    {ref.patch && (
                                      <span>{fmt(m.sheetMetaPatch, { patch: ref.patch })}</span>
                                    )}
                                    {ref.entry.difficulty && (
                                      <span className="sheet-ref-diff">{ref.entry.difficulty}</span>
                                    )}
                                  </div>
                                  <div className="sheet-ref-text">{ref.entry.notes}</div>
                                  {ref.sourceUrl && (
                                    <div className="sheet-ref-url">
                                      {fmt(m.sheetMetaSource, { url: ref.sourceUrl })}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* ========== ENEMY COUNTER SCOPE: Single Enemy Picker + Red Memo + Related Matchups ========== */}
                {activeScope === 'enemy' && (
                  <>
                    <div className="single-picker-header single-picker-enemy">
                      <span className="faceoff-role-label role-enemy">
                        {m.enemyTargetPickerLabel}
                      </span>
                      <ChampionPicker
                        value={canonicalEnemy}
                        onChange={(c) => void selectEnemyChamp(c)}
                        lang={lang}
                        accent="enemy"
                        openSignal={enemyPickerSignal}
                        ariaLabel={m.enemyTargetPickerLabel}
                      />
                    </div>

                    {!canonicalEnemy ? (
                      <div className="welcome-empty-card">
                        <h2 className="welcome-empty-title">{m.sidebarNavEnemy}</h2>
                        <p className="welcome-empty-desc">{m.welcomeEmptyEnemyDesc}</p>
                        <div className="welcome-empty-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setEnemyPickerSignal((n) => n + 1)}
                          >
                            {m.btnStartWriting}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="memo-anchor-card memo-card-enemy">
                          <div className="memo-card-header">
                            <div className="memo-card-title-group">
                              <span className="scope-chip scope-chip-enemy">
                                {m.slotChipEnemy}
                              </span>
                              <span className="memo-card-subject">{memoLabels.enemy}</span>
                            </div>
                            <div className="memo-card-actions">
                              {renderSaveBadge('enemy')}
                              {renderDeleteControl('enemy', Boolean(existingEnemyNote))}
                            </div>
                          </div>
                          <textarea
                            className="textarea memo-textarea memo-textarea-solo"
                            aria-label={memoLabels.enemy}
                            value={enemyBody}
                            onChange={(e) => {
                              setEnemyBody(e.target.value);
                              scheduleSlotAutoSave('enemy', e.target.value);
                            }}
                            onBlur={() => void flushSlot('enemy')}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                void flushSlot('enemy');
                              }
                            }}
                            placeholder={m.enemyMemoPlaceholder}
                          />
                        </div>

                        <div className="editor-section">
                          <div className="section-header">
                            <h2 className="section-heading">
                              {m.relatedMatchupsTitle}{' '}
                              <span className="num-count">{relatedForEnemy.length}</span>
                            </h2>
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => {
                                void switchScope('matchup').then(() => {
                                  if (!canonicalMy) setMyPickerSignal((n) => n + 1);
                                });
                              }}
                            >
                              {m.btnCreateMatchupFromChamp}
                            </button>
                          </div>

                          {relatedForEnemy.length === 0 ? (
                            <div className="muted-text">{m.relatedMatchupsEmpty}</div>
                          ) : (
                            <div className="related-chip-list">
                              {relatedForEnemy.map((note) => (
                                <button
                                  key={makeMatchupKey(note.myChampion, note.enemyChampion)}
                                  type="button"
                                  className="related-chip"
                                  onClick={() =>
                                    void selectMatchupPair(note.myChampion, note.enemyChampion)
                                  }
                                >
                                  {formatChampionName(note.myChampion, lang, 'compact')}{' '}
                                  <span className="vs-sep">vs</span>{' '}
                                  {formatChampionName(note.enemyChampion, lang, 'compact')}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* ========== SELF CHAMPION SCOPE: Single Self Picker + Blue Memo + Related Matchups ========== */}
                {activeScope === 'self' && (
                  <>
                    <div className="single-picker-header single-picker-self">
                      <span className="faceoff-role-label role-self">{m.myChampionLabel}</span>
                      <ChampionPicker
                        value={canonicalMy}
                        onChange={(c) => void selectMyChamp(c)}
                        lang={lang}
                        accent="self"
                        openSignal={myPickerSignal}
                        ariaLabel={m.myChampionLabel}
                      />
                    </div>

                    {!canonicalMy ? (
                      <div className="welcome-empty-card">
                        <h2 className="welcome-empty-title">{m.sidebarNavSelf}</h2>
                        <p className="welcome-empty-desc">{m.welcomeEmptySelfDesc}</p>
                        <div className="welcome-empty-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setMyPickerSignal((n) => n + 1)}
                          >
                            {m.btnStartWriting}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="memo-anchor-card memo-card-self">
                          <div className="memo-card-header">
                            <div className="memo-card-title-group">
                              <span className="scope-chip scope-chip-self">{m.slotChipSelf}</span>
                              <span className="memo-card-subject">{memoLabels.self}</span>
                            </div>
                            <div className="memo-card-actions">
                              {renderSaveBadge('self')}
                              {renderDeleteControl('self', Boolean(existingSelfNote))}
                            </div>
                          </div>
                          <textarea
                            className="textarea memo-textarea memo-textarea-solo"
                            aria-label={memoLabels.self}
                            value={selfBody}
                            onChange={(e) => {
                              setSelfBody(e.target.value);
                              scheduleSlotAutoSave('self', e.target.value);
                            }}
                            onBlur={() => void flushSlot('self')}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                void flushSlot('self');
                              }
                            }}
                            placeholder={m.selfMemoPlaceholder}
                          />
                        </div>

                        <div className="editor-section">
                          <div className="section-header">
                            <h2 className="section-heading">
                              {m.relatedMatchupsTitle}{' '}
                              <span className="num-count">{relatedForSelf.length}</span>
                            </h2>
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => {
                                void switchScope('matchup').then(() => {
                                  if (!canonicalEnemy) setEnemyPickerSignal((n) => n + 1);
                                });
                              }}
                            >
                              {m.btnCreateMatchupFromChamp}
                            </button>
                          </div>

                          {relatedForSelf.length === 0 ? (
                            <div className="muted-text">{m.relatedMatchupsEmpty}</div>
                          ) : (
                            <div className="related-chip-list">
                              {relatedForSelf.map((note) => (
                                <button
                                  key={makeMatchupKey(note.myChampion, note.enemyChampion)}
                                  type="button"
                                  className="related-chip"
                                  onClick={() =>
                                    void selectMatchupPair(note.myChampion, note.enemyChampion)
                                  }
                                >
                                  <span className="vs-sep">vs</span>{' '}
                                  {formatChampionName(note.enemyChampion, lang, 'compact')}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ==================== PUBLIC SHEETS TAB ==================== */}
        {tab === 'sheets' && (
          <div className="page-container">
            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">{m.sheetImportTitle}</h2>
                <div className="segmented-control" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sheetSourceMode === 'url'}
                    className={`segmented-btn ${sheetSourceMode === 'url' ? 'active' : ''}`}
                    onClick={() => setSheetSourceMode('url')}
                  >
                    {m.sheetTabUrl}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sheetSourceMode === 'csv'}
                    className={`segmented-btn ${sheetSourceMode === 'csv' ? 'active' : ''}`}
                    onClick={() => setSheetSourceMode('csv')}
                  >
                    {m.sheetTabCsv}
                  </button>
                </div>
              </div>
              <p className="section-desc">{m.sheetImportDesc}</p>

              {sheetSourceMode === 'url' ? (
                <div className="inline-form">
                  <input
                    className="input"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder={m.sheetUrlPlaceholder}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-shrink"
                    disabled={fetchingCsv || !sheetUrl.trim()}
                    onClick={() => void handleFetchSheetUrl()}
                  >
                    {fetchingCsv ? m.btnFetching : m.btnFetchCsv}
                  </button>
                </div>
              ) : (
                <>
                  <div className="field">
                    <label>{m.labelPasteCsv}</label>
                    <textarea
                      className="textarea code-textarea"
                      value={rawCsv}
                      onChange={(e) => setRawCsv(e.target.value)}
                      placeholder={m.placeholderPasteCsv}
                    />
                  </div>
                  <div className="action-group">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!rawCsv.trim()}
                      onClick={() => loadCsvIntoPreview(rawCsv)}
                    >
                      {m.btnParseCsv}
                    </button>
                  </div>
                </>
              )}

              {csvError && <div className="error-text">{csvError}</div>}

              {parsedRows.length > 1 && (
                <div className="sub-section">
                  <div className="section-header">
                    <h3 className="section-heading">
                      {fmt(m.mappingTitle, { count: parsedRows.length - 1 })}
                    </h3>
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label>{m.labelEnemyCol}</label>
                      <select
                        className="select"
                        value={mapping.enemyCol}
                        onChange={(e) =>
                          setMapping({ ...mapping, enemyCol: Number(e.target.value) })
                        }
                      >
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || m.optionUnnamedCol}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>{m.labelNotesCol}</label>
                      <select
                        className="select"
                        value={mapping.notesCol}
                        onChange={(e) =>
                          setMapping({ ...mapping, notesCol: Number(e.target.value) })
                        }
                      >
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || m.optionUnnamedCol}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>{m.labelDifficultyCol}</label>
                      <select
                        className="select"
                        value={mapping.difficultyCol ?? -1}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setMapping({ ...mapping, difficultyCol: v < 0 ? null : v });
                        }}
                      >
                        <option value={-1}>{m.optionNone}</option>
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || m.optionUnnamedCol}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>{m.labelMyChampCol}</label>
                      <select
                        className="select"
                        value={mapping.myChampionCol ?? -1}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setMapping({ ...mapping, myChampionCol: v < 0 ? null : v });
                        }}
                      >
                        <option value={-1}>{m.optionUseDefaultChamp}</option>
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || m.optionUnnamedCol}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Parsed First 5 Rows Preview Table */}
                  {sheetPreviewRows.length > 0 && (
                    <div className="sheet-preview-box">
                      <div className="sheet-preview-title">
                        {fmt(m.sheetPreviewTitle, { count: sheetPreviewRows.length })}
                      </div>
                      <div className="sheet-preview-table-wrap">
                        <table className="sheet-preview-table">
                          <thead>
                            <tr>
                              <th>{m.sheetPreviewColTarget}</th>
                              <th>{m.sheetPreviewColEnemy}</th>
                              <th>{m.sheetPreviewColDiff}</th>
                              <th>{m.sheetPreviewColNotes}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sheetPreviewRows.map((row, idx) => (
                              <tr key={`${row.enemyChampion}-${idx}`}>
                                <td>
                                  {row.myChampion
                                    ? formatChampionName(
                                        toCanonicalChampionName(row.myChampion),
                                        lang,
                                        'compact',
                                      )
                                    : m.sheetPreviewAllChamps}
                                </td>
                                <td className="sheet-preview-enemy">
                                  {formatChampionName(
                                    toCanonicalChampionName(row.enemyChampion),
                                    lang,
                                    'compact',
                                  )}
                                </td>
                                <td>{row.difficulty || '-'}</td>
                                <td className="sheet-preview-notes">{row.notes}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="grid-2">
                    <div className="field">
                      <label>{m.labelSheetTitle}</label>
                      <input
                        className="input"
                        value={sheetName}
                        onChange={(e) => setSheetName(e.target.value)}
                        placeholder={m.placeholderSheetTitle}
                      />
                    </div>
                    <div className="field">
                      <label>{m.labelSheetAuthor}</label>
                      <input
                        className="input"
                        value={sheetAuthor}
                        onChange={(e) => setSheetAuthor(e.target.value)}
                        placeholder={m.placeholderSheetAuthor}
                      />
                    </div>
                    <div className="field">
                      <label>{m.labelPatch}</label>
                      <input
                        className="input"
                        value={sheetPatch}
                        onChange={(e) => setSheetPatch(e.target.value)}
                        placeholder={m.placeholderPatch}
                      />
                    </div>
                    <div className="field">
                      <label>{m.labelDefaultOtpChamp}</label>
                      <ChampionPicker
                        value={sheetDefaultChamp}
                        onChange={setSheetDefaultChamp}
                        lang={lang}
                        allowEmpty
                        placeholder={m.placeholderDefaultOtpChamp}
                        ariaLabel={m.labelDefaultOtpChamp}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSaveSheet()}
                  >
                    {m.btnSaveSheet}
                  </button>
                </div>
              )}
            </section>

            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">
                  {m.importedSheetsTitle}{' '}
                  <span className="num-count">{sheetsList.length}</span>
                </h2>
              </div>

              {sheetsList.length === 0 ? (
                <div className="muted-text">{m.emptyImportedSheets}</div>
              ) : (
                <div className="sheet-ref-list">
                  {sheetsList.map((s) => (
                    <div key={s.id} className="sheet-ref-item">
                      <div className="sheet-row-head">
                        <div className="sheet-ref-meta">
                          <span className="sheet-ref-name">{s.name}</span>
                          <span>{fmt(m.sheetMetaBy, { author: s.author })}</span>
                          <span>{fmt(m.sheetMetaPatch, { patch: s.patch })}</span>
                          {s.myChampion && (
                            <span>{formatChampionName(s.myChampion, lang, 'compact')}</span>
                          )}
                          <span className="num-count">
                            {fmt(m.matchupCountSuffix, {
                              count: Array.isArray(s.entries) ? s.entries.length : 0,
                            })}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => void handleDeleteSheet(s.id)}
                        >
                          {m.btnRemove}
                        </button>
                      </div>
                      {s.sourceUrl && (
                        <div className="sheet-ref-url">
                          {fmt(m.sheetMetaSource, { url: s.sourceUrl })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== SHARE / JSON PACK TAB ==================== */}
        {tab === 'pack' && (
          <div className="page-container">
            <div className="grid-2 pack-grid">
              <section className="page-section">
                <div className="section-header">
                  <h2 className="section-heading">{m.packExportTitle}</h2>
                </div>
                <p className="section-desc">{m.packExportDesc}</p>
                <div className="muted-text pack-count">
                  {fmt(m.packAllNotesCount, {
                    matchup: totalCounts.matchup,
                    self: totalCounts.self,
                    enemy: totalCounts.enemy,
                  })}
                </div>

                <div className="field">
                  <label>{m.labelPackName}</label>
                  <input
                    className="input"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    placeholder={m.defaultPackName}
                  />
                </div>
                <div className="field">
                  <label>{m.labelPackAuthor}</label>
                  <input
                    className="input"
                    value={packAuthor}
                    onChange={(e) => setPackAuthor(e.target.value)}
                    placeholder={m.placeholderPackAuthor}
                  />
                </div>
                <div className="field">
                  <label>{m.labelPatch}</label>
                  <input
                    className="input"
                    value={packPatch}
                    onChange={(e) => setPackPatch(e.target.value)}
                    placeholder={m.placeholderPatch}
                  />
                </div>
                <div className="action-group">
                  <button type="button" className="btn btn-primary" onClick={handleDownloadPack}>
                    {m.btnDownloadJson}
                  </button>
                  <button type="button" className="btn" onClick={() => void handleCopyPack()}>
                    {m.btnCopyJson}
                  </button>
                </div>
              </section>

              <section className="page-section">
                <div className="section-header">
                  <h2 className="section-heading">{m.packImportTitle}</h2>
                </div>
                <p className="section-desc">{m.packImportDesc}</p>

                <div className="field">
                  <label>{m.labelLoadJsonFile}</label>
                  <input
                    type="file"
                    className="file-input"
                    accept=".json,application/json"
                    onChange={handlePackFileChange}
                  />
                </div>
                <div className="field">
                  <label>{m.labelPasteJson}</label>
                  <textarea
                    className="textarea code-textarea"
                    value={importPackText}
                    onChange={(e) => setImportPackText(e.target.value)}
                    placeholder='{"format":"lanepin-pack","version":2,"notes":[]}'
                  />
                </div>
                {packError && <div className="error-text">{packError}</div>}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!importPackText.trim()}
                  onClick={() => void handleImportPack()}
                >
                  {m.btnImportMerge}
                </button>
              </section>
            </div>
          </div>
        )}

        {/* ==================== SETTINGS TAB (100% AUTO-SAVED) ==================== */}
        {tab === 'settings' && (
          <div className="page-container settings-container">
            <div className="settings-autosave-bar">
              <CheckIcon />
              <span>{m.settingsAutoSavedNotice}</span>
            </div>

            {/* Borderless Recommendation Callout */}
            <div className="borderless-callout">
              <span className="borderless-callout-label">{m.borderlessTitle}</span>
              <span className="borderless-callout-text">{m.borderlessNote}</span>
            </div>

            {/* Presets */}
            <section className="page-section">
              <div className="settings-inline-row">
                <h2 className="section-heading">{m.presetsSectionTitle}</h2>
                <div className="segmented-control preset-segmented" role="group">
                  {PRESET_ORDER.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`segmented-btn ${data.settings.preset === id ? 'active' : ''}`}
                      onClick={() => void handleApplyPreset(id)}
                    >
                      {presetTitle(id)}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Overlay Display & Detection Settings */}
            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">{m.settingsModeTitle}</h2>
              </div>

              <div className="field">
                <label>{m.labelOverlayMode}</label>
                <div className="segmented-control mode-segmented" role="group">
                  <button
                    type="button"
                    className={`segmented-btn ${data.settings.mode === 'pin' ? 'active' : ''}`}
                    onClick={() => void commitSettingsPatch({ mode: 'pin', preset: 'custom' })}
                  >
                    {m.btnModePin}
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${data.settings.mode === 'peek' ? 'active' : ''}`}
                    onClick={() => void commitSettingsPatch({ mode: 'peek', preset: 'custom' })}
                  >
                    {m.btnModePeek}
                  </button>
                </div>
                <div className="field-hint">
                  {data.settings.mode === 'pin' ? m.modePinDesc : m.modePeekDesc}
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>{m.labelOverlayLayout}</label>
                  <select
                    className="select"
                    value={data.settings.overlayLayout ?? 'compact_stack'}
                    onChange={(e) =>
                      void commitSettingsPatch({
                        overlayLayout: e.target.value as OverlayLayout,
                        preset: 'custom',
                      })
                    }
                  >
                    <option value="compact_stack">{m.layoutCompactStack}</option>
                    <option value="matchup_only">{m.layoutMatchupOnly}</option>
                    <option value="all_stack">{m.layoutAllStack}</option>
                    <option value="tabs">{m.layoutTabs}</option>
                  </select>
                </div>

                {data.settings.mode === 'peek' && (
                  <div className="field">
                    <label>{m.labelPeekDuration}</label>
                    <select
                      className="select"
                      value={data.settings.peekDurationMs}
                      onChange={(e) =>
                        void commitSettingsPatch({
                          peekDurationMs: Number(e.target.value),
                        })
                      }
                    >
                      <option value={2000}>{m.peekOpt2000}</option>
                      <option value={2500}>{m.peekOpt2500}</option>
                      <option value={3500}>{m.peekOpt3500}</option>
                      <option value={0}>{m.peekOptManual}</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="num-label">
                    {fmt(m.labelFontSize, { size: sliderFontSize })}
                  </label>
                  <input
                    type="range"
                    className="range-input"
                    min={11}
                    max={18}
                    step={1}
                    value={sliderFontSize}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSliderFontSize(next);
                      scheduleSliderSettingSave({ fontSize: next });
                    }}
                  />
                </div>

                <div className="field">
                  <label className="num-label">
                    {fmt(m.labelOpacity, { percent: Math.round(sliderOpacity * 100) })}
                  </label>
                  <input
                    type="range"
                    className="range-input"
                    min={0.3}
                    max={1}
                    step={0.02}
                    value={sliderOpacity}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSliderOpacity(next);
                      scheduleSliderSettingSave({ opacity: next });
                    }}
                  />
                </div>
              </div>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={data.settings.enableChampSelectDetection ?? false}
                  onChange={(e) =>
                    void commitSettingsPatch({ enableChampSelectDetection: e.target.checked })
                  }
                />
                <span className="toggle-copy">
                  <span className="toggle-title">{m.enableChampSelectLabel}</span>
                  <span className="toggle-hint">{m.enableChampSelectHint}</span>
                </span>
              </label>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={data.settings.clickThroughLock}
                  onChange={(e) =>
                    void commitSettingsPatch({ clickThroughLock: e.target.checked })
                  }
                />
                <span className="toggle-copy">
                  <span className="toggle-title">{m.clickThroughLockLabel}</span>
                  <span className="toggle-hint">
                    {(() => {
                      const lockHint = resolveLockHintDisplay(
                        data.settings.lockShortcut,
                        shortcutStatus.lock,
                      );
                      if (lockHint.kind === 'unset') return m.clickThroughLockHintUnset;
                      if (lockHint.kind === 'unavailable') {
                        return fmt(m.clickThroughLockHintUnavailable, {
                          shortcut: lockHint.shortcut,
                        });
                      }
                      return fmt(m.clickThroughLockHint, { shortcut: lockHint.shortcut });
                    })()}
                  </span>
                </span>
              </label>

              {settingsError && <div className="error-text">{settingsError}</div>}

              <div className="bounds-row">
                <div className="muted-text bounds-text">
                  {fmt(m.savedBoundsLabel, {
                    x: data.settings.x,
                    y: data.settings.y,
                    width: data.settings.width,
                    height: data.settings.height,
                  })}
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleResetBounds()}
                >
                  {m.btnResetBounds}
                </button>
              </div>
            </section>

            {/* Shortcuts with One-Click Presets & Accurate Duplicate vs Conflict Display */}
            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">{m.shortcutsSectionTitle}</h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={capturingShortcut}
                  onClick={() => {
                    setShortcutWarn(null);
                    void commitSettingsPatch(
                      {
                        peekShortcut: DEFAULT_OVERLAY_SETTINGS.peekShortcut,
                        lockShortcut: DEFAULT_OVERLAY_SETTINGS.lockShortcut,
                        cycleScopeShortcut: DEFAULT_OVERLAY_SETTINGS.cycleScopeShortcut,
                      },
                      { refreshShortcuts: true, toastMessage: m.toastShortcutUpdated },
                    );
                  }}
                >
                  {m.btnResetShortcuts}
                </button>
              </div>

              <div className="shortcut-preset-bar">
                <span className="shortcut-preset-label">{m.shortcutPresetLabel}</span>
                <div className="segmented-control shortcut-preset-segmented" role="group">
                  {SHORTCUT_PRESET_ORDER.map((presetId) => {
                    const activePreset = detectActiveShortcutPreset(data.settings);
                    return (
                      <button
                        key={presetId}
                        type="button"
                        className={`segmented-btn ${activePreset === presetId ? 'active' : ''}`}
                        disabled={capturingShortcut}
                        onClick={() => void handleApplyShortcutPreset(presetId)}
                      >
                        {shortcutPresetTitle(presetId)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p
                className={`field-hint shortcut-conflict-hint ${
                  hasPracticeToolConflictRisk(data.settings) ? 'has-risk' : ''
                }`}
              >
                {m.shortcutConflictHint}
              </p>

              <div className="shortcut-list">
                {shortcutRows.map((row) => {
                  const isRecording = recordingSlot === row.key;
                  const trimmed = (row.value ?? '').trim();
                  const stateKind = classifyShortcutSlotState(trimmed, row.slotStatus);
                  const statusClass =
                    stateKind === 'active'
                      ? 'ok'
                      : stateKind === 'unset'
                        ? 'unset'
                        : 'conflict';
                  const statusLabel =
                    stateKind === 'unset'
                      ? m.shortcutStatusUnset
                      : stateKind === 'active'
                        ? m.shortcutStatusActive
                        : stateKind === 'duplicate'
                          ? m.shortcutStatusDuplicate
                          : m.shortcutStatusConflict;

                  return (
                    <div key={row.key} className="shortcut-row">
                      <div className="shortcut-info">
                        <span className="shortcut-label">{row.label}</span>
                        <span className={`shortcut-state shortcut-state-${statusClass}`}>
                          {statusLabel}
                        </span>
                      </div>

                      <div className="shortcut-controls">
                        <kbd className={`shortcut-kbd ${isRecording ? 'recording' : ''}`}>
                          {isRecording
                            ? captureReady
                              ? m.shortcutRecordingPrompt
                              : m.shortcutRecordingPreparing
                            : trimmed || m.shortcutStatusUnset}
                        </kbd>
                        <button
                          type="button"
                          className={`btn btn-sm ${isRecording ? 'btn-primary' : ''}`}
                          onClick={() => {
                            setShortcutWarn(null);
                            setRecordingSlot(isRecording ? null : row.key);
                          }}
                        >
                          {m.btnChangeShortcut}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={!trimmed && !isRecording}
                          onClick={() => {
                            setRecordingSlot(null);
                            setShortcutWarn(null);
                            void commitShortcutChange(row.key, '');
                          }}
                        >
                          {m.btnClearShortcut}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {shortcutWarn && <div className="warn-text">{shortcutWarn}</div>}
            </section>

            {/* Demo Preview Champions */}
            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">{m.demoCardTitle}</h2>
              </div>
              <p className="section-desc">{m.demoCardDesc}</p>

              <div className="grid-2">
                <div className="field">
                  <label>{m.labelDemoMyChamp}</label>
                  <ChampionPicker
                    value={demoMy}
                    onChange={setDemoMy}
                    lang={lang}
                    accent="self"
                    ariaLabel={m.labelDemoMyChamp}
                  />
                </div>
                <div className="field">
                  <label>{m.labelDemoEnemyChamp}</label>
                  <ChampionPicker
                    value={demoEnemy}
                    onChange={setDemoEnemy}
                    lang={lang}
                    accent="enemy"
                    ariaLabel={m.labelDemoEnemyChamp}
                  />
                </div>
              </div>

              <div className="action-group">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleStartDemo(demoMy, demoEnemy)}
                >
                  {m.btnDemoStart}
                </button>
                {isDemoActive && (
                  <button type="button" className="btn" onClick={() => void handleEndDemo()}>
                    {m.btnDemoEnd}
                  </button>
                )}
              </div>
            </section>

            {/* Quiet About, Update Link & Official Riot Games Legal Disclaimer */}
            <section className="page-section about-section">
              <div className="about-header">
                <span className="section-heading">{m.aboutCardTitle}</span>
                <span className="about-version">
                  LanePin {m.aboutVersionLabel} {APP_VERSION}
                </span>
              </div>
              {isMsix ? (
                <p className="about-update-note">{m.updateStoreAutoNotice}</p>
              ) : (
                <div className="about-update-row">
                  <button
                    type="button"
                    className="btn btn-sm btn-shrink"
                    onClick={() => {
                      void api.openReleasesPage().catch((err) => {
                        reportClientError('settings:openReleasesPage', err);
                      });
                    }}
                  >
                    {m.btnCheckUpdates}
                  </button>
                  <span className="about-update-note">{m.updateDownloadHint}</span>
                </div>
              )}
              <p className="legal-disclaimer">{RIOT_LEGAL_JIBBER_JABBER}</p>
            </section>
          </div>
        )}
      </main>

      <TutorialModal
        open={tutorialOpen}
        lang={lang}
        settings={data.settings}
        onClose={handleCloseTutorial}
        onTryDemo={() => void handleTutorialTryDemo()}
      />
    </div>
  );
}
