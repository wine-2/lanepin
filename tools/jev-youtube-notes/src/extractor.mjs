import { extractMatchupFromText, toCanonicalChampionName } from './champions.mjs';
import { maskSecret } from './env.mjs';
import { canonicalYoutubeUrl, VIDEO_ID_RE } from './youtube.mjs';

export const DEFAULT_GEMINI_EXTRACT_MODEL = 'gemini-2.5-flash';

export function buildGeminiExtractEndpoint(model = DEFAULT_GEMINI_EXTRACT_MODEL) {
  const safeModel = String(model || DEFAULT_GEMINI_EXTRACT_MODEL).trim();
  if (!/^[A-Za-z0-9._-]+$/.test(safeModel)) {
    throw new Error(`不正な Gemini モデル名です: ${safeModel}`);
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
}

function cleanLine(value, maxLength = 140) {
  if (typeof value !== 'string') return '';
  const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > maxLength ? `${s.slice(0, maxLength - 1)}…` : s;
}

function cleanMultiline(value, maxLength = 600) {
  if (typeof value !== 'string') return '';
  const s = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s.length > maxLength ? `${s.slice(0, maxLength - 1)}…` : s;
}

function extractDescriptionHighlights(description, maxLines = 3) {
  const lines = String(description ?? '').replace(/\r\n?/g, '\n').split('\n');
  const highlights = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // Skip boilerplate links, social promo, hashtags, and music credits
    if (/https?:\/\//i.test(line)) continue;
    if (/^#/.test(line)) continue;
    if (/(チャンネル登録|高評価|twitter|twitch|discord|提供|素材|bgm|dova|効果音|編集|サムネイル|よろしくお願いします)/i.test(line)) {
      continue;
    }
    if (line.length < 8) continue;
    highlights.push(cleanLine(line, 110));
    if (highlights.length >= maxLines) break;
  }
  return highlights;
}

/**
 * Lightweight zero-API-call draft extractor.
 * Generates LanePin-ready template notes from video metadata, chapters, description, and Jev classification.
 */
export function buildDraftNoteCandidate(screeningItem, { defaultMyChampion = null } = {}) {
  const video = screeningItem.candidate || {};
  const kind = screeningItem.scores?.contentKind?.choice || 'macro_general';
  const score = screeningItem.scores?.memoValueScore?.score ?? null;

  const fallbackForMatchup = kind === 'matchup_guide' ? defaultMyChampion : null;
  const detected = extractMatchupFromText(video.title || '', {
    defaultMyChampion: fallbackForMatchup,
  });

  let myChampion = video.myChampion
    ? toCanonicalChampionName(video.myChampion)
    : detected.myChampion;
  let enemyChampion = video.enemyChampion
    ? toCanonicalChampionName(video.enemyChampion)
    : detected.enemyChampion;

  // For champion_guide videos, keep the discussed champion as the subject rather than
  // overwriting it with --my-champion; only fall back to defaultMyChampion if the title
  // names no champion at all.
  if (kind === 'champion_guide' && !detected.explicitMatchup && !video.myChampion && !video.enemyChampion) {
    if (detected.mentions.length >= 1) {
      myChampion = detected.mentions[0];
      enemyChampion = '';
    } else if (defaultMyChampion) {
      myChampion = toCanonicalChampionName(defaultMyChampion);
      enemyChampion = '';
    }
  }

  const chapters = Array.isArray(video.chapters) ? video.chapters.slice(0, 5) : [];
  const highlights = extractDescriptionHighlights(video.description, 3);
  const titleSummary = cleanLine(video.title || '', 100);

  let targetScope = 'macro';
  if (kind === 'matchup_guide' && myChampion && enemyChampion) {
    targetScope = 'matchup';
  } else if (myChampion && enemyChampion && detected.explicitMatchup) {
    targetScope = 'matchup';
  } else if ((kind === 'champion_guide' || kind === 'matchup_guide') && myChampion) {
    targetScope = 'self';
  } else if (kind !== 'macro_general' && myChampion && !enemyChampion) {
    targetScope = 'self';
  }

  let body = '';
  let lv1_3 = '';
  let keyThreat = '';
  let winCon = '';
  let selfMemo = '';
  let enemyMemo = '';

  const bulletNotes = [];
  if (chapters.length > 0) {
    bulletNotes.push(...chapters.map((c) => `・${cleanLine(c, 90)}`));
  } else if (highlights.length > 0) {
    bulletNotes.push(...highlights.map((h) => `・${h}`));
  }

  if (targetScope === 'matchup') {
    const lines = [
      '・Lv1〜3：（動画を見て追記）',
      '・注意：（動画を見て追記）',
      '・勝ち筋：（動画を見て追記）',
      ...bulletNotes.slice(0, 3),
    ];
    body = lines.join('\n');
    if (chapters.length > 0) {
      lv1_3 = cleanLine(chapters[0], 90);
    }
  } else if (targetScope === 'self') {
    const lines = [
      `・基本方針：${titleSummary}`,
      ...(bulletNotes.length > 0 ? bulletNotes.slice(0, 4) : ['・ビルド／コンボ要点：（動画を見て追記）']),
    ];
    selfMemo = lines.join('\n');
    body = selfMemo;
  } else {
    const lines = [
      `・要点：${titleSummary}`,
      ...(bulletNotes.length > 0 ? bulletNotes.slice(0, 4) : ['・メモ：（動画を見て追記）']),
    ];
    body = lines.join('\n');
  }

  return {
    mode: 'draft',
    videoId: video.videoId || screeningItem.videoId,
    url: video.url || '',
    title: video.title || '',
    channelName: video.channelName || '',
    publishedAt: video.publishedAt || '',
    contentKind: kind,
    memoValueScore: score,
    targetScope,
    myChampion: myChampion || '',
    enemyChampion: enemyChampion || '',
    body,
    lv1_3,
    keyThreat,
    winCon,
    selfMemo,
    enemyMemo,
    chapters,
  };
}

/**
 * Builds a Gemini generateContent request passing the YouTube URL via fileData
 * to extract ultra-concise Japanese LanePin 3-slot notes.
 */
export function buildGeminiExtractRequest(screeningItem, { defaultMyChampion = null } = {}) {
  const video = screeningItem.candidate || {};
  const videoId = String(video.videoId || screeningItem.videoId || '').trim();
  if (!VIDEO_ID_RE.test(videoId)) {
    throw new Error(`Gemini 動画抽出には有効な11文字の YouTube videoId が必要です: ${videoId}`);
  }
  const kind = screeningItem.scores?.contentKind?.choice || 'matchup_guide';
  const detected = extractMatchupFromText(video.title || '', {
    defaultMyChampion: kind === 'matchup_guide' ? defaultMyChampion : null,
  });

  const contextLines = [
    video.title ? `動画タイトル: ${cleanLine(video.title, 180)}` : null,
    video.channelName ? `チャンネル: ${cleanLine(video.channelName, 80)}` : null,
    `Jev判定カテゴリ: ${kind}`,
    detected.myChampion ? `推定自チャンプ: ${detected.myChampion}` : null,
    detected.enemyChampion ? `推定対面チャンプ: ${detected.enemyChampion}` : null,
  ].filter(Boolean);

  const prompt = [
    'あなたは League of Legends のコーチです。この YouTube 解説動画から、試合中オーバーレイメモアプリ「LanePin」にそのまま貼れる超簡潔な日本語メモを抽出してください。',
    ...contextLines,
    '',
    'ルール:',
    '- 試合中に一瞬で読める短さにすること（各行30〜55文字程度、箇条書き3〜5行以内）。',
    '- 動画で実際に語られた・示された内容のみを書き、推測で補わないこと。',
    '- myChampion / enemyChampion は Riot 公式英語名（例: Renekton, Sett, Gwen, Jayce, K\'Sante, Dr. Mundo）で出力。該当なしなら空文字。',
    '- targetScope は動画の主用途に応じて matchup / self / enemy / macro から1つ選ぶ。',
    '- matchup の場合は lv1_3（Lv1〜3の動き）, keyThreat（一番危険なスキル・負け筋）, winCon（勝ち筋・トレード条件）を各1行で入れ、body にも「・Lv1〜3：…」「・注意：…」「・勝ち筋：…」の形でまとめる。',
    '- selfMemo には自チャンプ共通の基本（コンボ・ビルド方針等、あれば）、enemyMemo には敵チャンプ汎用対策（あれば）を簡潔に書く。不要なら空文字。',
  ].join('\n');

  return {
    contents: [
      {
        role: 'user',
        parts: [
          { fileData: { mimeType: 'video/*', fileUri: canonicalYoutubeUrl(videoId) } },
          { text: prompt },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      mediaResolution: 'MEDIA_RESOLUTION_LOW',
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          targetScope: { type: 'STRING', enum: ['matchup', 'self', 'enemy', 'macro'] },
          myChampion: { type: 'STRING' },
          enemyChampion: { type: 'STRING' },
          lv1_3: { type: 'STRING' },
          keyThreat: { type: 'STRING' },
          winCon: { type: 'STRING' },
          body: { type: 'STRING' },
          selfMemo: { type: 'STRING' },
          enemyMemo: { type: 'STRING' },
        },
        required: [
          'targetScope',
          'myChampion',
          'enemyChampion',
          'lv1_3',
          'keyThreat',
          'winCon',
          'body',
          'selfMemo',
          'enemyMemo',
        ],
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
    throw new Error('Gemini 抽出APIの応答にテキスト本文がありません');
  }
  const stripped = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(stripped);
  } catch {
    throw new Error('Gemini 抽出APIの応答を JSON として解析できませんでした');
  }
}

export function sanitizeGeminiExtraction(raw, screeningItem, { defaultMyChampion = null } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Gemini 抽出結果がオブジェクトではありません');
  }
  const video = screeningItem.candidate || {};
  const kind = screeningItem.scores?.contentKind?.choice || 'macro_general';
  const detected = extractMatchupFromText(video.title || '', {
    defaultMyChampion: kind === 'matchup_guide' ? defaultMyChampion : null,
  });

  const myChampion = toCanonicalChampionName(raw.myChampion || detected.myChampion || '');
  const enemyChampion = toCanonicalChampionName(raw.enemyChampion || detected.enemyChampion || '');
  const allowedScopes = new Set(['matchup', 'self', 'enemy', 'macro']);
  let targetScope = allowedScopes.has(raw.targetScope) ? raw.targetScope : 'macro';

  if (targetScope === 'matchup' && (!myChampion || !enemyChampion)) {
    targetScope = myChampion ? 'self' : enemyChampion ? 'enemy' : 'macro';
  }

  const lv1_3 = cleanLine(raw.lv1_3 || '', 120);
  const keyThreat = cleanLine(raw.keyThreat || '', 120);
  const winCon = cleanLine(raw.winCon || '', 120);
  let body = cleanMultiline(raw.body || '', 600);
  if (!body && (lv1_3 || keyThreat || winCon)) {
    const lines = [];
    if (lv1_3) lines.push(`・Lv1〜3：${lv1_3}`);
    if (keyThreat) lines.push(`・注意：${keyThreat}`);
    if (winCon) lines.push(`・勝ち筋：${winCon}`);
    body = lines.join('\n');
  }

  return {
    mode: 'gemini',
    videoId: video.videoId || screeningItem.videoId,
    url: video.url || '',
    title: video.title || '',
    channelName: video.channelName || '',
    publishedAt: video.publishedAt || '',
    contentKind: kind,
    memoValueScore: screeningItem.scores?.memoValueScore?.score ?? null,
    targetScope,
    myChampion,
    enemyChampion,
    body,
    lv1_3,
    keyThreat,
    winCon,
    selfMemo: cleanMultiline(raw.selfMemo || '', 450),
    enemyMemo: cleanMultiline(raw.enemyMemo || '', 450),
    chapters: Array.isArray(video.chapters) ? video.chapters.slice(0, 5) : [],
  };
}

export async function extractNoteWithGemini({
  screeningItem,
  apiKey,
  model = DEFAULT_GEMINI_EXTRACT_MODEL,
  defaultMyChampion = null,
  fetch: fetchImpl = globalThis.fetch,
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) throw new Error('Gemini APIキーが未設定です');
  if (typeof fetchImpl !== 'function') throw new Error('fetch 実装が必要です');

  const endpoint = buildGeminiExtractEndpoint(model);
  const body = buildGeminiExtractRequest(screeningItem, { defaultMyChampion });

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
    throw new Error(`Gemini 抽出API通信エラー: ${maskSecret(err?.message || String(err), key)}`);
  }

  if (!res.ok) {
    let detail = '';
    try {
      detail = maskSecret(cleanLine(await res.text(), 220), key);
    } catch {
      // ignore
    }
    throw new Error(`Gemini 抽出API HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }

  const json = await res.json();
  const parsed = extractGeminiJsonFromResponse(json);
  const extracted = sanitizeGeminiExtraction(parsed, screeningItem, { defaultMyChampion });
  const usageMeta = json?.usageMetadata || {};
  return {
    note: extracted,
    usage: {
      inputTokens: Number(usageMeta.promptTokenCount || 0),
      outputTokens: Number(usageMeta.candidatesTokenCount || 0),
      totalTokens: Number(usageMeta.totalTokenCount || 0),
    },
  };
}
