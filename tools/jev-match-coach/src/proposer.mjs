import { toCanonicalChampionName } from './champions.mjs';
import { maskSecret } from './env.mjs';
import { PRIMARY_ISSUE_LABELS_JA } from './jev.mjs';

export const DEFAULT_GEMINI_ENHANCE_MODEL = 'gemini-2.5-flash';

export function buildGeminiEnhanceEndpoint(model = DEFAULT_GEMINI_ENHANCE_MODEL) {
  const safeModel = String(model || DEFAULT_GEMINI_ENHANCE_MODEL).trim();
  if (!/^[A-Za-z0-9._-]+$/.test(safeModel)) {
    throw new Error(`不正な Gemini モデル名です: ${safeModel}`);
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
}

function cleanLine(value, maxLength = 120) {
  if (typeof value !== 'string') return '';
  const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > maxLength ? `${s.slice(0, maxLength - 1)}…` : s;
}

function signed(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return n > 0 ? `+${n}` : `${n}`;
}

function findSnapshot(digest, minute) {
  return (digest?.snapshots || []).find((s) => s.minute === minute) || null;
}

function formatDateTag(digest, fallbackDate) {
  if (digest?.meta?.playedAt) {
    const iso = String(digest.meta.playedAt);
    if (/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10);
  }
  return fallbackDate || new Date().toISOString().slice(0, 10);
}

/**
 * Deterministic, zero-extra-cost LanePin matchup memo proposal builder.
 * Grounded STRICTLY in facts from `coach_digest` and the Jev 5-axis diagnosis.
 */
export function buildDeterministicMemoProposal(digest, diagnosis, { referenceDate = null } = {}) {
  const m = digest?.meta || {};
  const myChampion = toCanonicalChampionName(m.myChampion || '');
  const enemyChampion = m.enemyChampion ? toCanonicalChampionName(m.enemyChampion) : '';
  const issue = diagnosis?.axes?.primaryIssue?.choice || 'solid_lane_play';
  const issueLabel = PRIMARY_ISSUE_LABELS_JA[issue] || '診断結果';
  const score = diagnosis?.axes?.lanePerformanceScore?.score ?? null;

  const snap5 = findSnapshot(digest, 5);
  const snap10 = findSnapshot(digest, 10);
  const snap15 = findSnapshot(digest, 15);
  const deaths = Array.isArray(digest?.deaths) ? digest.deaths : [];
  const gankDeaths = deaths.filter((d) => d.isGank);
  const soloLaneDeaths = deaths.filter((d) => d.isSoloLaneDeath);
  const earlyDeaths = deaths.filter((d) => d.isLanePhase && d.myLevel <= 3);
  const midLateDeaths = deaths.filter((d) => !d.isLanePhase);

  const dateTag = formatDateTag(digest, referenceDate);
  const patch = m.patch || 'Current';

  // 1. lv1_3 (early lane fact + immediate reminder)
  let lv1_3 = '';
  if (earlyDeaths.length > 0) {
    const first = earlyDeaths[0];
    const who = (first.involvedEnemies || []).map((e) => e.champion).join('+') || first.killer?.champion || '敵';
    if (first.isGank) {
      lv1_3 = `${first.timeLabel}(Lv${first.myLevel})に${who}のガンク死。序盤押し込み時はリバー視界とJG位置を確認`;
    } else if (first.isSoloLaneDeath) {
      lv1_3 = `${first.timeLabel}(Lv${first.myLevel})に${who}へ対面ソロデス。Lv1〜6の無理なオールインを避け短時間トレード徹底`;
    } else {
      lv1_3 = `${first.timeLabel}(Lv${first.myLevel})に${first.areaLabel}で序盤デス(${who})。序盤の立ち位置を安全寄りに保つ`;
    }
  } else if (snap5?.diff && snap5.diff.cs <= -6) {
    lv1_3 = `5分CS差${signed(snap5.diff.cs)}(${snap5.my.phaseCsPerMin}/分)。序盤ウェーブの取りこぼしを防ぎ経験値優先で受ける`;
  } else if (snap5?.diff) {
    const deathsByFive = deaths.filter((d) => d.timeSec <= snap5.timestampSec).length;
    lv1_3 = `5分時点のデス${deathsByFive}回・CS差${signed(snap5.diff.cs)}/Gold差${signed(snap5.diff.gold)}。序盤のHPとウェーブを確認`;
  } else {
    lv1_3 = `序盤デス${earlyDeaths.length}回。Lv1〜3はウェーブ主導権とHP温存を優先`;
  }

  // 2. keyThreat (primary concrete threat observed in this match)
  let keyThreat = '';
  if (issue === 'early_gank_death' && gankDeaths.length > 0) {
    const g = gankDeaths[0];
    const who = (g.involvedEnemies || []).map((e) => e.champion).join('+');
    keyThreat = `${g.timeLabel}に${g.areaLabel}でガンク死(${who})・計${gankDeaths.length}回。制御ワード${m.vision?.controlWards ?? 0}個と押しすぎに注意`;
  } else if (issue === 'early_trade_loss' && soloLaneDeaths.length > 0) {
    const s = soloLaneDeaths[0];
    keyThreat = `${s.timeLabel}(Lv${s.myLevel})に${s.killer.champion}へソロデス(レーン単独死${soloLaneDeaths.length}回)。仕掛ける前に体力差を確認`;
  } else if (issue === 'cs_wave_deficit') {
    const cs10 = snap10?.diff ? `10分CS差${signed(snap10.diff.cs)}/Gold差${signed(snap10.diff.gold)}` : '';
    const cs15 = snap15?.diff ? `15分CS差${signed(snap15.diff.cs)}` : '';
    keyThreat = `${[cs10, cs15].filter(Boolean).join('・') || `CS ${m.csPerMin}/分`}。ウェーブ管理とリコール時機を見直す`;
  } else if (issue === 'mid_late_macro_death' && midLateDeaths.length > 0) {
    const ml = midLateDeaths[0];
    keyThreat = `15分以降のデス${midLateDeaths.length}回（例:${ml.timeLabel} ${ml.areaLabel}で${ml.categoryLabel}）。視界外サイド押しと集団戦立ち位置`;
  } else if (gankDeaths.length > 0) {
    const g = gankDeaths[0];
    keyThreat = `${g.timeLabel}に${g.areaLabel}でガンク死(${(g.involvedEnemies || []).map((e) => e.champion).join('+')})。中盤前の被ガンク警戒`;
  } else if (soloLaneDeaths.length > 0) {
    const s = soloLaneDeaths[0];
    keyThreat = `${s.timeLabel}(Lv${s.myLevel})の対面ソロデス。${enemyChampion || '対面'}のパワースパイク帯での深追い`;
  } else {
    const diff10 = snap10?.diff ? `10分Gold差${signed(snap10.diff.gold)}` : '';
    keyThreat = `${diff10 ? `${diff10}・` : ''}総デス${deaths.length}回。不用意なキャッチ死を避けリードを維持`;
  }

  // 3. winCon (actionable next-game takeaway grounded in match numbers)
  let winCon = '';
  if (issue === 'early_gank_death') {
    winCon = `制御ワード購入${m.vision?.controlWards ?? 0}個。押し込み前にリバーへワードを置く`;
  } else if (issue === 'early_trade_loss') {
    const refSnap = snap10?.diff ? `10分CS差${signed(snap10.diff.cs)}` : '序盤ファーム';
    winCon = `今回の目安は${refSnap}。序盤の長い殴り合いを控え、JGと仕掛ける`;
  } else if (issue === 'cs_wave_deficit') {
    const phaseNote = snap10 ? `5-10m ${snap10.my.phaseCsPerMin}CS/分` : `平均${m.csPerMin}CS/分`;
    winCon = `今回${phaseNote}。ウェーブを押し切ってからリコールする`;
  } else if (issue === 'mid_late_macro_death') {
    winCon = `15分以降のデス${midLateDeaths.length}回。味方合流とオブジェクト前視界を優先する`;
  } else {
    const diff15 = snap15?.diff
      ? `15分CS差${signed(snap15.diff.cs)}/Gold差${signed(snap15.diff.gold)}`
      : snap10?.diff
        ? `10分Gold差${signed(snap10.diff.gold)}`
        : `KDA ${m.kda?.kills ?? 0}/${m.kda?.deaths ?? 0}/${m.kda?.assists ?? 0}`;
    winCon = `今回のレーン指標は${diff15}。オブジェクト前の合流を意識する`;
  }

  lv1_3 = cleanLine(lv1_3, 120);
  keyThreat = cleanLine(keyThreat, 120);
  winCon = cleanLine(winCon, 120);

  const body = [`・Lv1〜3：${lv1_3}`, `・注意：${keyThreat}`, `・勝ち筋：${winCon}`].join('\n');

  const factBits = [];
  if (gankDeaths.length > 0) factBits.push(`${gankDeaths[0].timeLabel}ガンク死`);
  if (soloLaneDeaths.length > 0) factBits.push(`${soloLaneDeaths[0].timeLabel}対面ソロ死`);
  if (snap10?.diff) factBits.push(`10m CS${signed(snap10.diff.cs)}/G${signed(snap10.diff.gold)}`);
  if (snap15?.diff) factBits.push(`15m CS${signed(snap15.diff.cs)}/G${signed(snap15.diff.gold)}`);
  if (factBits.length === 0) factBits.push(`CS ${m.csPerMin ?? 0}/m・デス${deaths.length}`);

  const scoreLabel = score !== null ? `${score.toFixed(1)}/5` : '-/5';
  const kdaLabel = `${m.kda?.kills ?? 0}/${m.kda?.deaths ?? 0}/${m.kda?.assists ?? 0}`;
  const quickNoteText = cleanLine(
    `[${dateTag} / Patch ${patch} / ${m.matchId}] ${m.win ? 'WIN' : 'LOSS'} ${kdaLabel} (評価${scoreLabel}・${issueLabel}): ${factBits.join(' / ')}`,
    180,
  );

  const targetScope = myChampion && enemyChampion ? 'matchup' : myChampion ? 'self' : 'macro';

  return {
    mode: 'deterministic',
    matchId: m.matchId || 'unknown_match',
    patch,
    playedAt: m.playedAt,
    targetScope,
    myChampion,
    enemyChampion,
    primaryIssue: issue,
    lanePerformanceScore: score,
    shouldUpdateMemo: Boolean(diagnosis?.shouldUpdateMemo),
    lv1_3,
    keyThreat,
    winCon,
    body,
    quickNoteText,
  };
}

export function buildGeminiEnhanceRequest(digest, diagnosis, baseProposal) {
  const compactPayload = {
    meta: digest.meta,
    snapshots: digest.snapshots,
    deathSummary: digest.deathSummary,
    deaths: digest.deaths,
    keyMoments: digest.keyMoments,
    jevDiagnosis: {
      primaryIssue: diagnosis?.axes?.primaryIssue?.choice,
      diedToGankProb: diagnosis?.axes?.diedToGank?.prob,
      lostEarlyTradeProb: diagnosis?.axes?.lostEarlyTrade?.prob,
      shouldUpdateMemoProb: diagnosis?.axes?.shouldUpdateLanepinMemo?.prob,
      lanePerformanceScore: diagnosis?.axes?.lanePerformanceScore?.score,
    },
  };

  const prompt = [
    'あなたは League of Legends のコーチです。以下の圧縮済み試合データ (coach_digest) と Jev 5軸診断結果だけをもとに、試合中オーバーレイメモアプリ「LanePin」にそのまま貼れる超簡潔な日本語の対面メモ追記案を作成してください。',
    '',
    '厳守ルール:',
    '- coach_digest に実際に含まれる事実・時刻・CS差・Gold差・デス理由・チャンプ名のみを使うこと。存在しないスキル名や出来事を推測・捏造しないこと。',
    '- ベース案の各行から、次回の行動だけを35文字程度の自然な日本語に整えてください。観測事実・数値・時刻・チャンプ名は出力せず、次回の助言だけを返してください。',
    '',
    'ベース案（参考）:',
    baseProposal.body,
    '',
    'coach_digest + Jev診断:',
    JSON.stringify(compactPayload),
  ].join('\n');

  return {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          lv1_3: { type: 'STRING' },
          keyThreat: { type: 'STRING' },
          winCon: { type: 'STRING' },
        },
        required: ['lv1_3', 'keyThreat', 'winCon'],
      },
    },
  };
}

export function extractGeminiJsonFromResponse(response) {
  const candidate = Array.isArray(response?.candidates) ? response.candidates[0] : null;
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const rawText = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  if (!rawText) {
    throw new Error('Gemini 追記生成APIの応答にテキスト本文がありません');
  }
  const stripped = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(stripped);
  } catch {
    throw new Error('Gemini 追記生成APIの応答を JSON として解析できませんでした');
  }
}

export function sanitizeEnhancedProposal(raw, baseProposal) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Gemini 追記生成結果がオブジェクトではありません');
  }
  const rewriteAdvice = (field) => {
    const advice = cleanLine(raw[field], 65);
    if (!advice || /[\d０-９]/u.test(advice)) throw new Error('Gemini の助言に未検証の数値または空欄があります');
    // Preserve the deterministic evidence before the advice. Use the original
    // line when it has no separate evidence sentence.
    const boundary = baseProposal[field].indexOf('。');
    return boundary < 0 ? baseProposal[field] : `${baseProposal[field].slice(0, boundary + 1)}${advice}`;
  };
  const lv1_3 = rewriteAdvice('lv1_3');
  const keyThreat = rewriteAdvice('keyThreat');
  const winCon = rewriteAdvice('winCon');
  const body = [`・Lv1〜3：${lv1_3}`, `・注意：${keyThreat}`, `・勝ち筋：${winCon}`].join('\n');

  return {
    ...baseProposal,
    mode: 'gemini',
    lv1_3,
    keyThreat,
    winCon,
    body,
  };
}

export async function enhanceProposalWithGemini({
  digest,
  diagnosis,
  baseProposal,
  apiKey,
  model = DEFAULT_GEMINI_ENHANCE_MODEL,
  fetch: fetchImpl = globalThis.fetch,
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) throw new Error('Gemini APIキーが未設定です');
  if (typeof fetchImpl !== 'function') throw new Error('fetch 実装が必要です');

  const endpoint = buildGeminiEnhanceEndpoint(model);
  const body = buildGeminiEnhanceRequest(digest, diagnosis, baseProposal);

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
    throw new Error(`Gemini 追記生成API通信エラー: ${maskSecret(err?.message || String(err), key)}`);
  }

  if (!res.ok) {
    let detail = '';
    try {
      detail = maskSecret(cleanLine(await res.text(), 220), key);
    } catch {
      // ignore
    }
    throw new Error(`Gemini 追記生成API HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }

  const json = await res.json();
  const parsed = extractGeminiJsonFromResponse(json);
  const enhanced = sanitizeEnhancedProposal(parsed, baseProposal);
  const usageMeta = json?.usageMetadata || {};

  return {
    proposal: enhanced,
    usage: {
      inputTokens: Number(usageMeta.promptTokenCount || 0),
      outputTokens: Number(usageMeta.candidatesTokenCount || 0),
      totalTokens: Number(usageMeta.totalTokenCount || 0),
    },
  };
}
