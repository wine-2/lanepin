import { useEffect } from 'react';
import { fmt, getMessages } from '../lib/i18n';
import type { Language, OverlaySettings } from '../types';

export interface TutorialModalProps {
  open: boolean;
  lang: Language;
  settings: OverlaySettings;
  onClose: () => void;
  onTryDemo: () => void;
}

export function TutorialModal({
  open,
  lang,
  settings,
  onClose,
  onTryDemo,
}: TutorialModalProps) {
  const m = getMessages(lang);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const lockKey = (settings.lockShortcut ?? '').trim() || m.shortcutStatusUnset;
  const peekKey = (settings.peekShortcut ?? '').trim() || m.shortcutStatusUnset;

  const lines = [
    {
      num: '1',
      label: m.tutorialStep1Label,
      text: m.tutorialStep1Text,
    },
    {
      num: '2',
      label: m.tutorialStep2Label,
      text: m.tutorialStep2Text,
    },
    {
      num: '3',
      label: m.tutorialStep3Label,
      text: fmt(m.tutorialStep3Text, { lock: lockKey, peek: peekKey }),
    },
  ];

  return (
    <div
      className="tutorial-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="tutorial-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={m.tutorialDialogAria}
      >
        <div className="tutorial-header">
          <h2 className="tutorial-title">{m.tutorialTitle}</h2>
          <button
            type="button"
            className="btn-icon tutorial-close-btn"
            aria-label={m.tutorialBtnCloseAria}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <ol className="tutorial-simple-list">
          {lines.map((line) => (
            <li key={line.num} className="tutorial-simple-row">
              <span className="tutorial-step-num" aria-hidden="true">
                {line.num}
              </span>
              <div className="tutorial-simple-copy">
                <strong className="tutorial-simple-label">{line.label}</strong>
                <span className="tutorial-simple-text">{line.text}</span>
              </div>
            </li>
          ))}
        </ol>

        <div className="tutorial-footer">
          <button type="button" className="btn" onClick={onTryDemo}>
            {m.tutorialBtnDemo}
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {m.tutorialBtnStart}
          </button>
        </div>
      </div>
    </div>
  );
}
