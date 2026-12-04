import { useEffect, useRef, useState } from 'react';
import { formatChampionName } from '../lib/champions';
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
    let unlistenMatch: (() => void) | undefined;
    let unlistenData: (() => void) | undefined;

    void (async () => {
      try {
        const [initialData, last] = await Promise.all([
          api.getAppData(),
          api.getLastMatchEnded(),
        ]);
        setData(initialData);
        if (last) {
          setPayload(last);
        }
      } catch {
        // fallback defaults
      }
      inputRef.current?.focus();
      unlistenData = await api.listenDataUpdated(setData);
      unlistenMatch = await api.listenMatchEnded((ev) => {
        setPayload(ev);
        setLine('');
        setTimeout(() => inputRef.current?.focus(), 40);
      });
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
      await api.appendQuickNote(payload.myChampion, payload.enemyChampion, trimmed);
      setLine('');
      await api.hidePostgamePopup();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="postgame-root" onSubmit={handleSubmit}>
      <div className="postgame-title" data-tauri-drag-region>
        <span>
          {myLabel} <span style={{ color: '#c8aa6e' }}>vs</span> {enemyLabel}
        </span>
        <span className="badge badge-gold">
          {payload.isDemo ? m.postgameBadgeDemo : m.postgameBadgeLive}
        </span>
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
        <span>{m.postgameFooterHint}</span>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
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
