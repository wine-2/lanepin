import { useEffect, useRef, useState } from 'react';
import { formatChampionName, toCanonicalChampionName } from '../lib/champions';
import { fmt, getMemoScopeLabels, getMessages, localizeKnownError, resolveLanguage } from '../lib/i18n';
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
  DEFAULT_OVERLAY_SETTINGS,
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
  const [scopePreview, setScopePreview] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dataRef = useRef<AppData>(data);
  const draftRef = useRef<string>('');
  const isDirtyRef = useRef<boolean>(false);
  const draftTarget = useRef({ scope: activeScope, my: '', enemy: '' });
  const pendingSave = useRef<Promise<AppData> | null>(null);

  const settings = data?.settings ?? DEFAULT_APP_DATA.settings;
  const lang = resolveLanguage(settings.language);
  const m = getMessages(lang);

  const isActiveMatch =
    matchState.status === 'in_game' || matchState.status === 'champ_select';
  const myChamp = isActiveMatch ? (matchState.myChampion ?? '') : '';
  const enemyChamp = isActiveMatch
    ? (matchState.selectedEnemy ?? matchState.matchedEnemy ?? '')
    : '';
  const hasMatchupPair = Boolean(myChamp || enemyChamp);
  const unlocked = !settings.locked;

  dataRef.current = data;

  async function flushSaveDraft(): Promise<AppData> {
    if (!isDirtyRef.current) {
      return pendingSave.current ?? dataRef.current;
    }
    isDirtyRef.current = false;
    const draft = draftRef.current;
    const text = draft.trim();
    const target = draftTarget.current;
    const { scope, my, enemy } = target;
    const canonMy = toCanonicalChampionName(my) || my;
    const canonEnemy = toCanonicalChampionName(enemy) || enemy;

    if (scope === 'matchup' && (!canonMy || !canonEnemy)) return dataRef.current;
    if (scope === 'self' && !canonMy) return dataRef.current;
    if (scope === 'enemy' && !canonEnemy) return dataRef.current;

    setSaveError(null);
    const save = async () => {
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
    };
    const operation = (pendingSave.current ?? Promise.resolve(dataRef.current)).then(save, save);
    pendingSave.current = operation;
    try {
      return await operation;
    } catch (err) {
      if (draftTarget.current === target && draftRef.current === draft) {
        isDirtyRef.current = true;
      }
      setSaveError(localizeKnownError(err, resolveLanguage(dataRef.current.settings.language)));
      throw err;
    } finally {
      if (pendingSave.current === operation) {
        pendingSave.current = null;
      }
    }
  }

  useEffect(() => {
    document.body.className = 'window-overlay';
    let disposed = false;
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;
    let unlistenCycle: (() => void) | undefined;
    let scopePreviewTimeout: number | undefined;

    const resyncState = async () => {
      try {
        const [latestData, latestMatch] = await Promise.all([
          api.getAppData(),
          api.getMatchState(),
        ]);
        if (!disposed) {
          dataRef.current = latestData;
          setData(latestData);
          setMatchState(latestMatch);
        }
      } catch {
        // fallback defaults
      }
    };

    void (async () => {
      // Register listeners BEFORE fetching initial state so startup transitions are never missed.
      unlistenData = await api.listenDataUpdated((updated) => {
        if (!disposed) {
          dataRef.current = updated;
          setData(updated);
        }
      });
      unlistenMatch = await api.listenMatchState((updated) => {
        if (!disposed) {
          setMatchState(updated);
        }
      });
      unlistenCycle = await api.listenCycleScope(() => {
        void (async () => {
          await flushSaveDraft();
          if (!disposed) {
            setActiveScope((prev) => nextMemoScope(prev));
            if (dataRef.current.settings.locked) {
              setScopePreview(true);
              window.clearTimeout(scopePreviewTimeout);
              scopePreviewTimeout = window.setTimeout(() => setScopePreview(false), 3000);
            }
          }
        })().catch(() => {});
      });

      await resyncState();
    })();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void resyncState();
      }
    };
    const onWindowFocus = () => void resyncState();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      disposed = true;
      window.clearTimeout(scopePreviewTimeout);
      unlistenData?.();
      unlistenMatch?.();
      unlistenCycle?.();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const savedDraft = readScopeText(data, activeScope, myChamp, enemyChamp, lang);
  useEffect(() => {
    const target = draftTarget.current;
    const changed = target.scope !== activeScope || target.my !== myChamp || target.enemy !== enemyChamp;
    if (changed || !unlocked) {
      void flushSaveDraft().catch(() => {});
    }
    if (changed) {
      draftTarget.current = { scope: activeScope, my: myChamp, enemy: enemyChamp };
    }
    if (!unlocked) return;
    if (changed || (!isDirtyRef.current && !pendingSave.current)) {
      draftRef.current = savedDraft;
      setDraftText(savedDraft);
    }
  }, [unlocked, activeScope, myChamp, enemyChamp, savedDraft]);

  useEffect(() => {
    if (!unlocked || !isDirtyRef.current) return;
    const timer = window.setTimeout(() => void flushSaveDraft().catch(() => {}), 600);
    return () => window.clearTimeout(timer);
  }, [draftText, unlocked]);

  const myLabel = myChamp ? formatChampionName(myChamp, lang, 'compact') : '';
  const enemyLabel = enemyChamp ? formatChampionName(enemyChamp, lang, 'compact') : '';
  const memoLabels = getMemoScopeLabels(lang, myLabel, enemyLabel);
  const enemies = isActiveMatch && Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  const personalNote = resolved.personalNote;
  const personalQuickNotes = Array.isArray(personalNote?.quickNotes) ? personalNote.quickNotes : [];
  const firstQuickText = (personalQuickNotes[0]?.text ?? '').trim();
  const matchupBody = getMatchupNoteBody(personalNote, lang).trim();
  const selfBody = (resolved.selfNote?.body ?? '').trim();
  const enemyBody = (resolved.enemyNote?.body ?? '').trim();

  const opacity = Math.min(1, Math.max(0.3, settings.opacity ?? DEFAULT_OVERLAY_SETTINGS.opacity));
  const fontSize = Math.min(18, Math.max(11, Math.round(settings.fontSize ?? 13)));
  const layout: OverlayLayout = scopePreview ? 'tabs' : (settings.overlayLayout ?? 'compact_stack');
  const lockShortcut = settings.lockShortcut || DEFAULT_OVERLAY_SETTINGS.lockShortcut;
  const cycleShortcut = settings.cycleScopeShortcut || DEFAULT_OVERLAY_SETTINGS.cycleScopeShortcut;

  async function handleSave() {
    await flushSaveDraft();
    if (settings.clickThroughLock) {
      const updated = await api.setOverlayLocked(true);
      dataRef.current = updated;
      setData(updated);
    }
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
        {firstQuickText && <div className="overlay-quick">{firstQuickText}</div>}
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
        {showLabel && myLabel && (
          <div className="overlay-slot-heading">
            {memoLabels.self}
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
        {showLabel && enemyLabel && (
          <div className="overlay-slot-heading">
            {memoLabels.enemy}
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
              {ref.patch ? ` / ${fmt(m.sheetMetaPatch, { patch: ref.patch })}` : ''}
              {ref.entry.difficulty ? ` / ${ref.entry.difficulty}` : ''}
            </div>
            <div className="overlay-ref-body">{ref.entry.notes}</div>
          </div>
        ))}
      </div>
    );
  }

  const hasMatchupContent = Boolean(firstQuickText || matchupBody);
  const hasAnyAllStack =
    hasMatchupContent ||
    Boolean(selfBody) ||
    Boolean(enemyBody) ||
    resolved.sheetReferences.length > 0;

  const canEditCurrentScope =
    (activeScope === 'matchup' && Boolean(myChamp && enemyChamp)) ||
    (activeScope === 'self' && Boolean(myChamp)) ||
    (activeScope === 'enemy' && Boolean(enemyChamp));

  return (
    <div
      className={`overlay-root ${unlocked ? 'unlocked' : 'locked'}`}
      style={
        {
          backgroundColor: `rgba(24, 25, 28, ${opacity})`,
          '--overlay-font-size': `${fontSize}px`,
        } as React.CSSProperties
      }
    >
      {unlocked ? (
        /* UNLOCKED MODE: Single compact toolbar + optional enemy selector + wide textarea */
        <div className="overlay-edit-shell">
          <div className="overlay-edit-bar" data-tauri-drag-region>
            <span className="overlay-edit-title" data-tauri-drag-region>
              {memoLabels[activeScope]}
            </span>

            <div className="overlay-edit-actions">
              {activeScope === 'matchup' && canEditCurrentScope && (
                <button type="button" className="btn btn-xs" onClick={handleInsertTemplate}>
                  {m.overlayTemplateShort}
                </button>
              )}
              <button
                type="button"
                className="btn btn-xs btn-primary"
                disabled={!canEditCurrentScope && !settings.clickThroughLock}
                onClick={() => void handleSave().catch(() => {})}
              >
                {settings.clickThroughLock ? m.overlayBtnDone : m.overlayBtnSave}
              </button>
            </div>
          </div>

            <div className="overlay-scope-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'matchup'}
                className={`overlay-scope-tab ${activeScope === 'matchup' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('matchup').catch(() => {})}
              >
                {memoLabels.matchup}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'self'}
                className={`overlay-scope-tab ${activeScope === 'self' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('self').catch(() => {})}
              >
                {memoLabels.self}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'enemy'}
                className={`overlay-scope-tab ${activeScope === 'enemy' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('enemy').catch(() => {})}
              >
                {memoLabels.enemy}
              </button>
            </div>

          {enemies.length > 1 && (
            <div className="overlay-enemy-strip">
              {enemies.map((e) => (
                <button
                  key={e.championName}
                  type="button"
                  className={`overlay-enemy-btn ${
                    toCanonicalChampionName(e.championName) ===
                    toCanonicalChampionName(enemyChamp)
                      ? 'selected'
                      : ''
                  }`}
                  onClick={() => void handleSwapEnemy(e.championName).catch(() => {})}
                >
                  {formatChampionName(e.championName, lang, 'compact')}
                </button>
              ))}
            </div>
          )}

          {activeScope === 'matchup' && firstQuickText && (
            <div className="overlay-quick">{firstQuickText}</div>
          )}
          {activeScope === 'matchup' && !matchupBody && !firstQuickText && renderSheetRefBlock()}

          {hasMatchupPair ? (
            <textarea
              ref={textareaRef}
              className="overlay-textarea"
              aria-label={memoLabels[activeScope]}
              value={draftText}
              disabled={!canEditCurrentScope}
              onChange={(e) => handleDraftChange(e.target.value)}
              onBlur={() => void flushSaveDraft().catch(() => {})}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSave().catch(() => {});
                }
              }}
              placeholder={m.overlayInlinePlaceholder}
            />
          ) : (
            <div className="overlay-empty overlay-waiting-box" data-tauri-drag-region>
              {m.overlayWaiting}
            </div>
          )}
          {saveError && <div className="error-text" role="alert">{saveError}</div>}
        </div>
      ) : (
        /* LOCKED MODE: Quiet 1-row header (champion + subtle key hint) + memo body only */
        <>
          <div className="overlay-header">
            <div className="overlay-matchup">{memoLabels[layout === 'tabs' ? activeScope : 'matchup']}</div>
            <span className="overlay-key-hint">
              {fmt(m.overlayEditKeyHint, { shortcut: lockShortcut })}
            </span>
          </div>

          <div className="overlay-locked-body">
            {!hasMatchupPair ? (
              <div className="overlay-empty">{m.overlayWaiting}</div>
            ) : (
              <>
                {layout === 'matchup_only' && renderMatchupBlock(true)}

                {layout === 'compact_stack' && (
                  <>
                    {hasMatchupContent ? (
                      renderMatchupBlock(false)
                    ) : !selfBody && resolved.sheetReferences.length > 0 ? (
                      renderSheetRefBlock()
                    ) : !selfBody ? (
                      renderMatchupBlock(true)
                    ) : null}
                    {selfBody && (
                      <>
                        {hasMatchupContent && <div className="overlay-divider" />}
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
                            {(hasMatchupContent || selfBody) && (
                              <div className="overlay-divider" />
                            )}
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
                      <span
                        className={`overlay-tab-item ${activeScope === 'matchup' ? 'active' : ''}`}
                      >
                        {memoLabels.matchup}
                      </span>
                      <span
                        className={`overlay-tab-item ${activeScope === 'self' ? 'active' : ''}`}
                      >
                        {memoLabels.self}
                      </span>
                      <span
                        className={`overlay-tab-item ${activeScope === 'enemy' ? 'active' : ''}`}
                      >
                        {memoLabels.enemy}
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
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
