import { useEffect } from 'react';
import { fmt, getMessages } from '../lib/i18n';
import type { Language, OverlaySettings } from '../types';

export interface TutorialModalProps {
  open: boolean;
  step: number;
  lang: Language;
  settings: OverlaySettings;
  onStepChange: (nextStep: number) => void;
  onClose: () => void;
  onTryDemo: () => void;
}

const TOTAL_STEPS = 3;

function TutorialCheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

export function TutorialModal({
  open,
  step,
  lang,
  settings,
  onStepChange,
  onClose,
  onTryDemo,
}: TutorialModalProps) {
  const m = getMessages(lang);
  const clampedStep = Math.min(TOTAL_STEPS - 1, Math.max(0, step));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight' && clampedStep < TOTAL_STEPS - 1) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          onStepChange(clampedStep + 1);
        }
      } else if (e.key === 'ArrowLeft' && clampedStep > 0) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          onStepChange(clampedStep - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, clampedStep, onClose, onStepChange]);

  if (!open) return null;

  const peekKey = (settings.peekShortcut ?? '').trim() || m.shortcutStatusUnset;
  const lockKey = (settings.lockShortcut ?? '').trim() || m.shortcutStatusUnset;
  const cycleKey = (settings.cycleScopeShortcut ?? '').trim() || m.shortcutStatusUnset;

  const shortcutItems = [
    { label: m.labelPeekHotkey, value: peekKey },
    { label: m.labelLockHotkey, value: lockKey },
    { label: m.labelCycleScopeHotkey, value: cycleKey },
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
        {/* Top Progress & Close */}
        <div className="tutorial-header">
          <div className="tutorial-progress-group">
            <span className="tutorial-step-counter">
              {fmt(m.tutorialStepCounter, { current: clampedStep + 1, total: TOTAL_STEPS })}
            </span>
            <div className="tutorial-progress-bars" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className={`tutorial-progress-seg ${idx <= clampedStep ? 'active' : ''}`}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn-icon tutorial-close-btn"
            aria-label={m.tutorialBtnCloseAria}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* Step Content */}
        <div className="tutorial-body">
          {clampedStep === 0 && (
            <div className="tutorial-step">
              <h2 className="tutorial-title">{m.tutorialStep1Title}</h2>
              <p className="tutorial-desc">{m.tutorialStep1Desc}</p>

              <div className="tutorial-visual-grid">
                {/* Mini LoL Video Settings Card */}
                <div className="tutorial-diagram-card">
                  <div className="tutorial-diagram-head">{m.tutorialStep1DiagramClient}</div>
                  <div className="tutorial-diagram-sub">{m.tutorialStep1DiagramMenu}</div>
                  <div className="tutorial-mode-list">
                    <div className="tutorial-mode-row recommended">
                      <span className="tutorial-mode-name">
                        <TutorialCheckIcon />
                        <span>{m.tutorialStep1DiagramBorderless}</span>
                      </span>
                      <span className="tutorial-mode-tag tag-ok">
                        {m.tutorialStep1DiagramRecommended}
                      </span>
                    </div>
                    <div className="tutorial-mode-row muted">
                      <span className="tutorial-mode-name">
                        {m.tutorialStep1DiagramFullscreen}
                      </span>
                      <span className="tutorial-mode-tag tag-muted">
                        {m.tutorialStep1DiagramHidden}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mini Screen Placement Wireframe */}
                <div className="tutorial-diagram-card">
                  <div className="tutorial-diagram-head">{m.tutorialStep1DiagramScreen}</div>
                  <div className="tutorial-screen-mock" aria-hidden="true">
                    <div className="mock-hud mock-practice">
                      {m.tutorialStep1DiagramPracticeTool}
                    </div>
                    <div className="mock-hud mock-overlay">
                      {m.tutorialStep1DiagramOverlay}
                    </div>
                    <div className="mock-hud mock-minimap">
                      {m.tutorialStep1DiagramMinimap}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {clampedStep === 1 && (
            <div className="tutorial-step">
              <h2 className="tutorial-title">{m.tutorialStep2Title}</h2>
              <p className="tutorial-desc">{m.tutorialStep2Desc}</p>

              <div className="tutorial-anchor-list">
                <div className="tutorial-anchor-item anchor-matchup">
                  <span className="scope-chip scope-chip-matchup">{m.sidebarNavMatchup}</span>
                  <span className="tutorial-anchor-copy">{m.tutorialStep2MatchupDesc}</span>
                </div>
                <div className="tutorial-anchor-item anchor-enemy">
                  <span className="scope-chip scope-chip-enemy">{m.sidebarNavEnemy}</span>
                  <span className="tutorial-anchor-copy">{m.tutorialStep2EnemyDesc}</span>
                </div>
                <div className="tutorial-anchor-item anchor-self">
                  <span className="scope-chip scope-chip-self">{m.sidebarNavSelf}</span>
                  <span className="tutorial-anchor-copy">{m.tutorialStep2SelfDesc}</span>
                </div>
              </div>

              <div className="tutorial-autosave-note">
                <TutorialCheckIcon />
                <span>{m.tutorialStep2AutoSaveNote}</span>
              </div>
            </div>
          )}

          {clampedStep === 2 && (
            <div className="tutorial-step">
              <h2 className="tutorial-title">{m.tutorialStep3Title}</h2>
              <p className="tutorial-desc">{m.tutorialStep3Desc}</p>

              <div className="tutorial-shortcut-list">
                {shortcutItems.map((item) => (
                  <div key={item.label} className="tutorial-shortcut-row">
                    <span className="tutorial-shortcut-label">{item.label}</span>
                    <kbd className="shortcut-kbd">{item.value}</kbd>
                  </div>
                ))}
              </div>

              <p className="tutorial-hint-line">{m.tutorialStep3Hint}</p>

              <div className="tutorial-demo-box">
                <div className="tutorial-demo-copy">
                  <div className="tutorial-demo-title">{m.tutorialStep3DemoTitle}</div>
                  <div className="tutorial-demo-desc">{m.tutorialStep3DemoDesc}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-shrink"
                  onClick={onTryDemo}
                >
                  {m.tutorialStep3DemoBtn}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="tutorial-footer">
          <button type="button" className="btn-link" onClick={onClose}>
            {m.tutorialBtnSkip}
          </button>

          <div className="tutorial-footer-right">
            {clampedStep > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onStepChange(clampedStep - 1)}
              >
                {m.tutorialBtnBack}
              </button>
            )}
            {clampedStep < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onStepChange(clampedStep + 1)}
              >
                {m.tutorialBtnNext}
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                {m.tutorialBtnFinish}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
