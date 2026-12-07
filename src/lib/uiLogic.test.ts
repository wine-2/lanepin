import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, DEFAULT_MATCH_STATE, type AppData } from '../types';
import {
  buildSheetPreviewRows,
  classifyShortcutSlotState,
  computeOverlayAppearance,
  getChampionMonogram,
  getInitialChampionSelection,
  getRelatedMatchupsForChampion,
  resolveCompactStackBlocks,
  searchAllCategories,
} from './uiLogic';

function makeSampleData(): AppData {
  return {
    ...structuredClone(DEFAULT_APP_DATA),
    notes: {
      'renekton::sett': {
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: '強化WでWシールドを割る',
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes: [{ text: 'E2で真ダメージ中心を避ける', createdAt: '1700000100' }],
        updatedAt: '1700000200',
      },
      'renekton::darius': {
        myChampion: 'Renekton',
        enemyChampion: 'Darius',
        body: 'Lv1は殴り合わない',
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes: [],
        updatedAt: '1700000150',
      },
      'ornn::sett': {
        myChampion: 'Ornn',
        enemyChampion: 'Sett',
        body: 'Qスロウで距離を取る',
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes: [],
        updatedAt: '1700000100',
      },
    },
    enemyNotes: {
      sett: {
        champion: 'Sett',
        body: 'Wの中心は必ず横ステップ',
        updatedAt: '1700000300',
      },
    },
    selfNotes: {
      renekton: {
        champion: 'Renekton',
        body: '怒り50以上を維持してショートトレード',
        updatedAt: '1700000250',
      },
    },
  };
}

describe('classifyShortcutSlotState (duplicate vs external conflict)', () => {
  it('distinguishes unset, active, in-app duplicate, and external app conflict', () => {
    expect(
      classifyShortcutSlotState('', { shortcut: '', registered: false, error: null }),
    ).toBe('unset');

    expect(
      classifyShortcutSlotState('Ctrl+Shift+1', {
        shortcut: 'Ctrl+Shift+1',
        registered: true,
        error: null,
      }),
    ).toBe('active');

    expect(
      classifyShortcutSlotState('Ctrl+Shift+2', {
        shortcut: 'Ctrl+Shift+2',
        registered: false,
        error: "Duplicate shortcut 'Ctrl+Shift+2'",
      }),
    ).toBe('duplicate');

    expect(
      classifyShortcutSlotState('Ctrl+Shift+2', {
        shortcut: 'Ctrl+Shift+2',
        registered: false,
        error: 'HotKey already registered by another process',
      }),
    ).toBe('conflict');
  });
});

describe('resolveCompactStackBlocks (standard preset shows enemy counter too)', () => {
  it('returns Matchup -> Enemy -> Self when all three slots have content', () => {
    expect(
      resolveCompactStackBlocks({
        hasMatchupContent: true,
        enemyBody: 'セトWに注意',
        selfBody: '怒り50維持',
        sheetCount: 1,
      }),
    ).toEqual(['matchup', 'enemy', 'self']);
  });

  it('shows Enemy Counter even when Matchup and Self are empty', () => {
    expect(
      resolveCompactStackBlocks({
        hasMatchupContent: false,
        enemyBody: 'セトWの中央を避ける',
        selfBody: '',
        sheetCount: 0,
      }),
    ).toEqual(['enemy']);
  });

  it('falls back to sheet reference or empty hint when all personal slots are empty', () => {
    expect(
      resolveCompactStackBlocks({
        hasMatchupContent: false,
        enemyBody: '',
        selfBody: '',
        sheetCount: 2,
      }),
    ).toEqual(['sheet']);

    expect(
      resolveCompactStackBlocks({
        hasMatchupContent: false,
        enemyBody: '',
        selfBody: '',
        sheetCount: 0,
      }),
    ).toEqual(['empty']);
  });
});

describe('searchAllCategories (cross-category search counts)', () => {
  it('returns real-time hit counts across matchup, enemy, and self categories', () => {
    const data = makeSampleData();
    const res = searchAllCategories(data.notes, data.enemyNotes, data.selfNotes, 'せと');
    expect(res.counts).toEqual({
      matchup: 2, // Renekton vs Sett, Ornn vs Sett
      enemy: 1, // Sett counter
      self: 0,
    });
  });

  it('matches body text keywords across categories', () => {
    const data = makeSampleData();
    const res = searchAllCategories(data.notes, data.enemyNotes, data.selfNotes, '怒り50');
    expect(res.counts).toEqual({
      matchup: 0,
      enemy: 0,
      self: 1,
    });
  });
});

describe('getRelatedMatchupsForChampion', () => {
  it('finds related matchups for an enemy champion and for a self champion', () => {
    const data = makeSampleData();
    const forEnemy = getRelatedMatchupsForChampion(data.notes, 'Sett', 'enemy');
    expect(forEnemy.map((n) => `${n.myChampion} vs ${n.enemyChampion}`)).toEqual([
      'Renekton vs Sett',
      'Ornn vs Sett',
    ]);

    const forSelf = getRelatedMatchupsForChampion(data.notes, 'Renekton', 'self');
    expect(forSelf.map((n) => `${n.myChampion} vs ${n.enemyChampion}`)).toEqual([
      'Renekton vs Sett',
      'Renekton vs Darius',
    ]);
  });
});

describe('getInitialChampionSelection (no forced Renekton vs Sett on empty startup)', () => {
  it('returns empty champions when user has zero notes and no active match', () => {
    const sel = getInitialChampionSelection(structuredClone(DEFAULT_APP_DATA), DEFAULT_MATCH_STATE);
    expect(sel).toEqual({ myChamp: '', enemyChamp: '' });
  });

  it('prefers active match champions when in_game or champ_select', () => {
    const sel = getInitialChampionSelection(makeSampleData(), {
      ...DEFAULT_MATCH_STATE,
      status: 'in_game',
      myChampion: 'Aatrox',
      selectedEnemy: 'Fiora',
    });
    expect(sel).toEqual({ myChamp: 'Aatrox', enemyChamp: 'Fiora' });
  });

  it('selects most recently updated matchup note on idle startup when notes exist', () => {
    const sel = getInitialChampionSelection(makeSampleData(), DEFAULT_MATCH_STATE);
    expect(sel).toEqual({ myChamp: 'Renekton', enemyChamp: 'Sett' });
  });
});

describe('buildSheetPreviewRows', () => {
  it('maps up to 5 preview rows with default target champion applied', () => {
    const rows = [
      ['対面', '難易度', '対策メモ'],
      ['Sett', '互角', '強化Wでシールド破壊'],
      ['Darius', '不利', 'Lv1は我慢'],
      ['Jax', 'スキル', 'Eを見てからW'],
      ['Aatrox', '有利', 'Q1をEで潜る'],
      ['Fiora', 'スキル', 'Wパリィに注意'],
      ['Garen', '有利', 'パッシブを止める'],
    ];
    const preview = buildSheetPreviewRows(
      rows,
      { enemyCol: 0, difficultyCol: 1, notesCol: 2, myChampionCol: null },
      'Renekton',
      5,
    );
    expect(preview).toHaveLength(5);
    expect(preview[0]).toEqual({
      enemyChampion: 'Sett',
      myChampion: 'Renekton',
      difficulty: '互角',
      notes: '強化Wでシールド破壊',
    });
  });
});

describe('computeOverlayAppearance & getChampionMonogram', () => {
  it('enables subtle text-shadow only below 90% opacity and lightens unlocked background', () => {
    const highLocked = computeOverlayAppearance(0.96, false);
    expect(highLocked.needsTextShadow).toBe(false);
    expect(highLocked.backgroundColor).toBe('rgba(12, 18, 28, 0.96)');

    const lowLocked = computeOverlayAppearance(0.78, false);
    expect(lowLocked.needsTextShadow).toBe(true);
    expect(lowLocked.backgroundColor).toBe('rgba(12, 18, 28, 0.78)');

    const unlocked = computeOverlayAppearance(0.9, true);
    expect(unlocked.needsTextShadow).toBe(false);
    expect(unlocked.backgroundColor).toBe('rgba(19, 29, 43, 0.94)');
  });

  it('generates clean 2-character monograms', () => {
    expect(getChampionMonogram('Renekton')).toBe('RE');
    expect(getChampionMonogram('Lee Sin')).toBe('LS');
    expect(getChampionMonogram("K'Sante")).toBe('KS');
    expect(getChampionMonogram('')).toBe('?');
  });
});
