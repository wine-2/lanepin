import { useEffect, useState } from 'react';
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

  const myChamp = matchState.myChampion || 'Renekton';
  const enemyChamp = matchState.selectedEnemy || matchState.matchedEnemy || 'Sett';
  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  const { settings } = data;
  const unlocked = !settings.locked;
  const opacity = Math.min(1, Math.max(0.3, settings.opacity));

  async function handleLockAndSave() {
    await api.saveOverlayBounds();
    await api.setOverlayLocked(true);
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
            Drag to move · Press {settings.lockShortcut} to Lock
          </span>
          <button className="btn btn-sm btn-primary" onClick={handleLockAndSave}>
            Lock
          </button>
        </div>
      )}

      <div className="overlay-header" data-tauri-drag-region={unlocked ? '' : undefined}>
        <div className="overlay-matchup" data-tauri-drag-region={unlocked ? '' : undefined}>
          {myChamp} <span>vs</span> {enemyChamp}
        </div>
        <div className="row" style={{ gap: 4 }}>
          {matchState.isDemo && <span className="badge badge-cyan">DEMO</span>}
          <span className="badge badge-gold">{settings.mode.toUpperCase()}</span>
        </div>
      </div>

      {unlocked && matchState.enemies.length > 0 && (
        <div className="enemy-pills">
          {matchState.enemies.map((e) => (
            <button
              key={e.championName}
              className={`enemy-pill ${e.championName === enemyChamp ? 'selected' : ''}`}
              style={{ padding: '2px 7px', fontSize: 10.5 }}
              onClick={() => handleSwapEnemy(e.championName)}
            >
              {e.championName}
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
              <span className="overlay-label">Lv1–3</span>
              {resolved.personalNote.lv1_3}
            </div>
          )}
          {resolved.personalNote.keyThreat.trim() && (
            <div className="overlay-line">
              <span className="overlay-label">Threat</span>
              {resolved.personalNote.keyThreat}
            </div>
          )}
          {resolved.personalNote.winCon.trim() && (
            <div className="overlay-line">
              <span className="overlay-label">Win</span>
              {resolved.personalNote.winCon}
            </div>
          )}
        </div>
      ) : (
        <div className="overlay-ref" style={{ color: '#94a3b8' }}>
          No personal note for {myChamp} vs {enemyChamp} yet.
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
                  REF: {ref.author || ref.sheetName}
                  {ref.patch ? ` · Patch ${ref.patch}` : ''}
                  {ref.entry.difficulty ? ` · ${ref.entry.difficulty}` : ''}
                </div>
                <div>{ref.entry.notes}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
