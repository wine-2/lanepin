import { readFile } from 'node:fs/promises';
import { maskSecret } from './env.mjs';

export const ALLOWED_REGIONAL_ROUTING = Object.freeze(['asia', 'americas', 'europe', 'sea']);

const PLATFORM_TO_REGION = Object.freeze({
  jp1: 'asia',
  kr: 'asia',
  na1: 'americas',
  br1: 'americas',
  la1: 'americas',
  la2: 'americas',
  euw1: 'europe',
  eun1: 'europe',
  tr1: 'europe',
  ru: 'europe',
  me1: 'europe',
  oc1: 'sea',
  ph2: 'sea',
  sg2: 'sea',
  th2: 'sea',
  tw2: 'sea',
  vn2: 'sea',
});

const RIOT_API_HOST_RE = /^[a-z0-9-]+\.api\.riotgames\.com$/;

export function normalizeRegionalRouting(region = 'asia') {
  const token = String(region || 'asia').trim().toLowerCase();
  if (ALLOWED_REGIONAL_ROUTING.includes(token)) return token;
  if (token in PLATFORM_TO_REGION) return PLATFORM_TO_REGION[token];
  throw new Error(
    `不正なリージョン指定です: "${region}"（指定可能: ${ALLOWED_REGIONAL_ROUTING.join(', ')} または jp1/kr/na1/euw1 等のプラットフォームコード）`,
  );
}

export function parseRiotId(rawRiotId) {
  const trimmed = String(rawRiotId ?? '').trim();
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx <= 0 || hashIdx === trimmed.length - 1 || trimmed.indexOf('#', hashIdx + 1) !== -1) {
    throw new Error(`Riot ID は "GameName#TagLine" 形式で指定してください（入力: "${trimmed}"）`);
  }
  const gameName = trimmed.slice(0, hashIdx).trim();
  const tagLine = trimmed.slice(hashIdx + 1).trim();
  if (!gameName || !tagLine) {
    throw new Error(`Riot ID は "GameName#TagLine" 形式で指定してください（入力: "${trimmed}"）`);
  }
  return { gameName, tagLine, riotId: `${gameName}#${tagLine}` };
}

function assertValidRiotUrl(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error(`不正な Riot API URL です: ${urlString}`);
  }
  if (parsed.protocol !== 'https:' || !RIOT_API_HOST_RE.test(parsed.hostname)) {
    throw new Error(`許可されていない Riot API ホストです: ${parsed.hostname}`);
  }
  if (parsed.searchParams.has('api_key')) {
    throw new Error('セキュリティ制約により Riot API キーを URL クエリへ埋め込むことは禁止されています');
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeSnippet(text, apiKey) {
  const cleaned = String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  return maskSecret(cleaned, apiKey);
}

export async function fetchRiotJson({
  url,
  apiKey,
  fetch: fetchImpl = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 1500,
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) throw new Error('RIOT_API_KEY が未設定です');
  if (typeof fetchImpl !== 'function') throw new Error('fetch 実装が必要です');
  assertValidRiotUrl(url);

  const attempts = Math.max(1, Number.isInteger(maxAttempts) ? maxAttempts : 3);
  const baseDelay = Math.max(0, Number.isFinite(retryDelayMs) ? retryDelayMs : 1500);

  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let res;
    try {
      res = await fetchImpl(url, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
        headers: {
          Accept: 'application/json',
          'X-Riot-Token': key,
        },
      });
    } catch (err) {
      const msg = sanitizeSnippet(err?.message || String(err), key);
      lastError = new Error(`Riot API 通信エラー (試行${attempt}/${attempts}): ${msg}`);
      if (attempt < attempts) {
        if (baseDelay > 0) await sleep(baseDelay * attempt);
        continue;
      }
      throw lastError;
    }

    if (res.ok) {
      let rawText = null;
      let data = null;
      try {
        if (typeof res.text === 'function') {
          rawText = await res.text();
          data = JSON.parse(rawText);
        } else {
          data = await res.json();
          rawText = JSON.stringify(data);
        }
      } catch {
        throw new Error('Riot API の応答を JSON として解析できませんでした');
      }
      return { data, rawBytes: Buffer.byteLength(rawText, 'utf8') };
    }

    let detail = '';
    try {
      if (typeof res.text === 'function') {
        detail = sanitizeSnippet(await res.text(), key);
      } else if (typeof res.json === 'function') {
        detail = sanitizeSnippet(JSON.stringify(await res.json()), key);
      }
    } catch {
      // ignore error body read failure
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Riot API 認証エラー (HTTP ${res.status}): RIOT_API_KEY が無効または期限切れです（開発キーは24時間で失効します）。Riot Developer Portal で再発行するか、オフライン JSON（--match-file + --timeline-file / --bundle-file）をご利用ください。${detail ? ` [詳細: ${detail}]` : ''}`,
      );
    }
    if (res.status === 404) {
      throw new Error(
        `Riot API 対象データが見つかりません (HTTP 404)。Riot ID・リージョン・Match ID を確認してください。${detail ? ` [詳細: ${detail}]` : ''}`,
      );
    }

    const retryable = res.status === 429 || res.status >= 500;
    lastError = new Error(
      `Riot API HTTP ${res.status}${res.status === 429 ? '（レート制限）' : ''}${detail ? `: ${detail}` : ''}`,
    );
    if (!retryable || attempt === attempts) {
      throw lastError;
    }

    let waitMs = baseDelay * attempt;
    if (res.status === 429 && typeof res.headers?.get === 'function') {
      const retryAfter = Number(res.headers.get('retry-after'));
      if (Number.isFinite(retryAfter) && retryAfter > 0) {
        waitMs = Math.min(10_000, Math.round(retryAfter * 1000));
      }
    }
    if (baseDelay > 0 && waitMs > 0) {
      await sleep(waitMs);
    }
  }

  throw lastError || new Error('Riot API 呼び出しに失敗しました');
}

export async function fetchAccountByRiotId({
  riotId,
  region = 'asia',
  apiKey,
  fetch = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 1500,
}) {
  const routing = normalizeRegionalRouting(region);
  const { gameName, tagLine, riotId: normalizedId } = parseRiotId(riotId);
  const url = `https://${routing}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
  const { data } = await fetchRiotJson({ url, apiKey, fetch, maxAttempts, retryDelayMs });
  if (!data?.puuid) {
    throw new Error(`Account-V1 の応答に puuid が含まれていません (${normalizedId})`);
  }
  return {
    puuid: data.puuid,
    gameName: data.gameName || gameName,
    tagLine: data.tagLine || tagLine,
    riotId: `${data.gameName || gameName}#${data.tagLine || tagLine}`,
    region: routing,
  };
}

export async function fetchMatchIdsByPuuid({
  puuid,
  region = 'asia',
  count = 3,
  start = 0,
  queue = null,
  apiKey,
  fetch = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 1500,
}) {
  const routing = normalizeRegionalRouting(region);
  const safeCount = Math.max(1, Math.min(20, Number.isInteger(count) ? count : 3));
  const safeStart = Math.max(0, Number.isInteger(start) ? start : 0);
  const params = new URLSearchParams({
    start: String(safeStart),
    count: String(safeCount),
  });
  if (Number.isInteger(queue) && queue > 0) {
    params.set('queue', String(queue));
  }
  const url = `https://${routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?${params.toString()}`;
  const { data } = await fetchRiotJson({ url, apiKey, fetch, maxAttempts, retryDelayMs });
  if (!Array.isArray(data)) {
    throw new Error('Match-V5 試合ID一覧の応答が配列ではありません');
  }
  return data.filter((id) => typeof id === 'string' && id.trim().length > 0);
}

export async function fetchMatchAndTimeline({
  matchId,
  region = 'asia',
  apiKey,
  fetch = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 1500,
}) {
  const routing = normalizeRegionalRouting(region);
  const cleanId = String(matchId || '').trim();
  if (!cleanId) throw new Error('matchId が空です');

  const matchUrl = `https://${routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(cleanId)}`;
  const timelineUrl = `https://${routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(cleanId)}/timeline`;

  const [matchRes, timelineRes] = await Promise.all([
    fetchRiotJson({ url: matchUrl, apiKey, fetch, maxAttempts, retryDelayMs }),
    fetchRiotJson({ url: timelineUrl, apiKey, fetch, maxAttempts, retryDelayMs }),
  ]);

  return {
    matchId: cleanId,
    match: matchRes.data,
    timeline: timelineRes.data,
    rawBytes: matchRes.rawBytes + timelineRes.rawBytes,
    rawMatchBytes: matchRes.rawBytes,
    rawTimelineBytes: timelineRes.rawBytes,
  };
}

export async function fetchOnlineMatchBundles({
  riotId = null,
  puuid = null,
  matchId = null,
  region = 'asia',
  count = 3,
  queue = null,
  apiKey,
  fetch = globalThis.fetch,
  maxAttempts = 3,
  retryDelayMs = 1500,
}) {
  const routing = normalizeRegionalRouting(region);
  let resolvedPuuid = puuid ? String(puuid).trim() : null;
  let resolvedRiotId = riotId ? parseRiotId(riotId).riotId : null;

  if (!resolvedPuuid && resolvedRiotId) {
    const account = await fetchAccountByRiotId({
      riotId: resolvedRiotId,
      region: routing,
      apiKey,
      fetch,
      maxAttempts,
      retryDelayMs,
    });
    resolvedPuuid = account.puuid;
    resolvedRiotId = account.riotId;
  }

  let matchIds = [];
  if (matchId) {
    matchIds = [String(matchId).trim()];
  } else {
    if (!resolvedPuuid) {
      throw new Error('オンライン取得には --riot-id または --puuid（あるいは --match-id）が必要です');
    }
    matchIds = await fetchMatchIdsByPuuid({
      puuid: resolvedPuuid,
      region: routing,
      count,
      queue,
      apiKey,
      fetch,
      maxAttempts,
      retryDelayMs,
    });
  }

  if (matchIds.length === 0) {
    throw new Error('条件に一致する試合履歴が見つかりませんでした');
  }

  const bundles = [];
  for (const id of matchIds) {
    const fetched = await fetchMatchAndTimeline({
      matchId: id,
      region: routing,
      apiKey,
      fetch,
      maxAttempts,
      retryDelayMs,
    });
    bundles.push({
      ...fetched,
      targetHints: {
        puuid: resolvedPuuid,
        riotId: resolvedRiotId,
      },
    });
  }

  return {
    sourceType: 'riot-api',
    region: routing,
    riotId: resolvedRiotId,
    puuid: resolvedPuuid,
    sourceLabel: resolvedRiotId || resolvedPuuid || matchIds[0],
    bundles,
  };
}

function validateMatchAndTimelineShape(match, timeline, label) {
  if (!match || typeof match !== 'object' || !Array.isArray(match?.info?.participants)) {
    throw new Error(`Match-V5 JSON の形式が不正です（info.participants がありません）: ${label}`);
  }
  if (!timeline || typeof timeline !== 'object' || !Array.isArray(timeline?.info?.frames)) {
    throw new Error(`Match-V5 Timeline JSON の形式が不正です（info.frames がありません）: ${label}`);
  }
}

export async function loadOfflineMatchBundles({ matchFile = null, timelineFile = null, bundleFile = null }) {
  if (bundleFile) {
    const rawText = await readFile(bundleFile, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(`bundle-file を JSON として解析できませんでした: ${bundleFile}`);
    }

    const entries = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.matches)
        ? parsed.matches
        : [parsed];

    if (entries.length === 0) {
      throw new Error(`bundle-file に試合データが含まれていません: ${bundleFile}`);
    }

    const bundles = entries.map((entry, idx) => {
      const label = `${bundleFile}[${idx}]`;
      validateMatchAndTimelineShape(entry?.match, entry?.timeline, label);
      const rawMatchBytes = Buffer.byteLength(JSON.stringify(entry.match), 'utf8');
      const rawTimelineBytes = Buffer.byteLength(JSON.stringify(entry.timeline), 'utf8');
      const explicitRawBytes =
        typeof entry?.rawBytes === 'number' && Number.isFinite(entry.rawBytes) && entry.rawBytes > 0
          ? entry.rawBytes
          : rawMatchBytes + rawTimelineBytes;
      return {
        matchId: entry.match?.metadata?.matchId || `offline_${idx + 1}`,
        match: entry.match,
        timeline: entry.timeline,
        rawBytes: explicitRawBytes,
        rawMatchBytes,
        rawTimelineBytes,
        targetHints: {
          puuid: entry?.targetPuuid || entry?.puuid || null,
          riotId: entry?.riotId || null,
          champion: entry?.champion || null,
        },
      };
    });

    return {
      sourceType: 'offline-bundle',
      sourceLabel: bundleFile,
      bundles,
    };
  }

  if (matchFile) {
    if (!timelineFile) {
      throw new Error(
        '--match-file を使用する場合は --timeline-file もあわせて指定してください（1ファイルにまとまっている場合は --bundle-file を使用）',
      );
    }
    const [matchRaw, timelineRaw] = await Promise.all([
      readFile(matchFile, 'utf8'),
      readFile(timelineFile, 'utf8'),
    ]);
    let match;
    let timeline;
    try {
      match = JSON.parse(matchRaw);
    } catch {
      throw new Error(`match-file を JSON として解析できませんでした: ${matchFile}`);
    }
    try {
      timeline = JSON.parse(timelineRaw);
    } catch {
      throw new Error(`timeline-file を JSON として解析できませんでした: ${timelineFile}`);
    }

    validateMatchAndTimelineShape(match, timeline, matchFile);
    const rawMatchBytes = Buffer.byteLength(matchRaw, 'utf8');
    const rawTimelineBytes = Buffer.byteLength(timelineRaw, 'utf8');

    return {
      sourceType: 'offline-files',
      sourceLabel: match?.metadata?.matchId || matchFile,
      bundles: [
        {
          matchId: match?.metadata?.matchId || 'offline_match',
          match,
          timeline,
          rawBytes: rawMatchBytes + rawTimelineBytes,
          rawMatchBytes,
          rawTimelineBytes,
          targetHints: {},
        },
      ],
    };
  }

  throw new Error('オフライン入力ファイルが指定されていません');
}
