import { useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import appIcon from '../assets/icon-32.png';
import { ChampionPicker } from '../components/ChampionPicker';
import {
  championMatchesQuery,
  formatChampionName,
  makeMatchupKey,
  normalizeChampionName,
  toCanonicalChampionName,
} from '../lib/champions';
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
import { beginShortcutCapture, captureShortcutFromKeyEvent } from '../lib/shortcuts';
import { api } from '../lib/tauriBridge';
import {
  APP_VERSION,
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  DEFAULT_SHORTCUT_STATUS,
  DEFAULT_OVERLAY_SETTINGS,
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

export function MainWindow() {
  const [tab, setTab] = useState<TabKey>('matchups');
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [shortcutStatus, setShortcutStatus] =
    useState<ShortcutRegistrationStatus>(DEFAULT_SHORTCUT_STATUS);

  // 3-slot editor & sidebar scope state
  const [editorScope, setEditorScope] = useState<MemoScope>('matchup');
  const [sidebarScope, setSidebarScope] = useState<MemoScope>('matchup');

  // Matchup & champion memo editor state (canonical Riot English names)
  const [myChamp, setMyChamp] = useState('Renekton');
  const [enemyChamp, setEnemyChamp] = useState('Sett');
  const [matchupBody, setMatchupBody] = useState('');
  const [selfBody, setSelfBody] = useState('');
  const [enemyBody, setEnemyBody] = useState('');
  const [newQuickLine, setNewQuickLine] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const matchupTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Public Sheet import state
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

  // Settings draft & shortcut recorder state
  const [settingsDraft, setSettingsDraft] = useState<OverlaySettings>(DEFAULT_APP_DATA.settings);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [recordingSlot, setRecordingSlot] = useState<ShortcutSlotKey | null>(null);
  const [captureReady, setCaptureReady] = useState(false);
  const captureRef = useRef<ReturnType<typeof beginShortcutCapture> | null>(null);
  const captureStopped = useRef(Promise.resolve());
  const [shortcutWarn, setShortcutWarn] = useState<string | null>(null);

  // Demo mode inputs
  const [demoMy, setDemoMy] = useState('Renekton');
  const [demoEnemy, setDemoEnemy] = useState('Sett');

  const lang = resolveLanguage(data.settings?.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.body.className = 'window-main';
    let disposed = false;
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;
    let unlistenShortcuts: (() => void) | undefined;

    const applyMatchChampions = (state: MatchState) => {
      if (state.status === 'in_game' || state.status === 'champ_select') {
        if (state.myChampion) setMyChamp(toCanonicalChampionName(state.myChampion));
        if (state.selectedEnemy) setEnemyChamp(toCanonicalChampionName(state.selectedEnemy));
      }
    };

    void (async () => {
      // Register listeners BEFORE fetching initial data to avoid missing startup transitions.
      unlistenData = await api.listenDataUpdated((updated) => {
        if (!disposed) {
          setData(updated);
        }
      });
      unlistenMatch = await api.listenMatchState((updated) => {
        if (!disposed) {
          setMatchState(updated);
          applyMatchChampions(updated);
        }
      });
      unlistenShortcuts = await api.listenShortcutStatus((status) => {
        if (!disposed) {
          setShortcutStatus(status);
        }
      });

      try {
        const [initialData, initialMatch, initialShortcuts] = await Promise.all([
          api.getAppData(),
          api.getMatchState(),
          api.getShortcutStatus(),
        ]);
        if (!disposed) {
          setData(initialData);
          setSettingsDraft(initialData.settings);
          setMatchState(initialMatch);
          setShortcutStatus(initialShortcuts);
          applyMatchChampions(initialMatch);
        }
      } catch (err) {
        const fallbackLang = resolveLanguage(null);
        toast.error(fmt(getMessages(fallbackLang).toastLoadFailed, { error: String(err) }));
      }
    })();

    return () => {
      disposed = true;
      unlistenData?.();
      unlistenMatch?.();
      unlistenShortcuts?.();
    };
  }, []);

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
        () => {}, // The capture cleanup displays the restore error.
      );
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [capturingShortcut, captureReady, recordingSlot, settingsDraft, data.settings, lang]);

  // Safe accessors
  const notesMap = data?.notes && typeof data.notes === 'object' ? data.notes : {};
  const selfNotesMap = data?.selfNotes && typeof data.selfNotes === 'object' ? data.selfNotes : {};
  const enemyNotesMap =
    data?.enemyNotes && typeof data.enemyNotes === 'object' ? data.enemyNotes : {};
  const sheetsList = Array.isArray(data?.sheets) ? data.sheets : [];
  const isActiveMatch =
    matchState.status === 'in_game' || matchState.status === 'champ_select';
  const liveEnemies =
    isActiveMatch && Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const canonicalMy = toCanonicalChampionName(myChamp);
  const canonicalEnemy = toCanonicalChampionName(enemyChamp);
  const myNormKey = normalizeChampionName(canonicalMy);
  const enemyNormKey = normalizeChampionName(canonicalEnemy);
  const currentKey = makeMatchupKey(canonicalMy, canonicalEnemy);

  const existingNote = notesMap[currentKey] ?? null;
  const existingQuickNotes = Array.isArray(existingNote?.quickNotes) ? existingNote.quickNotes : [];
  const existingSelfNote = selfNotesMap[myNormKey] ?? null;
  const existingEnemyNote = enemyNotesMap[enemyNormKey] ?? null;

  useEffect(() => {
    if (existingNote) {
      setMatchupBody(getMatchupNoteBody(existingNote, lang));
    } else {
      setMatchupBody('');
    }
  }, [currentKey, existingNote?.updatedAt, lang]);

  useEffect(() => {
    setSelfBody(existingSelfNote?.body ?? '');
  }, [myNormKey, existingSelfNote?.updatedAt]);

  useEffect(() => {
    setEnemyBody(existingEnemyNote?.body ?? '');
  }, [enemyNormKey, existingEnemyNote?.updatedAt]);

  const resolved = useMemo(
    () => resolveMatchupDisplay(data, canonicalMy, canonicalEnemy),
    [data, canonicalMy, canonicalEnemy],
  );

  const savedNotesList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(notesMap)
      .filter((n): n is MatchupNote => Boolean(n && typeof n === 'object'))
      .filter((n) => {
        if (!q) return true;
        const quickNotes = Array.isArray(n.quickNotes) ? n.quickNotes : [];
        return (
          championMatchesQuery(n.myChampion ?? '', searchQuery) ||
          championMatchesQuery(n.enemyChampion ?? '', searchQuery) ||
          (n.body ?? '').toLowerCase().includes(q) ||
          (n.lv1_3 ?? '').toLowerCase().includes(q) ||
          (n.keyThreat ?? '').toLowerCase().includes(q) ||
          (n.winCon ?? '').toLowerCase().includes(q) ||
          quickNotes.some((qn) => (qn?.text ?? '').toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  }, [notesMap, searchQuery]);

  const savedSelfList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(selfNotesMap)
      .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object'))
      .filter((n) => {
        if (!q) return true;
        return (
          championMatchesQuery(n.champion ?? '', searchQuery) ||
          (n.body ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  }, [selfNotesMap, searchQuery]);

  const savedEnemyList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(enemyNotesMap)
      .filter((n): n is ChampionMemo => Boolean(n && typeof n === 'object'))
      .filter((n) => {
        if (!q) return true;
        return (
          championMatchesQuery(n.champion ?? '', searchQuery) ||
          (n.body ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  }, [enemyNotesMap, searchQuery]);

  const totalMemoCount =
    Object.keys(notesMap).length +
    Object.keys(selfNotesMap).length +
    Object.keys(enemyNotesMap).length;

  function presetTitle(id: PresetId): string {
    if (id === 'recommended') return m.presetRecommendedTitle;
    if (id === 'minimal') return m.presetMinimalTitle;
    return m.presetStudyTitle;
  }

  function commitShortcutChange(slot: ShortcutSlotKey, nextShortcut: string) {
    return saveShortcuts({
      ...(slot === 'peek' ? { peekShortcut: nextShortcut } : {}),
      ...(slot === 'lock' ? { lockShortcut: nextShortcut } : {}),
      ...(slot === 'cycleScope' ? { cycleScopeShortcut: nextShortcut } : {}),
    });
  }

  async function saveShortcuts(shortcuts: Partial<Pick<
    OverlaySettings,
    'peekShortcut' | 'lockShortcut' | 'cycleScopeShortcut'
  >>) {
    const nextSettings: OverlaySettings = {
      ...settingsDraft,
      language: data.settings.language ?? lang,
      ...shortcuts,
    };
    setSettingsError(null);
    try {
      const updated = await api.updateSettings(nextSettings);
      setData(updated);
      setSettingsDraft(updated.settings);
      const latestStatus = await api.getShortcutStatus();
      setShortcutStatus(latestStatus);
      toast.success(m.toastShortcutUpdated);
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
  }

  async function handleLanguageChange(nextLang: Language) {
    if (nextLang === lang && data.settings.language === nextLang) return;
    const nextSettings: OverlaySettings = {
      ...data.settings,
      language: nextLang,
    };
    try {
      const updated = await api.updateSettings(nextSettings);
      setData(updated);
      setSettingsDraft((prev) => ({ ...prev, language: updated.settings.language }));
      toast.info(getMessages(nextLang).toastLanguageChanged);
    } catch (err) {
      toast.error(localizeKnownError(err, nextLang));
    }
  }

  async function handleApplyPreset(presetId: PresetId) {
    setSettingsError(null);
    const applied = applyPresetToSettings(
      { ...settingsDraft, language: data.settings.language ?? lang },
      presetId,
    );
    try {
      const updated = await api.updateSettings(applied, true);
      setData(updated);
      setSettingsDraft(updated.settings);
      toast.success(fmt(m.toastPresetApplied, { name: presetTitle(presetId) }));
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
  }

  async function handleToggleChampSelect(enabled: boolean) {
    const nextSettings: OverlaySettings = {
      ...settingsDraft,
      enableChampSelectDetection: enabled,
      language: data.settings.language ?? lang,
    };
    setSettingsDraft(nextSettings);
    try {
      const updated = await api.updateSettings(nextSettings);
      setData(updated);
      setSettingsDraft(updated.settings);
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
  }

  async function handleSaveNote(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canonicalMy || !canonicalEnemy) {
      toast.error(m.toastNeedBothChamps);
      return;
    }
    const note: MatchupNote = {
      myChampion: canonicalMy,
      enemyChampion: canonicalEnemy,
      body: matchupBody.trim(),
      lv1_3: '',
      keyThreat: '',
      winCon: '',
      quickNotes: existingQuickNotes,
      updatedAt: '',
    };
    const updated = await api.saveMatchupNote(note);
    setData(updated);
    toast.success(
      fmt(m.toastNoteSaved, {
        my: formatChampionName(note.myChampion, lang, 'compact'),
        enemy: formatChampionName(note.enemyChampion, lang, 'compact'),
      }),
    );
  }

  async function handleDeleteNote() {
    if (!existingNote) return;
    const updated = await api.deleteMatchupNote(
      existingNote.myChampion,
      existingNote.enemyChampion,
    );
    setData(updated);
    setMatchupBody('');
    toast.info(
      fmt(m.toastNoteDeleted, {
        my: formatChampionName(existingNote.myChampion, lang, 'compact'),
        enemy: formatChampionName(existingNote.enemyChampion, lang, 'compact'),
      }),
    );
  }

  async function handleSaveSelfNote(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canonicalMy) {
      toast.error(m.toastNeedBothChamps);
      return;
    }
    const updated = await api.saveSelfNote({
      champion: canonicalMy,
      body: selfBody.trim(),
      updatedAt: '',
    });
    setData(updated);
    toast.success(
      fmt(m.toastSelfMemoSaved, {
        champ: formatChampionName(canonicalMy, lang, 'compact'),
      }),
    );
  }

  async function handleDeleteSelfNote() {
    if (!existingSelfNote) return;
    const updated = await api.deleteSelfNote(canonicalMy);
    setData(updated);
    setSelfBody('');
    toast.info(
      fmt(m.toastSelfMemoDeleted, {
        champ: formatChampionName(canonicalMy, lang, 'compact'),
      }),
    );
  }

  async function handleSaveEnemyNote(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canonicalEnemy) {
      toast.error(m.toastNeedBothChamps);
      return;
    }
    const updated = await api.saveEnemyNote({
      champion: canonicalEnemy,
      body: enemyBody.trim(),
      updatedAt: '',
    });
    setData(updated);
    toast.success(
      fmt(m.toastEnemyMemoSaved, {
        champ: formatChampionName(canonicalEnemy, lang, 'compact'),
      }),
    );
  }

  async function handleDeleteEnemyNote() {
    if (!existingEnemyNote) return;
    const updated = await api.deleteEnemyNote(canonicalEnemy);
    setData(updated);
    setEnemyBody('');
    toast.info(
      fmt(m.toastEnemyMemoDeleted, {
        champ: formatChampionName(canonicalEnemy, lang, 'compact'),
      }),
    );
  }

  function handleInsertTemplate() {
    setMatchupBody((prev) => insertThreeLineTemplate(prev, lang));
    window.setTimeout(() => {
      matchupTextareaRef.current?.focus();
    }, 10);
  }

  async function handleAddQuickNote(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newQuickLine.trim();
    if (!trimmed) return;
    const updated = await api.appendQuickNote(canonicalMy, canonicalEnemy, trimmed);
    setData(updated);
    setNewQuickLine('');
    toast.success(m.toastQuickNoteAdded);
  }

  async function handleRemoveQuickNote(index: number) {
    if (!existingNote) return;
    const nextQuick = existingQuickNotes.filter((_, i) => i !== index);
    const updated = await api.saveMatchupNote({
      ...existingNote,
      body: existingNote.body ?? '',
      lv1_3: existingNote.lv1_3 ?? '',
      keyThreat: existingNote.keyThreat ?? '',
      winCon: existingNote.winCon ?? '',
      quickNotes: nextQuick,
    });
    setData(updated);
  }

  async function handleSelectLiveEnemy(enemyName: string) {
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
    const canonMy = toCanonicalChampionName(my) || 'Renekton';
    const canonEnemy = toCanonicalChampionName(enemy) || 'Sett';
    const state = await api.startDemoMatch(canonMy, canonEnemy);
    setMatchState(state);
    if (state.myChampion) setMyChamp(toCanonicalChampionName(state.myChampion));
    if (state.selectedEnemy) setEnemyChamp(toCanonicalChampionName(state.selectedEnemy));
    toast.success(m.toastDemoStarted);
  }

  async function handleEndDemo() {
    const ended = await api.endDemoMatch();
    if (ended) {
      setMatchState((prev) => ({ ...prev, status: 'post_game', isDemo: false }));
      toast.info(m.toastDemoEnded);
    } else {
      await api.showPostgamePopup(canonicalMy, canonicalEnemy, true);
      toast.info(m.toastPopupOpened);
    }
  }

  async function handleToggleLock() {
    const nextLocked = !data.settings.locked;
    const updated = await api.setOverlayLocked(nextLocked);
    setData(updated);
    toast.info(nextLocked ? m.toastOverlayLocked : m.toastOverlayUnlocked);
  }

  async function handleClickThroughLock(enabled: boolean) {
    setSettingsError(null);
    try {
      const updated = await api.updateSettings({ ...data.settings, clickThroughLock: enabled });
      setData(updated);
      setSettingsDraft((prev) => ({ ...prev, clickThroughLock: enabled }));
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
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

  // ==================== SETTINGS ====================
  async function handleSaveSettings(nextSettings: OverlaySettings) {
    setSettingsError(null);
    try {
      const updated = await api.updateSettings({
        ...nextSettings,
        language: data.settings.language ?? lang,
      });
      setData(updated);
      setSettingsDraft(updated.settings);
      const latestStatus = await api.getShortcutStatus();
      setShortcutStatus(latestStatus);
      toast.success(m.toastSettingsSaved);
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
  }

  const isDemoActive = matchState.status === 'in_game' && matchState.isDemo;
  const myCompactLabel = formatChampionName(canonicalMy, lang, 'compact');
  const enemyCompactLabel = formatChampionName(canonicalEnemy, lang, 'compact');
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
      value: settingsDraft.peekShortcut,
      slotStatus: shortcutStatus.peek,
    },
    {
      key: 'lock',
      label: m.labelLockHotkey,
      value: settingsDraft.lockShortcut,
      slotStatus: shortcutStatus.lock,
    },
    {
      key: 'cycleScope',
      label: m.labelCycleScopeHotkey,
      value: settingsDraft.cycleScopeShortcut,
      slotStatus: shortcutStatus.cycleScope,
    },
  ];

  return (
    <div className="app-shell">
      <Toaster
        position="bottom-right"
        theme="dark"
        offset={16}
        toastOptions={{
          duration: 2400,
          className: 'lanepin-toast',
        }}
      />

      {/* Single-Row Native Navigation Bar */}
      <header className="navbar">
        <div className="navbar-left">
          <img src={appIcon} alt="LanePin" className="navbar-icon" width={18} height={18} />
          <nav className="nav-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'matchups'}
              className={`nav-tab ${tab === 'matchups' ? 'active' : ''}`}
              onClick={() => setTab('matchups')}
            >
              {m.tabMatchups}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sheets'}
              className={`nav-tab ${tab === 'sheets' ? 'active' : ''}`}
              onClick={() => setTab('sheets')}
            >
              {m.tabSheets}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pack'}
              className={`nav-tab ${tab === 'pack' ? 'active' : ''}`}
              onClick={() => setTab('pack')}
            >
              {m.tabPack}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'settings'}
              className={`nav-tab ${tab === 'settings' ? 'active' : ''}`}
              onClick={() => setTab('settings')}
            >
              {m.tabSettings}
            </button>
          </nav>
        </div>

        <div className="navbar-right">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              isDemoActive ? void handleEndDemo() : void handleStartDemo(myChamp, enemyChamp)
            }
          >
            {isDemoActive ? m.btnDemoEnd : m.btnDemoStart}
          </button>

          <span className={`status-indicator status-${statusKind}`}>
            <span className="status-dot" />
            <span>{statusText}</span>
          </span>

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
              {/* Left Sidebar: Saved Notes List */}
              <aside className="notes-sidebar">
                <div className="sidebar-header">
                  <span className="sidebar-title">{m.savedNotesTitle}</span>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      if (editorScope === 'matchup') setMatchupBody('');
                      else if (editorScope === 'self') setSelfBody('');
                      else setEnemyBody('');
                    }}
                  >
                    {m.btnClearFields}
                  </button>
                </div>

                <div className="segmented-control sidebar-filters" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'matchup'}
                    className={`segmented-btn ${sidebarScope === 'matchup' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('matchup')}
                  >
                    <span>{m.sidebarFilterAll}</span>
                    <span className="num-count">{Object.keys(notesMap).length}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'self'}
                    className={`segmented-btn ${sidebarScope === 'self' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('self')}
                  >
                    <span>{m.sidebarFilterSelf}</span>
                    <span className="num-count">{Object.keys(selfNotesMap).length}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'enemy'}
                    className={`segmented-btn ${sidebarScope === 'enemy' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('enemy')}
                  >
                    <span>{m.sidebarFilterEnemy}</span>
                    <span className="num-count">{Object.keys(enemyNotesMap).length}</span>
                  </button>
                </div>

                <input
                  className="input sidebar-search"
                  placeholder={m.searchNotesPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />

                <div className="sidebar-list">
                  {sidebarScope === 'matchup' &&
                    (savedNotesList.length === 0 ? (
                      <div className="empty-state">{m.emptyNotesHint}</div>
                    ) : (
                      savedNotesList.map((n) => {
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
                            className={`note-item ${
                              editorScope === 'matchup' && key === currentKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setMyChamp(toCanonicalChampionName(n.myChampion ?? ''));
                              setEnemyChamp(toCanonicalChampionName(n.enemyChampion ?? ''));
                              setEditorScope('matchup');
                            }}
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

                  {sidebarScope === 'self' &&
                    (savedSelfList.length === 0 ? (
                      <div className="empty-state">{m.emptySelfNotesHint}</div>
                    ) : (
                      savedSelfList.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-item ${
                              editorScope === 'self' && key === myNormKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setMyChamp(toCanonicalChampionName(memo.champion));
                              setEditorScope('self');
                            }}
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

                  {sidebarScope === 'enemy' &&
                    (savedEnemyList.length === 0 ? (
                      <div className="empty-state">{m.emptyEnemyNotesHint}</div>
                    ) : (
                      savedEnemyList.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-item ${
                              editorScope === 'enemy' && key === enemyNormKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setEnemyChamp(toCanonicalChampionName(memo.champion));
                              setEditorScope('enemy');
                            }}
                          >
                            <div className="note-item-title">
                              vs {formatChampionName(memo.champion, lang, 'compact')}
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

              {/* Right Editor Pane */}
              <section className="editor-pane">
                {/* Champion Pair Selector */}
                <div className="editor-section selector-section">
                  <div className="matchup-picker-row">
                    <div className="field field-compact">
                      <label>{m.myChampionLabel}</label>
                      <ChampionPicker
                        value={myChamp}
                        onChange={setMyChamp}
                        lang={lang}
                        ariaLabel={m.myChampionLabel}
                      />
                    </div>

                    <button
                      type="button"
                      className="btn swap-btn"
                      title={m.swapChampionsTitle}
                      aria-label={m.swapChampionsTitle}
                      onClick={() => {
                        setMyChamp(enemyChamp);
                        setEnemyChamp(myChamp);
                      }}
                    >
                      ⇄
                    </button>

                    <div className="field field-compact">
                      <label>{m.enemyChampionLabel}</label>
                      <ChampionPicker
                        value={enemyChamp}
                        onChange={setEnemyChamp}
                        lang={lang}
                        ariaLabel={m.enemyChampionLabel}
                      />
                    </div>
                  </div>
                </div>

                {/* 3-Slot Memo Editor */}
                <div className="editor-section">
                  <div className="scope-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'matchup'}
                      className={`scope-tab ${editorScope === 'matchup' ? 'active' : ''}`}
                      onClick={() => setEditorScope('matchup')}
                    >
                      <span>{memoLabels.matchup}</span>
                      {resolved.hasPersonalContent && <span className="has-content-dot" />}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'self'}
                      className={`scope-tab ${editorScope === 'self' ? 'active' : ''}`}
                      onClick={() => setEditorScope('self')}
                    >
                      <span>{memoLabels.self}</span>
                      {resolved.hasSelfContent && <span className="has-content-dot" />}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'enemy'}
                      className={`scope-tab ${editorScope === 'enemy' ? 'active' : ''}`}
                      onClick={() => setEditorScope('enemy')}
                    >
                      <span>{memoLabels.enemy}</span>
                      {resolved.hasEnemyContent && <span className="has-content-dot" />}
                    </button>
                  </div>

                  {editorScope === 'matchup' && (
                    <form onSubmit={handleSaveNote}>
                      <div className="section-header">
                        <h2 className="section-heading">
                          {memoLabels.matchup}
                        </h2>
                        <div className="action-group">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={handleInsertTemplate}
                          >
                            {m.btnInsertTemplate}
                          </button>
                          {existingNote && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => void handleDeleteNote()}
                            >
                              {m.btnDelete}
                            </button>
                          )}
                          <button type="submit" className="btn btn-sm btn-primary">
                            {m.btnSaveNote}
                          </button>
                        </div>
                      </div>

                      <textarea
                        ref={matchupTextareaRef}
                        className="textarea memo-textarea"
                        value={matchupBody}
                        onChange={(e) => setMatchupBody(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveNote();
                          }
                        }}
                        placeholder={m.matchupBodyPlaceholder}
                      />
                    </form>
                  )}

                  {editorScope === 'self' && (
                    <form onSubmit={handleSaveSelfNote}>
                      <div className="section-header">
                        <h2 className="section-heading">
                          {memoLabels.self}
                        </h2>
                        <div className="action-group">
                          {existingSelfNote && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => void handleDeleteSelfNote()}
                            >
                              {m.btnDelete}
                            </button>
                          )}
                          <button type="submit" className="btn btn-sm btn-primary">
                            {m.btnSaveNote}
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="textarea memo-textarea"
                        value={selfBody}
                        onChange={(e) => setSelfBody(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveSelfNote();
                          }
                        }}
                        placeholder={m.selfMemoPlaceholder}
                      />
                    </form>
                  )}

                  {editorScope === 'enemy' && (
                    <form onSubmit={handleSaveEnemyNote}>
                      <div className="section-header">
                        <h2 className="section-heading">
                          {memoLabels.enemy}
                        </h2>
                        <div className="action-group">
                          {existingEnemyNote && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => void handleDeleteEnemyNote()}
                            >
                              {m.btnDelete}
                            </button>
                          )}
                          <button type="submit" className="btn btn-sm btn-primary">
                            {m.btnSaveNote}
                          </button>
                        </div>
                      </div>
                      <textarea
                        className="textarea memo-textarea"
                        value={enemyBody}
                        onChange={(e) => setEnemyBody(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEnemyNote();
                          }
                        }}
                        placeholder={m.enemyMemoPlaceholder}
                      />
                    </form>
                  )}
                </div>

                {/* Post-Game 1-Line Notes */}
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

                {/* Imported Public Sheet References */}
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
              </div>
              <p className="section-desc">{m.sheetImportDesc}</p>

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
                  className="btn"
                  disabled={!rawCsv.trim()}
                  onClick={() => loadCsvIntoPreview(rawCsv)}
                >
                  {m.btnParseCsv}
                </button>
              </div>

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
                    matchup: Object.keys(notesMap).length,
                    self: Object.keys(selfNotesMap).length,
                    enemy: Object.keys(enemyNotesMap).length,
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

        {/* ==================== SETTINGS TAB ==================== */}
        {tab === 'settings' && (
          <div className="page-container settings-container">
            {/* Presets: Compact 1-row 3-button segmented control */}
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
                    className={`segmented-btn ${settingsDraft.mode === 'pin' ? 'active' : ''}`}
                    onClick={() =>
                      setSettingsDraft({ ...settingsDraft, mode: 'pin', preset: 'custom' })
                    }
                  >
                    {m.btnModePin}
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${settingsDraft.mode === 'peek' ? 'active' : ''}`}
                    onClick={() =>
                      setSettingsDraft({ ...settingsDraft, mode: 'peek', preset: 'custom' })
                    }
                  >
                    {m.btnModePeek}
                  </button>
                </div>
                <div className="field-hint">
                  {settingsDraft.mode === 'pin' ? m.modePinDesc : m.modePeekDesc}
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>{m.labelOverlayLayout}</label>
                  <select
                    className="select"
                    value={settingsDraft.overlayLayout ?? 'compact_stack'}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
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

                {settingsDraft.mode === 'peek' && (
                  <div className="field">
                    <label>{m.labelPeekDuration}</label>
                    <select
                      className="select"
                      value={settingsDraft.peekDurationMs}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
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
                    {fmt(m.labelFontSize, { size: settingsDraft.fontSize ?? 13 })}
                  </label>
                  <input
                    type="range"
                    className="range-input"
                    min={11}
                    max={18}
                    step={1}
                    value={settingsDraft.fontSize ?? 13}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        fontSize: Number(e.target.value),
                        preset: 'custom',
                      })
                    }
                  />
                </div>

                <div className="field">
                  <label className="num-label">
                    {fmt(m.labelOpacity, { percent: Math.round(settingsDraft.opacity * 100) })}
                  </label>
                  <input
                    type="range"
                    className="range-input"
                    min={0.3}
                    max={1}
                    step={0.02}
                    value={settingsDraft.opacity}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        opacity: Number(e.target.value),
                        preset: 'custom',
                      })
                    }
                  />
                </div>
              </div>

              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={settingsDraft.enableChampSelectDetection ?? false}
                  onChange={(e) => void handleToggleChampSelect(e.target.checked)}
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
                  onChange={(e) => void handleClickThroughLock(e.target.checked)}
                />
                <span className="toggle-copy">
                  <span className="toggle-title">{m.clickThroughLockLabel}</span>
                  <span className="toggle-hint">
                    {fmt(m.clickThroughLockHint, { shortcut: data.settings.lockShortcut })}
                  </span>
                </span>
              </label>

              <p className="field-hint borderless-note">{m.borderlessNote}</p>

              {settingsError && <div className="error-text">{settingsError}</div>}

              <div className="action-group settings-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleSaveSettings(settingsDraft)}
                >
                  {m.btnApplySettings}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void api.setOverlayVisible(true);
                    toast.info(m.toastOverlayShown);
                  }}
                >
                  {m.btnShowOverlay}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void api.setOverlayVisible(false);
                    toast.info(m.toastOverlayHidden);
                  }}
                >
                  {m.btnHideOverlay}
                </button>
                {data.settings.clickThroughLock && (
                  <button type="button" className="btn" onClick={() => void handleToggleLock()}>
                    {data.settings.locked ? m.btnUnlockOverlay : m.btnLockOverlay}
                  </button>
                )}
              </div>

              <div className="muted-text bounds-text">
                {fmt(m.savedBoundsLabel, {
                  x: data.settings.x,
                  y: data.settings.y,
                  width: data.settings.width,
                  height: data.settings.height,
                })}
              </div>
            </section>

            {/* Shortcuts with Key Recorder UI & Per-Key Registration Status */}
            <section className="page-section">
              <div className="section-header">
                <h2 className="section-heading">{m.shortcutsSectionTitle}</h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={capturingShortcut}
                  onClick={() => {
                    setShortcutWarn(null);
                    void saveShortcuts({
                      peekShortcut: DEFAULT_OVERLAY_SETTINGS.peekShortcut,
                      lockShortcut: DEFAULT_OVERLAY_SETTINGS.lockShortcut,
                      cycleScopeShortcut: DEFAULT_OVERLAY_SETTINGS.cycleScopeShortcut,
                    });
                  }}
                >
                  {m.btnResetShortcuts}
                </button>
              </div>

              <div className="shortcut-list">
                {shortcutRows.map((row) => {
                  const isRecording = recordingSlot === row.key;
                  const trimmed = (row.value ?? '').trim();
                  const statusClass = !trimmed
                    ? 'unset'
                    : row.slotStatus.registered
                      ? 'ok'
                      : 'conflict';
                  const statusLabel = !trimmed
                    ? m.shortcutStatusUnset
                    : row.slotStatus.registered
                      ? m.shortcutStatusActive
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
                            ? captureReady ? m.shortcutRecordingPrompt : m.shortcutRecordingPreparing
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

            {/* Demo Preview Section */}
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
                    ariaLabel={m.labelDemoMyChamp}
                  />
                </div>
                <div className="field">
                  <label>{m.labelDemoEnemyChamp}</label>
                  <ChampionPicker
                    value={demoEnemy}
                    onChange={setDemoEnemy}
                    lang={lang}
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
                <button type="button" className="btn" onClick={() => void handleEndDemo()}>
                  {m.btnDemoEnd}
                </button>
              </div>
            </section>

            {/* Quiet About & Official Riot Games Legal Disclaimer (1 location only) */}
            <section className="page-section about-section">
              <div className="about-header">
                <span className="section-heading">{m.aboutCardTitle}</span>
                <span className="about-version">
                  LanePin {m.aboutVersionLabel} {APP_VERSION}
                </span>
              </div>
              <p className="legal-disclaimer">{RIOT_LEGAL_JIBBER_JABBER}</p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
