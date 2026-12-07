import { execFileSync } from 'node:child_process';

/**
 * Masks any explicit secret(s) and recognizable API key shapes (Google AIza... / Riot RGAPI-...)
 * so credentials never leak into logs, stderr, or JSON reports.
 */
export function maskSecret(text, secrets = []) {
  let out = String(text ?? '');
  const list = Array.isArray(secrets) ? secrets : [secrets];
  for (const secret of list) {
    const trimmed = typeof secret === 'string' ? secret.trim() : '';
    if (trimmed && out.includes(trimmed)) {
      out = out.split(trimmed).join('[REDACTED]');
    }
  }
  // Defensive redaction of Google API keys (AIza...) and Riot API keys (RGAPI-...)
  out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]');
  out = out.replace(/RGAPI-[0-9A-Za-z-]{16,}/gi, '[REDACTED]');
  return out;
}

/**
 * Loads an API key from process.env, falling back on Windows to the User-scoped
 * environment variable without mutating any environment state.
 */
export function loadEnvKey(
  varName,
  {
    env = process.env,
    platform = process.platform,
    execFileSyncImpl = execFileSync,
    missingMessage = null,
  } = {},
) {
  if (!/^[A-Z0-9_]+$/.test(String(varName || ''))) {
    throw new Error(`不正な環境変数名です: ${varName}`);
  }

  const direct = typeof env?.[varName] === 'string' ? env[varName].trim() : '';
  if (direct) return direct;

  if (platform === 'win32') {
    try {
      const out = execFileSyncImpl(
        'powershell.exe',
        ['-NoProfile', '-Command', `[Environment]::GetEnvironmentVariable('${varName}', 'User')`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 5000 },
      );
      const trimmed = typeof out === 'string' ? out.trim() : '';
      if (trimmed) return trimmed;
    } catch {
      // Fall through to standard missing-key error without leaking shell details.
    }
  }

  throw new Error(
    missingMessage ||
      `${varName} が見つかりません。環境変数 ${varName}（または Windows ユーザー環境変数）を設定してください。`,
  );
}

export function loadGeminiApiKey(options = {}) {
  return loadEnvKey('GEMINI_API_KEY', {
    ...options,
    missingMessage:
      'GEMINI_API_KEY が見つかりません。環境変数 GEMINI_API_KEY（または Windows ユーザー環境変数）を設定してください。',
  });
}

export function loadRiotApiKey(options = {}) {
  return loadEnvKey('RIOT_API_KEY', {
    ...options,
    missingMessage:
      'RIOT_API_KEY が見つかりません。オンラインで Riot Match-V5 を取得するには環境変数 RIOT_API_KEY（または Windows ユーザー環境変数）を設定してください。オフライン JSON を使う場合は --match-file + --timeline-file または --bundle-file を指定してください。',
  });
}
