import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type MatchupNote } from '../types';
import { exportJsonPack, parseJsonPack, resolveMatchupDisplay } from './notesLogic';

function makeTestData(): AppData {
  return {
    ...structuredClone(DEFAULT_APP_DATA),
    notes: {
      'renekton::sett': {
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        lv1_3: 'Concede push Lv1, trade at Lv3 with 50 fury',
        keyThreat: 'E stun into true-damage W',
        winCon: 'Hold empowered W to break his shield',
        quickNotes: [{ text: 'Dodge W center with E2!', createdAt: '1700000000' }],
        updatedAt: '1700000000',
      },
    },
    sheets: [
      {
        id: 'sheet-renekton',
        name: 'Challenger Renekton Matchups',
        author: 'CrocOTP',
        patch: '15.10',
        sourceUrl: 'https://docs.google.com/spreadsheets/d/demo/edit',
        myChampion: 'Renekton',
        importedAt: '1700000000',
        entries: [
          {
            enemyChampion: 'Sett',
            myChampion: 'Renekton',
            difficulty: 'Skill',
            notes: 'Respect level 1 cheese; empowered W destroys Haymaker shield.',
            extra: {},
          },
          {
            enemyChampion: 'Jax',
            myChampion: 'Renekton',
            difficulty: 'Skill',
            notes: 'Bait Counter Strike before using W.',
            extra: {},
          },
        ],
      },
      {
        id: 'sheet-aatrox',
        name: 'Aatrox Sheet',
        author: 'DarkinOTP',
        patch: '15.10',
        sourceUrl: 'https://docs.google.com/spreadsheets/d/aatrox/edit',
        myChampion: 'Aatrox',
        importedAt: '1700000000',
        entries: [
          {
            enemyChampion: 'Sett',
            myChampion: 'Aatrox',
            difficulty: 'Even',
            notes: 'Poke with Q1 from range.',
            extra: {},
          },
        ],
      },
    ],
  };
}

describe('resolveMatchupDisplay priority and filtering', () => {
  it('places personal notes as top priority and filters public sheets by myChampion', () => {
    const data = makeTestData();
    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Sett');

    expect(resolved.hasPersonalContent).toBe(true);
    expect(resolved.personalNote?.lv1_3).toContain('Lv3');
    expect(resolved.personalNote?.quickNotes[0].text).toBe('Dodge W center with E2!');

    // Only Renekton sheet matches; Aatrox sheet for Sett is excluded!
    expect(resolved.sheetReferences).toHaveLength(1);
    expect(resolved.sheetReferences[0].author).toBe('CrocOTP');
    expect(resolved.sheetReferences[0].patch).toBe('15.10');
    expect(resolved.sheetReferences[0].entry.notes).toContain('Haymaker');
  });

  it('falls back to sheet references when personal note does not exist yet', () => {
    const data = makeTestData();
    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Jax');

    expect(resolved.hasPersonalContent).toBe(false);
    expect(resolved.personalNote).toBeNull();
    expect(resolved.sheetReferences).toHaveLength(1);
    expect(resolved.sheetReferences[0].entry.enemyChampion).toBe('Jax');
  });

  it('recognizes personal priority when only a post-game quick note exists', () => {
    const data = makeTestData();
    data.notes['renekton::jax'] = {
      myChampion: 'Renekton',
      enemyChampion: 'Jax',
      lv1_3: '',
      keyThreat: '',
      winCon: '',
      quickNotes: [{ text: 'Never W into his E!', createdAt: '1700000001' }],
      updatedAt: '1700000001',
    };
    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Jax');
    expect(resolved.hasPersonalContent).toBe(true);
    expect(resolved.personalNote?.quickNotes[0].text).toBe('Never W into his E!');
  });

  it('matches Japanese CSV sheet enemy names against canonical Riot English matchups', () => {
    const data = makeTestData();
    data.sheets.push({
      id: 'sheet-jp',
      name: '日本語レネクトン対策',
      author: 'JpOtp',
      patch: '15.10',
      sourceUrl: '',
      myChampion: 'レネクトン',
      importedAt: '1700000002',
      entries: [
        {
          enemyChampion: 'セト',
          myChampion: 'レネクトン',
          difficulty: '互角',
          notes: '強化Wをシールドまで温存',
          extra: {},
        },
      ],
    });

    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Sett');
    expect(resolved.sheetReferences).toHaveLength(2);
    expect(resolved.sheetReferences.some((r) => r.sheetId === 'sheet-jp')).toBe(true);
  });
});

describe('JSON pack export & import', () => {
  it('round-trips a LanePin JSON pack with UTF-8 notes', () => {
    const notes: MatchupNote[] = [
      {
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        lv1_3: 'Lv3まで我慢',
        keyThreat: 'Eスタン→W真ダメージ',
        winCon: '強化Wでシールド破壊',
        quickNotes: [{ text: 'E2でWのど真ん中を避ける', createdAt: '1700000000' }],
        updatedAt: '1700000000',
      },
    ];
    const json = exportJsonPack(notes, {
      name: 'Top Lane Notes',
      author: 'Wine',
      patch: '15.10',
    });
    const parsed = parseJsonPack(json);
    expect(parsed.meta).toEqual({
      name: 'Top Lane Notes',
      author: 'Wine',
      patch: '15.10',
    });
    expect(parsed.notes).toHaveLength(1);
    expect(parsed.notes[0].lv1_3).toBe('Lv3まで我慢');
    expect(parsed.notes[0].quickNotes[0].text).toBe('E2でWのど真ん中を避ける');
  });

  it('throws clear errors on malformed JSON packs', () => {
    expect(() => parseJsonPack('{bad json')).toThrow(/Invalid JSON/i);
    expect(() => parseJsonPack('{}')).toThrow(/notes/i);
    expect(() => parseJsonPack('{"notes":[]}')).toThrow(/No valid matchup notes/i);
  });
});
