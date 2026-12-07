import { execFileSync } from 'node:child_process';

/**
 * Masks any occurrence of `secret` (or common API key prefixes) in a log/error snippet.
 */
export function maskSecret(text, secret) {
  let out = String(text ?? '');
  const trimmed = typeof secret === 'string' ? secret.trim() : '';
  if (trimmed && out.includes(trimmed)) {
    out = out.split(trimmed).join('[REDACTED]');
  }
  // Defensive redaction of Google API key shape (AIza...) if echoed unexpectedly.
  out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]');
  return out;
}

/**
 * Loads GEMINI_API_KEY from process.env, falling back on Windows to the User-scoped
 * environment variable without modifying any system/user environment state.
 */
export function loadGeminiApiKey({
  env = process.env,
  platform = process.platform,
  execFileSyncImpl = execFileSync,
} = {}) {
  const direct = typeof env?.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (direct) return direct;

  if (platform === 'win32') {
    try {
      const out = execFileSyncImpl(
        'powershell.exe',
        ['-NoProfile', '-Command', "[Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'User')"],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      );
      const trimmed = typeof out === 'string' ? out.trim() : '';
      if (trimmed) return trimmed;
    } catch {
      // Fall through to the standard missing-key error without leaking shell details.
    }
  }

  throw new Error(
    'GEMINI_API_KEY が見つかりません。環境変数 GEMINI_API_KEY（または Windows ユーザー環境変数）を設定してください。',
  );
}
