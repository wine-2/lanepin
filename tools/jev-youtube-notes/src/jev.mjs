import { maskSecret } from './env.mjs';

export const JEV_DECISIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
export const JEV_MODEL = 'gemini-decision-1';
export const JEV_MAX_QUESTIONS_PER_REQUEST = 1000;
export const QUESTIONS_PER_VIDEO = 4;
export const MAX_VIDEOS_PER_REQUEST = Math.floor(JEV_MAX_QUESTIONS_PER_REQUEST / QUESTIONS_PER_VIDEO);
export const DEFAULT_BATCH_SIZE = 200; // 200 * 4 = 800 questions (< 1,000 limit)
export const DEFAULT_MAX_INPUT_CHARS = 120_000; // Safe margin well under 262,144 tokens

export const CONTENT_KIND_CRITERIA = Object.freeze({
  matchup_guide:
    '特定の対面（チャンプA vs チャンプB）のレーン戦・スキル回し・相性・勝ち筋などの解説や実戦対面マッチアップが中心の動画',
  champion_guide:
    '特定チャンプの立ち回り・コンボ・ビルド・ルーン・パワースパイクなどの解説や学習になる実戦プレイ動画',
  macro_general:
    '特定チャンプに限定しないレーン共通の基礎（ウェーブ管理、リコールタイミング、視界、ローム、マクロ判断等）の解説動画',
  entertainment_other:
    'ネタ企画、面白切り抜き、雑談、モンタージュ、Shortsの短尺ネタ、トロールビルド、またはLoLの立ち回り学習と無関係な動画',
});

// Decisions API の type:"score" は 0始まり (0.0〜4.0) を返す。
// normalizeDecisionScore() で必ず +1 して 1.0〜5.0 点に正規化する。
export const MEMO_VALUE_RUBRIC = Object.freeze([
  '1点: メモ化不要（LoL無関係、ネタ・雑談・面白切り抜き中心で再現性のある学びがない）',
  '2点: メモ化価値が低い（大幅カットやエンタメ寄り、古い環境、または一般論のみで具体性が薄い）',
  '3点: メモ化の参考になる（実戦プレイや基礎解説から1〜2点のポイントを拾える）',
  '4点: メモ化価値が高い（対象チャンプや対面が明確で、レーン戦・ビルド・注意点をLanePinメモに落とし込める）',
  '5点: 最高品質の対面・チャンプ解説（最新環境でLv1〜3・脅威スキル・勝ち筋が具体的かつ実践的に言語化されている）',
]);

export const DEFAULT_JEV_THRESHOLDS = Object.freeze({
  allowedContentKinds: Object.freeze(['matchup_guide', 'champion_guide', 'macro_general']),
  minUsableProb: 0.5,
  minRecentProb: 0.5,
  minMemoScore: 3.0, // +1 正規化後の 1.0〜5.0 スケール
});

const MAX_TITLE_CHARS = 220;
const MAX_DESCRIPTION_CHARS = 900;
const MAX_CHAPTERS = 15;

function cleanInlineText(value, maxLength) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}

function cleanMultilineText(value, maxLength) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}

export function formatDuration(durationSec) {
  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec < 0) {
    return '不明';
  }
  const total = Math.round(durationSec);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)} (${total}s)`;
  return `${minutes}:${pad(seconds)} (${total}s)`;
}

/**
 * Converts Gemini Decisions API 0-based score (0.0..maxIndex) to 1-based (1.0..maxIndex+1).
 * Returns null for invalid or out-of-range values (fail-closed).
 */
export function normalizeDecisionScore(rawScore, maxIndex = MEMO_VALUE_RUBRIC.length - 1) {
  if (typeof rawScore !== 'number' || !Number.isFinite(rawScore)) return null;
  if (rawScore < 0 || rawScore > maxIndex) return null;
  return Number((rawScore + 1).toFixed(4));
}

export function questionKeysForIndex(index) {
  const prefix = `v${index}__`;
  return {
    isLanepinUsable: `${prefix}is_lanepin_usable`,
    contentKind: `${prefix}content_kind`,
    isRecentMeta: `${prefix}is_recent_meta`,
    memoValueScore: `${prefix}memo_value_score`,
  };
}

export function buildSharedInputHeader({ targetPatch = null, referenceDate = null, myChampion = null } = {}) {
  const lines = [
    '以下は League of Legends (LoL) の試合中メモアプリ「LanePin」のチャンプ／対面メモ作成に使える YouTube 動画候補のメタデータ一覧です。',
    '各質問では指定された [VIDEO_n] のメタデータのみに基づいて独立して判定してください。',
  ];
  if (myChampion) lines.push(`ユーザーの注目チャンプ: ${myChampion}`);
  if (targetPatch) lines.push(`対象パッチ: ${targetPatch}`);
  if (referenceDate) lines.push(`基準日: ${referenceDate}`);
  lines.push(
    '鮮度基準: LoL は環境・パッチが頻繁に変化します。公開日が基準日からおおむね半年〜1年以内、または現行シーズン・近年の環境で通用する解説は Yes 寄り、古いシーズン表記（S10〜S13等）や旧アイテム・旧マップ前提の古い動画は No と判定してください。',
  );
  return lines.join('\n');
}

export function formatCandidateForInput(candidate, index) {
  const videoId = cleanInlineText(String(candidate?.videoId ?? `unknown_${index}`), 64);
  const title = cleanInlineText(candidate?.title || '', MAX_TITLE_CHARS) || '(タイトル不明)';
  const channelName = cleanInlineText(candidate?.channelName || candidate?.authorName || '', 120);
  const channelId = cleanInlineText(candidate?.channelId || '', 80);
  const channelLabel = channelName
    ? channelId
      ? `${channelName} (${channelId})`
      : channelName
    : channelId || '不明';
  const publishedAt = cleanInlineText(candidate?.publishedAt || '', 32) || '不明';
  const durationLabel = formatDuration(candidate?.durationSec);

  const lines = [
    `[VIDEO_${index}]`,
    `video_id: ${videoId}`,
    `channel: ${channelLabel}`,
    `title: ${title}`,
    `published_at: ${publishedAt}`,
    `duration: ${durationLabel}`,
  ];

  if (candidate?.isShorts === true) {
    lines.push('format_hint: YouTube Shorts (短尺)');
  }
  if (candidate?.myChampion || candidate?.enemyChampion) {
    const pair = candidate.enemyChampion
      ? `${candidate.myChampion || '?'} vs ${candidate.enemyChampion}`
      : candidate.myChampion;
    lines.push(`champion_hint: ${cleanInlineText(pair, 80)}`);
  }
  if (Array.isArray(candidate?.chapters) && candidate.chapters.length > 0) {
    const chapters = candidate.chapters
      .map((c) => cleanInlineText(String(c), 100))
      .filter(Boolean)
      .slice(0, MAX_CHAPTERS);
    if (chapters.length > 0) {
      lines.push(`chapters: ${chapters.join(' | ')}`);
    }
  }
  if (candidate?.description) {
    const desc = cleanMultilineText(candidate.description, MAX_DESCRIPTION_CHARS);
    if (desc) lines.push(`description:\n${desc}`);
  }

  return lines.join('\n');
}

/**
 * Splits candidates safely within both the 1,000-question request cap (max 250 videos)
 * and the input character budget.
 */
export function chunkCandidates(
  candidates,
  {
    maxVideosPerBatch = DEFAULT_BATCH_SIZE,
    maxInputChars = DEFAULT_MAX_INPUT_CHARS,
    targetPatch = null,
    referenceDate = null,
    myChampion = null,
  } = {},
) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const cappedBatchSize = Math.max(
    1,
    Math.min(
      Number.isInteger(maxVideosPerBatch) && maxVideosPerBatch > 0 ? maxVideosPerBatch : DEFAULT_BATCH_SIZE,
      MAX_VIDEOS_PER_REQUEST,
    ),
  );
  const charBudget =
    Number.isFinite(maxInputChars) && maxInputChars > 0 ? maxInputChars : DEFAULT_MAX_INPUT_CHARS;
  const headerLen = buildSharedInputHeader({ targetPatch, referenceDate, myChampion }).length + 2;

  const batches = [];
  let current = [];
  let currentChars = headerLen;

  for (const candidate of candidates) {
    const blockLen = formatCandidateForInput(candidate, current.length).length + 2;
    const wouldExceedCount = current.length >= cappedBatchSize;
    const wouldExceedChars = current.length > 0 && currentChars + blockLen > charBudget;

    if (wouldExceedCount || wouldExceedChars) {
      batches.push(current);
      current = [];
      currentChars = headerLen;
    }

    current.push(candidate);
    currentChars += formatCandidateForInput(candidate, current.length - 1).length + 2;
  }

  if (current.length > 0) batches.push(current);
  return batches;
}

export function buildJevDecisionRequest(
  candidates,
  { targetPatch = null, referenceDate = null, myChampion = null, model = JEV_MODEL } = {},
) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('Jev 判定対象の候補動画が1件以上必要です');
  }
  const totalQuestions = candidates.length * QUESTIONS_PER_VIDEO;
  if (totalQuestions > JEV_MAX_QUESTIONS_PER_REQUEST) {
    throw new Error(
      `1リクエストの質問数が上限(${JEV_MAX_QUESTIONS_PER_REQUEST})を超えています: ${totalQuestions}問 (${candidates.length}動画)`,
    );
  }

  const header = buildSharedInputHeader({ targetPatch, referenceDate, myChampion });
  const blocks = candidates.map((candidate, index) => formatCandidateForInput(candidate, index));
  const input = `${header}\n\n${blocks.join('\n\n')}`;

  const patchLabel = targetPatch ? `パッチ${targetPatch}` : '現行〜近年の環境';
  const dateLabel = referenceDate ? `基準日:${referenceDate}` : '現在';

  const questions = {};
  candidates.forEach((candidate, index) => {
    const keys = questionKeysForIndex(index);
    const id = cleanInlineText(String(candidate?.videoId ?? `unknown_${index}`), 64);
    const titleSnippet = cleanInlineText(candidate?.title || '', 80);
    const ref = `[VIDEO_${index}] (video_id=${id}${titleSnippet ? ` / 「${titleSnippet}」` : ''})`;

    questions[keys.isLanepinUsable] = {
      type: 'noul',
      instructions: `${ref} は LanePin のチャンプ／対面メモの材料として実践的に使えるか？レーン戦・立ち回り・ビルド・対面知識の学びがあれば Yes、純粋なネタ・雑談・面白切り抜き・LoL無関係なら No。`,
    };
    questions[keys.contentKind] = {
      type: 'choice',
      instructions: `${ref} の動画内容に最も合うカテゴリを1つ選んでください。`,
      criteria: { ...CONTENT_KIND_CRITERIA },
    };
    questions[keys.isRecentMeta] = {
      type: 'noul',
      instructions: `${ref} は ${patchLabel}（${dateLabel}）で参考にできる鮮度の動画か？古いパッチや旧シーズン前提の動画は No とすること。`,
    };
    questions[keys.memoValueScore] = {
      type: 'score',
      instructions: `${ref} について、LanePin の対面／チャンプメモへ落とし込む価値の高さを5段階で評価してください。`,
      criteria: [...MEMO_VALUE_RUBRIC],
    };
  });

  return { model, input, questions };
}

export function normalizeThresholds(overrides = {}) {
  const allowed = Array.isArray(overrides.allowedContentKinds)
    ? overrides.allowedContentKinds.filter((k) => typeof k === 'string' && k in CONTENT_KIND_CRITERIA)
    : [...DEFAULT_JEV_THRESHOLDS.allowedContentKinds];

  const minUsableProb =
    typeof overrides.minUsableProb === 'number' && Number.isFinite(overrides.minUsableProb)
      ? Math.max(0, Math.min(1, overrides.minUsableProb))
      : DEFAULT_JEV_THRESHOLDS.minUsableProb;

  const minRecentProb =
    typeof overrides.minRecentProb === 'number' && Number.isFinite(overrides.minRecentProb)
      ? Math.max(0, Math.min(1, overrides.minRecentProb))
      : DEFAULT_JEV_THRESHOLDS.minRecentProb;

  const minMemoScore =
    typeof overrides.minMemoScore === 'number' && Number.isFinite(overrides.minMemoScore)
      ? Math.max(1, Math.min(5, overrides.minMemoScore))
      : DEFAULT_JEV_THRESHOLDS.minMemoScore;

  return {
    allowedContentKinds: allowed.length > 0 ? allowed : [...DEFAULT_JEV_THRESHOLDS.allowedContentKinds],
    minUsableProb,
    minRecentProb,
    minMemoScore,
  };
}

export function normalizeUsage(rawResponse) {
  const u = rawResponse?.usage || rawResponse?.usageMetadata || {};
  const pickNumber = (...keys) => {
    for (const k of keys) {
      if (typeof u[k] === 'number' && Number.isFinite(u[k])) return u[k];
    }
    return null;
  };

  const inputTokens =
    pickNumber('total_input_tokens', 'totalInputTokens', 'input_tokens', 'inputTokens', 'promptTokenCount') ?? 0;
  const outputTokens =
    pickNumber('total_output_tokens', 'totalOutputTokens', 'output_tokens', 'outputTokens', 'candidatesTokenCount') ?? 0;
  const totalTokens = pickNumber('total_tokens', 'totalTokens', 'totalTokenCount') ?? inputTokens + outputTokens;

  return { inputTokens, outputTokens, totalTokens };
}

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function evaluateCandidateDecision(candidate, index, answers, rawThresholds = DEFAULT_JEV_THRESHOLDS) {
  const thresholds = normalizeThresholds(rawThresholds);
  const keys = questionKeysForIndex(index);
  const rejectReasons = [];

  const usableAns = answers?.[keys.isLanepinUsable];
  const kindAns = answers?.[keys.contentKind];
  const recentAns = answers?.[keys.isRecentMeta];
  const scoreAns = answers?.[keys.memoValueScore];

  const usableProb = finiteOrNull(usableAns?.noul);
  const contentKindChoice =
    typeof kindAns?.choice === 'string' && kindAns.choice.trim() ? kindAns.choice.trim() : null;
  const recentProb = finiteOrNull(recentAns?.noul);
  const rawScore = finiteOrNull(scoreAns?.score);
  const normalizedScore = rawScore !== null ? normalizeDecisionScore(rawScore) : null;

  // Fail-closed: any missing or invalid answer rejects the candidate.
  if (usableProb === null) {
    rejectReasons.push({
      code: 'missing_answer',
      field: 'is_lanepin_usable',
      message: 'is_lanepin_usable の応答が欠落または不正です',
    });
  }
  if (contentKindChoice === null || !(contentKindChoice in CONTENT_KIND_CRITERIA)) {
    rejectReasons.push({
      code: 'missing_answer',
      field: 'content_kind',
      message: 'content_kind の応答が欠落または未知のカテゴリです',
    });
  }
  if (recentProb === null) {
    rejectReasons.push({
      code: 'missing_answer',
      field: 'is_recent_meta',
      message: 'is_recent_meta の応答が欠落または不正です',
    });
  }
  if (normalizedScore === null) {
    rejectReasons.push({
      code: 'missing_answer',
      field: 'memo_value_score',
      message: 'memo_value_score の応答が欠落または範囲外です',
    });
  }

  if (usableProb !== null && usableProb < thresholds.minUsableProb) {
    rejectReasons.push({
      code: 'not_lanepin_usable',
      actual: usableProb,
      threshold: thresholds.minUsableProb,
      message: `実用性確率が閾値未満です (${usableProb.toFixed(2)} < ${thresholds.minUsableProb})`,
    });
  }

  if (
    contentKindChoice !== null &&
    contentKindChoice in CONTENT_KIND_CRITERIA &&
    !thresholds.allowedContentKinds.includes(contentKindChoice)
  ) {
    rejectReasons.push({
      code: 'disallowed_content_kind',
      actual: contentKindChoice,
      allowed: [...thresholds.allowedContentKinds],
      message: `動画種別が対象外です (${contentKindChoice})`,
    });
  }

  if (recentProb !== null && recentProb < thresholds.minRecentProb) {
    rejectReasons.push({
      code: 'stale_meta',
      actual: recentProb,
      threshold: thresholds.minRecentProb,
      message: `鮮度確率が閾値未満です (${recentProb.toFixed(2)} < ${thresholds.minRecentProb})`,
    });
  }

  if (normalizedScore !== null && normalizedScore < thresholds.minMemoScore) {
    rejectReasons.push({
      code: 'low_memo_value',
      actual: normalizedScore,
      rawScore,
      threshold: thresholds.minMemoScore,
      message: `メモ化価値スコアが閾値未満です (${normalizedScore.toFixed(2)}/5 < ${thresholds.minMemoScore})`,
    });
  }

  return {
    videoId: candidate?.videoId ?? null,
    candidate,
    accepted: rejectReasons.length === 0,
    rejectReasons,
    scores: {
      isLanepinUsable: {
        prob: usableProb,
        confidence: finiteOrNull(usableAns?.confidence),
      },
      contentKind: {
        choice: contentKindChoice,
        probabilities:
          kindAns?.probabilities && typeof kindAns.probabilities === 'object' ? { ...kindAns.probabilities } : null,
        confidence: finiteOrNull(kindAns?.confidence),
      },
      isRecentMeta: {
        prob: recentProb,
        confidence: finiteOrNull(recentAns?.confidence),
      },
      memoValueScore: {
        rawScore,
        score: normalizedScore,
        probabilities:
          scoreAns?.probabilities && typeof scoreAns.probabilities === 'object'
            ? { ...scoreAns.probabilities }
            : null,
        confidence: finiteOrNull(scoreAns?.confidence),
      },
    },
  };
}

export function parseJevDecisionResponse(candidates, response, thresholds = DEFAULT_JEV_THRESHOLDS) {
  if (
    !response ||
    typeof response !== 'object' ||
    !response.answers ||
    typeof response.answers !== 'object' ||
    Array.isArray(response.answers)
  ) {
    throw new Error('Jev API の応答に有効な answers オブジェクトが含まれていません');
  }
  const results = candidates.map((candidate, index) =>
    evaluateCandidateDecision(candidate, index, response.answers, thresholds),
  );
  return {
    results,
    accepted: results.filter((r) => r.accepted),
    rejected: results.filter((r) => !r.accepted),
    usage: normalizeUsage(response),
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeErrorSnippet(text, apiKey) {
  return maskSecret(cleanInlineText(String(text || ''), 240), apiKey);
}

export async function callJevDecisionsApi({
  apiKey,
  body,
  fetch: fetchImpl = globalThis.fetch,
  endpoint = JEV_DECISIONS_ENDPOINT,
  maxAttempts = 3,
  retryDelayMs = 2000,
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) throw new Error('Gemini APIキーが未設定です');
  if (typeof fetchImpl !== 'function') throw new Error('fetch 実装が必要です');
  if (!/^https:\/\//.test(String(endpoint || ''))) {
    throw new Error('Decisions API エンドポイントは https:// である必要があります');
  }

  const attempts = Math.max(1, Number.isInteger(maxAttempts) ? maxAttempts : 3);
  const baseDelay = Math.max(0, Number.isFinite(retryDelayMs) ? retryDelayMs : 2000);

  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let res;
    try {
      res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const msg = sanitizeErrorSnippet(err?.message || String(err), key);
      lastError = new Error(`Jev API 通信エラー (試行${attempt}/${attempts}): ${msg}`);
      if (attempt < attempts) {
        if (baseDelay > 0) await sleep(baseDelay * attempt);
        continue;
      }
      throw lastError;
    }

    if (res.ok) {
      try {
        return await res.json();
      } catch {
        throw new Error('Jev API の応答を JSON として解析できませんでした');
      }
    }

    let detail = '';
    try {
      if (typeof res.text === 'function') {
        detail = sanitizeErrorSnippet(await res.text(), key);
      } else if (typeof res.json === 'function') {
        const errJson = await res.json();
        detail = sanitizeErrorSnippet(errJson?.error?.message || JSON.stringify(errJson), key);
      }
    } catch {
      // Ignore error body read failure
    }

    const retryable = res.status === 429 || res.status >= 500;
    lastError = new Error(`Jev API HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
    if (!retryable || attempt === attempts) {
      throw lastError;
    }
    if (baseDelay > 0) await sleep(baseDelay * attempt);
  }

  throw lastError || new Error('Jev API 呼び出しに失敗しました');
}

function sortAcceptedResults(items) {
  return [...items].sort((a, b) => {
    const scoreDiff = (b.scores.memoValueScore.score ?? 0) - (a.scores.memoValueScore.score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    const usableDiff = (b.scores.isLanepinUsable.prob ?? 0) - (a.scores.isLanepinUsable.prob ?? 0);
    if (usableDiff !== 0) return usableDiff;
    return String(b.candidate?.publishedAt || '').localeCompare(String(a.candidate?.publishedAt || ''));
  });
}

export async function screenVideosWithJev({
  candidates,
  apiKey,
  targetPatch = null,
  referenceDate = null,
  myChampion = null,
  thresholds = {},
  batchSize = DEFAULT_BATCH_SIZE,
  maxInputChars = DEFAULT_MAX_INPUT_CHARS,
  fetch: fetchImpl = globalThis.fetch,
  endpoint = JEV_DECISIONS_ENDPOINT,
  model = JEV_MODEL,
  maxAttempts = 3,
  retryDelayMs = 2000,
}) {
  const mergedThresholds = normalizeThresholds(thresholds);
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return {
      accepted: [],
      rejected: [],
      results: [],
      batches: 0,
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      thresholds: mergedThresholds,
      model,
    };
  }

  const batches = chunkCandidates(candidates, {
    maxVideosPerBatch: batchSize,
    maxInputChars,
    targetPatch,
    referenceDate,
    myChampion,
  });

  const allResults = [];
  const totalUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  for (const batch of batches) {
    const body = buildJevDecisionRequest(batch, { targetPatch, referenceDate, myChampion, model });
    const rawResponse = await callJevDecisionsApi({
      apiKey,
      body,
      fetch: fetchImpl,
      endpoint,
      maxAttempts,
      retryDelayMs,
    });
    const parsed = parseJevDecisionResponse(batch, rawResponse, mergedThresholds);
    allResults.push(...parsed.results);
    totalUsage.inputTokens += parsed.usage.inputTokens;
    totalUsage.outputTokens += parsed.usage.outputTokens;
    totalUsage.totalTokens += parsed.usage.totalTokens;
  }

  return {
    accepted: sortAcceptedResults(allResults.filter((r) => r.accepted)),
    rejected: allResults.filter((r) => !r.accepted),
    results: allResults,
    batches: batches.length,
    usage: totalUsage,
    thresholds: mergedThresholds,
    model,
  };
}

export function formatJevScreeningReport(screenResult) {
  const { results, accepted, rejected, batches, usage, model } = screenResult;
  const lines = [
    `[Jev スクリーニング結果 (${model || JEV_MODEL})] 合格 ${accepted.length}件 / 除外 ${rejected.length}件 (計 ${results.length}件, ${batches}バッチ)`,
    `  トークン: input=${usage.inputTokens}, output=${usage.outputTokens}, total=${usage.totalTokens}`,
  ];

  for (const r of results) {
    const status = r.accepted ? 'PASS' : 'REJECT';
    const usableStr = r.scores.isLanepinUsable.prob !== null ? r.scores.isLanepinUsable.prob.toFixed(2) : '?';
    const kindStr = r.scores.contentKind.choice || '?';
    const recentStr = r.scores.isRecentMeta.prob !== null ? r.scores.isRecentMeta.prob.toFixed(2) : '?';
    const scoreStr =
      r.scores.memoValueScore.score !== null ? `${r.scores.memoValueScore.score.toFixed(2)}/5` : '?';
    const title = cleanInlineText(r.candidate?.title || '', 55);
    const reasons =
      r.rejectReasons.length > 0 ? ` | 理由: ${r.rejectReasons.map((x) => x.code).join(', ')}` : '';
    lines.push(
      `  [${status}] ${r.videoId || '(no-id)'} | kind=${kindStr} usable=${usableStr} recent=${recentStr} score=${scoreStr}${reasons}${title ? ` | ${title}` : ''}`,
    );
  }

  return lines.join('\n');
}
