import { describe, expect, it } from 'vitest';
import { DEFAULT_OVERLAY_SETTINGS } from '../types';
import { applyPresetToSettings, OVERLAY_PRESETS, PRESET_ORDER } from './presets';

describe('overlay 3 presets logic', () => {
  it('defines recommended, minimal, and study presets with integer font sizes and no emoji icons', () => {
    expect(PRESET_ORDER).toEqual(['recommended', 'minimal', 'study']);

    expect(OVERLAY_PRESETS.recommended).toMatchObject({
      mode: 'pin',
      overlayLayout: 'compact_stack',
      fontSize: 13,
      opacity: 0.96,
      width: 360,
    });
    expect(OVERLAY_PRESETS.minimal).toMatchObject({
      mode: 'peek',
      overlayLayout: 'matchup_only',
      fontSize: 12,
      opacity: 0.82,
      width: 300,
    });
    expect(OVERLAY_PRESETS.study).toMatchObject({
      mode: 'pin',
      overlayLayout: 'all_stack',
      fontSize: 14,
      opacity: 0.92,
      width: 420,
    });

    for (const id of PRESET_ORDER) {
      expect('icon' in OVERLAY_PRESETS[id]).toBe(false);
    }
  });

  it('applies preset settings while preserving position, shortcuts, language, and champ-select toggle', () => {
    const customCurrent = {
      ...DEFAULT_OVERLAY_SETTINGS,
      x: 150,
      y: 220,
      clickThroughLock: true,
      locked: false,
      peekShortcut: 'F6',
      lockShortcut: 'F7',
      cycleScopeShortcut: 'F8',
      language: 'ja' as const,
      enableChampSelectDetection: true,
    };

    const minimal = applyPresetToSettings(customCurrent, 'minimal');
    expect(minimal.preset).toBe('minimal');
    expect(minimal.mode).toBe('peek');
    expect(minimal.overlayLayout).toBe('matchup_only');
    expect(minimal.fontSize).toBe(12);
    expect(minimal.opacity).toBe(0.82);
    expect(minimal.width).toBe(300);
    // Preserved user preferences
    expect(minimal.x).toBe(150);
    expect(minimal.y).toBe(220);
    expect(minimal.locked).toBe(false);
    expect(minimal.clickThroughLock).toBe(true);
    expect(minimal.peekShortcut).toBe('F6');
    expect(minimal.lockShortcut).toBe('F7');
    expect(minimal.cycleScopeShortcut).toBe('F8');
    expect(minimal.language).toBe('ja');
    expect(minimal.enableChampSelectDetection).toBe(true);

    const study = applyPresetToSettings(minimal, 'study');
    expect(study.preset).toBe('study');
    expect(study.mode).toBe('pin');
    expect(study.overlayLayout).toBe('all_stack');
    expect(study.fontSize).toBe(14);
    expect(study.opacity).toBe(0.92);
    expect(study.width).toBe(420);
  });
});
