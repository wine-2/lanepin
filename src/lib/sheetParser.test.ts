import { describe, expect, it } from 'vitest';
import {
  detectColumns,
  mapCsvToSheetEntries,
  normalizeGoogleSheetUrl,
  parseCsv,
} from './sheetParser';

describe('normalizeGoogleSheetUrl', () => {
  it('converts standard Google Sheets edit URL with hash gid to CSV export URL', () => {
    const input = 'https://docs.google.com/spreadsheets/d/1AbCdEf12345/edit#gid=98765';
    expect(normalizeGoogleSheetUrl(input)).toBe(
      'https://docs.google.com/spreadsheets/d/1AbCdEf12345/export?format=csv&gid=98765',
    );
  });

  it('converts Google Sheets edit URL without gid to CSV export URL', () => {
    const input = 'https://docs.google.com/spreadsheets/d/1AbCdEf12345/edit?usp=sharing';
    expect(normalizeGoogleSheetUrl(input)).toBe(
      'https://docs.google.com/spreadsheets/d/1AbCdEf12345/export?format=csv',
    );
  });

  it('converts published-to-web pubhtml URL to pub?output=csv', () => {
    const input = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTest/pubhtml?gid=12&single=true';
    expect(normalizeGoogleSheetUrl(input)).toBe(
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTest/pub?output=csv&gid=12',
    );
  });

  it('preserves direct HTTPS CSV URLs', () => {
    const input = 'https://example.com/matchups/renekton.csv';
    expect(normalizeGoogleSheetUrl(input)).toBe(input);
  });

  it('rejects non-HTTPS and localhost URLs', () => {
    expect(() =>
      normalizeGoogleSheetUrl('http://docs.google.com/spreadsheets/d/123/edit'),
    ).toThrow(/HTTPS/i);
    expect(() =>
      normalizeGoogleSheetUrl('https://127.0.0.1:2999/liveclientdata/allgamedata'),
    ).toThrow(/Localhost/i);
    expect(() => normalizeGoogleSheetUrl('https://localhost/sheet.csv')).toThrow(/Localhost/i);
  });
});

describe('parseCsv and column mapping', () => {
  it('parses RFC-4180 CSV with quotes, escaped quotes, newlines, BOM, and Japanese UTF-8', () => {
    const csv =
      '\uFEFFChampion,Difficulty,Notes,Runes\r\n' +
      'Sett,Skill,"Hold ""Empowered W"" for his W shield,\nshort trade Lv3",PTA\r\n' +
      'ダリウス,Hard,"レベル1は絶対戦わない、Eで離脱",Conqueror\r\n';

    const rows = parseCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(['Champion', 'Difficulty', 'Notes', 'Runes']);
    expect(rows[1][0]).toBe('Sett');
    expect(rows[1][2]).toBe('Hold "Empowered W" for his W shield,\nshort trade Lv3');
    expect(rows[2][0]).toBe('ダリウス');
    expect(rows[2][2]).toBe('レベル1は絶対戦わない、Eで離脱');

    const mapping = detectColumns(rows[0]);
    expect(mapping).toEqual({
      enemyCol: 0,
      notesCol: 2,
      difficultyCol: 1,
      myChampionCol: null,
    });

    const entries = mapCsvToSheetEntries(rows, mapping, 'Renekton');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      enemyChampion: 'Sett',
      myChampion: 'Renekton',
      difficulty: 'Skill',
      notes: 'Hold "Empowered W" for his W shield,\nshort trade Lv3',
      extra: { Runes: 'PTA' },
    });
    expect(entries[1].enemyChampion).toBe('ダリウス');
  });

  it('auto-detects Japanese headers', () => {
    const mapping = detectColumns(['対面', '難易度', '対策メモ']);
    expect(mapping.enemyCol).toBe(0);
    expect(mapping.difficultyCol).toBe(1);
    expect(mapping.notesCol).toBe(2);
  });
});
