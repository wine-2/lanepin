import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildChannelRssUrl,
  canonicalYoutubeUrl,
  extractChannelIdFromHtml,
  extractChaptersFromDescription,
  fetchChannelVideos,
  loadCandidatesFromFile,
  parseChannelInput,
  parseYouTubeRssXml,
  resolveChannelId,
} from '../src/youtube.mjs';

const SAMPLE_CID = 'UCqWIpAZsfdtfh6qNDs1XQNA';

test('parseChannelInput handles handles, URLs, channel IDs, and RSS URLs', () => {
  assert.deepEqual(parseChannelInput('@evinmotv'), {
    kind: 'page_url',
    handle: '@evinmotv',
    pageUrl: 'https://www.youtube.com/@evinmotv',
    sourceUrl: 'https://www.youtube.com/@evinmotv',
  });

  assert.deepEqual(parseChannelInput('https://www.youtube.com/@evinmotv/videos'), {
    kind: 'page_url',
    handle: '@evinmotv',
    pageUrl: 'https://www.youtube.com/@evinmotv',
    sourceUrl: 'https://www.youtube.com/@evinmotv/videos',
  });

  assert.deepEqual(parseChannelInput(SAMPLE_CID), {
    kind: 'channel_id',
    channelId: SAMPLE_CID,
    sourceUrl: `https://www.youtube.com/channel/${SAMPLE_CID}`,
  });

  assert.deepEqual(parseChannelInput(`https://www.youtube.com/channel/${SAMPLE_CID}`), {
    kind: 'channel_id',
    channelId: SAMPLE_CID,
    sourceUrl: `https://www.youtube.com/channel/${SAMPLE_CID}`,
  });

  assert.deepEqual(
    parseChannelInput(`https://www.youtube.com/feeds/videos.xml?channel_id=${SAMPLE_CID}`),
    {
      kind: 'channel_id',
      channelId: SAMPLE_CID,
      sourceUrl: `https://www.youtube.com/feeds/videos.xml?channel_id=${SAMPLE_CID}`,
    },
  );

  assert.throws(() => parseChannelInput('https://example.com/@evinmotv'), /YouTube 以外/);
  assert.throws(() => parseChannelInput(''), /空です/);
});

test('extractChannelIdFromHtml supports canonical, rss link, and JSON keys', () => {
  assert.equal(
    extractChannelIdFromHtml(
      `<link rel="canonical" href="https://www.youtube.com/channel/${SAMPLE_CID}">`,
    ),
    SAMPLE_CID,
  );
  assert.equal(
    extractChannelIdFromHtml(`{"externalId":"${SAMPLE_CID}","title":"Evi"}`),
    SAMPLE_CID,
  );
  assert.equal(
    extractChannelIdFromHtml(`href="https://www.youtube.com/feeds/videos.xml?channel_id=${SAMPLE_CID}"`),
    SAMPLE_CID,
  );
  assert.equal(extractChannelIdFromHtml('<html>no channel id here</html>'), null);
});

test('resolveChannelId fetches page for handle and gives clear errors on failure', async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => `<link rel="canonical" href="https://www.youtube.com/channel/${SAMPLE_CID}">`,
  });
  const resolved = await resolveChannelId('@evinmotv', { fetch: mockFetch });
  assert.equal(resolved.channelId, SAMPLE_CID);
  assert.equal(resolved.handle, '@evinmotv');

  const failingFetch = async () => ({ ok: false, status: 404, text: async () => 'Not Found' });
  await assert.rejects(
    () => resolveChannelId('@nonexistent_xyz', { fetch: failingFetch }),
    /HTTP 404/,
  );

  const missingIdFetch = async () => ({ ok: true, status: 200, text: async () => '<html></html>' });
  await assert.rejects(
    () => resolveChannelId('@no_id_page', { fetch: missingIdFetch }),
    /channel_id \(UC\.\.\.\) を抽出できませんでした/,
  );
});

test('parseYouTubeRssXml parses entries, entities, chapters, and Shorts flag', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <yt:channelId>qWIpAZsfdtfh6qNDs1XQNA</yt:channelId>
  <title>えびンモTV</title>
  <entry>
    <yt:videoId>_FEotY7J99M</yt:videoId>
    <yt:channelId>${SAMPLE_CID}</yt:channelId>
    <title>【グウェン vs ジェイス】レーン戦 &amp; マクロ解説</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=_FEotY7J99M"/>
    <author><name>えびンモTV</name></author>
    <published>2026-12-07T09:00:23+00:00</published>
    <updated>2026-12-07T09:04:50+00:00</updated>
    <media:group>
      <media:thumbnail url="https://i4.ytimg.com/vi/_FEotY7J99M/hqdefault.jpg"/>
      <media:description>0:00 導入&#10;01:30 Lv1〜3のウェーブ管理&#10;05:45 リコールとビルド</media:description>
      <media:community>
        <media:statistics views="12345"/>
      </media:community>
    </media:group>
  </entry>
  <entry>
    <yt:videoId>abcDEF12345</yt:videoId>
    <yt:channelId>${SAMPLE_CID}</yt:channelId>
    <title>面白クリップ集 #shorts</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/abcDEF12345"/>
    <author><name>えびンモTV</name></author>
    <published>2026-12-06T09:00:00+00:00</published>
    <media:group>
      <media:description>切り抜きです</media:description>
    </media:group>
  </entry>
</feed>`;

  const parsed = parseYouTubeRssXml(sampleXml);
  assert.equal(parsed.channelId, SAMPLE_CID);
  assert.equal(parsed.channelName, 'えびンモTV');
  assert.equal(parsed.videos.length, 2);

  const [v1, v2] = parsed.videos;
  assert.equal(v1.videoId, '_FEotY7J99M');
  assert.equal(v1.title, '【グウェン vs ジェイス】レーン戦 & マクロ解説');
  assert.equal(v1.url, canonicalYoutubeUrl('_FEotY7J99M'));
  assert.equal(v1.isShorts, false);
  assert.equal(v1.viewCount, 12345);
  assert.deepEqual(v1.chapters, [
    '0:00 導入',
    '01:30 Lv1〜3のウェーブ管理',
    '05:45 リコールとビルド',
  ]);

  assert.equal(v2.videoId, 'abcDEF12345');
  assert.equal(v2.isShorts, true);
});

test('fetchChannelVideos filters shorts and respects limit', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <title>Test Channel</title>
  <entry>
    <yt:videoId>11111111111</yt:videoId>
    <title>Normal 1</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=11111111111"/>
  </entry>
  <entry>
    <yt:videoId>22222222222</yt:videoId>
    <title>Short 1</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/22222222222"/>
  </entry>
  <entry>
    <yt:videoId>33333333333</yt:videoId>
    <title>Normal 2</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=33333333333"/>
  </entry>
</feed>`;

  const mockFetch = async (url) => {
    assert.equal(url, buildChannelRssUrl(SAMPLE_CID));
    return { ok: true, status: 200, text: async () => xml };
  };

  const res = await fetchChannelVideos(SAMPLE_CID, {
    fetch: mockFetch,
    excludeShorts: true,
    limit: 1,
  });
  assert.equal(res.totalFetched, 3);
  assert.equal(res.videos.length, 1);
  assert.equal(res.videos[0].videoId, '11111111111');
});

test('loadCandidatesFromFile reads local candidate JSON array and extracts chapters', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'lanepin-yt-test-'));
  try {
    const file = path.join(tmpDir, 'candidates.json');
    await writeFile(
      file,
      JSON.stringify([
        {
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'レネクトン vs セト 完全解説',
          channelName: 'TopGuideJP',
          publishedAt: '2026-11-30T10:00:00Z',
          description: '0:00 ルーン解説\n02:10 Lv3強化Wの当て方',
        },
      ]),
      'utf8',
    );
    const loaded = await loadCandidatesFromFile(file);
    assert.equal(loaded.videos.length, 1);
    assert.equal(loaded.videos[0].videoId, 'dQw4w9WgXcQ');
    assert.deepEqual(loaded.videos[0].chapters, ['0:00 ルーン解説', '02:10 Lv3強化Wの当て方']);
    assert.deepEqual(
      extractChaptersFromDescription('0:00 A\n10:25 B'),
      ['0:00 A', '10:25 B'],
    );
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
