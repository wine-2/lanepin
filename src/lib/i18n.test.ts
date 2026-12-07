import { describe, expect, it } from 'vitest';
import {
  MESSAGES,
  detectSystemLanguage,
  fmt,
  localizeKnownError,
  resolveLanguage,
} from './i18n';

describe('i18n dictionary integrity', () => {
  it('has 100% identical keys between ja and en dictionaries', () => {
    const jaKeys = Object.keys(MESSAGES.ja).sort();
    const enKeys = Object.keys(MESSAGES.en).sort();
    expect(jaKeys).toEqual(enKeys);
  });

  it('has non-empty strings and matching template placeholders for every key', () => {
    const placeholderRegex = /\{(\w+)\}/g;
    const extractPlaceholders = (text: string): string[] => {
      const found = new Set<string>();
      for (const match of text.matchAll(placeholderRegex)) {
        found.add(match[1]);
      }
      return [...found].sort();
    };

    for (const key of Object.keys(MESSAGES.ja) as Array<keyof typeof MESSAGES.ja>) {
      const jaVal = MESSAGES.ja[key];
      const enVal = MESSAGES.en[key];
      expect(jaVal.trim().length, `ja.${key} must not be empty`).toBeGreaterThan(0);
      expect(enVal.trim().length, `en.${key} must not be empty`).toBeGreaterThan(0);
      expect(
        extractPlaceholders(jaVal),
        `placeholder mismatch for key "${key}"`,
      ).toEqual(extractPlaceholders(enVal));
    }
  });

  it('enforces zero emojis, circled numbers, em-dashes, hype copy, POP, and parenthetical bloat', () => {
    const forbiddenCommon = [
      /[⭐🪶📚★①②③④⑤—！!]/u,
      /\p{Extended_Pictographic}/u,
      /\bPOP\b/,
      /Tier\s*[12]/i,
      /Overwolf/i,
      /0\s*FPS/i,
    ];
    const forbiddenJa = [
      /·/,
      /ようこそ/,
      /しましょう/,
      /絶対忘れない/,
      /30秒|15秒|迷ったらこれ|1クリック体験|無料/,
      /[（）()]/,
    ];
    const forbiddenEn = [
      /[()]/,
      /30-Sec|15-Sec|1-Click|Zero Distraction/i,
    ];

    for (const [key, val] of Object.entries(MESSAGES.ja)) {
      for (const rx of [...forbiddenCommon, ...forbiddenJa]) {
        expect(val, `ja.${key} matched forbidden pattern ${rx}`).not.toMatch(rx);
      }
    }

    for (const [key, val] of Object.entries(MESSAGES.en)) {
      for (const rx of [...forbiddenCommon, ...forbiddenEn]) {
        expect(val, `en.${key} matched forbidden pattern ${rx}`).not.toMatch(rx);
      }
    }
  });
});

describe('language detection & resolution', () => {
  it('detects Japanese for ja / ja-JP and English for other locales', () => {
    expect(detectSystemLanguage('ja')).toBe('ja');
    expect(detectSystemLanguage('ja-JP')).toBe('ja');
    expect(detectSystemLanguage('JA-jp')).toBe('ja');
    expect(detectSystemLanguage('en-US')).toBe('en');
    expect(detectSystemLanguage('ko-KR')).toBe('en');
  });

  it('prefers explicit setting over system locale', () => {
    expect(resolveLanguage('en', 'ja-JP')).toBe('en');
    expect(resolveLanguage('ja', 'en-US')).toBe('ja');
    expect(resolveLanguage(null, 'ja-JP')).toBe('ja');
    expect(resolveLanguage(undefined, 'en-US')).toBe('en');
  });

  it('formats template strings and localizes known validation errors', () => {
    expect(fmt('{my} vs {enemy} を保存しました', { my: 'レネクトン', enemy: 'セト' })).toBe(
      'レネクトン vs セト を保存しました',
    );
    expect(localizeKnownError(new Error('Only HTTPS URLs are allowed.'), 'ja')).toContain('HTTPS');
    expect(localizeKnownError(new Error('Invalid JSON syntax.'), 'ja')).toContain('JSON');
    expect(localizeKnownError(new Error('Invalid JSON syntax.'), 'en')).toContain('Invalid JSON');
  });
});
