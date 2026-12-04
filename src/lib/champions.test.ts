import { describe, expect, it } from 'vitest';
import { makeMatchupKey, normalizeChampionName } from './champions';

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
