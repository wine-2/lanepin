import { useEffect, useRef, useState } from 'react';
import { formatChampionName, toCanonicalChampionName } from '../lib/champions';
import { fmt, getMessages, resolveLanguage } from '../lib/i18n';
import {
  getMatchupNoteBody,
  insertThreeLineTemplate,
  nextMemoScope,
  resolveMatchupDisplay,
} from '../lib/notesLogic';
import { api } from '../lib/tauriBridge';
import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  type AppData,
  type Language,
  type MatchState,
  type MemoScope,
  type OverlayLayout,
} from '../types';

function readScopeText(
  data: AppData,
  scope: MemoScope,
  myChamp: string,
  enemyChamp: string,
  lang: Language,
): string {
  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  if (scope === 'matchup') {
    return getMatchupNoteBody(resolved.personalNote, lang);
  }
  if (scope === 'self') {
    return resolved.selfNote?.body ?? '';
  }
  return resolved.enemyNote?.body ?? '';
}

export function OverlayWindow() {
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [activeScope, setActiveScope] = useState<MemoScope>('matchup');
  const [draftText, setDraftText] = useState('');
  const [saving, setSaving] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dataRef = useRef<AppData>(data);
  const draftRef = useRef<string>('');
  const isDirtyRef = useRef<boolean>(false);
  const scopeRef = useRef<MemoScope>('matchup');
  const myChampRef = useRef<string>('Renekton');
  const enemyChampRef = useRef<string>('Sett');
  const wasUnlockedRef = useRef<boolean>(false);

  const settings = data?.settings ?? DEFAULT_APP_DATA.settings;
  const lang = resolveLanguage(settings.language);
  const m = getMessages(lang);

  const myChamp = matchState?.myChampion || 'Renekton';
  const enemyChamp = matchState?.selectedEnemy || matchState?.matchedEnemy || 'Sett';
  const unlocked = !settings.locked;

  dataRef.current = data;
  scopeRef.current = activeScope;
  myChampRef.current = myChamp;
  enemyChampRef.current = enemyChamp;

  async function flushSaveDraft(): Promise<AppData> {
    if (!isDirtyRef.current) {
      return dataRef.current;
    }
    isDirtyRef.current = false;
    const text = draftRef.current.trim();
    const scope = scopeRef.current;
    const canonMy = toCanonicalChampionName(myChampRef.current) || myChampRef.current;
    const canonEnemy = toCanonicalChampionName(enemyChampRef.current) || enemyChampRef.current;

    setSaving(true);
    try {
      let updated: AppData;
      if (scope === 'matchup') {
        const currentResolved = resolveMatchupDisplay(dataRef.current, canonMy, canonEnemy);
        const quickNotes = Array.isArray(currentResolved.personalNote?.quickNotes)
          ? currentResolved.personalNote.quickNotes
          : [];
        updated = await api.saveMatchupNote({
          myChampion: canonMy,
          enemyChampion: canonEnemy,
          body: text,
          lv1_3: '',
          keyThreat: '',
          winCon: '',
          quickNotes,
          updatedAt: '',
        });
      } else if (scope === 'self') {
        if (!text) {
          updated = await api.deleteSelfNote(canonMy);
        } else {
          updated = await api.saveSelfNote({
            champion: canonMy,
            body: text,
            updatedAt: '',
          });
        }
      } else {
        if (!text) {
          updated = await api.deleteEnemyNote(canonEnemy);
        } else {
          updated = await api.saveEnemyNote({
            champion: canonEnemy,
            body: text,
            updatedAt: '',
          });
        }
      }
      dataRef.current = updated;
      setData(updated);
      return updated;
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    document.body.className = 'window-overlay';
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;
    let unlistenCycle: (() => void) | undefined;

    void (async () => {
      try {
        const [initialData, initialMatch] = await Promise.all([
          api.getAppData(),
          api.getMatchState(),
        ]);
        dataRef.current = initialData;
        setData(initialData);
        setMatchState(initialMatch);
      } catch {
        // fallback defaults
      }
      unlistenData = await api.listenDataUpdated((updated) => {
        dataRef.current = updated;
        setData(updated);
      });
      unlistenMatch = await api.listenMatchState(setMatchState);
      unlistenCycle = await api.listenCycleScope(() => {
        void (async () => {
          if (isDirtyRef.current) {
            await flushSaveDraft();
          }
          setActiveScope((prev) => nextMemoScope(prev));
        })();
      });
    })();

    return () => {
      unlistenData?.();
      unlistenMatch?.();
      unlistenCycle?.();
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Auto-save whenever overlay transitions from unlocked -> locked (e.g. Alt+L global shortcut)
  useEffect(() => {
    if (wasUnlockedRef.current && !unlocked) {
      void flushSaveDraft();
    }
    wasUnlockedRef.current = unlocked;
  }, [unlocked]);

  // Load draft text when entering unlocked mode or switching scope/champion
  useEffect(() => {
    if (!unlocked) return;
    const text = readScopeText(dataRef.current, activeScope, myChamp, enemyChamp, lang);
    draftRef.current = text;
    isDirtyRef.current = false;
    setDraftText(text);
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 35);
    return () => window.clearTimeout(timer);
  }, [unlocked, activeScope, myChamp, enemyChamp, lang]);

  const myLabel = formatChampionName(myChamp, lang, 'compact');
  const enemyLabel = formatChampionName(enemyChamp, lang, 'compact');
  const enemies = Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  const personalNote = resolved.personalNote;
  const personalQuickNotes = Array.isArray(personalNote?.quickNotes) ? personalNote.quickNotes : [];
  const firstQuickText = (personalQuickNotes[0]?.text ?? '').trim();
  const matchupBody = getMatchupNoteBody(personalNote, lang).trim();
  const selfBody = (resolved.selfNote?.body ?? '').trim();
  const enemyBody = (resolved.enemyNote?.body ?? '').trim();

  const opacity = Math.min(1, Math.max(0.3, settings.opacity ?? 0.88));
  const fontSize = Math.min(16, Math.max(11, settings.fontSize ?? 12));
  const layout: OverlayLayout = settings.overlayLayout ?? 'compact_stack';
  const lockShortcut = settings.lockShortcut || 'Alt+L';
  const cycleShortcut = settings.cycleScopeShortcut || 'Alt+N';

  async function handleSaveAndLock() {
    await flushSaveDraft();
    await api.saveOverlayBounds();
    const updated = await api.setOverlayLocked(true);
    dataRef.current = updated;
    setData(updated);
  }

  async function handleSwitchScope(next: MemoScope) {
    if (next === activeScope) return;
    if (unlocked) {
      await flushSaveDraft();
    }
    setActiveScope(next);
  }

  async function handleSwapEnemy(enemyName: string) {
    if (unlocked) {
      await flushSaveDraft();
    }
    const updated = await api.selectEnemy(enemyName);
    setMatchState(updated);
  }

  function handleDraftChange(next: string) {
    draftRef.current = next;
    isDirtyRef.current = true;
    setDraftText(next);
  }

  function handleInsertTemplate() {
    const next = insertThreeLineTemplate(draftRef.current, lang);
    handleDraftChange(next);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 10);
  }

  function renderMatchupBlock(showEmptyHint: boolean) {
    const hasContent = Boolean(firstQuickText || matchupBody);
    if (!hasContent) {
      if (!showEmptyHint) return null;
      return (
        <div className="overlay-empty">
          {fmt(m.overlayEmptyQuickHint, { shortcut: lockShortcut })}
        </div>
      );
    }
    return (
      <div className="overlay-section">
        {firstQuickText && <div className="overlay-quick">★ {firstQuickText}</div>}
        {matchupBody && <div className="overlay-body-text">{matchupBody}</div>}
      </div>
    );
  }

  function renderSelfBlock(showLabel: boolean, showEmptyHint: boolean) {
    if (!selfBody) {
      if (!showEmptyHint) return null;
      return (
        <div className="overlay-empty">
          {fmt(m.overlayEmptyQuickHint, { shortcut: lockShortcut })}
        </div>
      );
    }
    return (
      <div className="overlay-section">
        {showLabel && (
          <div className="overlay-slot-heading overlay-slot-self">
            {fmt(m.overlaySectionSelf, { champ: myLabel })}
          </div>
        )}
        <div className="overlay-body-text">{selfBody}</div>
      </div>
    );
  }

  function renderEnemyBlock(showLabel: boolean, showEmptyHint: boolean) {
    if (!enemyBody) {
      if (!showEmptyHint) return null;
      return (
        <div className="overlay-empty">
          {fmt(m.overlayEmptyQuickHint, { shortcut: lockShortcut })}
        </div>
      );
    }
    return (
      <div className="overlay-section">
        {showLabel && (
          <div className="overlay-slot-heading overlay-slot-enemy">
            {fmt(m.overlaySectionEnemy, { champ: enemyLabel })}
          </div>
        )}
        <div className="overlay-body-text">{enemyBody}</div>
      </div>
    );
  }

  function renderSheetRefBlock() {
    if (resolved.sheetReferences.length === 0) return null;
    return (
      <div className="overlay-section">
        {resolved.sheetReferences.slice(0, 1).map((ref) => (
          <div key={`${ref.sheetId}-${ref.entry.enemyChampion}`} className="overlay-ref">
            <div className="overlay-ref-head">
              {m.overlayRefPrefix} {ref.author || ref.sheetName}
              {ref.patch ? ` · ${fmt(m.sheetMetaPatch, { patch: ref.patch })}` : ''}
              {ref.entry.difficulty ? ` · ${ref.entry.difficulty}` : ''}
            </div>
            <div className="overlay-ref-body">{ref.entry.notes}</div>
          </div>
        ))}
      </div>
    );
  }

  const hasMatchupContent = Boolean(firstQuickText || matchupBody);
  const hasAnyAllStack =
    hasMatchupContent || Boolean(selfBody) || Boolean(enemyBody) || resolved.sheetReferences.length > 0;

  return (
    <div
      className={`overlay-root ${unlocked ? 'unlocked' : 'locked'}`}
      style={
        {
          backgroundColor: `rgba(12, 15, 20, ${opacity})`,
          '--overlay-font-size': `${fontSize}px`,
        } as React.CSSProperties
      }
    >
      {/* Unlocked Drag & Instruction Strip */}
      {unlocked && (
        <div className="overlay-unlock-bar" data-tauri-drag-region>
          <span className="overlay-unlock-hint" data-tauri-drag-region>
            {fmt(m.overlayDragHint, { shortcut: lockShortcut })}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={saving}
            onClick={() => void handleSaveAndLock()}
          >
            {m.overlayBtnLock}
          </button>
        </div>
      )}

      {/* Matchup Header */}
      <div className="overlay-header" data-tauri-drag-region={unlocked ? '' : undefined}>
        <div className="overlay-matchup" data-tauri-drag-region={unlocked ? '' : undefined}>
          {myLabel} <span>vs</span> {enemyLabel}
        </div>
        <div className="row" style={{ gap: 4, flexShrink: 0 }}>
          {matchState.isDemo && <span className="badge badge-cyan">{m.overlayBadgeDemo}</span>}
          <span className="badge badge-gold">
            {settings.mode === 'pin' ? m.overlayModePin : m.overlayModePeek}
          </span>
        </div>
      </div>

      {/* UNLOCKED MODE: Lane Swap + 3-Tab Scope Bar + Inline Sticky-Note Editor */}
      {unlocked ? (
        <div className="overlay-edit-wrap">
          {enemies.length > 0 && (
            <div className="enemy-pills overlay-enemy-pills">
              {enemies.map((e) => (
                <button
                  key={e.championName}
                  type="button"
                  className={`enemy-pill ${
                    toCanonicalChampionName(e.championName) === toCanonicalChampionName(enemyChamp)
                      ? 'selected'
                      : ''
                  }`}
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => void handleSwapEnemy(e.championName)}
                >
                  {formatChampionName(e.championName, lang, 'compact')}
                </button>
              ))}
            </div>
          )}

          <div className="overlay-scope-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeScope === 'matchup'}
              className={`overlay-scope-tab ${activeScope === 'matchup' ? 'active' : ''}`}
              onClick={() => void handleSwitchScope('matchup')}
            >
              {m.overlayScopeMatchupShort}
              {hasMatchupContent && <span className="scope-dot" />}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeScope === 'self'}
              className={`overlay-scope-tab ${activeScope === 'self' ? 'active' : ''}`}
              onClick={() => void handleSwitchScope('self')}
            >
              {fmt(m.overlayScopeSelfShort, { champ: myLabel })}
              {Boolean(selfBody) && <span className="scope-dot" />}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeScope === 'enemy'}
              className={`overlay-scope-tab ${activeScope === 'enemy' ? 'active' : ''}`}
              onClick={() => void handleSwitchScope('enemy')}
            >
              {fmt(m.overlayScopeEnemyShort, { champ: enemyLabel })}
              {Boolean(enemyBody) && <span className="scope-dot" />}
            </button>
          </div>

          <textarea
            ref={textareaRef}
            className="overlay-textarea"
            value={draftText}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSaveAndLock();
              }
            }}
            placeholder={fmt(m.overlayInlinePlaceholder, { shortcut: lockShortcut })}
          />

          <div className="overlay-edit-footer">
            <div>
              {activeScope === 'matchup' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleInsertTemplate}
                >
                  {m.btnInsertTemplate}
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={saving}
              title={fmt(m.overlaySaveLockHint, { shortcut: lockShortcut })}
              onClick={() => void handleSaveAndLock()}
            >
              {m.overlayBtnSaveLock} ({fmt(m.overlaySaveLockHint, { shortcut: lockShortcut })})
            </button>
          </div>
        </div>
      ) : (
        /* LOCKED MODE: Click-Through Read-Only Display Following Layout Preset */
        <div className="overlay-locked-body">
          {layout === 'matchup_only' && renderMatchupBlock(true)}

          {layout === 'compact_stack' && (
            <>
              {hasMatchupContent ? (
                renderMatchupBlock(false)
              ) : !selfBody && resolved.sheetReferences.length > 0 ? (
                renderSheetRefBlock()
              ) : (
                renderMatchupBlock(true)
              )}
              {selfBody && (
                <>
                  <div className="overlay-divider" />
                  {renderSelfBlock(true, false)}
                </>
              )}
            </>
          )}

          {layout === 'all_stack' && (
            <>
              {!hasAnyAllStack ? (
                <div className="overlay-empty">
                  {fmt(m.overlayEmptyQuickHint, { shortcut: lockShortcut })}
                </div>
              ) : (
                <>
                  {hasMatchupContent && (
                    <>
                      <div className="overlay-slot-heading overlay-slot-matchup">
                        {m.overlaySectionMatchup}
                      </div>
                      {renderMatchupBlock(false)}
                    </>
                  )}
                  {selfBody && (
                    <>
                      {hasMatchupContent && <div className="overlay-divider" />}
                      {renderSelfBlock(true, false)}
                    </>
                  )}
                  {enemyBody && (
                    <>
                      {(hasMatchupContent || selfBody) && <div className="overlay-divider" />}
                      {renderEnemyBlock(true, false)}
                    </>
                  )}
                  {resolved.sheetReferences.length > 0 && (
                    <>
                      {(hasMatchupContent || selfBody || enemyBody) && (
                        <div className="overlay-divider" />
                      )}
                      {renderSheetRefBlock()}
                    </>
                  )}
                </>
              )}
            </>
          )}

          {layout === 'tabs' && (
            <>
              <div className="overlay-tabs-strip">
                <span className={`overlay-tab-pill ${activeScope === 'matchup' ? 'active' : ''}`}>
                  {m.scopeMatchup}
                </span>
                <span className={`overlay-tab-pill ${activeScope === 'self' ? 'active' : ''}`}>
                  {m.scopeSelf}
                </span>
                <span className={`overlay-tab-pill ${activeScope === 'enemy' ? 'active' : ''}`}>
                  {m.scopeEnemy}
                </span>
                <span className="overlay-cycle-hint">
                  {fmt(m.overlayCycleHint, { shortcut: cycleShortcut })}
                </span>
              </div>

              {activeScope === 'matchup' && renderMatchupBlock(true)}
              {activeScope === 'self' && renderSelfBlock(false, true)}
              {activeScope === 'enemy' && renderEnemyBlock(false, true)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
