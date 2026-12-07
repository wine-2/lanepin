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
  computeOverlayAppearance,
  hasAnyOverlayMemoContent,
  resolveCompactStackBlocks,
} from '../lib/uiLogic';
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

function OverlayCheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

export function OverlayWindow() {
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);
  const [activeScope, setActiveScope] = useState<MemoScope>('matchup');
  const [scopePreview, setScopePreview] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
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
    setSaveStatus('saving');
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
      setSaveStatus('saved');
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
      setSaveStatus('idle');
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
      setSaveStatus('idle');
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

  const hasMatchupContent = Boolean(firstQuickText || matchupBody);
  const hasAnyOverlayContent = hasAnyOverlayMemoContent({
    hasMatchupContent,
    enemyBody,
    selfBody,
    sheetCount: resolved.sheetReferences.length,
  });
  const appearance = computeOverlayAppearance(settings.opacity, unlocked, !hasAnyOverlayContent);
  const fontSize = Math.min(18, Math.max(11, Math.round(settings.fontSize ?? 13)));
  const layout: OverlayLayout = scopePreview ? 'tabs' : (settings.overlayLayout ?? 'compact_stack');
  const lockShortcut = (settings.lockShortcut ?? '').trim();
  const cycleShortcut = (settings.cycleScopeShortcut ?? '').trim();
  const emptyHintText = lockShortcut
    ? fmt(m.overlayEmptyForcedHint, { shortcut: lockShortcut })
    : m.overlayEmptyForcedHintUnset;
  const emptyQuickHintText = lockShortcut
    ? fmt(m.overlayEmptyQuickHint, { shortcut: lockShortcut })
    : m.overlayEmptyForcedHintUnset;

  async function handleLockAndView() {
    await flushSaveDraft();
    if (settings.clickThroughLock) {
      const updated = await api.setOverlayLocked(true);
      dataRef.current = updated;
      setData(updated);
    } else {
      const updated = await api.updateSettings({
        ...dataRef.current.settings,
        clickThroughLock: true,
      });
      dataRef.current = updated;
      setData(updated);
    }
  }

  async function handleUnlockForEdit() {
    const updated = await api.setOverlayLocked(false);
    dataRef.current = updated;
    setData(updated);
  }

  async function handleAdjustOpacity(delta: number) {
    const current = dataRef.current.settings.opacity ?? DEFAULT_OVERLAY_SETTINGS.opacity;
    const next = Math.round(Math.min(1, Math.max(0.3, current + delta)) * 100) / 100;
    if (next === current) return;
    const updated = await api.updateSettings({
      ...dataRef.current.settings,
      opacity: next,
      preset: 'custom',
    });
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
    setSaveStatus('saving');
    setDraftText(next);
  }

  function handleInsertTemplate() {
    const next = insertThreeLineTemplate(draftRef.current, lang);
    handleDraftChange(next);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 10);
  }

  function renderMatchupCard(showEmptyHint: boolean, compact = false) {
    const hasContent = Boolean(firstQuickText || matchupBody);
    if (!hasContent) {
      if (!showEmptyHint) return null;
      return <div className="overlay-empty">{emptyQuickHintText}</div>;
    }
    return (
      <div className={`overlay-slot-card overlay-slot-matchup ${compact ? 'compact' : ''}`}>
        <div className="overlay-slot-head">
          <span className="overlay-chip overlay-chip-matchup">{memoLabels.matchup}</span>
        </div>
        {firstQuickText && <div className="overlay-quick">{firstQuickText}</div>}
        {matchupBody && <div className="overlay-body-text">{matchupBody}</div>}
      </div>
    );
  }

  function renderEnemyCard(showEmptyHint: boolean, compact = false) {
    if (!enemyBody) {
      if (!showEmptyHint) return null;
      return <div className="overlay-empty">{emptyQuickHintText}</div>;
    }
    return (
      <div className={`overlay-slot-card overlay-slot-enemy ${compact ? 'compact' : ''}`}>
        <div className="overlay-slot-head">
          <span className="overlay-chip overlay-chip-enemy">{memoLabels.enemy}</span>
        </div>
        <div className="overlay-body-text">{enemyBody}</div>
      </div>
    );
  }

  function renderSelfCard(showEmptyHint: boolean, compact = false) {
    if (!selfBody) {
      if (!showEmptyHint) return null;
      return <div className="overlay-empty">{emptyQuickHintText}</div>;
    }
    return (
      <div className={`overlay-slot-card overlay-slot-self ${compact ? 'compact' : ''}`}>
        <div className="overlay-slot-head">
          <span className="overlay-chip overlay-chip-self">{memoLabels.self}</span>
        </div>
        <div className="overlay-body-text">{selfBody}</div>
      </div>
    );
  }

  function renderSheetRefBlock() {
    if (resolved.sheetReferences.length === 0) return null;
    return (
      <div className="overlay-ref">
        {resolved.sheetReferences.slice(0, 1).map((ref) => (
          <div key={`${ref.sheetId}-${ref.entry.enemyChampion}`}>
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

  const compactBlocks = resolveCompactStackBlocks({
    hasMatchupContent,
    enemyBody,
    selfBody,
    sheetCount: resolved.sheetReferences.length,
  });
  const hasAnyAllStack = hasAnyOverlayContent;

  const canEditCurrentScope =
    (activeScope === 'matchup' && Boolean(myChamp && enemyChamp)) ||
    (activeScope === 'self' && Boolean(myChamp)) ||
    (activeScope === 'enemy' && Boolean(enemyChamp));

  const opacityPercent = Math.round(appearance.opacity * 100);

  return (
    <div
      className={`overlay-root ${unlocked ? 'unlocked' : 'locked'} ${
        appearance.needsTextShadow ? 'low-opacity' : ''
      } ${appearance.isForcedEmptyTranslucent ? 'empty-translucent' : ''}`}
      style={
        {
          backgroundColor: appearance.backgroundColor,
          '--overlay-font-size': `${fontSize}px`,
        } as React.CSSProperties
      }
      onDoubleClick={() => {
        if (!unlocked) {
          void handleUnlockForEdit().catch(() => {});
        }
      }}
    >
      {unlocked ? (
        /* ==================== EDIT MODE ==================== */
        <div className="overlay-edit-shell">
          {/* Single integrated drag toolbar: short 3-color scope tabs + opacity stepper + Lock */}
          <div className="overlay-edit-bar" data-tauri-drag-region>
            <div className="overlay-scope-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'matchup'}
                className={`overlay-scope-tab scope-matchup ${activeScope === 'matchup' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('matchup').catch(() => {})}
              >
                {m.overlayShortMatchup}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'enemy'}
                className={`overlay-scope-tab scope-enemy ${activeScope === 'enemy' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('enemy').catch(() => {})}
              >
                {m.overlayShortEnemy}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === 'self'}
                className={`overlay-scope-tab scope-self ${activeScope === 'self' ? 'active' : ''}`}
                onClick={() => void handleSwitchScope('self').catch(() => {})}
              >
                {m.overlayShortSelf}
              </button>
            </div>

            <div className="overlay-edit-actions">
              <div
                className="overlay-opacity-stepper"
                role="group"
                aria-label={m.overlayOpacityAria}
              >
                <button
                  type="button"
                  className="overlay-mini-btn"
                  onClick={() => void handleAdjustOpacity(-0.1).catch(() => {})}
                  disabled={opacityPercent <= 30}
                  aria-label="Decrease opacity"
                >
                  -
                </button>
                <span className="overlay-opacity-val">{opacityPercent}%</span>
                <button
                  type="button"
                  className="overlay-mini-btn"
                  onClick={() => void handleAdjustOpacity(0.1).catch(() => {})}
                  disabled={opacityPercent >= 100}
                  aria-label="Increase opacity"
                >
                  +
                </button>
              </div>

              {activeScope === 'matchup' && canEditCurrentScope && (
                <button
                  type="button"
                  className="btn btn-xs overlay-tpl-btn"
                  onClick={handleInsertTemplate}
                >
                  {m.overlayTemplateShort}
                </button>
              )}

              <button
                type="button"
                className="btn btn-xs btn-primary"
                onClick={() => void handleLockAndView().catch(() => {})}
              >
                {m.overlayBtnLock}
              </button>
            </div>
          </div>

          {/* Single-line horizontally scrollable enemy selector (never wraps onto 2 lines) */}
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

          {/* Compact 1-line truncated quick note preview in edit mode */}
          {activeScope === 'matchup' && firstQuickText && (
            <div className="overlay-quick overlay-quick-singleline" title={firstQuickText}>
              {firstQuickText}
            </div>
          )}

          {hasMatchupPair ? (
            <textarea
              ref={textareaRef}
              className={`overlay-textarea overlay-textarea-${activeScope}`}
              aria-label={memoLabels[activeScope]}
              value={draftText}
              disabled={!canEditCurrentScope}
              onChange={(e) => handleDraftChange(e.target.value)}
              onBlur={() => void flushSaveDraft().catch(() => {})}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleLockAndView().catch(() => {});
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  void handleLockAndView().catch(() => {});
                }
              }}
              placeholder={m.overlayInlinePlaceholder}
            />
          ) : (
            <div className="overlay-empty overlay-waiting-box" data-tauri-drag-region>
              {m.overlayWaiting}
            </div>
          )}

          {/* Slim bottom subject & autosave status bar */}
          <div className="overlay-edit-footer">
            <span className={`overlay-footer-subject subject-${activeScope}`}>
              {memoLabels[activeScope]}
            </span>
            <span className="overlay-footer-status">
              {saveStatus === 'saving' ? (
                m.autosaveSaving
              ) : saveStatus === 'saved' ? (
                <span className="overlay-saved-inline">
                  <OverlayCheckIcon />
                  {m.autosaveSaved}
                </span>
              ) : (
                m.overlayEscHint
              )}
            </span>
          </div>

          {saveError && (
            <div className="error-text" role="alert">
              {saveError}
            </div>
          )}
        </div>
      ) : (
        /* ==================== VIEW MODE (LOCKED / MINIMAL NOISE) ==================== */
        <>
          {/* Hover-only drag & edit hint bar (120ms fade, zero noise when idle) */}
          <div className="overlay-hover-bar" data-tauri-drag-region>
            <span className="overlay-hover-grip" data-tauri-drag-region aria-hidden="true">
              ::
            </span>
            <span className="overlay-hover-matchup" data-tauri-drag-region>
              {memoLabels.matchup}
            </span>
            {lockShortcut && (
              <span className="overlay-key-hint">
                {fmt(m.overlayEditKeyHint, { shortcut: lockShortcut })}
              </span>
            )}
          </div>

          <div className="overlay-locked-body">
            {!hasMatchupPair ? (
              <div className="overlay-empty overlay-empty-compact">{m.overlayWaiting}</div>
            ) : appearance.isForcedEmptyTranslucent && !scopePreview ? (
              <div className="overlay-empty overlay-empty-compact" title={emptyHintText}>
                {emptyHintText}
              </div>
            ) : (
              <>
                {layout === 'matchup_only' &&
                  (hasMatchupContent
                    ? renderMatchupCard(false, true)
                    : resolved.sheetReferences.length > 0
                      ? renderSheetRefBlock()
                      : renderMatchupCard(true, true))}

                {layout === 'compact_stack' && (
                  <>
                    {compactBlocks.map((block) => {
                      if (block === 'matchup') {
                        return <div key="matchup">{renderMatchupCard(false, true)}</div>;
                      }
                      if (block === 'enemy') {
                        return <div key="enemy">{renderEnemyCard(false, true)}</div>;
                      }
                      if (block === 'self') {
                        return <div key="self">{renderSelfCard(false, true)}</div>;
                      }
                      if (block === 'sheet') {
                        return <div key="sheet">{renderSheetRefBlock()}</div>;
                      }
                      return (
                        <div key="empty" className="overlay-empty">
                          {emptyQuickHintText}
                        </div>
                      );
                    })}
                  </>
                )}

                {layout === 'all_stack' && (
                  <>
                    {!hasAnyAllStack ? (
                      <div className="overlay-empty">{emptyQuickHintText}</div>
                    ) : (
                      <>
                        {hasMatchupContent && renderMatchupCard(false, false)}
                        {enemyBody && renderEnemyCard(false, false)}
                        {selfBody && renderSelfCard(false, false)}
                        {resolved.sheetReferences.length > 0 && renderSheetRefBlock()}
                      </>
                    )}
                  </>
                )}

                {layout === 'tabs' && (
                  <>
                    <div className="overlay-tabs-strip">
                      <span
                        className={`overlay-tab-item tab-matchup ${
                          activeScope === 'matchup' ? 'active' : ''
                        }`}
                      >
                        {m.overlayShortMatchup}
                      </span>
                      <span
                        className={`overlay-tab-item tab-enemy ${
                          activeScope === 'enemy' ? 'active' : ''
                        }`}
                      >
                        {m.overlayShortEnemy}
                      </span>
                      <span
                        className={`overlay-tab-item tab-self ${
                          activeScope === 'self' ? 'active' : ''
                        }`}
                      >
                        {m.overlayShortSelf}
                      </span>
                      {cycleShortcut && (
                        <span className="overlay-cycle-hint">{cycleShortcut}</span>
                      )}
                    </div>

                    {activeScope === 'matchup' && renderMatchupCard(true, false)}
                    {activeScope === 'enemy' && renderEnemyCard(true, false)}
                    {activeScope === 'self' && renderSelfCard(true, false)}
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
