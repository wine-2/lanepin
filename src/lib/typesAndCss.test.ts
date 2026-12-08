import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  DEFAULT_MATCH_STATE,
  DEFAULT_OVERLAY_SETTINGS,
  type MatchState,
} from '../types';

describe('v0.4.2 version, settings defaults, and MatchState types', () => {
  it('uses v0.4.2 defaults with right-middle placement, Ctrl+Shift+1/2/3 shortcuts, tutorialCompleted false, and champ_select opt-in false', () => {
    expect(APP_VERSION).toBe('0.4.2');
    expect(DEFAULT_OVERLAY_SETTINGS.x).toBe(1536);
    expect(DEFAULT_OVERLAY_SETTINGS.y).toBe(140);
    expect(DEFAULT_OVERLAY_SETTINGS.peekShortcut).toBe('Ctrl+Shift+1');
    expect(DEFAULT_OVERLAY_SETTINGS.lockShortcut).toBe('Ctrl+Shift+2');
    expect(DEFAULT_OVERLAY_SETTINGS.cycleScopeShortcut).toBe('Ctrl+Shift+3');
    expect(DEFAULT_OVERLAY_SETTINGS.fontSize).toBe(13);
    expect(DEFAULT_OVERLAY_SETTINGS.opacity).toBe(0.96);
    expect(DEFAULT_OVERLAY_SETTINGS.clickThroughLock).toBe(false);
    expect(DEFAULT_OVERLAY_SETTINGS.locked).toBe(false);
    expect(DEFAULT_OVERLAY_SETTINGS.enableChampSelectDetection).toBe(false);
    expect(DEFAULT_OVERLAY_SETTINGS.onboardingDismissed).toBe(true);
    expect(DEFAULT_OVERLAY_SETTINGS.tutorialCompleted).toBe(false);
  });

  it('supports champ_select status on MatchState', () => {
    const cs: MatchState = {
      ...DEFAULT_MATCH_STATE,
      status: 'champ_select',
      myChampion: 'Renekton',
      myPosition: 'TOP',
      matchedEnemy: 'Sett',
      selectedEnemy: 'Sett',
      enemies: [
        {
          championName: 'Sett',
          position: 'TOP',
          summonerName: '',
          team: 'ENEMY',
          isActivePlayer: false,
        },
      ],
    };
    expect(cs.status).toBe('champ_select');
    expect(cs.enemies[0].summonerName).toBe('');
  });
});

describe('Modern Hextech v0.4.2 stylesheet and anti-AI rules', () => {
  it('forbids 700/800 weights, gradients, backdrop-filter, 999px pills, and subpixel font sizes', async () => {
    const fsModuleName = 'node:fs';
    const fs = (await import(/* @vite-ignore */ fsModuleName)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const stylesCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf-8');

    expect(stylesCss.length).toBeGreaterThan(1000);
    expect(stylesCss).not.toMatch(/font-weight:\s*(700|800)\b/);
    expect(stylesCss).not.toMatch(/linear-gradient\s*\(/);
    expect(stylesCss).not.toMatch(/radial-gradient\s*\(/);
    expect(stylesCss).not.toMatch(/backdrop-filter\s*:/);
    expect(stylesCss).not.toMatch(/border-radius:\s*999px/);
    expect(stylesCss).not.toMatch(/-webkit-font-smoothing\s*:/);
    expect(stylesCss).not.toMatch(/font-size:\s*\d+\.5px/);
    expect(stylesCss).toContain('Segoe UI Variable Text');
    expect(stylesCss).toContain('tabular-nums');
    // Option A Modern Hextech Deep Navy + 3 semantic color anchors
    expect(stylesCss).toContain('#0c121c');
    expect(stylesCss).toContain('#131d2b');
    expect(stylesCss).toContain('#e0b86a');
    expect(stylesCss).toContain('#e86570');
    expect(stylesCss).toContain('#4ca6ee');
    // Dark file selector button styling
    expect(stylesCss).toContain('::file-selector-button');
    // Forced empty translucency removed in v0.4.2
    expect(stylesCss).not.toContain('empty-translucent');
  });
});
