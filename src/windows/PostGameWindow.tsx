import { useEffect, useRef, useState } from 'react';
import { formatChampionName, toCanonicalChampionName } from '../lib/champions';
import { fmt, getMessages, resolveLanguage } from '../lib/i18n';
import { api } from '../lib/tauriBridge';
import { DEFAULT_APP_DATA, type AppData, type MatchEndedPayload } from '../types';

export function PostGameWindow() {
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const [payload, setPayload] = useState<MatchEndedPayload>({
    myChampion: 'Renekton',
    enemyChampion: 'Sett',
    isDemo: true,
  });
  const [line, setLine] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.body.className = 'window-postgame';
    let disposed = false;
    let unlistenMatch: (() => void) | undefined;
    let unlistenData: (() => void) | undefined;

    void (async () => {
      try {
        // Register event listeners BEFORE initial IPC fetch so events are never missed.
        unlistenData = await api.listenDataUpdated((updated) => {
          if (!disposed) setData(updated);
        });
        unlistenMatch = await api.listenMatchEnded((ev) => {
          if (!disposed) {
            setPayload(ev);
            setLine('');
            window.setTimeout(() => inputRef.current?.focus(), 40);
          }
        });
      } catch {
        // Ignore transient event listener errors during startup
      }

      try {
        const [initialData, last] = await Promise.all([
          api.getAppData(),
          api.getLastMatchEnded(),
        ]);
        if (!disposed) {
          setData(initialData);
          if (last) {
            setPayload(last);
          }
        }
      } catch {
        // fallback defaults
      }
      if (!disposed) {
        inputRef.current?.focus();
      }
    })();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setLine('');
        void api.hidePostgamePopup();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      disposed = true;
      unlistenData?.();
      unlistenMatch?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const lang = resolveLanguage(data?.settings?.language);
  const m = getMessages(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const myLabel = formatChampionName(payload?.myChampion ?? '', lang, 'compact');
  const enemyLabel = formatChampionName(payload?.enemyChampion ?? '', lang, 'compact');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = line.trim();
    if (!trimmed) {
      await api.hidePostgamePopup();
      return;
    }
    setSaving(true);
    try {
      const canonMy = toCanonicalChampionName(payload.myChampion) || payload.myChampion;
      const canonEnemy = toCanonicalChampionName(payload.enemyChampion) || payload.enemyChampion;
      await api.appendQuickNote(canonMy, canonEnemy, trimmed);
      setLine('');
      await api.hidePostgamePopup();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="postgame-root" onSubmit={handleSubmit}>
      <div className="postgame-header" data-tauri-drag-region>
        <div className="postgame-matchup" data-tauri-drag-region>
          {myLabel} <span className="vs-sep">vs</span> {enemyLabel}
        </div>
        <span className="postgame-label">{m.postgameTitle}</span>
      </div>

      <div className="postgame-prompt">{fmt(m.postgamePrompt, { enemy: enemyLabel })}</div>

      <input
        ref={inputRef}
        className="input"
        type="text"
        value={line}
        disabled={saving}
        onChange={(e) => setLine(e.target.value)}
        placeholder={m.postgamePlaceholder}
        autoFocus
      />

      <div className="postgame-footer">
        <span className="postgame-hint">{m.postgameFooterHint}</span>
        <div className="postgame-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setLine('');
              void api.hidePostgamePopup();
            }}
          >
            {m.postgameBtnSkip}
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
            {saving ? m.postgameBtnSaving : m.postgameBtnSave}
          </button>
        </div>
      </div>
    </form>
  );
}
