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

  const settings = data?.settings ?? DEFAULT_APP_DATA.settings;
  const lang = resolveLanguage(settings.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const myChamp = matchState?.myChampion || 'Renekton';
  const enemyChamp = matchState?.selectedEnemy || matchState?.matchedEnemy || 'Sett';
  const myLabel = formatChampionName(myChamp, lang, 'compact');
  const enemyLabel = formatChampionName(enemyChamp, lang, 'compact');
  const enemies = Array.isArray(matchState?.enemies) ? matchState.enemies : [];

  const resolved = resolveMatchupDisplay(data, myChamp, enemyChamp);
  const personalNote = resolved.personalNote;
  const personalQuickNotes = Array.isArray(personalNote?.quickNotes) ? personalNote.quickNotes : [];
  const firstQuickText = (personalQuickNotes[0]?.text ?? '').trim();
  const lv1_3Text = (personalNote?.lv1_3 ?? '').trim();
  const keyThreatText = (personalNote?.keyThreat ?? '').trim();
  const winConText = (personalNote?.winCon ?? '').trim();
  const unlocked = !settings.locked;
  const opacity = Math.min(1, Math.max(0.3, settings.opacity ?? 0.88));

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

      {unlocked && enemies.length > 0 && (
        <div className="enemy-pills">
          {enemies.map((e) => (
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
      {resolved.hasPersonalContent && personalNote ? (
        <div className="overlay-section">
          {firstQuickText && <div className="overlay-quick">★ {firstQuickText}</div>}
          {lv1_3Text && (
            <div className="overlay-line">
              <span className="overlay-label">{m.overlayLabelLv1_3}</span>
              <span className="overlay-text">{lv1_3Text}</span>
            </div>
          )}
          {keyThreatText && (
            <div className="overlay-line">
              <span className="overlay-label overlay-label-threat">{m.overlayLabelThreat}</span>
              <span className="overlay-text">{keyThreatText}</span>
            </div>
          )}
          {winConText && (
            <div className="overlay-line">
              <span className="overlay-label overlay-label-win">{m.overlayLabelWin}</span>
              <span className="overlay-text">{winConText}</span>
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
