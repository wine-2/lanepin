import { maskSecret } from './env.mjs';

export const JEV_DECISIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
export const JEV_MODEL = 'gemini-decision-1';
export const JEV_MAX_QUESTIONS_PER_REQUEST = 1000;
export const QUESTIONS_PER_MATCH = 5;
export const MAX_MATCHES_PER_REQUEST = Math.floor(JEV_MAX_QUESTIONS_PER_REQUEST / QUESTIONS_PER_MATCH); // 200
export const DEFAULT_BATCH_SIZE = 20; // 20 * 5 = 100 questions (<< 1,000 limit)
export const DEFAULT_MAX_INPUT_CHARS = 120_000;

export const PRIMARY_ISSUE_CRITERIA = Object.freeze({
  early_gank_death:
    '序盤〜レーン戦中（〜15分）のガンク死・視界管理不足・押しすぎによる被ガンクが最も大きな敗因・課題である',
  early_trade_loss:
    '序盤（Lv1〜6）の1v1対面トレード負け・オールイン判断ミス・ソロキル被弾が最も大きな敗因・課題である',
  cs_wave_deficit:
    'キル差よりもCS差・ウェーブ管理・リコールタイミングの遅れによってゴールド／経験値差をつけられたのが最も大きな課題である',
  mid_late_macro_death:
    'レーン戦後（15分以降）の中終盤キャッチ死・サイド管理・集団戦ポジショニングミスが最も大きな敗因・課題である',
  solid_lane_play:
    'レーン戦は良好または優位であり、大きな個人ミスは見当たらない',
});

export const PRIMARY_ISSUE_LABELS_JA = Object.freeze({
  early_gank_death: '序盤ガンク死・視界/押しすぎ',
  early_trade_loss: '序盤Lv1〜6トレード負け・ソロデス',
  cs_wave_deficit: 'CS/ウェーブ管理・リコール遅れ',
  mid_late_macro_death: '中終盤キャッチ・集団戦ミス',
  solid_lane_play: 'レーン戦良好（大きな個人ミスなし）',
});

// Decisions API の type:"score" は 0始まり (0.0〜4.0) を返す。
// normalizeDecisionScore() で必ず +1 して 1.0〜5.0 点に正規化する。
export const LANE_PERFORMANCE_RUBRIC = Object.freeze([
  '1点: 序盤から大きく崩れた（複数デスや大幅なCS・ゴールド差でレーン戦が破綻している）',
  '2点: レーン戦で明確な不利を背負った（ソロデス・ガンク死、または大きなCS/Gold差で主導権を失った）',
  '3点: 互角〜やや課題あり（致命的な崩壊はないが、トレード・CS・視界管理に改善余地がある）',
  '4点: 安定した良好なレーン戦（対面へリードを取るか、厳しい局面を最小失点で捌き切った）',
  '5点: 支配的なレーン戦（CS・ゴールド・経験値・キル関与すべてで対面を大きく上回った）',
]);

export const DEFAULT_DIAGNOSIS_THRESHOLDS = Object.freeze({
  minUpdateMemoProb: 0.5,
});

function cleanInline(value, maxLength = 160) {
  if (typeof value !== 'string') return '';
  const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > maxLength ? `${s.slice(0, maxLength - 1)}…` : s;
}

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function signed(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return n > 0 ? `+${n}` : `${n}`;
}

/**
 * Converts Gemini Decisions API 0-based score (0.0..maxIndex) to 1-based (1.0..maxIndex+1).
 * Returns null for missing/invalid/out-of-range values (fail-closed).
 */
export function normalizeDecisionScore(rawScore, maxIndex = LANE_PERFORMANCE_RUBRIC.length - 1) {
  if (typeof rawScore !== 'number' || !Number.isFinite(rawScore)) return null;
  if (rawScore < 0 || rawScore > maxIndex) return null;
  return Number((rawScore + 1).toFixed(4));
}

export function questionKeysForIndex(index) {
  const prefix = `m${index}__`;
  return {
    primaryIssue: `${prefix}primary_issue`,
    diedToGank: `${prefix}died_to_gank`,
    lostEarlyTrade: `${prefix}lost_early_trade`,
    shouldUpdateLanepinMemo: `${prefix}should_update_lanepin_memo`,
    lanePerformanceScore: `${prefix}lane_performance_score`,
  };
}

export function buildSharedInputHeader() {
  return [
    '以下は League of Legends (LoL) の試合データ（Riot Match-V5 + Timeline）を構造化圧縮した coach_digest 一覧です。',
    '各質問では指定された [MATCH_n] の実データ（5/10/15分対面差・全デスログ・レーン戦転換点・チーム転換点）のみに基づいて独立かつ客観的に診断してください。',
    '数値やデス時刻に明確な根拠がある項目を重視し、推測で補わないこと。',
  ].join('\n');
}

export function formatDigestForJevInput(digest, index) {
  const m = digest?.meta || {};
  const matchup = m.enemyChampion ? `${m.myChampion} vs ${m.enemyChampion}` : `${m.myChampion || 'Unknown'}`;
  const resultLabel = m.win ? 'WIN' : 'LOSS';
  const kda = m.kda ? `${m.kda.kills}/${m.kda.deaths}/${m.kda.assists} (KDA ${m.kda.ratio})` : '0/0/0';
  const vision = m.vision
    ? `VS:${m.vision.score} CW:${m.vision.controlWards} WP:${m.vision.wardsPlaced} WK:${m.vision.wardsKilled}`
    : 'VS:0';

  const lines = [
    `[MATCH_${index}]`,
    `match_id: ${cleanInline(String(m.matchId || `match_${index}`), 64)} | patch: ${m.patch || 'Current'} | result: ${resultLabel} | duration: ${m.durationLabel || '0:00'}`,
    `lane: ${m.lane || 'UNKNOWN'} (${m.teamSide || 'blue'}) | matchup: ${matchup}`,
    `stats: KDA ${kda} | KP ${m.kpPercent ?? 0}% | CS ${m.totalCs ?? 0} (${m.csPerMin ?? 0}/m) | Gold ${m.goldEarned ?? 0} | ${vision}`,
  ];

  const snapshots = Array.isArray(digest?.snapshots) ? digest.snapshots : [];
  if (snapshots.length > 0) {
    lines.push('lane_snapshots:');
    for (const s of snapshots) {
      const diffPart = s.diff
        ? `diff(CS:${signed(s.diff.cs)}, Gold:${signed(s.diff.gold)}, XP:${signed(s.diff.xp)}, Lv:${signed(s.diff.level)})`
        : 'no_lane_opponent';
      lines.push(
        `  @${s.minute}m(${s.phaseLabel}): my(CS:${s.my.cs}[${s.my.phaseCsPerMin}/m], G:${s.my.gold}, Lv:${s.my.level}) | ${diffPart}`,
      );
    }
  }

  const ds = digest?.deathSummary || {};
  lines.push(
    `death_summary: total=${ds.total ?? 0}, early_lane=${ds.earlyLane ?? 0}, lane_phase=${ds.lanePhase ?? 0}, solo_lane=${ds.soloLaneDeaths ?? 0}, gank=${ds.gankDeaths ?? 0}, teamfight=${ds.teamfightDeaths ?? 0}, caught_out=${ds.caughtOutDeaths ?? 0}`,
  );

  const deaths = Array.isArray(digest?.deaths) ? digest.deaths : [];
  if (deaths.length > 0) {
    lines.push('deaths:');
    for (const d of deaths) {
      const enemies = (d.involvedEnemies || []).map((e) => `${e.champion}(${e.role})`).join('+');
      lines.push(
        `  #${d.index} ${d.timeLabel} Lv${d.myLevel}${d.enemyLevel ? `/vsLv${d.enemyLevel}` : ''} [${d.category}] @${d.areaLabel} by ${enemies || d.killer?.champion || 'Unknown'}`,
      );
    }
  }

  const laneMoments = Array.isArray(digest?.keyMoments?.lane) ? digest.keyMoments.lane : [];
  if (laneMoments.length > 0) {
    lines.push('key_moments_lane:');
    for (const km of laneMoments) {
      lines.push(`  - ${km.timeLabel} [${km.kind}] ${cleanInline(km.summary, 110)}`);
    }
  }

  const teamMoments = Array.isArray(digest?.keyMoments?.team) ? digest.keyMoments.team : [];
  if (teamMoments.length > 0) {
    lines.push('key_moments_team:');
    for (const km of teamMoments) {
      lines.push(`  - ${km.timeLabel} [${km.kind}] ${cleanInline(km.summary, 110)}`);
    }
  }

  return lines.join('\n');
}

/**
 * Splits digests safely within both the 1,000-question request cap (max 200 matches * 5 questions)
 * and the input character budget.
 */
export function chunkDigests(
  digests,
  { maxMatchesPerBatch = DEFAULT_BATCH_SIZE, maxInputChars = DEFAULT_MAX_INPUT_CHARS } = {},
) {
  if (!Array.isArray(digests) || digests.length === 0) return [];

  const cappedBatchSize = Math.max(
    1,
    Math.min(
      Number.isInteger(maxMatchesPerBatch) && maxMatchesPerBatch > 0
        ? maxMatchesPerBatch
        : DEFAULT_BATCH_SIZE,
      MAX_MATCHES_PER_REQUEST,
    ),
  );
  const charBudget =
    Number.isFinite(maxInputChars) && maxInputChars > 0 ? maxInputChars : DEFAULT_MAX_INPUT_CHARS;
  const headerLen = buildSharedInputHeader().length + 2;

  const batches = [];
  let current = [];
  let currentChars = headerLen;

  for (const digest of digests) {
    const blockLen = formatDigestForJevInput(digest, current.length).length + 2;
    const wouldExceedCount = current.length >= cappedBatchSize;
    const wouldExceedChars = current.length > 0 && currentChars + blockLen > charBudget;

    if (wouldExceedCount || wouldExceedChars) {
      batches.push(current);
      current = [];
      currentChars = headerLen;
    }

    current.push(digest);
    currentChars += formatDigestForJevInput(digest, current.length - 1).length + 2;
  }

  if (current.length > 0) batches.push(current);
  return batches;
}

export function buildJevDiagnosisRequest(digests, { model = JEV_MODEL } = {}) {
  if (!Array.isArray(digests) || digests.length === 0) {
    throw new Error('Jev 診断対象の coach_digest が1件以上必要です');
  }
  const totalQuestions = digests.length * QUESTIONS_PER_MATCH;
  if (totalQuestions > JEV_MAX_QUESTIONS_PER_REQUEST) {
    throw new Error(
      `1リクエストの質問数が上限(${JEV_MAX_QUESTIONS_PER_REQUEST})を超えています: ${totalQuestions}問 (${digests.length}試合)`,
    );
  }

  const header = buildSharedInputHeader();
  const blocks = digests.map((digest, index) => formatDigestForJevInput(digest, index));
  const input = `${header}\n\n${blocks.join('\n\n')}`;

  const questions = {};
  digests.forEach((digest, index) => {
    const keys = questionKeysForIndex(index);
    const matchId = cleanInline(String(digest?.meta?.matchId || `match_${index}`), 64);
    const matchup = digest?.meta?.enemyChampion
      ? `${digest.meta.myChampion} vs ${digest.meta.enemyChampion}`
      : digest?.meta?.myChampion || 'Unknown';
    const ref = `[MATCH_${index}] (${matchId} / ${matchup})`;

    questions[keys.primaryIssue] = {
      type: 'choice',
      instructions: `${ref} の敗因・改善課題として最も当てはまるカテゴリを1つ選んでください。`,
      criteria: { ...PRIMARY_ISSUE_CRITERIA },
    };
    questions[keys.diedToGank] = {
      type: 'noul',
      instructions: `${ref} において、レーン戦中（〜15分）のガンク死が試合またはレーン戦の大きな痛手になったか？`,
    };
    questions[keys.lostEarlyTrade] = {
      type: 'noul',
      instructions: `${ref} において、序盤（Lv1〜6）の1v1トレードやオールイン判断で明確な不利（ソロデスや大幅な序盤差）を背負ったか？`,
    };
    questions[keys.shouldUpdateLanepinMemo] = {
      type: 'noul',
      instructions: `${ref} の実戦結果から、次回同じ対面を引いた時に役立つ具体的な教訓を LanePin の対面メモへ追記・更新すべきか？`,
    };
    questions[keys.lanePerformanceScore] = {
      type: 'score',
      instructions: `${ref} のレーン戦パフォーマンス総合評価を5段階で採点してください。`,
      criteria: [...LANE_PERFORMANCE_RUBRIC],
    };
  });

  return { model, input, questions };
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

export function normalizeDiagnosisThresholds(overrides = {}) {
  const minUpdateMemoProb =
    typeof overrides.minUpdateMemoProb === 'number' && Number.isFinite(overrides.minUpdateMemoProb)
      ? Math.max(0, Math.min(1, overrides.minUpdateMemoProb))
      : DEFAULT_DIAGNOSIS_THRESHOLDS.minUpdateMemoProb;
  return { minUpdateMemoProb };
}

export function evaluateMatchDecision(digest, index, answers, rawThresholds = DEFAULT_DIAGNOSIS_THRESHOLDS) {
  const thresholds = normalizeDiagnosisThresholds(rawThresholds);
  const keys = questionKeysForIndex(index);
  const missingFields = [];

  const issueAns = answers?.[keys.primaryIssue];
  const gankAns = answers?.[keys.diedToGank];
  const tradeAns = answers?.[keys.lostEarlyTrade];
  const memoAns = answers?.[keys.shouldUpdateLanepinMemo];
  const scoreAns = answers?.[keys.lanePerformanceScore];

  const issueChoice =
    typeof issueAns?.choice === 'string' && Object.hasOwn(PRIMARY_ISSUE_CRITERIA, issueAns.choice.trim())
      ? issueAns.choice.trim()
      : null;
  const gankProb = finiteOrNull(gankAns?.noul);
  const tradeProb = finiteOrNull(tradeAns?.noul);
  const updateMemoProb = finiteOrNull(memoAns?.noul);
  const rawScore = finiteOrNull(scoreAns?.score);
  const normalizedScore = rawScore !== null ? normalizeDecisionScore(rawScore) : null;

  if (issueChoice === null) missingFields.push('primary_issue');
  if (gankProb === null) missingFields.push('died_to_gank');
  if (tradeProb === null) missingFields.push('lost_early_trade');
  if (updateMemoProb === null) missingFields.push('should_update_lanepin_memo');
  if (normalizedScore === null) missingFields.push('lane_performance_score');

  const valid = missingFields.length === 0;
  const shouldUpdateMemo = valid && updateMemoProb >= thresholds.minUpdateMemoProb;

  return {
    matchId: digest?.meta?.matchId || `match_${index}`,
    valid,
    missingFields,
    shouldUpdateMemo,
    axes: {
      primaryIssue: {
        choice: issueChoice,
        label: issueChoice ? PRIMARY_ISSUE_LABELS_JA[issueChoice] : '不明',
        probabilities:
          issueAns?.probabilities && typeof issueAns.probabilities === 'object'
            ? { ...issueAns.probabilities }
            : null,
        confidence: finiteOrNull(issueAns?.confidence),
      },
      diedToGank: {
        prob: gankProb,
        confidence: finiteOrNull(gankAns?.confidence),
      },
      lostEarlyTrade: {
        prob: tradeProb,
        confidence: finiteOrNull(tradeAns?.confidence),
      },
      shouldUpdateLanepinMemo: {
        prob: updateMemoProb,
        confidence: finiteOrNull(memoAns?.confidence),
      },
      lanePerformanceScore: {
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

export function parseJevDiagnosisResponse(digests, response, thresholds = DEFAULT_DIAGNOSIS_THRESHOLDS) {
  if (
    !response ||
    typeof response !== 'object' ||
    !response.answers ||
    typeof response.answers !== 'object' ||
    Array.isArray(response.answers)
  ) {
    throw new Error('Jev API の応答に有効な answers オブジェクトが含まれていません');
  }
  const results = digests.map((digest, index) =>
    evaluateMatchDecision(digest, index, response.answers, thresholds),
  );
  return {
    results,
    usage: normalizeUsage(response),
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeErrorSnippet(text, apiKey) {
  return maskSecret(cleanInline(String(text || ''), 240), apiKey);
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
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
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
      // ignore error body read failure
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

export async function diagnoseMatchesWithJev({
  digests,
  apiKey,
  thresholds = {},
  batchSize = DEFAULT_BATCH_SIZE,
  maxInputChars = DEFAULT_MAX_INPUT_CHARS,
  fetch: fetchImpl = globalThis.fetch,
  endpoint = JEV_DECISIONS_ENDPOINT,
  model = JEV_MODEL,
  maxAttempts = 3,
  retryDelayMs = 2000,
}) {
  const mergedThresholds = normalizeDiagnosisThresholds(thresholds);
  if (!Array.isArray(digests) || digests.length === 0) {
    return {
      results: [],
      batches: 0,
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      thresholds: mergedThresholds,
      model,
    };
  }

  const batches = chunkDigests(digests, { maxMatchesPerBatch: batchSize, maxInputChars });
  const allResults = [];
  const totalUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  for (const batch of batches) {
    const body = buildJevDiagnosisRequest(batch, { model });
    const rawResponse = await callJevDecisionsApi({
      apiKey,
      body,
      fetch: fetchImpl,
      endpoint,
      maxAttempts,
      retryDelayMs,
    });
    const parsed = parseJevDiagnosisResponse(batch, rawResponse, mergedThresholds);
    allResults.push(...parsed.results);
    totalUsage.inputTokens += parsed.usage.inputTokens;
    totalUsage.outputTokens += parsed.usage.outputTokens;
    totalUsage.totalTokens += parsed.usage.totalTokens;
  }

  return {
    results: allResults,
    batches: batches.length,
    usage: totalUsage,
    thresholds: mergedThresholds,
    model,
  };
}

export function formatJevDiagnosisReport(digests, diagnosisResult) {
  const { results, batches, usage, model } = diagnosisResult;
  const updateCount = results.filter((r) => r.shouldUpdateMemo).length;
  const lines = [
    `[Jev 試合診断 (${model || JEV_MODEL})] ${results.length}試合 (${batches}バッチ) | メモ追記推奨 ${updateCount}件`,
    `  トークン: input=${usage.inputTokens}, output=${usage.outputTokens}, total=${usage.totalTokens}`,
  ];

  results.forEach((r, idx) => {
    const d = digests[idx];
    const m = d?.meta || {};
    const c = d?.compression || {};
    const matchup = m.enemyChampion ? `${m.myChampion} vs ${m.enemyChampion}` : m.myChampion || '?';
    const scoreStr =
      r.axes.lanePerformanceScore.score !== null ? `${r.axes.lanePerformanceScore.score.toFixed(2)}/5` : '?';
    const gankStr = r.axes.diedToGank.prob !== null ? r.axes.diedToGank.prob.toFixed(2) : '?';
    const tradeStr = r.axes.lostEarlyTrade.prob !== null ? r.axes.lostEarlyTrade.prob.toFixed(2) : '?';
    const memoStr = r.axes.shouldUpdateLanepinMemo.prob !== null ? r.axes.shouldUpdateLanepinMemo.prob.toFixed(2) : '?';
    const flag = r.shouldUpdateMemo ? 'MEMO' : 'KEEP';
    lines.push(
      `  [${flag}] ${r.matchId} | ${matchup} (${m.win ? 'WIN' : 'LOSS'}) | 圧縮 ${c.ratioLabel || '-'} | issue=${r.axes.primaryIssue.choice || '?'} score=${scoreStr} gank=${gankStr} trade=${tradeStr} memo=${memoStr}`,
    );
  });

  return lines.join('\n');
}
