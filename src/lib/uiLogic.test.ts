import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APP_DATA,
  DEFAULT_MATCH_STATE,
  DEFAULT_SHORTCUT_STATUS,
  type AppData,
} from '../types';
import {
  buildSheetPreviewRows,
  classifyShortcutSlotState,
  computeOverlayAppearance,
  createNoteAutoSaveQueue,
  createPendingPatchAccumulator,
  getChampionMonogram,
  getInitialChampionSelection,
  getRelatedMatchupsForChampion,
  hasAnyOverlayMemoContent,
  loadInitialStartupState,
  resolveCompactStackBlocks,
  resolveLockHintDisplay,
  searchAllCategories,
  shouldAutoOpenTutorial,
  type SlotFlushSnapshot,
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

  it('preserves user configured opacity in locked view (no forced empty translucency) and detects empty memo content cleanly', () => {
    expect(
      hasAnyOverlayMemoContent({
        hasMatchupContent: false,
        enemyBody: '   ',
        selfBody: '',
        sheetCount: 0,
      }),
    ).toBe(false);
    expect(
      hasAnyOverlayMemoContent({
        hasMatchupContent: false,
        enemyBody: 'W中心を避ける',
        selfBody: '',
        sheetCount: 0,
      }),
    ).toBe(true);
    expect(
      hasAnyOverlayMemoContent({
        hasMatchupContent: false,
        enemyBody: '',
        selfBody: '',
        sheetCount: 1,
      }),
    ).toBe(true);

    // Locked view always keeps user configured 96% opacity (never forced to 0.32)
    const normalLocked = computeOverlayAppearance(0.96, false);
    expect(normalLocked.effectiveOpacity).toBe(0.96);
    expect(normalLocked.backgroundColor).toBe('rgba(12, 18, 28, 0.96)');
    expect(normalLocked.needsTextShadow).toBe(false);
    expect(normalLocked.opacity).toBe(0.96);

    // Users who explicitly lower opacity slider still get translucent background + subtle shadow
    const userTranslucent = computeOverlayAppearance(0.5, false);
    expect(userTranslucent.effectiveOpacity).toBe(0.5);
    expect(userTranslucent.backgroundColor).toBe('rgba(12, 18, 28, 0.5)');
    expect(userTranslucent.needsTextShadow).toBe(true);

    // Edit mode (unlocked) slightly raises contrast
    const editMode = computeOverlayAppearance(0.96, true);
    expect(editMode.effectiveOpacity).toBe(1);
    expect(editMode.backgroundColor).toBe('rgba(19, 29, 43, 1)');
  });

  it('auto-opens tutorial only for first-time users with zero notes and respects tutorialCompleted', () => {
    const fresh = structuredClone(DEFAULT_APP_DATA);
    expect(shouldAutoOpenTutorial(fresh)).toBe(true);

    // Once dismissed/completed, never auto-opens even with 0 notes
    fresh.settings.tutorialCompleted = true;
    expect(shouldAutoOpenTutorial(fresh)).toBe(false);

    // Existing users with saved notes or sheets are not interrupted even if tutorialCompleted is false/undefined
    const existingWithNotes = makeSampleData();
    existingWithNotes.settings.tutorialCompleted = false;
    expect(shouldAutoOpenTutorial(existingWithNotes)).toBe(false);

    const existingWithEnemyOnly = structuredClone(DEFAULT_APP_DATA);
    existingWithEnemyOnly.enemyNotes.sett = {
      champion: 'Sett',
      body: 'Dodge W',
      updatedAt: '1700000000',
    };
    expect(shouldAutoOpenTutorial(existingWithEnemyOnly)).toBe(false);
  });

  it('generates clean 2-character monograms', () => {
    expect(getChampionMonogram('Renekton')).toBe('RE');
    expect(getChampionMonogram('Lee Sin')).toBe('LS');
    expect(getChampionMonogram("K'Sante")).toBe('KS');
    expect(getChampionMonogram('')).toBe('?');
  });
});

describe('createNoteAutoSaveQueue (failure dirty preservation & external switch flush)', () => {
  it('preserves dirty state, reports error, blocks transitions on failure, and retries cleanly', async () => {
    const errors: Array<{ slot: string; err: unknown }> = [];
    const queue = createNoteAutoSaveQueue((slot, err) => errors.push({ slot, err }));

    queue.markDirty('matchup', '強化Wでシールド破壊', { my: 'Renekton', enemy: 'Sett' });
    expect(queue.isDirty('matchup')).toBe(true);

    // First flush rejects (e.g., AppData write error)
    const firstOk = await queue.flushSlot('matchup', async () => {
      throw new Error('Disk write denied');
    });
    expect(firstOk).toBe(false);
    expect(queue.isDirty('matchup')).toBe(true);
    expect(errors).toHaveLength(1);
    expect(errors[0].slot).toBe('matchup');

    // Retry succeeds and clears dirty
    const saved: SlotFlushSnapshot[] = [];
    const retryOk = await queue.flushAll(async (snap) => {
      saved.push(snap);
    });
    expect(retryOk).toBe(true);
    expect(queue.isDirty('matchup')).toBe(false);
    expect(saved).toEqual([
      {
        slot: 'matchup',
        target: { my: 'Renekton', enemy: 'Sett' },
        body: '強化Wでシールド破壊',
      },
    ]);
  });

  it('reports failure to a concurrent transition flush awaiting an in-flight save that rejects', async () => {
    const queue = createNoteAutoSaveQueue();
    queue.markDirty('enemy', 'セトWに注意', { my: 'Renekton', enemy: 'Sett' });

    let rejectSave!: (err: Error) => void;
    const p1 = queue.flushSlot(
      'enemy',
      () =>
        new Promise<void>((_, reject) => {
          rejectSave = reject;
        }),
    );
    // Second caller arrives while first save is still in-flight
    const p2 = queue.flushSlot('enemy', async () => {});

    await Promise.resolve();
    rejectSave(new Error('IO failure'));
    const [ok1, ok2] = await Promise.all([p1, p2]);
    expect(ok1).toBe(false);
    expect(ok2).toBe(false);
    expect(queue.isDirty('enemy')).toBe(true);
  });

  it('flushes pending draft to the ORIGINAL champions before an external live match switch', async () => {
    const queue = createNoteAutoSaveQueue();
    queue.markDirty('matchup', 'Lv1は我慢', { my: 'Renekton', enemy: 'Sett' });

    const persisted: SlotFlushSnapshot[] = [];
    const ok = await queue.flushAll(async (snap) => {
      persisted.push(snap);
    });
    expect(ok).toBe(true);
    expect(persisted).toEqual([
      {
        slot: 'matchup',
        target: { my: 'Renekton', enemy: 'Sett' },
        body: 'Lv1は我慢',
      },
    ]);

    // After flush completes, loading the newly matched pair does not lose the old edit
    queue.syncLoaded('matchup', 'Darius notes', { my: 'Renekton', enemy: 'Darius' });
    expect(queue.isDirty('matchup')).toBe(false);
    expect(queue.getDraft('matchup')).toBe('Darius notes');
  });
});

describe('createPendingPatchAccumulator (settings slider patch merging)', () => {
  it('merges fontSize and opacity adjusted within the same debounce window', () => {
    const acc = createPendingPatchAccumulator();
    acc.add({ fontSize: 16 });
    acc.add({ opacity: 0.8 });

    expect(acc.has('fontSize')).toBe(true);
    expect(acc.has('opacity')).toBe(true);

    const merged = acc.take();
    expect(merged).toEqual({ fontSize: 16, opacity: 0.8 });
    expect(acc.has('fontSize')).toBe(false);
    expect(acc.take()).toEqual({});
  });

  it('discards pending slider patches when cleared by a preset switch', () => {
    const acc = createPendingPatchAccumulator();
    acc.add({ opacity: 0.72 });
    acc.clear();
    expect(acc.take()).toEqual({});
  });
});

describe('resolveLockHintDisplay (click-through lock shortcut hint)', () => {
  it('shows active move/edit shortcut (Ctrl+Shift+2) when registered', () => {
    expect(
      resolveLockHintDisplay('Ctrl+Shift+2', {
        shortcut: 'Ctrl+Shift+2',
        registered: true,
        error: null,
      }),
    ).toEqual({ kind: 'active', shortcut: 'Ctrl+Shift+2' });
  });

  it('distinguishes unset and unavailable/duplicated lock shortcuts', () => {
    expect(
      resolveLockHintDisplay('', { shortcut: '', registered: false, error: null }),
    ).toEqual({ kind: 'unset' });

    expect(
      resolveLockHintDisplay('Ctrl+Shift+1', {
        shortcut: 'Ctrl+Shift+1',
        registered: false,
        error: "Duplicate shortcut 'Ctrl+Shift+1'",
      }),
    ).toEqual({ kind: 'unavailable', shortcut: 'Ctrl+Shift+1' });
  });
});

describe('loadInitialStartupState (resilient first-launch without error toasts)', () => {
  it('retries transient getAppData failures and succeeds silently', async () => {
    let calls = 0;
    const sample = makeSampleData();
    const logged: string[] = [];

    const result = await loadInitialStartupState({
      getAppData: async () => {
        calls += 1;
        if (calls < 2) throw new Error('IPC bridge warming up');
        return sample;
      },
      getMatchState: async () => DEFAULT_MATCH_STATE,
      getShortcutStatus: async () => DEFAULT_SHORTCUT_STATUS,
      delay: async () => {},
      onError: (ctx) => logged.push(ctx),
    });

    expect(calls).toBe(2);
    expect(result.data).toEqual(sample);
    expect(result.dataLoaded).toBe(true);
    expect(result.recoveredFromError).toBe(true);
    expect(logged).toEqual([]);
  });

  it('isolates secondary IPC errors and falls back to read-only defaults with dataLoaded=false', async () => {
    const logged: string[] = [];

    const result = await loadInitialStartupState({
      getAppData: async () => {
        throw new Error('Transient store lock');
      },
      getMatchState: async () => {
        throw new Error('Match tracker unavailable');
      },
      getShortcutStatus: async () => {
        throw new Error('Shortcut status unavailable');
      },
      delay: async () => {},
      onError: (ctx) => logged.push(ctx),
    });

    expect(result.data).toEqual(DEFAULT_APP_DATA);
    expect(result.dataLoaded).toBe(false);
    expect(result.matchState).toEqual(DEFAULT_MATCH_STATE);
    expect(result.shortcutStatus).toEqual(DEFAULT_SHORTCUT_STATUS);
    expect(result.recoveredFromError).toBe(true);
    expect(logged).toEqual([
      'startup:getAppData',
      'startup:getMatchState',
      'startup:getShortcutStatus',
    ]);
  });
});
