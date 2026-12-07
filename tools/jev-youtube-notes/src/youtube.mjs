import { readFile } from 'node:fs/promises';

export const YOUTUBE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;
export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HANDLE_RE = /^@?[A-Za-z0-9._-]{3,50}$/;

export function canonicalYoutubeUrl(videoId) {
  const id = String(videoId ?? '').trim();
  if (!VIDEO_ID_RE.test(id)) {
    throw new Error(`不正な YouTube 動画ID です: ${id}`);
  }
  return `https://www.youtube.com/watch?v=${id}`;
}

export function buildChannelRssUrl(channelId) {
  const cid = String(channelId ?? '').trim();
  if (!CHANNEL_ID_RE.test(cid)) {
    throw new Error(`不正な YouTube channel_id です (UC... 24文字が必要): ${cid}`);
  }
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${cid}`;
}

export function decodeXmlEntities(text) {
  return String(text ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Extracts timestamp chapters (e.g. `0:00 導入`, `03:15 Lv1〜3の立ち回り`) from a description.
 */
export function extractChaptersFromDescription(description, maxChapters = 15) {
  const lines = String(description ?? '').replace(/\r\n?/g, '\n').split('\n');
  const chapters = [];
  const lineRe = /^\s*(?:\[|\()?(\d{1,2}:\d{2}(?::\d{2})?)(?:\]|\))?\s*[-–—|｜:：]?\s*(.+?)\s*$/;
  for (const line of lines) {
    const m = line.match(lineRe);
    if (!m) continue;
    const label = m[2].trim();
    if (!label || label.length > 100) continue;
    chapters.push(`${m[1]} ${label}`);
    if (chapters.length >= maxChapters) break;
  }
  return chapters;
}

/**
 * Normalizes a channel input (`@evinmotv`, `https://www.youtube.com/@evinmotv`,
 * `https://www.youtube.com/channel/UC...`, `UC...`, or RSS URL).
 */
export function parseChannelInput(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    throw new Error('チャンネル指定が空です（例: @evinmotv, https://www.youtube.com/@evinmotv, UC...）');
  }

  if (CHANNEL_ID_RE.test(trimmed)) {
    return { kind: 'channel_id', channelId: trimmed, sourceUrl: `https://www.youtube.com/channel/${trimmed}` };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    let url;
    try {
      url = new URL(trimmed);
    } catch {
      throw new Error(`チャンネルURLを解析できません: ${trimmed}`);
    }
    const host = url.hostname.toLowerCase();
    if (host !== 'www.youtube.com' && host !== 'youtube.com' && host !== 'm.youtube.com') {
      throw new Error(`YouTube 以外のホストは指定できません: ${url.hostname}`);
    }

    // RSS URL directly
    if (url.pathname === '/feeds/videos.xml') {
      const cid = url.searchParams.get('channel_id') ?? '';
      if (!CHANNEL_ID_RE.test(cid)) {
        throw new Error(`RSS URL に有効な channel_id がありません: ${trimmed}`);
      }
      return { kind: 'channel_id', channelId: cid, sourceUrl: trimmed };
    }

    const channelMatch = url.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})(?:\/|$)/);
    if (channelMatch) {
      return { kind: 'channel_id', channelId: channelMatch[1], sourceUrl: trimmed };
    }

    const handleMatch = url.pathname.match(/^\/(@[A-Za-z0-9._-]{3,50})(?:\/|$)/);
    if (handleMatch) {
      return {
        kind: 'page_url',
        handle: handleMatch[1],
        pageUrl: `https://www.youtube.com/${handleMatch[1]}`,
        sourceUrl: trimmed,
      };
    }

    // Custom /c/... or /user/... channel URLs
    if (/^\/(?:c|user)\/[A-Za-z0-9._-]+(?:\/|$)/.test(url.pathname)) {
      return {
        kind: 'page_url',
        handle: null,
        pageUrl: `https://www.youtube.com${url.pathname}`,
        sourceUrl: trimmed,
      };
    }

    throw new Error(`未対応の YouTube チャンネルURL形式です: ${trimmed}`);
  }

  if (HANDLE_RE.test(trimmed)) {
    const handle = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
    return {
      kind: 'page_url',
      handle,
      pageUrl: `https://www.youtube.com/${handle}`,
      sourceUrl: `https://www.youtube.com/${handle}`,
    };
  }

  throw new Error(`チャンネル指定の形式が不正です: ${trimmed}`);
}

/**
 * Extracts a `UC...` YouTube channelId from a public channel HTML page.
 */
export function extractChannelIdFromHtml(html) {
  const src = String(html ?? '');
  const patterns = [
    /<link\s+rel=["']canonical["']\s+href=["']https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})["']/i,
    /feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})/i,
    /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
    /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
    /"browseId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
    /meta\s+itemprop=["']identifier["']\s+content=["'](UC[A-Za-z0-9_-]{22})["']/i,
  ];
  for (const re of patterns) {
    const m = src.match(re);
    if (m && CHANNEL_ID_RE.test(m[1])) {
      return m[1];
    }
  }
  return null;
}

/**
 * Resolves a handle, channel URL, or UC... ID into `{ channelId, sourceUrl, handle }`.
 */
export async function resolveChannelId(channelInput, { fetch: fetchImpl = globalThis.fetch } = {}) {
  const parsed = parseChannelInput(channelInput);
  if (parsed.kind === 'channel_id') {
    return {
      channelId: parsed.channelId,
      handle: null,
      sourceUrl: parsed.sourceUrl,
    };
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch 実装が必要です');
  }

  let res;
  try {
    res = await fetchImpl(parsed.pageUrl, {
      headers: {
        'User-Agent': YOUTUBE_USER_AGENT,
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
      },
    });
  } catch (err) {
    throw new Error(`YouTube チャンネルページの取得に失敗しました (${parsed.pageUrl}): ${err?.message || err}`);
  }

  if (!res.ok) {
    throw new Error(
      `YouTube チャンネルページの取得が HTTP ${res.status} で失敗しました (${parsed.pageUrl})。ハンドルやURLを確認してください。`,
    );
  }

  const html = await res.text();
  const channelId = extractChannelIdFromHtml(html);
  if (!channelId) {
    throw new Error(
      `チャンネルページから channel_id (UC...) を抽出できませんでした (${parsed.pageUrl})。UC から始まるチャンネルIDを直接指定してください。`,
    );
  }

  return {
    channelId,
    handle: parsed.handle,
    sourceUrl: parsed.sourceUrl,
  };
}

function matchTagText(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function matchTagAttr(block, tagName, attrName) {
  const escapedTag = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedAttr = attrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escapedTag}[^>]*\\b${escapedAttr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

/**
 * Parses YouTube public Atom RSS XML into normalized candidate video objects.
 */
export function parseYouTubeRssXml(xmlText, { fallbackChannelId = null } = {}) {
  const xml = String(xmlText ?? '');
  if (!xml.includes('<feed')) {
    throw new Error('YouTube RSS XML に <feed> 要素が見つかりません');
  }

  const headerSegment = xml.split(/<entry(?:\s|>)/i)[0] ?? xml;
  const feedTitle = matchTagText(headerSegment, 'title');
  const rawFeedChannelId = matchTagText(headerSegment, 'yt:channelId');
  const feedChannelId = CHANNEL_ID_RE.test(rawFeedChannelId)
    ? rawFeedChannelId
    : rawFeedChannelId && CHANNEL_ID_RE.test(`UC${rawFeedChannelId}`)
      ? `UC${rawFeedChannelId}`
      : fallbackChannelId || '';

  const entryRe = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi;
  const videos = [];
  let match;

  while ((match = entryRe.exec(xml)) !== null) {
    const block = match[1];
    const videoId = matchTagText(block, 'yt:videoId');
    if (!VIDEO_ID_RE.test(videoId)) continue;

    const entryChannelId = matchTagText(block, 'yt:channelId') || feedChannelId;
    const title = matchTagText(block, 'title') || matchTagText(block, 'media:title');
    const authorBlock = matchTagText(block, 'author');
    const channelName = (authorBlock ? matchTagText(authorBlock, 'name') : '') || feedTitle;
    const publishedAt = matchTagText(block, 'published');
    const updatedAt = matchTagText(block, 'updated');
    const description = matchTagText(block, 'media:description');
    const alternateHref = matchTagAttr(block, 'link', 'href');
    const thumbnailUrl = matchTagAttr(block, 'media:thumbnail', 'url');
    const viewsRaw = matchTagAttr(block, 'media:statistics', 'views');
    const viewCount = viewsRaw && /^\d+$/.test(viewsRaw) ? Number.parseInt(viewsRaw, 10) : null;

    const isShorts =
      /\/shorts\//i.test(alternateHref) ||
      /(?:^|\s)#shorts(?:\s|$)/i.test(title) ||
      /(?:^|\s)#shorts(?:\s|$)/i.test(description);

    const chapters = extractChaptersFromDescription(description);

    videos.push({
      videoId,
      url: canonicalYoutubeUrl(videoId),
      rawUrl: alternateHref || canonicalYoutubeUrl(videoId),
      channelId: entryChannelId,
      channelName,
      title,
      publishedAt,
      updatedAt,
      description,
      chapters,
      durationSec: null,
      viewCount,
      thumbnailUrl: thumbnailUrl || null,
      isShorts,
    });
  }

  return {
    channelId: feedChannelId,
    channelName: feedTitle,
    videos,
  };
}

/**
 * Fetches latest videos from a YouTube channel handle/URL/ID using YouTube's public RSS feed.
 * Requires no YouTube Data API key.
 */
export async function fetchChannelVideos(
  channelInput,
  { fetch: fetchImpl = globalThis.fetch, limit = null, excludeShorts = false } = {},
) {
  const resolved = await resolveChannelId(channelInput, { fetch: fetchImpl });
  const rssUrl = buildChannelRssUrl(resolved.channelId);

  let res;
  try {
    res = await fetchImpl(rssUrl, {
      headers: {
        'User-Agent': YOUTUBE_USER_AGENT,
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
      },
    });
  } catch (err) {
    throw new Error(`YouTube RSS の取得に失敗しました (${rssUrl}): ${err?.message || err}`);
  }

  if (!res.ok) {
    throw new Error(`YouTube RSS の取得が HTTP ${res.status} で失敗しました (${rssUrl})`);
  }

  const xml = await res.text();
  const parsed = parseYouTubeRssXml(xml, { fallbackChannelId: resolved.channelId });

  let videos = parsed.videos;
  if (excludeShorts) {
    videos = videos.filter((v) => !v.isShorts);
  }
  if (Number.isInteger(limit) && limit > 0) {
    videos = videos.slice(0, limit);
  }

  return {
    channelId: parsed.channelId || resolved.channelId,
    channelName: parsed.channelName || resolved.handle || resolved.channelId,
    handle: resolved.handle,
    sourceUrl: resolved.sourceUrl,
    rssUrl,
    totalFetched: parsed.videos.length,
    videos,
  };
}

/**
 * Normalizes a local candidate object (from `--candidates-file`) into the standard video shape.
 */
export function normalizeLocalCandidate(raw, index = 0) {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`候補データ [${index}] がオブジェクトではありません`);
  }
  let videoId = typeof raw.videoId === 'string' ? raw.videoId.trim() : '';
  if (!videoId && typeof raw.url === 'string') {
    const m = raw.url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
    if (m) videoId = m[1];
  }
  const hasValidId = VIDEO_ID_RE.test(videoId);
  const url = hasValidId
    ? canonicalYoutubeUrl(videoId)
    : typeof raw.url === 'string'
      ? raw.url.trim()
      : '';
  const description = typeof raw.description === 'string' ? raw.description : '';
  const chapters =
    Array.isArray(raw.chapters) && raw.chapters.length > 0
      ? raw.chapters.map((c) => String(c).trim()).filter(Boolean)
      : extractChaptersFromDescription(description);

  return {
    videoId: videoId || `local_${index}`,
    url,
    rawUrl: typeof raw.rawUrl === 'string' ? raw.rawUrl : url,
    channelId: typeof raw.channelId === 'string' ? raw.channelId.trim() : '',
    channelName:
      typeof raw.channelName === 'string'
        ? raw.channelName.trim()
        : typeof raw.authorName === 'string'
          ? raw.authorName.trim()
          : '',
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt.trim() : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.trim() : '',
    description,
    chapters,
    durationSec:
      typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec >= 0
        ? raw.durationSec
        : null,
    viewCount:
      typeof raw.viewCount === 'number' && Number.isFinite(raw.viewCount) && raw.viewCount >= 0
        ? raw.viewCount
        : null,
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : null,
    isShorts: Boolean(raw.isShorts),
    myChampion: typeof raw.myChampion === 'string' ? raw.myChampion.trim() : undefined,
    enemyChampion: typeof raw.enemyChampion === 'string' ? raw.enemyChampion.trim() : undefined,
  };
}

/**
 * Loads candidate videos from a local JSON file (`Candidate[]` or `{ videos/candidates: Candidate[] }`).
 */
export async function loadCandidatesFromFile(filePath, { limit = null, excludeShorts = false } = {}) {
  const rawText = await readFile(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(`候補JSONファイルの構文が不正です: ${filePath}`);
  }

  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.videos)
      ? parsed.videos
      : Array.isArray(parsed?.candidates)
        ? parsed.candidates
        : null;

  if (!list) {
    throw new Error(`候補JSONファイルは配列または { videos: [...] } / { candidates: [...] } である必要があります: ${filePath}`);
  }

  let videos = list.map((item, idx) => normalizeLocalCandidate(item, idx));
  if (excludeShorts) {
    videos = videos.filter((v) => !v.isShorts);
  }
  if (Number.isInteger(limit) && limit > 0) {
    videos = videos.slice(0, limit);
  }

  const channelName =
    (!Array.isArray(parsed) && typeof parsed?.channelName === 'string' && parsed.channelName.trim()) ||
    videos[0]?.channelName ||
    'Local Candidates';
  const channelId =
    (!Array.isArray(parsed) && typeof parsed?.channelId === 'string' && parsed.channelId.trim()) ||
    videos[0]?.channelId ||
    '';

  return {
    channelId,
    channelName,
    handle: null,
    sourceUrl: filePath,
    rssUrl: null,
    totalFetched: list.length,
    videos,
  };
}
