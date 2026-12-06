import { useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { ChampionPicker } from '../components/ChampionPicker';
import {
  championMatchesQuery,
  formatChampionName,
  makeMatchupKey,
  normalizeChampionName,
  toCanonicalChampionName,
} from '../lib/champions';
import { fmt, getMessages, localizeKnownError, resolveLanguage } from '../lib/i18n';
import {
  exportJsonPack,
  getMatchupNoteBody,
  insertThreeLineTemplate,
  parseJsonPack,
  resolveMatchupDisplay,
} from '../lib/notesLogic';
import { applyPresetToSettings, OVERLAY_PRESETS, PRESET_ORDER } from '../lib/presets';
import {
  detectColumns,
  mapCsvToSheetEntries,
  normalizeGoogleSheetUrl,
  parseCsv,
  type ColumnMapping,
} from '../lib/sheetParser';
import { api } from '../lib/tauriBridge';
import {
  APP_VERSION,
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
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
} from '../types';

type TabKey = 'matchups' | 'sheets' | 'pack' | 'settings';

export function MainWindow() {
  const [tab, setTab] = useState<TabKey>('matchups');
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [quickStartOpen, setQuickStartOpen] = useState(true);

  // First-run 15s welcome setup state
  const [welcomePreset, setWelcomePreset] = useState<PresetId>('recommended');

  // 3-slot editor & sidebar scope state
  const [editorScope, setEditorScope] = useState<MemoScope>('matchup');
  const [sidebarScope, setSidebarScope] = useState<MemoScope>('matchup');

  // Matchup & champion memo editor state (stored as canonical Riot English names)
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

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState<OverlaySettings>(DEFAULT_APP_DATA.settings);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Demo mode inputs (canonical Riot English names)
  const [demoMy, setDemoMy] = useState('Renekton');
  const [demoEnemy, setDemoEnemy] = useState('Sett');

  const lang = resolveLanguage(data.settings?.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.body.className = 'window-main';
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;

    void (async () => {
      try {
        const [initialData, initialMatch] = await Promise.all([
          api.getAppData(),
          api.getMatchState(),
        ]);
        setData(initialData);
        setSettingsDraft(initialData.settings);
        setMatchState(initialMatch);
        if (initialMatch.myChampion) {
          setMyChamp(toCanonicalChampionName(initialMatch.myChampion));
        }
        if (initialMatch.selectedEnemy) {
          setEnemyChamp(toCanonicalChampionName(initialMatch.selectedEnemy));
        }
      } catch (err) {
        const fallbackLang = resolveLanguage(null);
        toast.error(fmt(getMessages(fallbackLang).toastLoadFailed, { error: String(err) }));
      }
      unlistenData = await api.listenDataUpdated((updated) => {
        setData(updated);
        setSettingsDraft(updated.settings);
      });
      unlistenMatch = await api.listenMatchState((updated) => {
        setMatchState(updated);
        if (updated.status === 'in_game') {
          if (updated.myChampion) setMyChamp(toCanonicalChampionName(updated.myChampion));
          if (updated.selectedEnemy) setEnemyChamp(toCanonicalChampionName(updated.selectedEnemy));
        }
      });
    })();

    return () => {
      unlistenData?.();
      unlistenMatch?.();
    };
  }, []);

  // Safe accessors
  const notesMap = data?.notes && typeof data.notes === 'object' ? data.notes : {};
  const selfNotesMap = data?.selfNotes && typeof data.selfNotes === 'object' ? data.selfNotes : {};
  const enemyNotesMap =
    data?.enemyNotes && typeof data.enemyNotes === 'object' ? data.enemyNotes : {};
  const sheetsList = Array.isArray(data?.sheets) ? data.sheets : [];
  const liveEnemies = Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const canonicalMy = toCanonicalChampionName(myChamp);
  const canonicalEnemy = toCanonicalChampionName(enemyChamp);
  const myNormKey = normalizeChampionName(canonicalMy);
  const enemyNormKey = normalizeChampionName(canonicalEnemy);
  const currentKey = makeMatchupKey(canonicalMy, canonicalEnemy);

  const existingNote = notesMap[currentKey] ?? null;
  const existingQuickNotes = Array.isArray(existingNote?.quickNotes) ? existingNote.quickNotes : [];
  const existingSelfNote = selfNotesMap[myNormKey] ?? null;
  const existingEnemyNote = enemyNotesMap[enemyNormKey] ?? null;

  // Sync matchup free-text body (auto-synthesizing legacy v0.1 3-line fields when body is empty)
  useEffect(() => {
    if (existingNote) {
      setMatchupBody(getMatchupNoteBody(existingNote, lang));
    } else {
      setMatchupBody('');
    }
  }, [currentKey, existingNote?.updatedAt, lang]);

  // Sync self common memo
  useEffect(() => {
    setSelfBody(existingSelfNote?.body ?? '');
  }, [myNormKey, existingSelfNote?.updatedAt]);

  // Sync enemy counter memo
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
    Object.keys(notesMap).length + Object.keys(selfNotesMap).length + Object.keys(enemyNotesMap).length;

  function presetTitle(id: PresetId): string {
    if (id === 'recommended') return m.presetRecommendedTitle;
    if (id === 'minimal') return m.presetMinimalTitle;
    return m.presetStudyTitle;
  }

  function presetDesc(id: PresetId): string {
    if (id === 'recommended') return m.presetRecommendedDesc;
    if (id === 'minimal') return m.presetMinimalDesc;
    return m.presetStudyDesc;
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

  async function handleCompleteWelcome() {
    const applied = applyPresetToSettings(data.settings, welcomePreset);
    const updated = await api.updateSettings({
      ...applied,
      onboardingDismissed: true,
      language: data.settings.language ?? lang,
    });
    setData(updated);
    setSettingsDraft(updated.settings);
    toast.success(fmt(m.toastPresetApplied, { name: presetTitle(welcomePreset) }));
  }

  async function handleReopenWelcome() {
    const updated = await api.updateSettings({
      ...data.settings,
      onboardingDismissed: false,
    });
    setData(updated);
    setSettingsDraft(updated.settings);
  }

  async function handleApplyPreset(presetId: PresetId) {
    setSettingsError(null);
    const applied = applyPresetToSettings(
      { ...settingsDraft, language: data.settings.language ?? lang },
      presetId,
    );
    try {
      const updated = await api.updateSettings(applied);
      setData(updated);
      setSettingsDraft(updated.settings);
      toast.success(fmt(m.toastPresetApplied, { name: presetTitle(presetId) }));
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
    const updated = await api.deleteMatchupNote(existingNote.myChampion, existingNote.enemyChampion);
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
    if (matchState.status === 'in_game') {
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
    toast.success(
      fmt(m.toastDemoStarted, {
        my: formatChampionName(state.myChampion || canonMy, lang, 'compact'),
        enemy: formatChampionName(state.selectedEnemy || canonEnemy, lang, 'compact'),
      }),
    );
  }

  async function handleEndDemo() {
    const ended = await api.endDemoMatch();
    if (ended) {
      setMatchState((prev) => ({ ...prev, status: 'post_game', isDemo: false }));
      toast.info(
        fmt(m.toastDemoEnded, {
          enemy: formatChampionName(ended.enemyChampion, lang, 'compact'),
        }),
      );
    } else {
      await api.showPostgamePopup(canonicalMy, canonicalEnemy, true);
      toast.info(
        fmt(m.toastPopupOpened, {
          my: formatChampionName(canonicalMy, lang, 'compact'),
          enemy: formatChampionName(canonicalEnemy, lang, 'compact'),
        }),
      );
    }
  }

  async function handleToggleLock() {
    const nextLocked = !data.settings.locked;
    const updated = await api.setOverlayLocked(nextLocked);
    setData(updated);
    setSettingsDraft(updated.settings);
    if (nextLocked) {
      toast.success(m.toastOverlayLocked);
    } else {
      toast.info(m.toastOverlayUnlocked);
    }
  }

  async function handlePeekTrigger() {
    await api.triggerOverlayPeek();
    toast.info(m.toastOverlayPeeked);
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
      toast.success(m.toastSettingsSaved);
    } catch (err) {
      setSettingsError(localizeKnownError(err, lang));
    }
  }

  const isDemoActive = matchState.status === 'in_game' && matchState.isDemo;
  const statusMyLabel = formatChampionName(matchState.myChampion || '', lang, 'compact');
  const statusEnemyLabel = formatChampionName(matchState.selectedEnemy || '', lang, 'compact');
  const myCompactLabel = formatChampionName(canonicalMy, lang, 'compact');
  const enemyCompactLabel = formatChampionName(canonicalEnemy, lang, 'compact');

  return (
    <div className="app-shell">
      <Toaster
        position="bottom-right"
        theme="dark"
        offset={16}
        toastOptions={{
          duration: 2600,
          className: 'lanepin-toast',
        }}
      />

      {/* First-Run 15-Second Welcome Setup Modal */}
      {!data.settings.onboardingDismissed && (
        <div className="welcome-backdrop" role="dialog" aria-modal="true" aria-label={m.welcomeTitle}>
          <div className="welcome-modal">
            <div className="welcome-header">
              <div>
                <span className="badge badge-gold">{m.welcomeBadge}</span>
                <h2 className="welcome-title">{m.welcomeTitle}</h2>
              </div>
              <div className="lang-pill" role="group" aria-label={m.langSwitchAria}>
                <button
                  type="button"
                  className={`lang-pill-btn ${lang === 'ja' ? 'active' : ''}`}
                  onClick={() => void handleLanguageChange('ja')}
                  aria-pressed={lang === 'ja'}
                >
                  {m.langJaLabel}
                </button>
                <button
                  type="button"
                  className={`lang-pill-btn ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => void handleLanguageChange('en')}
                  aria-pressed={lang === 'en'}
                >
                  {m.langEnLabel}
                </button>
              </div>
            </div>

            <div className="welcome-step">
              <div className="welcome-step-title">{m.welcomeStep1Title}</div>
              <div className="preset-grid">
                {PRESET_ORDER.map((id) => {
                  const spec = OVERLAY_PRESETS[id];
                  const selected = welcomePreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`preset-card ${selected ? 'active' : ''}`}
                      onClick={() => setWelcomePreset(id)}
                    >
                      <div className="preset-card-head">
                        <span className="preset-title-row">
                          <span className="preset-icon">{spec.icon}</span>
                          <span className="preset-title">{presetTitle(id)}</span>
                        </span>
                        {id === 'recommended' && (
                          <span className="badge badge-gold">{m.presetBadgeRecommended}</span>
                        )}
                      </div>
                      <div className="preset-desc">{presetDesc(id)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="welcome-step welcome-borderless-box">
              <div className="welcome-step-title">{m.welcomeStep2Title}</div>
              <p className="welcome-step-body">{m.welcomeStep2Body}</p>
            </div>

            <div className="welcome-actions">
              <button
                type="button"
                className="btn btn-primary welcome-start-btn"
                onClick={() => void handleCompleteWelcome()}
              >
                {m.welcomeBtnStart}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation & Status Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">LP</div>
          <div className="brand-copy">
            <div className="brand-title">
              LanePin <span className="brand-version">v{APP_VERSION}</span>
            </div>
            <div className="brand-sub">{m.brandSubtitle}</div>
          </div>
        </div>

        <div className="topbar-right">
          <span
            className={`status-pill ${
              matchState.status === 'in_game'
                ? matchState.isDemo
                  ? 'demo'
                  : 'live'
                : ''
            }`}
          >
            <span className="status-dot" />
            {matchState.status === 'in_game'
              ? matchState.isDemo
                ? fmt(m.statusDemo, { my: statusMyLabel, enemy: statusEnemyLabel })
                : fmt(m.statusInGame, { my: statusMyLabel, enemy: statusEnemyLabel })
              : m.statusIdle}
          </span>

          {!quickStartOpen && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setQuickStartOpen(true)}
            >
              {m.quickStartShow}
            </button>
          )}

          {/* One-Click JP / EN Language Switcher Pill */}
          <div className="lang-pill" role="group" aria-label={m.langSwitchAria}>
            <button
              type="button"
              className={`lang-pill-btn ${lang === 'ja' ? 'active' : ''}`}
              onClick={() => void handleLanguageChange('ja')}
              aria-pressed={lang === 'ja'}
            >
              {m.langJaLabel}
            </button>
            <button
              type="button"
              className={`lang-pill-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => void handleLanguageChange('en')}
              aria-pressed={lang === 'en'}
            >
              {m.langEnLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Slim 30-Second Quick Try Bar */}
      {quickStartOpen && (
        <section className="quickstart-bar" aria-label={m.quickStartBadge}>
          <div className="quickstart-steps">
            <span className="badge badge-gold quickstart-badge">{m.quickStartBadge}</span>

            <div className="quickstart-step">
              {isDemoActive ? (
                <span className="quickstart-done">✓ {m.quickStartStep1Done}</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-cyan"
                  onClick={() => void handleStartDemo(myChamp, enemyChamp)}
                >
                  {m.quickStartStep1Title}
                </button>
              )}
            </div>

            <span className="quickstart-arrow" aria-hidden="true">
              →
            </span>

            <div className="quickstart-step">
              <button
                type="button"
                className="btn btn-sm"
                title={data.settings.locked ? m.btnUnlockOverlay : m.btnLockOverlay}
                onClick={() => void handleToggleLock()}
              >
                {data.settings.locked
                  ? fmt(m.quickStartStep2Lock, { shortcut: data.settings.lockShortcut })
                  : `${m.btnLockOverlay} (${data.settings.lockShortcut})`}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handlePeekTrigger()}>
                {fmt(m.quickStartStep2Peek, { shortcut: data.settings.peekShortcut })}
              </button>
            </div>

            <span className="quickstart-arrow" aria-hidden="true">
              →
            </span>

            <div className="quickstart-step">
              <button
                type="button"
                className={`btn btn-sm ${isDemoActive ? 'btn-primary' : ''}`}
                onClick={() => void handleEndDemo()}
              >
                {isDemoActive ? m.btnDemoEnd : m.quickStartStep3Title}
              </button>
            </div>
          </div>

          <button
            type="button"
            className="quickstart-close"
            onClick={() => setQuickStartOpen(false)}
            title={m.quickStartHide}
            aria-label={m.quickStartHide}
          >
            ×
          </button>
        </section>
      )}

      {/* Navigation Tabs */}
      <nav className="tabs">
        <div className="tabs-left">
          <button
            type="button"
            className={`tab-btn ${tab === 'matchups' ? 'active' : ''}`}
            onClick={() => setTab('matchups')}
          >
            {fmt(m.tabMatchups, { count: totalMemoCount })}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'sheets' ? 'active' : ''}`}
            onClick={() => setTab('sheets')}
          >
            {fmt(m.tabSheets, { count: sheetsList.length })}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'pack' ? 'active' : ''}`}
            onClick={() => setTab('pack')}
          >
            {m.tabPack}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'settings' ? 'active' : ''}`}
            onClick={() => setTab('settings')}
          >
            {m.tabSettings}
          </button>
        </div>

        {!quickStartOpen && (
          <div className="tabs-actions">
            {isDemoActive ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleEndDemo()}>
                {m.btnDemoEnd}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-cyan"
                onClick={() => void handleStartDemo(myChamp, enemyChamp)}
              >
                {m.btnDemoStart}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => void handlePeekTrigger()}>
              {fmt(m.btnPeek, { shortcut: data.settings.peekShortcut })}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void handleToggleLock()}>
              {data.settings.locked ? m.btnUnlockOverlay : m.btnLockOverlay}
            </button>
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className={`main-content ${tab === 'matchups' ? 'main-content-split' : ''}`}>
        {tab === 'matchups' && (
          <div className="matchups-container">
            {/* Live Enemy 1-Click Lane Swap Bar */}
            {liveEnemies.length > 0 && (
              <div className="card card-compact">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="row-wrap">
                    <span className="badge badge-gold">
                      {matchState.isDemo ? m.badgeDemoEnemies : m.badgeLiveEnemies}
                    </span>
                    <span className="muted">{m.laneSwapHint}</span>
                    <div className="enemy-pills">
                      {liveEnemies.map((e) => {
                        const canon = toCanonicalChampionName(e.championName);
                        return (
                          <button
                            key={e.championName}
                            type="button"
                            className={`enemy-pill ${canon === canonicalEnemy ? 'selected' : ''}`}
                            onClick={() => void handleSelectLiveEnemy(canon)}
                          >
                            {e.position ? `${e.position} · ` : ''}
                            {formatChampionName(canon, lang, 'compact')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="matchup-layout">
              {/* Left Sidebar: 3-Slot Saved Notes Browser */}
              <aside className="card sidebar-card">
                <div className="card-title">
                  <span>{m.savedNotesTitle}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      if (editorScope === 'matchup') setMatchupBody('');
                      else if (editorScope === 'self') setSelfBody('');
                      else setEnemyBody('');
                    }}
                  >
                    {m.btnClearFields}
                  </button>
                </div>

                {/* 3-Slot Sidebar Filter Pills */}
                <div className="sidebar-scope-pills" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'matchup'}
                    className={`sidebar-scope-pill ${sidebarScope === 'matchup' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('matchup')}
                  >
                    {m.sidebarFilterAll} ({Object.keys(notesMap).length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'self'}
                    className={`sidebar-scope-pill ${sidebarScope === 'self' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('self')}
                  >
                    {m.sidebarFilterSelf} ({Object.keys(selfNotesMap).length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarScope === 'enemy'}
                    className={`sidebar-scope-pill ${sidebarScope === 'enemy' ? 'active' : ''}`}
                    onClick={() => setSidebarScope('enemy')}
                  >
                    {m.sidebarFilterEnemy} ({Object.keys(enemyNotesMap).length})
                  </button>
                </div>

                <input
                  className="input"
                  placeholder={m.searchNotesPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />

                <div className="sidebar-list">
                  {sidebarScope === 'matchup' &&
                    (savedNotesList.length === 0 ? (
                      <div className="empty-sidebar">{m.emptyNotesHint}</div>
                    ) : (
                      savedNotesList.map((n) => {
                        const key = makeMatchupKey(n.myChampion ?? '', n.enemyChampion ?? '');
                        const firstQuickText = Array.isArray(n.quickNotes)
                          ? n.quickNotes[0]?.text
                          : '';
                        const previewText =
                          firstQuickText || getMatchupNoteBody(n, lang).replace(/\n+/g, ' · ');
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-list-item ${
                              editorScope === 'matchup' && key === currentKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setMyChamp(toCanonicalChampionName(n.myChampion ?? ''));
                              setEnemyChamp(toCanonicalChampionName(n.enemyChampion ?? ''));
                              setEditorScope('matchup');
                            }}
                          >
                            <div className="note-list-title">
                              {formatChampionName(n.myChampion ?? '', lang, 'compact')}{' '}
                              <span className="vs-accent">vs</span>{' '}
                              {formatChampionName(n.enemyChampion ?? '', lang, 'compact')}
                            </div>
                            <div className="note-list-sub">{previewText || m.emptyNoteSub}</div>
                          </button>
                        );
                      })
                    ))}

                  {sidebarScope === 'self' &&
                    (savedSelfList.length === 0 ? (
                      <div className="empty-sidebar">{m.emptySelfNotesHint}</div>
                    ) : (
                      savedSelfList.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-list-item ${
                              editorScope === 'self' && key === myNormKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setMyChamp(toCanonicalChampionName(memo.champion));
                              setEditorScope('self');
                            }}
                          >
                            <div className="note-list-title">
                              <span className="badge badge-cyan" style={{ marginRight: 6 }}>
                                {m.sidebarFilterSelf}
                              </span>
                              {formatChampionName(memo.champion, lang, 'compact')}
                            </div>
                            <div className="note-list-sub">
                              {memo.body.replace(/\n+/g, ' · ') || m.emptyNoteSub}
                            </div>
                          </button>
                        );
                      })
                    ))}

                  {sidebarScope === 'enemy' &&
                    (savedEnemyList.length === 0 ? (
                      <div className="empty-sidebar">{m.emptyEnemyNotesHint}</div>
                    ) : (
                      savedEnemyList.map((memo) => {
                        const key = normalizeChampionName(memo.champion);
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`note-list-item ${
                              editorScope === 'enemy' && key === enemyNormKey ? 'active' : ''
                            }`}
                            onClick={() => {
                              setEnemyChamp(toCanonicalChampionName(memo.champion));
                              setEditorScope('enemy');
                            }}
                          >
                            <div className="note-list-title">
                              <span className="badge badge-danger" style={{ marginRight: 6 }}>
                                vs
                              </span>
                              {formatChampionName(memo.champion, lang, 'compact')}
                            </div>
                            <div className="note-list-sub">
                              {memo.body.replace(/\n+/g, ' · ') || m.emptyNoteSub}
                            </div>
                          </button>
                        );
                      })
                    ))}
                </div>
              </aside>

              {/* Right Editor: 3-Slot Free-Text Memo + Quick Notes + Public Sheet Refs */}
              <section className="editor-column">
                {/* Matchup Selector with cmdk ChampionPicker */}
                <div className="card selector-card">
                  <div className="matchup-picker-row">
                    <div className="field" style={{ marginBottom: 0 }}>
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

                    <div className="field" style={{ marginBottom: 0 }}>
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

                {/* TIER 1: 3-Slot Free-Text Personal Memo Card */}
                <div className="card">
                  <div className="scope-tabs-bar" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'matchup'}
                      className={`scope-tab-btn ${editorScope === 'matchup' ? 'active' : ''}`}
                      onClick={() => setEditorScope('matchup')}
                    >
                      {fmt(m.scopeMatchupFull, { my: myCompactLabel, enemy: enemyCompactLabel })}
                      {resolved.hasPersonalContent && <span className="scope-dot" />}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'self'}
                      className={`scope-tab-btn ${editorScope === 'self' ? 'active' : ''}`}
                      onClick={() => setEditorScope('self')}
                    >
                      {fmt(m.scopeSelfFull, { champ: myCompactLabel })}
                      {resolved.hasSelfContent && <span className="scope-dot" />}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorScope === 'enemy'}
                      className={`scope-tab-btn ${editorScope === 'enemy' ? 'active' : ''}`}
                      onClick={() => setEditorScope('enemy')}
                    >
                      {fmt(m.scopeEnemyFull, { champ: enemyCompactLabel })}
                      {resolved.hasEnemyContent && <span className="scope-dot" />}
                    </button>
                  </div>

                  {/* SLOT 1: Matchup Free-Text Memo */}
                  {editorScope === 'matchup' && (
                    <form onSubmit={handleSaveNote}>
                      <div className="card-title">
                        <span className="title-with-dot">
                          <span className="dot-gold" />
                          {m.tier1Title}
                        </span>
                        <div className="row-wrap">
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

                  {/* SLOT 2: Self Champion Common Memo */}
                  {editorScope === 'self' && (
                    <form onSubmit={handleSaveSelfNote}>
                      <div className="card-title">
                        <span className="title-with-dot">
                          <span className="dot-cyan" />
                          {fmt(m.selfMemoTitle, { champ: myCompactLabel })}
                        </span>
                        <div className="row-wrap">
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
                      <p className="muted" style={{ marginTop: 0, marginBottom: 8, lineHeight: 1.5 }}>
                        {fmt(m.selfMemoDesc, { champ: myCompactLabel })}
                      </p>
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

                  {/* SLOT 3: Enemy Champion Common Counter Memo */}
                  {editorScope === 'enemy' && (
                    <form onSubmit={handleSaveEnemyNote}>
                      <div className="card-title">
                        <span className="title-with-dot">
                          <span className="dot-danger" />
                          {fmt(m.enemyMemoTitle, { champ: enemyCompactLabel })}
                        </span>
                        <div className="row-wrap">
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
                      <p className="muted" style={{ marginTop: 0, marginBottom: 8, lineHeight: 1.5 }}>
                        {fmt(m.enemyMemoDesc, { champ: enemyCompactLabel })}
                      </p>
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

                {/* Post-Game Quick Notes (Newest First) */}
                <div className="card">
                  <div className="card-title">
                    <span>{m.quickNotesTitle}</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        void api.showPostgamePopup(canonicalMy, canonicalEnemy, true);
                        toast.info(
                          fmt(m.toastPopupOpened, {
                            my: myCompactLabel,
                            enemy: enemyCompactLabel,
                          }),
                        );
                      }}
                    >
                      {m.btnTestPopup}
                    </button>
                  </div>
                  <form className="row" onSubmit={handleAddQuickNote} style={{ marginBottom: 8 }}>
                    <input
                      className="input"
                      value={newQuickLine}
                      onChange={(e) => setNewQuickLine(e.target.value)}
                      placeholder={m.quickNotePlaceholder}
                    />
                    <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>
                      {m.btnAddQuickNote}
                    </button>
                  </form>
                  {existingNote && existingQuickNotes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {existingQuickNotes.map((q, idx) => (
                        <div key={`${q?.createdAt ?? ''}-${idx}`} className="quick-note-row">
                          <span>
                            {idx === 0 && (
                              <span className="badge badge-gold" style={{ marginRight: 6 }}>
                                {m.badgeNewest}
                              </span>
                            )}
                            {q?.text ?? ''}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleRemoveQuickNote(idx)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="muted">{m.emptyQuickNotesHint}</div>
                  )}
                </div>

                {/* TIER 2: Public Sheet References (Read-Only Attribution) */}
                <div className="card">
                  <div className="card-title">
                    <span>{m.tier2Title}</span>
                    <span className="badge">{m.badgeReadOnly}</span>
                  </div>
                  {resolved.sheetReferences.length === 0 ? (
                    <div className="muted">
                      {fmt(m.emptySheetRefHint, {
                        my: myCompactLabel,
                        enemy: enemyCompactLabel,
                      })}
                    </div>
                  ) : (
                    resolved.sheetReferences.map((ref) => (
                      <div
                        key={`${ref.sheetId}-${ref.entry.enemyChampion}`}
                        className="sheet-ref-card"
                      >
                        <div className="sheet-ref-meta">
                          <span className="badge badge-cyan">{ref.sheetName}</span>
                          <span>{fmt(m.sheetMetaBy, { author: ref.author })}</span>
                          {ref.patch && (
                            <span className="badge">{fmt(m.sheetMetaPatch, { patch: ref.patch })}</span>
                          )}
                          {ref.entry.difficulty && (
                            <span className="badge badge-gold">{ref.entry.difficulty}</span>
                          )}
                          {ref.sourceUrl && (
                            <span className="muted" style={{ wordBreak: 'break-all' }}>
                              {fmt(m.sheetMetaSource, { url: ref.sourceUrl })}
                            </span>
                          )}
                        </div>
                        <div className="sheet-ref-text">{ref.entry.notes}</div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ==================== PUBLIC SHEETS TAB ==================== */}
        {tab === 'sheets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card">
              <div className="card-title">
                <span>{m.sheetImportTitle}</span>
                <span className="badge badge-cyan">{m.badgeStrictHttps}</span>
              </div>
              <p className="muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                {m.sheetImportDesc}
              </p>

              <div className="row" style={{ marginBottom: 10 }}>
                <input
                  className="input"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder={m.sheetUrlPlaceholder}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flexShrink: 0 }}
                  disabled={fetchingCsv || !sheetUrl.trim()}
                  onClick={() => void handleFetchSheetUrl()}
                >
                  {fetchingCsv ? m.btnFetching : m.btnFetchCsv}
                </button>
              </div>

              <div className="field">
                <label>{m.labelPasteCsv}</label>
                <textarea
                  className="textarea"
                  value={rawCsv}
                  onChange={(e) => setRawCsv(e.target.value)}
                  placeholder={m.placeholderPasteCsv}
                />
              </div>
              <div className="row">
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
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <div className="card-title">
                    <span>{fmt(m.mappingTitle, { count: parsedRows.length - 1 })}</span>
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

                  <button type="button" className="btn btn-primary" onClick={() => void handleSaveSheet()}>
                    {m.btnSaveSheet}
                  </button>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-title">
                <span>{fmt(m.importedSheetsTitle, { count: sheetsList.length })}</span>
              </div>
              {sheetsList.length === 0 ? (
                <div className="muted">{m.emptyImportedSheets}</div>
              ) : (
                sheetsList.map((s) => (
                  <div key={s.id} className="sheet-ref-card">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div className="sheet-ref-meta" style={{ marginBottom: 0 }}>
                        <strong>{s.name}</strong>
                        <span className="badge">{fmt(m.sheetMetaBy, { author: s.author })}</span>
                        <span className="badge badge-gold">
                          {fmt(m.sheetMetaPatch, { patch: s.patch })}
                        </span>
                        {s.myChampion && (
                          <span className="badge badge-cyan">
                            {formatChampionName(s.myChampion, lang, 'compact')}
                          </span>
                        )}
                        <span className="muted">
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
                      <div className="muted" style={{ marginTop: 4, wordBreak: 'break-all' }}>
                        {fmt(m.sheetMetaSource, { url: s.sourceUrl })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== JSON PACK TAB ==================== */}
        {tab === 'pack' && (
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span>{m.packExportTitle}</span>
                <span className="badge badge-gold">
                  {fmt(m.packAllNotesCount, {
                    matchup: Object.keys(notesMap).length,
                    self: Object.keys(selfNotesMap).length,
                    enemy: Object.keys(enemyNotesMap).length,
                  })}
                </span>
              </div>
              <p className="muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                {m.packExportDesc}
              </p>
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
              <div className="row">
                <button type="button" className="btn btn-primary" onClick={handleDownloadPack}>
                  {m.btnDownloadJson}
                </button>
                <button type="button" className="btn" onClick={() => void handleCopyPack()}>
                  {m.btnCopyJson}
                </button>
              </div>
            </div>

            <div className="card">
              <div className="card-title">
                <span>{m.packImportTitle}</span>
              </div>
              <p className="muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                {m.packImportDesc}
              </p>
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
                  className="textarea"
                  value={importPackText}
                  onChange={(e) => setImportPackText(e.target.value)}
                  placeholder='{"format":"lanepin-pack","version":2,"notes":[...]}'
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
            </div>
          </div>
        )}

        {/* ==================== OVERLAY & SETTINGS TAB ==================== */}
        {tab === 'settings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* 1-Click 3 Curated Preset Cards */}
            <div className="card">
              <div className="card-title">
                <span>{m.presetsSectionTitle}</span>
              </div>
              <div className="preset-grid">
                {PRESET_ORDER.map((id) => {
                  const spec = OVERLAY_PRESETS[id];
                  const isActive = data.settings.preset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`preset-card ${isActive ? 'active' : ''}`}
                      onClick={() => void handleApplyPreset(id)}
                    >
                      <div className="preset-card-head">
                        <span className="preset-title-row">
                          <span className="preset-icon">{spec.icon}</span>
                          <span className="preset-title">{presetTitle(id)}</span>
                        </span>
                        {isActive ? (
                          <span className="badge badge-gold">{m.presetBadgeSelected}</span>
                        ) : id === 'recommended' ? (
                          <span className="badge">{m.presetBadgeRecommended}</span>
                        ) : null}
                      </div>
                      <div className="preset-desc">{presetDesc(id)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid-2">
              {/* Left: Detailed Custom Settings */}
              <div className="card">
                <div className="card-title">
                  <span>{m.settingsModeTitle}</span>
                </div>

                <div className="field">
                  <label>{m.labelOverlayMode}</label>
                  <div className="row-wrap">
                    <button
                      type="button"
                      className={`btn ${settingsDraft.mode === 'pin' ? 'btn-primary' : ''}`}
                      onClick={() =>
                        setSettingsDraft({ ...settingsDraft, mode: 'pin', preset: 'custom' })
                      }
                    >
                      {m.btnModePin}
                    </button>
                    <button
                      type="button"
                      className={`btn ${settingsDraft.mode === 'peek' ? 'btn-primary' : ''}`}
                      onClick={() =>
                        setSettingsDraft({ ...settingsDraft, mode: 'peek', preset: 'custom' })
                      }
                    >
                      {m.btnModePeek}
                    </button>
                  </div>
                  <span className="muted" style={{ marginTop: 4, lineHeight: 1.45 }}>
                    {settingsDraft.mode === 'pin' ? m.modePinDesc : m.modePeekDesc}
                  </span>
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
                    <option value="tabs">
                      {fmt(m.layoutTabs, {
                        shortcut: settingsDraft.cycleScopeShortcut || 'Alt+N',
                      })}
                    </option>
                  </select>
                </div>

                <div className="grid-2">
                  <div className="field">
                    <label>
                      {fmt(m.labelFontSize, { size: settingsDraft.fontSize ?? 12 })}
                    </label>
                    <input
                      type="range"
                      className="range-input"
                      min={11}
                      max={16}
                      step={1}
                      value={settingsDraft.fontSize ?? 12}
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
                    <label>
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

                <div className="grid-3">
                  <div className="field">
                    <label>{m.labelPeekHotkey}</label>
                    <input
                      className="input"
                      value={settingsDraft.peekShortcut}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, peekShortcut: e.target.value })
                      }
                      placeholder="Alt+M"
                    />
                  </div>
                  <div className="field">
                    <label>{m.labelLockHotkey}</label>
                    <input
                      className="input"
                      value={settingsDraft.lockShortcut}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, lockShortcut: e.target.value })
                      }
                      placeholder="Alt+L"
                    />
                  </div>
                  <div className="field">
                    <label>{m.labelCycleScopeHotkey}</label>
                    <input
                      className="input"
                      value={settingsDraft.cycleScopeShortcut ?? 'Alt+N'}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          cycleScopeShortcut: e.target.value,
                        })
                      }
                      placeholder="Alt+N"
                    />
                  </div>
                </div>

                {settingsError && <div className="error-text">{settingsError}</div>}

                <div className="row-wrap" style={{ marginTop: 8 }}>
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
                  <button type="button" className="btn" onClick={() => void handleToggleLock()}>
                    {data.settings.locked ? m.btnUnlockToMove : m.btnLockAndSave}
                  </button>
                </div>
                <div className="muted" style={{ marginTop: 10 }}>
                  {fmt(m.savedBoundsLabel, {
                    x: data.settings.x,
                    y: data.settings.y,
                    width: data.settings.width,
                    height: data.settings.height,
                  })}
                </div>
              </div>

              {/* Right Column: Demo Studio + Compliance + About & Official Riot Legal Disclaimer */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Demo Mode Studio */}
                <div className="card">
                  <div className="card-title">
                    <span>{m.demoCardTitle}</span>
                    <span className="badge badge-cyan">{m.badgeOneClickTest}</span>
                  </div>
                  <p className="muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                    {m.demoCardDesc}
                  </p>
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
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-cyan"
                      onClick={() => void handleStartDemo(demoMy, demoEnemy)}
                    >
                      {m.btnStartDemoFull}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleEndDemo()}
                    >
                      {m.btnEndDemoFull}
                    </button>
                  </div>
                </div>

                {/* Riot Compliance & Borderless Card */}
                <div className="card">
                  <div className="card-title">
                    <span>{m.complianceTitle}</span>
                  </div>
                  <ul className="compliance-list">
                    <li>
                      <strong>{m.complianceBorderlessTitle}</strong> {m.complianceBorderlessBody}
                    </li>
                    <li>
                      <strong>{m.complianceZeroHookTitle}</strong> {m.complianceZeroHookBody}
                    </li>
                    <li>
                      <strong>{m.complianceApiTitle}</strong> {m.complianceApiBody}
                    </li>
                    <li>
                      <strong>{m.complianceFairPlayTitle}</strong> {m.complianceFairPlayBody}
                    </li>
                  </ul>
                </div>

                {/* About & Official Riot Games Legal Jibber Jabber Card (Store & Riot Review Required) */}
                <div className="card about-card">
                  <div className="card-title">
                    <span>{m.aboutCardTitle}</span>
                    <span className="badge badge-gold">v{APP_VERSION}</span>
                  </div>
                  <div className="about-meta-row">
                    <span>
                      <strong>LanePin</strong> · {m.aboutVersionLabel} v{APP_VERSION}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleReopenWelcome()}
                    >
                      {m.btnReopenWelcome}
                    </button>
                  </div>
                  <div className="muted" style={{ marginBottom: 10 }}>
                    {m.aboutLocalOnlyNote}
                  </div>
                  <div className="legal-box">
                    <div className="legal-box-title">{m.aboutRiotDisclaimerHeading}</div>
                    <p className="legal-box-text">{RIOT_LEGAL_JIBBER_JABBER}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
