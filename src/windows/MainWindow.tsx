import { useEffect, useMemo, useState } from 'react';
import { COMMON_CHAMPIONS, makeMatchupKey } from '../lib/champions';
import { exportJsonPack, parseJsonPack, resolveMatchupDisplay } from '../lib/notesLogic';
import {
  detectColumns,
  mapCsvToSheetEntries,
  normalizeGoogleSheetUrl,
  parseCsv,
  type ColumnMapping,
} from '../lib/sheetParser';
import { api } from '../lib/tauriBridge';
import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  type AppData,
  type ImportedSheet,
  type MatchState,
  type MatchupNote,
  type OverlaySettings,
} from '../types';

type TabKey = 'matchups' | 'sheets' | 'pack' | 'settings';

export function MainWindow() {
  const [tab, setTab] = useState<TabKey>('matchups');
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [toast, setToast] = useState<string | null>(null);

  // Matchup editor state
  const [myChamp, setMyChamp] = useState('Renekton');
  const [enemyChamp, setEnemyChamp] = useState('Sett');
  const [lv1_3, setLv1_3] = useState('');
  const [keyThreat, setKeyThreat] = useState('');
  const [winCon, setWinCon] = useState('');
  const [newQuickLine, setNewQuickLine] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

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
  const [packName, setPackName] = useState('My LanePin Pack');
  const [packAuthor, setPackAuthor] = useState('');
  const [packPatch, setPackPatch] = useState('');
  const [importPackText, setImportPackText] = useState('');
  const [packError, setPackError] = useState<string | null>(null);

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState<OverlaySettings>(DEFAULT_APP_DATA.settings);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Demo mode inputs
  const [demoMy, setDemoMy] = useState('Renekton');
  const [demoEnemy, setDemoEnemy] = useState('Sett');

  function showToast(msg: string) {
    setToast(msg);
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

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
        if (initialMatch.myChampion) setMyChamp(initialMatch.myChampion);
        if (initialMatch.selectedEnemy) setEnemyChamp(initialMatch.selectedEnemy);
      } catch (err) {
        showToast(`Failed to load data: ${String(err)}`);
      }
      unlistenData = await api.listenDataUpdated((updated) => {
        setData(updated);
        setSettingsDraft(updated.settings);
      });
      unlistenMatch = await api.listenMatchState((updated) => {
        setMatchState(updated);
        if (updated.status === 'in_game') {
          if (updated.myChampion) setMyChamp(updated.myChampion);
          if (updated.selectedEnemy) setEnemyChamp(updated.selectedEnemy);
        }
      });
    })();

    return () => {
      unlistenData?.();
      unlistenMatch?.();
    };
  }, []);

  // Sync editor fields whenever selected matchup or stored notes change
  const currentKey = makeMatchupKey(myChamp, enemyChamp);
  const existingNote = data.notes[currentKey] ?? null;

  useEffect(() => {
    if (existingNote) {
      setLv1_3(existingNote.lv1_3);
      setKeyThreat(existingNote.keyThreat);
      setWinCon(existingNote.winCon);
    } else {
      setLv1_3('');
      setKeyThreat('');
      setWinCon('');
    }
  }, [currentKey, existingNote?.updatedAt]);

  const resolved = useMemo(
    () => resolveMatchupDisplay(data, myChamp, enemyChamp),
    [data, myChamp, enemyChamp],
  );

  const savedNotesList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(data.notes)
      .filter((n) => {
        if (!q) return true;
        return (
          n.myChampion.toLowerCase().includes(q) ||
          n.enemyChampion.toLowerCase().includes(q) ||
          n.lv1_3.toLowerCase().includes(q) ||
          n.keyThreat.toLowerCase().includes(q) ||
          n.winCon.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  }, [data.notes, searchQuery]);

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!myChamp.trim() || !enemyChamp.trim()) {
      showToast('Enter both My Champion and Enemy Champion.');
      return;
    }
    const note: MatchupNote = {
      myChampion: myChamp.trim(),
      enemyChampion: enemyChamp.trim(),
      lv1_3: lv1_3.trim(),
      keyThreat: keyThreat.trim(),
      winCon: winCon.trim(),
      quickNotes: existingNote?.quickNotes ?? [],
      updatedAt: '',
    };
    const updated = await api.saveMatchupNote(note);
    setData(updated);
    showToast(`Saved ${note.myChampion} vs ${note.enemyChampion}`);
  }

  async function handleDeleteNote() {
    if (!existingNote) return;
    const updated = await api.deleteMatchupNote(existingNote.myChampion, existingNote.enemyChampion);
    setData(updated);
    showToast(`Deleted ${existingNote.myChampion} vs ${existingNote.enemyChampion}`);
  }

  async function handleAddQuickNote(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newQuickLine.trim();
    if (!trimmed) return;
    const updated = await api.appendQuickNote(myChamp, enemyChamp, trimmed);
    setData(updated);
    setNewQuickLine('');
    showToast('Added quick note to top');
  }

  async function handleRemoveQuickNote(index: number) {
    if (!existingNote) return;
    const nextQuick = existingNote.quickNotes.filter((_, i) => i !== index);
    const updated = await api.saveMatchupNote({
      ...existingNote,
      quickNotes: nextQuick,
    });
    setData(updated);
  }

  async function handleSelectLiveEnemy(enemyName: string) {
    setEnemyChamp(enemyName);
    if (matchState.status === 'in_game') {
      const updated = await api.selectEnemy(enemyName);
      setMatchState(updated);
      showToast(`Switched lane opponent to ${enemyName}`);
    }
  }

  async function handleStartDemo(my = demoMy, enemy = demoEnemy) {
    const state = await api.startDemoMatch(my, enemy);
    setMatchState(state);
    if (state.myChampion) setMyChamp(state.myChampion);
    if (state.selectedEnemy) setEnemyChamp(state.selectedEnemy);
    showToast(`Demo Match started: ${state.myChampion} vs ${state.selectedEnemy}`);
  }

  async function handleEndDemo() {
    const ended = await api.endDemoMatch();
    if (ended) {
      setMatchState((prev) => ({ ...prev, status: 'post_game', isDemo: false }));
      showToast(`Demo ended — Quick Note popup opened for vs ${ended.enemyChampion}`);
    } else {
      await api.showPostgamePopup(myChamp, enemyChamp, true);
      showToast(`Opened Quick Note popup for ${myChamp} vs ${enemyChamp}`);
    }
  }

  async function handleToggleLock() {
    const nextLocked = !data.settings.locked;
    const updated = await api.setOverlayLocked(nextLocked);
    setData(updated);
    setSettingsDraft(updated.settings);
    showToast(nextLocked ? 'Overlay locked (click-through ON)' : 'Overlay unlocked — drag to position');
  }

  async function handleDismissOnboarding() {
    const updated = await api.updateSettings({
      ...data.settings,
      onboardingDismissed: true,
    });
    setData(updated);
    setSettingsDraft(updated.settings);
  }

  // ==================== PUBLIC SHEET IMPORT ====================
  function loadCsvIntoPreview(text: string) {
    const rows = parseCsv(text);
    if (rows.length < 2) {
      setCsvError('CSV must contain a header row and at least one matchup row.');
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
      setCsvError(err instanceof Error ? err.message : String(err));
      return;
    }
    setFetchingCsv(true);
    try {
      const res = await api.fetchCsvUrl(normalized);
      setRawCsv(res.csvText);
      loadCsvIntoPreview(res.csvText);
      showToast('Fetched public CSV successfully');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : String(err));
    } finally {
      setFetchingCsv(false);
    }
  }

  async function handleSaveSheet() {
    if (parsedRows.length < 2) {
      setCsvError('Fetch or parse CSV data before saving.');
      return;
    }
    const entries = mapCsvToSheetEntries(parsedRows, mapping, sheetDefaultChamp);
    if (entries.length === 0) {
      setCsvError('No valid matchup rows found with the selected column mapping.');
      return;
    }
    const sheet: ImportedSheet = {
      id: `sheet-${Date.now()}`,
      name: sheetName.trim() || 'Public Matchup Sheet',
      author: sheetAuthor.trim() || 'Community Author',
      patch: sheetPatch.trim() || 'Unknown',
      sourceUrl: sheetUrl.trim(),
      myChampion: sheetDefaultChamp.trim() || null,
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
    showToast(`Imported ${entries.length} matchups from "${sheet.name}"`);
  }

  async function handleDeleteSheet(sheetId: string) {
    const updated = await api.deleteImportedSheet(sheetId);
    setData(updated);
    showToast('Removed imported sheet');
  }

  // ==================== JSON PACK ====================
  function buildExportJson(): string {
    return exportJsonPack(Object.values(data.notes), {
      name: packName,
      author: packAuthor,
      patch: packPatch,
    });
  }

  function handleDownloadPack() {
    const notes = Object.values(data.notes);
    if (notes.length === 0) {
      showToast('Save at least one matchup note before exporting.');
      return;
    }
    const json = buildExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(packName || 'lanepin-pack').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${notes.length} notes as JSON pack`);
  }

  async function handleCopyPack() {
    const notes = Object.values(data.notes);
    if (notes.length === 0) {
      showToast('Save at least one matchup note before copying.');
      return;
    }
    await navigator.clipboard.writeText(buildExportJson());
    showToast(`Copied ${notes.length} notes JSON to clipboard`);
  }

  async function handleImportPack() {
    setPackError(null);
    try {
      const parsed = parseJsonPack(importPackText);
      const updated = await api.importJsonPack(parsed.notes);
      setData(updated);
      setImportPackText('');
      showToast(`Imported ${parsed.notes.length} notes from "${parsed.meta.name}"`);
    } catch (err) {
      setPackError(err instanceof Error ? err.message : String(err));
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
      const updated = await api.updateSettings(nextSettings);
      setData(updated);
      setSettingsDraft(updated.settings);
      showToast('Overlay settings saved');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="app-shell">
      <datalist id="lol-champions">
        {COMMON_CHAMPIONS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Top Navigation & Status Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">LP</div>
          <div>
            <div className="brand-title">LanePin</div>
            <div className="brand-sub">No Overwolf · 0 FPS drop · Local-first · No login</div>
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
                ? `Demo: ${matchState.myChampion} vs ${matchState.selectedEnemy}`
                : `In Game: ${matchState.myChampion} vs ${matchState.selectedEnemy}`
              : 'Idle · Listening 127.0.0.1:2999'}
          </span>

          {matchState.status === 'in_game' && matchState.isDemo ? (
            <button className="btn btn-primary" onClick={handleEndDemo}>
              End Demo (1-Line Popup)
            </button>
          ) : (
            <button className="btn btn-cyan" onClick={() => handleStartDemo('Renekton', 'Sett')}>
              Demo Match
            </button>
          )}

          <button className="btn" onClick={() => void api.triggerOverlayPeek()}>
            Peek ({data.settings.peekShortcut})
          </button>

          <button className="btn" onClick={handleToggleLock}>
            {data.settings.locked ? 'Unlock Overlay' : 'Lock Overlay'}
          </button>
        </div>
      </header>

      {/* First-Run Borderless & Riot Compliance Onboarding Banner */}
      {!data.settings.onboardingDismissed && (
        <div className="banner">
          <div>
            <strong>Display Tip:</strong> Set League of Legends Video Mode to{' '}
            <strong>Borderless</strong> (or place overlay on a 2nd monitor) — Windows hides
            independent transparent windows over exclusive Fullscreen. LanePin only reads Riot&apos;s
            official local Live Client Data API (no hooks, no timers).
          </div>
          <button className="btn btn-sm" onClick={handleDismissOnboarding}>
            Got it
          </button>
        </div>
      )}

      {/* Tabs */}
      <nav className="tabs">
        <button
          className={`tab-btn ${tab === 'matchups' ? 'active' : ''}`}
          onClick={() => setTab('matchups')}
        >
          Matchups ({Object.keys(data.notes).length})
        </button>
        <button
          className={`tab-btn ${tab === 'sheets' ? 'active' : ''}`}
          onClick={() => setTab('sheets')}
        >
          Public Sheets ({data.sheets.length})
        </button>
        <button
          className={`tab-btn ${tab === 'pack' ? 'active' : ''}`}
          onClick={() => setTab('pack')}
        >
          JSON Pack
        </button>
        <button
          className={`tab-btn ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          Overlay &amp; Settings
        </button>
      </nav>

      {/* Content */}
      <main className="main-content">
        {tab === 'matchups' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Live Enemy 1-Click Lane Swap Bar */}
            {matchState.enemies.length > 0 && (
              <div className="card" style={{ padding: '10px 14px' }}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="row-wrap">
                    <span className="badge badge-gold">
                      {matchState.isDemo ? 'Demo Enemies' : 'Live Enemies'}
                    </span>
                    <span className="muted">Lane swap? 1-click switch opponent:</span>
                    <div className="enemy-pills">
                      {matchState.enemies.map((e) => (
                        <button
                          key={e.championName}
                          className={`enemy-pill ${
                            e.championName === enemyChamp ? 'selected' : ''
                          }`}
                          onClick={() => void handleSelectLiveEnemy(e.championName)}
                        >
                          {e.position ? `${e.position} · ` : ''}
                          {e.championName}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="matchup-layout">
              {/* Left Sidebar: Saved Notes */}
              <aside className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div className="card-title">
                  <span>Saved Notes</span>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      setLv1_3('');
                      setKeyThreat('');
                      setWinCon('');
                    }}
                  >
                    Clear
                  </button>
                </div>
                <input
                  className="input"
                  placeholder="Search champ or note..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="sidebar-list">
                  {savedNotesList.length === 0 ? (
                    <div className="muted" style={{ padding: '8px 2px' }}>
                      No matchup notes yet. Pick champions on the right to create your first 3-line
                      note.
                    </div>
                  ) : (
                    savedNotesList.map((n) => {
                      const key = makeMatchupKey(n.myChampion, n.enemyChampion);
                      return (
                        <button
                          key={key}
                          className={`note-list-item ${key === currentKey ? 'active' : ''}`}
                          onClick={() => {
                            setMyChamp(n.myChampion);
                            setEnemyChamp(n.enemyChampion);
                          }}
                        >
                          <div className="note-list-title">
                            {n.myChampion} vs {n.enemyChampion}
                          </div>
                          <div className="note-list-sub">
                            {n.quickNotes[0]?.text || n.lv1_3 || n.keyThreat || n.winCon || 'Empty'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Editor: 2-Tier Matchup View */}
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
                {/* Matchup Selector */}
                <div className="card">
                  <div className="grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>My Champion</label>
                      <input
                        className="input"
                        list="lol-champions"
                        value={myChamp}
                        onChange={(e) => setMyChamp(e.target.value)}
                        placeholder="e.g. Renekton"
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Enemy Champion</label>
                      <input
                        className="input"
                        list="lol-champions"
                        value={enemyChamp}
                        onChange={(e) => setEnemyChamp(e.target.value)}
                        placeholder="e.g. Sett"
                      />
                    </div>
                  </div>
                </div>

                {/* TIER 1: Personal 3-Line Notes + Quick Notes (Always Top Priority) */}
                <form className="card" onSubmit={handleSaveNote}>
                  <div className="card-title">
                    <span>Tier 1 · My 3-Line Note (Always Top Priority)</span>
                    <div className="row">
                      {existingNote && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={handleDeleteNote}
                        >
                          Delete
                        </button>
                      )}
                      <button type="submit" className="btn btn-sm btn-primary">
                        Save Note
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label>Lv 1–3 Plan (1 line)</label>
                    <input
                      className="input"
                      value={lv1_3}
                      onChange={(e) => setLv1_3(e.target.value)}
                      placeholder="e.g. Concede Lv1 push, short trade at Lv3 with 50 fury"
                    />
                  </div>
                  <div className="field">
                    <label>Key Threat / Lose Condition (1 line)</label>
                    <input
                      className="input"
                      value={keyThreat}
                      onChange={(e) => setKeyThreat(e.target.value)}
                      placeholder="e.g. E stun into full-grit W true damage"
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Win Condition / Gameplan (1 line)</label>
                    <input
                      className="input"
                      value={winCon}
                      onChange={(e) => setWinCon(e.target.value)}
                      placeholder="e.g. Hold empowered W to break Sett shield, E2 out"
                    />
                  </div>
                </form>

                {/* Post-Game Quick Notes (Newest First) */}
                <div className="card">
                  <div className="card-title">
                    <span>Post-Game Quick Notes (Newest shown first on overlay)</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void api.showPostgamePopup(myChamp, enemyChamp, true)}
                    >
                      Test 3s Popup
                    </button>
                  </div>
                  <form className="row" onSubmit={handleAddQuickNote} style={{ marginBottom: 8 }}>
                    <input
                      className="input"
                      value={newQuickLine}
                      onChange={(e) => setNewQuickLine(e.target.value)}
                      placeholder="Add a 1-line lesson learned..."
                    />
                    <button type="submit" className="btn btn-primary">
                      Add
                    </button>
                  </form>
                  {existingNote && existingNote.quickNotes.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {existingNote.quickNotes.map((q, idx) => (
                        <div key={`${q.createdAt}-${idx}`} className="quick-note-row">
                          <span>
                            {idx === 0 && (
                              <span className="badge badge-gold" style={{ marginRight: 6 }}>
                                TOP
                              </span>
                            )}
                            {q.text}
                          </span>
                          <button
                            className="btn btn-sm"
                            onClick={() => void handleRemoveQuickNote(idx)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="muted">
                      No post-game quick notes yet. After a match ends, a tiny 1-line popup lets you
                      jot one reminder in 3 seconds.
                    </div>
                  )}
                </div>

                {/* TIER 2: Public Sheet References (Read-Only Attribution) */}
                <div className="card">
                  <div className="card-title">
                    <span>Tier 2 · Imported Public Sheet Reference</span>
                    <span className="badge">Read-Only Reference</span>
                  </div>
                  {resolved.sheetReferences.length === 0 ? (
                    <div className="muted">
                      No matching rows in your imported public sheets for {myChamp} vs {enemyChamp}.
                      Import a Google Sheet URL in the <strong>Public Sheets</strong> tab.
                    </div>
                  ) : (
                    resolved.sheetReferences.map((ref) => (
                      <div
                        key={`${ref.sheetId}-${ref.entry.enemyChampion}`}
                        className="sheet-ref-card"
                      >
                        <div className="sheet-ref-meta">
                          <span className="badge badge-cyan">{ref.sheetName}</span>
                          <span>By {ref.author}</span>
                          {ref.patch && <span className="badge">Patch {ref.patch}</span>}
                          {ref.entry.difficulty && (
                            <span className="badge badge-gold">{ref.entry.difficulty}</span>
                          )}
                          {ref.sourceUrl && (
                            <span className="muted" style={{ wordBreak: 'break-all' }}>
                              Source: {ref.sourceUrl}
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
                <span>Import Public Google Sheet (CSV URL)</span>
                <span className="badge badge-cyan">Strict HTTPS TLS</span>
              </div>
              <p className="muted" style={{ marginTop: 0 }}>
                LanePin never bundles third-party OTP sheets. Paste any public Google Sheets share
                URL (e.g. <code>https://docs.google.com/spreadsheets/d/.../edit</code>) or direct
                CSV link — LanePin converts it to CSV automatically and records author/patch
                attribution locally.
              </p>

              <div className="row" style={{ marginBottom: 10 }}>
                <input
                  className="input"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/<SHEET_ID>/edit#gid=0"
                />
                <button
                  className="btn btn-primary"
                  disabled={fetchingCsv || !sheetUrl.trim()}
                  onClick={() => void handleFetchSheetUrl()}
                >
                  {fetchingCsv ? 'Fetching...' : 'Fetch CSV'}
                </button>
              </div>

              <div className="field">
                <label>Or Paste CSV Directly (UTF-8 English / Japanese supported)</label>
                <textarea
                  className="textarea"
                  value={rawCsv}
                  onChange={(e) => setRawCsv(e.target.value)}
                  placeholder={'Champion,Difficulty,Notes\nSett,Skill,"Hold empowered W for his shield"'}
                />
              </div>
              <div className="row">
                <button
                  className="btn"
                  disabled={!rawCsv.trim()}
                  onClick={() => loadCsvIntoPreview(rawCsv)}
                >
                  Parse CSV &amp; Map Columns
                </button>
              </div>
              {csvError && <div className="error-text">{csvError}</div>}

              {parsedRows.length > 1 && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <div className="card-title">
                    <span>Column Mapping &amp; Attribution ({parsedRows.length - 1} rows detected)</span>
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label>Enemy Champion Column</label>
                      <select
                        className="select"
                        value={mapping.enemyCol}
                        onChange={(e) =>
                          setMapping({ ...mapping, enemyCol: Number(e.target.value) })
                        }
                      >
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || '(unnamed)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Notes Column</label>
                      <select
                        className="select"
                        value={mapping.notesCol}
                        onChange={(e) =>
                          setMapping({ ...mapping, notesCol: Number(e.target.value) })
                        }
                      >
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || '(unnamed)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Difficulty Column (Optional)</label>
                      <select
                        className="select"
                        value={mapping.difficultyCol ?? -1}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setMapping({ ...mapping, difficultyCol: v < 0 ? null : v });
                        }}
                      >
                        <option value={-1}>None</option>
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || '(unnamed)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>My Champion Column (Optional)</label>
                      <select
                        className="select"
                        value={mapping.myChampionCol ?? -1}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setMapping({ ...mapping, myChampionCol: v < 0 ? null : v });
                        }}
                      >
                        <option value={-1}>Use Default OTP Champion Below</option>
                        {parsedRows[0].map((h, i) => (
                          <option key={i} value={i}>
                            #{i + 1}: {h || '(unnamed)'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label>Sheet Title</label>
                      <input
                        className="input"
                        value={sheetName}
                        onChange={(e) => setSheetName(e.target.value)}
                        placeholder="e.g. Renekton Matchup Guide"
                      />
                    </div>
                    <div className="field">
                      <label>Author (Attribution)</label>
                      <input
                        className="input"
                        value={sheetAuthor}
                        onChange={(e) => setSheetAuthor(e.target.value)}
                        placeholder="e.g. CreatorName"
                      />
                    </div>
                    <div className="field">
                      <label>Patch</label>
                      <input
                        className="input"
                        value={sheetPatch}
                        onChange={(e) => setSheetPatch(e.target.value)}
                        placeholder="e.g. 15.10"
                      />
                    </div>
                    <div className="field">
                      <label>Default OTP Champion (Optional)</label>
                      <input
                        className="input"
                        list="lol-champions"
                        value={sheetDefaultChamp}
                        onChange={(e) => setSheetDefaultChamp(e.target.value)}
                        placeholder="e.g. Renekton (leave blank for all champs)"
                      />
                    </div>
                  </div>

                  <button className="btn btn-primary" onClick={() => void handleSaveSheet()}>
                    Save Public Sheet Locally
                  </button>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-title">
                <span>Imported Public Sheets ({data.sheets.length})</span>
              </div>
              {data.sheets.length === 0 ? (
                <div className="muted">No public sheets imported yet.</div>
              ) : (
                data.sheets.map((s) => (
                  <div key={s.id} className="sheet-ref-card">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <div className="sheet-ref-meta" style={{ marginBottom: 0 }}>
                        <strong>{s.name}</strong>
                        <span className="badge">By {s.author}</span>
                        <span className="badge badge-gold">Patch {s.patch}</span>
                        {s.myChampion && <span className="badge badge-cyan">{s.myChampion}</span>}
                        <span className="muted">{s.entries.length} matchups</span>
                      </div>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => void handleDeleteSheet(s.id)}
                      >
                        Remove
                      </button>
                    </div>
                    {s.sourceUrl && (
                      <div className="muted" style={{ marginTop: 4, wordBreak: 'break-all' }}>
                        Source: {s.sourceUrl}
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
                <span>Export My Notes (JSON Pack)</span>
                <span className="badge badge-gold">{Object.keys(data.notes).length} notes</span>
              </div>
              <p className="muted" style={{ marginTop: 0 }}>
                Share your personal matchup notes on Reddit or Discord as a lightweight UTF-8 JSON
                pack.
              </p>
              <div className="field">
                <label>Pack Name</label>
                <input
                  className="input"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Author</label>
                <input
                  className="input"
                  value={packAuthor}
                  onChange={(e) => setPackAuthor(e.target.value)}
                  placeholder="Your handle"
                />
              </div>
              <div className="field">
                <label>Patch</label>
                <input
                  className="input"
                  value={packPatch}
                  onChange={(e) => setPackPatch(e.target.value)}
                  placeholder="e.g. 15.10"
                />
              </div>
              <div className="row">
                <button className="btn btn-primary" onClick={handleDownloadPack}>
                  Download .json
                </button>
                <button className="btn" onClick={() => void handleCopyPack()}>
                  Copy JSON
                </button>
              </div>
            </div>

            <div className="card">
              <div className="card-title">
                <span>Import JSON Pack</span>
              </div>
              <p className="muted" style={{ marginTop: 0 }}>
                Load a friend&apos;s LanePin JSON pack and merge it into your local matchup notes.
              </p>
              <div className="field">
                <label>Load from .json File</label>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handlePackFileChange}
                />
              </div>
              <div className="field">
                <label>Or Paste JSON Pack</label>
                <textarea
                  className="textarea"
                  value={importPackText}
                  onChange={(e) => setImportPackText(e.target.value)}
                  placeholder='{"format":"lanepin-pack","version":1,"notes":[...]}'
                />
              </div>
              {packError && <div className="error-text">{packError}</div>}
              <button
                className="btn btn-primary"
                disabled={!importPackText.trim()}
                onClick={() => void handleImportPack()}
              >
                Import &amp; Merge Notes
              </button>
            </div>
          </div>
        )}

        {/* ==================== OVERLAY & SETTINGS TAB ==================== */}
        {tab === 'settings' && (
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span>Overlay Display Mode &amp; Hotkeys</span>
              </div>

              <div className="field">
                <label>Overlay Mode</label>
                <div className="row">
                  <button
                    type="button"
                    className={`btn ${settingsDraft.mode === 'pin' ? 'btn-primary' : ''}`}
                    onClick={() => setSettingsDraft({ ...settingsDraft, mode: 'pin' })}
                  >
                    Pin Mode (Always Pinned)
                  </button>
                  <button
                    type="button"
                    className={`btn ${settingsDraft.mode === 'peek' ? 'btn-primary' : ''}`}
                    onClick={() => setSettingsDraft({ ...settingsDraft, mode: 'peek' })}
                  >
                    Peek Mode (2s Glance)
                  </button>
                </div>
                <span className="muted">
                  {settingsDraft.mode === 'pin'
                    ? 'Stays pinned in-game, ultra-minimal and click-through.'
                    : 'Hidden by default. Press your Peek hotkey to glance at your notes.'}
                </span>
              </div>

              {settingsDraft.mode === 'peek' && (
                <div className="field">
                  <label>Peek Auto-Hide Duration</label>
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
                    <option value={2000}>2.0 seconds</option>
                    <option value={2500}>2.5 seconds (Recommended)</option>
                    <option value={3500}>3.5 seconds</option>
                    <option value={0}>Manual toggle only (press hotkey again to hide)</option>
                  </select>
                </div>
              )}

              <div className="field">
                <label>Background Opacity ({Math.round(settingsDraft.opacity * 100)}%)</label>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.02}
                  value={settingsDraft.opacity}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, opacity: Number(e.target.value) })
                  }
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Peek / Toggle Hotkey</label>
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
                  <label>Lock / Move Hotkey</label>
                  <input
                    className="input"
                    value={settingsDraft.lockShortcut}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, lockShortcut: e.target.value })
                    }
                    placeholder="Alt+L"
                  />
                </div>
              </div>

              {settingsError && <div className="error-text">{settingsError}</div>}

              <div className="row-wrap" style={{ marginTop: 8 }}>
                <button
                  className="btn btn-primary"
                  onClick={() => void handleSaveSettings(settingsDraft)}
                >
                  Apply Settings
                </button>
                <button className="btn" onClick={() => void api.setOverlayVisible(true)}>
                  Show Overlay
                </button>
                <button className="btn" onClick={() => void api.setOverlayVisible(false)}>
                  Hide Overlay
                </button>
                <button className="btn" onClick={handleToggleLock}>
                  {data.settings.locked ? 'Unlock to Move' : 'Lock & Save Position'}
                </button>
              </div>
              <div className="muted" style={{ marginTop: 8 }}>
                Saved overlay bounds: ({data.settings.x}, {data.settings.y}) ·{' '}
                {data.settings.width}×{data.settings.height}px
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Demo Mode Studio */}
              <div className="card">
                <div className="card-title">
                  <span>Demo Mode (Test Without Launching LoL)</span>
                  <span className="badge badge-cyan">1-Click Test</span>
                </div>
                <p className="muted" style={{ marginTop: 0 }}>
                  Simulate an active League of Legends match to test overlay transparency, Pin/Peek
                  hotkeys, click-through lock, enemy lane swap, and the 3-second post-game popup.
                </p>
                <div className="grid-2">
                  <div className="field">
                    <label>Demo My Champion</label>
                    <input
                      className="input"
                      list="lol-champions"
                      value={demoMy}
                      onChange={(e) => setDemoMy(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Demo Enemy Champion</label>
                    <input
                      className="input"
                      list="lol-champions"
                      value={demoEnemy}
                      onChange={(e) => setDemoEnemy(e.target.value)}
                    />
                  </div>
                </div>
                <div className="row-wrap">
                  <button
                    className="btn btn-cyan"
                    onClick={() => void handleStartDemo(demoMy, demoEnemy)}
                  >
                    Start Demo Match
                  </button>
                  <button className="btn btn-primary" onClick={() => void handleEndDemo()}>
                    End Demo (Trigger 1-Line Popup)
                  </button>
                </div>
              </div>

              {/* Riot Compliance & Borderless Card */}
              <div className="card">
                <div className="card-title">
                  <span>Riot Games Compliance &amp; Display Guide</span>
                </div>
                <ul className="muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
                  <li>
                    <strong>Borderless Recommended:</strong> Set LoL Video Mode to Borderless (or
                    put the overlay on your 2nd monitor).
                  </li>
                  <li>
                    <strong>Zero Injection:</strong> Uses OS-level transparent window only (no
                    DirectX/OpenGL hooks, no memory reading, 0 FPS drop).
                  </li>
                  <li>
                    <strong>Official Read-Only Local API:</strong> Polls only{' '}
                    <code>https://127.0.0.1:2999/liveclientdata/allgamedata</code>. No LCU API, no
                    cloud API key.
                  </li>
                  <li>
                    <strong>Fair Play:</strong> No enemy ult/summoner timers, no dynamic in-game
                    coaching. Pure static personal notes &amp; user-imported sheets.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
