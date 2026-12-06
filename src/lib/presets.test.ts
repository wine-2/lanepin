import { describe, expect, it } from 'vitest';
import { DEFAULT_OVERLAY_SETTINGS } from '../types';
import { applyPresetToSettings, OVERLAY_PRESETS, PRESET_ORDER } from './presets';

describe('overlay 3 presets logic', () => {
  it('defines recommended, minimal, and study presets with expected specs', () => {
    expect(PRESET_ORDER).toEqual(['recommended', 'minimal', 'study']);

    expect(OVERLAY_PRESETS.recommended).toMatchObject({
      mode: 'pin',
      overlayLayout: 'compact_stack',
      fontSize: 12,
      opacity: 0.88,
      width: 360,
    });
    expect(OVERLAY_PRESETS.minimal).toMatchObject({
      mode: 'peek',
      overlayLayout: 'matchup_only',
      fontSize: 11,
      opacity: 0.82,
      width: 300,
    });
    expect(OVERLAY_PRESETS.study).toMatchObject({
      mode: 'pin',
      overlayLayout: 'all_stack',
      fontSize: 13,
      opacity: 0.92,
      width: 420,
    });
  });

  it('applies preset settings while preserving position, shortcuts, language, and onboarding state', () => {
    const customCurrent = {
      ...DEFAULT_OVERLAY_SETTINGS,
      x: 150,
      y: 220,
      locked: false,
      peekShortcut: 'Alt+P',
      lockShortcut: 'Alt+K',
      cycleScopeShortcut: 'Alt+C',
      language: 'ja' as const,
      onboardingDismissed: true,
    };

    const minimal = applyPresetToSettings(customCurrent, 'minimal');
    expect(minimal.preset).toBe('minimal');
    expect(minimal.mode).toBe('peek');
    expect(minimal.overlayLayout).toBe('matchup_only');
    expect(minimal.fontSize).toBe(11);
    expect(minimal.opacity).toBe(0.82);
    expect(minimal.width).toBe(300);
    // Preserved user preferences
    expect(minimal.x).toBe(150);
    expect(minimal.y).toBe(220);
    expect(minimal.locked).toBe(false);
    expect(minimal.peekShortcut).toBe('Alt+P');
    expect(minimal.lockShortcut).toBe('Alt+K');
    expect(minimal.cycleScopeShortcut).toBe('Alt+C');
    expect(minimal.language).toBe('ja');
    expect(minimal.onboardingDismissed).toBe(true);

    const study = applyPresetToSettings(minimal, 'study');
    expect(study.preset).toBe('study');
    expect(study.mode).toBe('pin');
    expect(study.overlayLayout).toBe('all_stack');
    expect(study.fontSize).toBe(13);
    expect(study.opacity).toBe(0.92);
    expect(study.width).toBe(420);
  });
});
