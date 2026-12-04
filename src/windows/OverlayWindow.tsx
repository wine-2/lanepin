import { useEffect, useState } from 'react';
import { formatChampionName } from '../lib/champions';
import { fmt, getMessages, resolveLanguage } from '../lib/i18n';
import { resolveMatchupDisplay } from '../lib/notesLogic';
import { api } from '../lib/tauriBridge';
import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  type AppData,
  type MatchState,
} from '../types';

export function OverlayWindow() {
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [matchState, setMatchState] = useState<MatchState>(DEFAULT_MATCH_STATE);

  useEffect(() => {
    document.body.className = 'window-overlay';
    let unlistenData: (() => void) | undefined;
    let unlistenMatch: (() => void) | undefined;

    void (async () => {
      try {
        const [initialData, initialMatch] = await Promise.all([
          api.getAppData(),
          api.getMatchState(),
        ]);
        setData(initialData);
        setMatchState(initialMatch);
      } catch {
        // fallback defaults
      }
      unlistenData = await api.listenDataUpdated(setData);
      unlistenMatch = await api.listenMatchState(setMatchState);
    })();

    return () => {
      unlistenData?.();
      unlistenMatch?.();
    };
  }, []);

  const lang = resolveLanguage(data.settings.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const myChamp = matchState.myChampion || 'Renekton';
  const enemyChamp = matchState.selectedEnemy || matchState.matchedEnemy || 'Sett';
  const myLabel = formatChampionName(myChamp, lang, 'compact');
  const enemyLabel = formatChampionName(enemyChamp, lang, 'compact');

  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  const { settings } = data;
  const unlocked = !settings.locked;
  const opacity = Math.min(1, Math.max(0.3, settings.opacity));

  async function handleLockAndSave() {
    await api.saveOverlayBounds();
    const updated = await api.setOverlayLocked(true);
    setData(updated);
  }

  async function handleSwapEnemy(enemyName: string) {
    const updated = await api.selectEnemy(enemyName);
    setMatchState(updated);
  }

  return (
    <div
      className={`overlay-root ${unlocked ? 'unlocked' : ''}`}
      style={{ backgroundColor: `rgba(12, 15, 20, ${opacity})` }}
    >
      {unlocked && (
        <div className="overlay-unlock-bar" data-tauri-drag-region>
          <span data-tauri-drag-region>
            {fmt(m.overlayDragHint, { shortcut: settings.lockShortcut })}
          </span>
          <button type="button" className="btn btn-sm btn-primary" onClick={handleLockAndSave}>
            {m.overlayBtnLock}
          </button>
        </div>
      )}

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

      {unlocked && matchState.enemies.length > 0 && (
        <div className="enemy-pills">
          {matchState.enemies.map((e) => (
            <button
              key={e.championName}
              type="button"
              className={`enemy-pill ${e.championName === enemyChamp ? 'selected' : ''}`}
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              onClick={() => handleSwapEnemy(e.championName)}
            >
              {formatChampionName(e.championName, lang, 'compact')}
            </button>
          ))}
        </div>
      )}

      {/* Tier 1: Personal Notes — ALWAYS TOP PRIORITY */}
      {resolved.hasPersonalContent && resolved.personalNote ? (
        <div className="overlay-section">
          {resolved.personalNote.quickNotes.length > 0 && (
            <div className="overlay-quick">★ {resolved.personalNote.quickNotes[0].text}</div>
          )}
          {resolved.personalNote.lv1_3.trim() && (
            <div className="overlay-line">
              <span className="overlay-label">{m.overlayLabelLv1_3}</span>
              <span className="overlay-text">{resolved.personalNote.lv1_3}</span>
            </div>
          )}
          {resolved.personalNote.keyThreat.trim() && (
            <div className="overlay-line">
              <span className="overlay-label overlay-label-threat">{m.overlayLabelThreat}</span>
              <span className="overlay-text">{resolved.personalNote.keyThreat}</span>
            </div>
          )}
          {resolved.personalNote.winCon.trim() && (
            <div className="overlay-line">
              <span className="overlay-label overlay-label-win">{m.overlayLabelWin}</span>
              <span className="overlay-text">{resolved.personalNote.winCon}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="overlay-empty">
          {fmt(m.overlayNoPersonalNote, { my: myLabel, enemy: enemyLabel })}
        </div>
      )}

      {/* Tier 2: Public Sheet Reference (Optional, below personal notes) */}
      {resolved.sheetReferences.length > 0 && (
        <>
          <div className="overlay-divider" />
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
        </>
      )}
    </div>
  );
}
