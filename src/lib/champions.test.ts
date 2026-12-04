import { describe, expect, it } from 'vitest';
import {
  CHAMPIONS,
  championMatchesQuery,
  formatChampionName,
  makeMatchupKey,
  normalizeChampionName,
  searchChampions,
  toCanonicalChampionName,
} from './champions';

describe('champions normalization', () => {
  it('normalizes casing, spaces, apostrophes, dots, and hyphens', () => {
    expect(normalizeChampionName("K'Sante")).toBe('ksante');
    expect(normalizeChampionName('k’sante ')).toBe('ksante');
    expect(normalizeChampionName('Dr. Mundo')).toBe('drmundo');
    expect(normalizeChampionName('Lee Sin')).toBe('leesin');
    expect(normalizeChampionName("Kai'Sa")).toBe('kaisa');
    expect(normalizeChampionName('Nunu & Willump')).toBe('nunu&willump');
  });

  it('preserves Japanese UTF-8 champion names', () => {
    expect(normalizeChampionName(' レネクトン ')).toBe('レネクトン');
    expect(makeMatchupKey('Renekton', 'セト')).toBe('renekton::セト');
  });

  it('produces identical matchup keys for formatting variants', () => {
    expect(makeMatchupKey('Renekton', "K'Sante")).toBe(makeMatchupKey(' renekton ', 'ksante'));
    expect(makeMatchupKey('Dr. Mundo', 'Lee Sin')).toBe(makeMatchupKey('drmundo', 'leesin'));
  });
});

describe('bilingual champion catalog & search', () => {
  it('includes ~170 champions with unique Riot English IDs and Japanese names', () => {
    expect(CHAMPIONS.length).toBeGreaterThanOrEqual(168);
    const ids = new Set(CHAMPIONS.map((c) => c.id));
    expect(ids.size).toBe(CHAMPIONS.length);
    for (const champ of CHAMPIONS) {
      expect(champ.id.trim().length).toBeGreaterThan(0);
      expect(champ.ja.trim().length).toBeGreaterThan(0);
    }

    // Spot-check priority TOP/MID champions
    for (const keyChamp of [
      'Renekton',
      'Sett',
      'Sion',
      'Yorick',
      'Malphite',
      'Dr. Mundo',
      'Darius',
      'Jax',
      'Mordekaiser',
      'Gangplank',
      'Irelia',
      'Camille',
      'Ambessa',
      "K'Sante",
      'Gnar',
      'Aatrox',
      'Ahri',
      'Zed',
    ]) {
      expect(ids.has(keyChamp)).toBe(true);
    }
  });

  it('searches by English, Katakana, Hiragana, and common aliases', () => {
    expect(searchChampions('renek')[0]?.id).toBe('Renekton');
    expect(searchChampions('レネクトン')[0]?.id).toBe('Renekton');
    expect(searchChampions('れねく')[0]?.id).toBe('Renekton');

    expect(searchChampions('sett')[0]?.id).toBe('Sett');
    expect(searchChampions('せと')[0]?.id).toBe('Sett');
    expect(searchChampions('セト')[0]?.id).toBe('Sett');

    expect(searchChampions('ksante')[0]?.id).toBe("K'Sante");
    expect(searchChampions('かさんて')[0]?.id).toBe("K'Sante");
    expect(searchChampions('カ・サンテ')[0]?.id).toBe("K'Sante");

    expect(searchChampions('むんど')[0]?.id).toBe('Dr. Mundo');
    expect(searchChampions('ドクター・ムンド')[0]?.id).toBe('Dr. Mundo');
    expect(searchChampions('gp')[0]?.id).toBe('Gangplank');
    expect(searchChampions('あんべっさ')[0]?.id).toBe('Ambessa');
  });

  it('converts JP/EN/Hiragana inputs to canonical Riot English names', () => {
    expect(toCanonicalChampionName('レネクトン')).toBe('Renekton');
    expect(toCanonicalChampionName('れねく')).toBe('Renekton');
    expect(toCanonicalChampionName('せと')).toBe('Sett');
    expect(toCanonicalChampionName('かさんて')).toBe("K'Sante");
    expect(toCanonicalChampionName('ksante')).toBe("K'Sante");
    expect(toCanonicalChampionName('ムンド')).toBe('Dr. Mundo');
    expect(toCanonicalChampionName('drmundo')).toBe('Dr. Mundo');
    expect(toCanonicalChampionName('CustomChamp')).toBe('CustomChamp');
  });

  it('formats champion display names per language and style', () => {
    expect(formatChampionName('Renekton', 'ja', 'full')).toBe('レネクトン (Renekton)');
    expect(formatChampionName('Renekton', 'ja', 'compact')).toBe('レネクトン');
    expect(formatChampionName('Renekton', 'en', 'full')).toBe('Renekton');
    expect(formatChampionName("K'Sante", 'ja', 'full')).toBe("カ・サンテ (K'Sante)");
  });

  it('matches saved English notes using Japanese Hiragana/Katakana queries', () => {
    expect(championMatchesQuery('Renekton', 'れねく')).toBe(true);
    expect(championMatchesQuery('Dr. Mundo', 'むんど')).toBe(true);
    expect(championMatchesQuery("K'Sante", 'カサンテ')).toBe(true);
    expect(championMatchesQuery('Sett', 'だりうす')).toBe(false);
  });
});
