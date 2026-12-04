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
    expect(fmt('デモ中: {my} vs {enemy}', { my: 'レネクトン', enemy: 'セト' })).toBe(
      'デモ中: レネクトン vs セト',
    );
    expect(localizeKnownError(new Error('Only HTTPS URLs are allowed.'), 'ja')).toContain('HTTPS');
    expect(localizeKnownError(new Error('Invalid JSON syntax.'), 'ja')).toContain('JSON');
    expect(localizeKnownError(new Error('Invalid JSON syntax.'), 'en')).toContain('Invalid JSON');
  });
});
