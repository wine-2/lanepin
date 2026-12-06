import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type MatchupNote } from '../types';
import {
  exportJsonPack,
  getMatchupNoteBody,
  hasNoteContent,
  insertThreeLineTemplate,
  nextMemoScope,
  parseJsonPack,
  resolveMatchupDisplay,
  synthesizeLegacyNoteBody,
} from './notesLogic';

function makeTestData(): AppData {
  return {
    ...structuredClone(DEFAULT_APP_DATA),
    notes: {
      'renekton::sett': {
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: '',
        lv1_3: 'Concede push Lv1, trade at Lv3 with 50 fury',
        keyThreat: 'E stun into true-damage W',
        winCon: 'Hold empowered W to break his shield',
        quickNotes: [{ text: 'Dodge W center with E2!', createdAt: '1700000000' }],
        updatedAt: '1700000000',
      },
    },
    selfNotes: {
      renekton: {
        champion: 'Renekton',
        body: '怒り50以上を維持してショートトレード',
        updatedAt: '1700000001',
      },
    },
    enemyNotes: {
      sett: {
        champion: 'Sett',
        body: 'W真ダメージは中心を外して避ける',
        updatedAt: '1700000002',
      },
      ksante: {
        champion: "K'Sante",
        body: 'Wの構え中はCC無効',
        updatedAt: '1700000003',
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

describe('legacy 3-line synthesis & free-text template', () => {
  it('synthesizes legacy lv1_3/keyThreat/winCon into readable bullet text when body is empty', () => {
    const legacyNote: MatchupNote = {
      myChampion: 'Renekton',
      enemyChampion: 'Sett',
      body: '',
      lv1_3: 'Lv1は我慢、Lv3で仕掛け',
      keyThreat: 'EスタンからのフルチャージW',
      winCon: '強化Wでシールド破壊',
      quickNotes: [],
      updatedAt: '1700000000',
    };

    expect(synthesizeLegacyNoteBody(legacyNote, 'ja')).toBe(
      '・Lv1〜3：Lv1は我慢、Lv3で仕掛け\n・注意：EスタンからのフルチャージW\n・勝ち筋：強化Wでシールド破壊',
    );
    expect(getMatchupNoteBody(legacyNote, 'ja')).toBe(
      '・Lv1〜3：Lv1は我慢、Lv3で仕掛け\n・注意：EスタンからのフルチャージW\n・勝ち筋：強化Wでシールド破壊',
    );
    expect(getMatchupNoteBody(legacyNote, 'en')).toBe(
      '• Lv1–3: Lv1は我慢、Lv3で仕掛け\n• Threat: EスタンからのフルチャージW\n• Win Con: 強化Wでシールド破壊',
    );
  });

  it('prefers free-text body over legacy 3-line fields when body is non-empty', () => {
    const note: MatchupNote = {
      myChampion: 'Renekton',
      enemyChampion: 'Sett',
      body: '自由記入メモ\n・リコールタイミング重視',
      lv1_3: 'Old line',
      keyThreat: 'Old threat',
      winCon: 'Old wincon',
      quickNotes: [],
      updatedAt: '1700000000',
    };

    expect(getMatchupNoteBody(note, 'ja')).toBe('自由記入メモ\n・リコールタイミング重視');
    expect(hasNoteContent(note)).toBe(true);
  });

  it('inserts 3-line template cleanly for empty and non-empty drafts', () => {
    expect(insertThreeLineTemplate('', 'ja')).toBe('・Lv1〜3：\n・注意：\n・勝ち筋：');
    expect(insertThreeLineTemplate('既存メモ', 'ja')).toBe(
      '既存メモ\n・Lv1〜3：\n・注意：\n・勝ち筋：',
    );
    expect(insertThreeLineTemplate('', 'en')).toBe('• Lv1–3: \n• Threat: \n• Win Con: ');
  });
});

describe('resolveMatchupDisplay 3-slot memos & priority', () => {
  it('resolves matchup, self common, enemy counter, and filtered public sheets together', () => {
    const data = makeTestData();
    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Sett');

    expect(resolved.hasPersonalContent).toBe(true);
    expect(resolved.personalNote?.lv1_3).toContain('Lv3');
    expect(resolved.personalNote?.quickNotes[0].text).toBe('Dodge W center with E2!');

    // Slot 2 & Slot 3 resolved!
    expect(resolved.hasSelfContent).toBe(true);
    expect(resolved.selfNote?.body).toContain('怒り50以上');
    expect(resolved.hasEnemyContent).toBe(true);
    expect(resolved.enemyNote?.body).toContain('W真ダメージ');

    // Only Renekton sheet matches; Aatrox sheet for Sett is excluded!
    expect(resolved.sheetReferences).toHaveLength(1);
    expect(resolved.sheetReferences[0].author).toBe('CrocOTP');
  });

  it('resolves self & enemy notes using Japanese and punctuation variants', () => {
    const data = makeTestData();
    const resolved = resolveMatchupDisplay(data, 'レネクトン', 'カ・サンテ');
    expect(resolved.hasSelfContent).toBe(true);
    expect(resolved.selfNote?.champion).toBe('Renekton');
    expect(resolved.hasEnemyContent).toBe(true);
    expect(resolved.enemyNote?.champion).toBe("K'Sante");
  });

  it('cycles memo scopes matchup -> self -> enemy -> matchup', () => {
    expect(nextMemoScope('matchup')).toBe('self');
    expect(nextMemoScope('self')).toBe('enemy');
    expect(nextMemoScope('enemy')).toBe('matchup');
  });

  it('falls back to sheet references when personal matchup note does not exist yet', () => {
    const data = makeTestData();
    const resolved = resolveMatchupDisplay(data, 'Renekton', 'Jax');

    expect(resolved.hasPersonalContent).toBe(false);
    expect(resolved.personalNote).toBeNull();
    expect(resolved.hasSelfContent).toBe(true);
    expect(resolved.hasEnemyContent).toBe(false);
    expect(resolved.sheetReferences).toHaveLength(1);
    expect(resolved.sheetReferences[0].entry.enemyChampion).toBe('Jax');
  });

  it('recognizes personal priority when only a post-game quick note or free-text body exists', () => {
    const data = makeTestData();
    data.notes['renekton::jax'] = {
      myChampion: 'Renekton',
      enemyChampion: 'Jax',
      body: '',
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

describe('JSON pack export & import (v1 & v2 compatibility)', () => {
  it('round-trips a v2 LanePin JSON pack with free-text body, selfNotes, and enemyNotes', () => {
    const notes: MatchupNote[] = [
      {
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: '・Lv1〜3：我慢\n・勝ち筋：強化Wでシールド破壊',
        lv1_3: '',
        keyThreat: '',
        winCon: '',
        quickNotes: [{ text: 'E2でWのど真ん中を避ける', createdAt: '1700000000' }],
        updatedAt: '1700000000',
      },
    ];
    const json = exportJsonPack(
      notes,
      { name: 'Top Lane Notes', author: 'Wine', patch: '15.10' },
      {
        selfNotes: [{ champion: 'Renekton', body: '怒り50キープ', updatedAt: '1700000001' }],
        enemyNotes: [{ champion: 'Sett', body: 'W中心回避', updatedAt: '1700000002' }],
      },
    );
    const parsed = parseJsonPack(json);
    expect(parsed.meta).toEqual({
      name: 'Top Lane Notes',
      author: 'Wine',
      patch: '15.10',
    });
    expect(parsed.notes).toHaveLength(1);
    expect(parsed.notes[0].body).toContain('強化Wでシールド破壊');
    expect(parsed.notes[0].quickNotes[0].text).toBe('E2でWのど真ん中を避ける');
    expect(parsed.selfNotes).toHaveLength(1);
    expect(parsed.selfNotes[0].champion).toBe('Renekton');
    expect(parsed.enemyNotes).toHaveLength(1);
    expect(parsed.enemyNotes[0].champion).toBe('Sett');
  });

  it('imports legacy v0.1 JSON packs without body/selfNotes/enemyNotes (including lv13)', () => {
    const legacyJson = JSON.stringify({
      format: 'lanepin-pack',
      version: 1,
      name: 'evinmotv-top6-personal-pack',
      notes: [
        {
          myChampion: 'Renekton',
          enemyChampion: 'Sett',
          lv13: 'Legacy level 1-3 note',
          keyThreat: 'True damage W',
          winCon: 'Empowered W',
        },
      ],
    });
    const parsed = parseJsonPack(legacyJson);
    expect(parsed.notes).toHaveLength(1);
    expect(parsed.notes[0].lv1_3).toBe('Legacy level 1-3 note');
    expect(parsed.notes[0].body).toBe('');
    expect(parsed.selfNotes).toEqual([]);
    expect(parsed.enemyNotes).toEqual([]);
    expect(getMatchupNoteBody(parsed.notes[0], 'ja')).toContain('・Lv1〜3：Legacy level 1-3 note');
  });

  it('throws clear errors on malformed JSON packs', () => {
    expect(() => parseJsonPack('{bad json')).toThrow(/Invalid JSON/i);
    expect(() => parseJsonPack('{}')).toThrow(/notes/i);
    expect(() => parseJsonPack('{"notes":[]}')).toThrow(/No valid matchup notes/i);
  });
});

describe('defensive handling of corrupted or partial notes', () => {
  it('hasNoteContent does not throw when fields are missing or undefined', () => {
    expect(hasNoteContent(null)).toBe(false);
    expect(hasNoteContent(undefined)).toBe(false);
    expect(hasNoteContent({} as unknown as MatchupNote)).toBe(false);
    expect(
      hasNoteContent({
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: undefined,
        lv1_3: undefined,
        keyThreat: undefined,
        winCon: undefined,
        quickNotes: undefined,
      } as unknown as MatchupNote),
    ).toBe(false);
    expect(
      hasNoteContent({
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: 'Free text note',
        lv1_3: undefined,
        keyThreat: undefined,
        winCon: undefined,
        quickNotes: undefined,
      } as unknown as MatchupNote),
    ).toBe(true);
    expect(
      hasNoteContent({
        myChampion: 'Renekton',
        enemyChampion: 'Sett',
        body: undefined,
        lv1_3: undefined,
        keyThreat: 'E stun',
        winCon: undefined,
        quickNotes: [null, { text: undefined }],
      } as unknown as MatchupNote),
    ).toBe(true);
  });

  it('resolveMatchupDisplay does not throw on missing v0.2 maps or broken sheets', () => {
    const corruptedData = {
      version: 1,
      notes: {
        'renekton::sett': {
          myChampion: 'Renekton',
          enemyChampion: 'Sett',
          lv13: 'old key',
          keyThreat: 'W true damage',
          winCon: undefined,
          quickNotes: undefined,
        },
      },
      sheets: [
        {
          id: 'broken-sheet',
          name: 'Broken Sheet',
          entries: undefined,
        },
      ],
    } as unknown as AppData;

    const resolved = resolveMatchupDisplay(corruptedData, 'Renekton', 'Sett');
    expect(resolved.personalNote).not.toBeNull();
    expect(resolved.hasPersonalContent).toBe(true);
    expect(resolved.selfNote).toBeNull();
    expect(resolved.enemyNote).toBeNull();
    expect(resolved.sheetReferences).toEqual([]);

    const emptyResolved = resolveMatchupDisplay({} as unknown as AppData, 'Renekton', 'Sett');
    expect(emptyResolved.personalNote).toBeNull();
    expect(emptyResolved.hasPersonalContent).toBe(false);
    expect(emptyResolved.hasSelfContent).toBe(false);
    expect(emptyResolved.hasEnemyContent).toBe(false);
    expect(emptyResolved.sheetReferences).toEqual([]);
  });
});
