import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/tauriBridge';
import type { MatchEndedPayload } from '../types';

export function PostGameWindow() {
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
    let unlisten: (() => void) | undefined;

    void (async () => {
      const last = await api.getLastMatchEnded();
      if (last) {
        setPayload(last);
      }
      inputRef.current?.focus();
      unlisten = await api.listenMatchEnded((ev) => {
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
      unlisten?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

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
          {payload.myChampion} <span style={{ color: '#c8aa6e' }}>vs</span>{' '}
          {payload.enemyChampion}
        </span>
        <span className="badge badge-gold">
          {payload.isDemo ? 'Demo Post-Game' : '3s Quick Note'}
        </span>
      </div>

      <div className="postgame-prompt">
        vs {payload.enemyChampion}: One line you won&apos;t forget next time?
      </div>

      <input
        ref={inputRef}
        className="input"
        type="text"
        value={line}
        disabled={saving}
        onChange={(e) => setLine(e.target.value)}
        placeholder="e.g. Hold empowered W for Sett shield / Lv1は無理しない..."
        autoFocus
      />

      <div className="postgame-footer">
        <span>Enter to save to top of matchup · Esc to skip</span>
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setLine('');
              void api.hidePostgamePopup();
            }}
          >
            Esc
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  );
}
