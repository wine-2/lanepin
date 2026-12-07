import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  extractChampionsFromText,
  extractMatchupFromText,
  makeMatchupKey,
  normalizeChampionName,
  toCanonicalChampionName,
} from '../src/champions.mjs';
import { parseCliArgs, runPipeline } from '../src/cli.mjs';
import {
  buildDraftNoteCandidate,
  buildGeminiExtractRequest,
  sanitizeGeminiExtraction,
} from '../src/extractor.mjs';
import {
  buildLanePinJsonPack,
  buildLanePinMarkdown,
  validateLanePinJsonPack,
} from '../src/formatter.mjs';
import { questionKeysForIndex } from '../src/jev.mjs';

test('champions catalog normalizes JP/EN/Hiragana and extracts matchups cleanly', () => {
  assert.equal(toCanonicalChampionName('レネクトン'), 'Renekton');
  assert.equal(toCanonicalChampionName('かさんて'), "K'Sante");
  assert.equal(toCanonicalChampionName('ドクター・ムンド'), 'Dr. Mundo');
  assert.equal(normalizeChampionName("K'Sante"), 'ksante');
  assert.equal(makeMatchupKey('Renekton', "K'Sante"), 'renekton::ksante');

  const m1 = extractMatchupFromText('【グウェン vs ジェイス】プライドバトル勃発！');
  assert.equal(m1.myChampion, 'Gwen');
  assert.equal(m1.enemyChampion, 'Jayce');
  assert.equal(m1.explicitMatchup, true);

  const m2 = extractMatchupFromText('Renekton vs Sett Lv1-3 lane guide');
  assert.equal(m2.myChampion, 'Renekton');
  assert.equal(m2.enemyChampion, 'Sett');

  // Guard against 2-char katakana false positives inside longer katakana words
  assert.deepEqual(extractChampionsFromText('今日のコンセプトはウェーブ管理とマネージャー視点'), []);
});

test('buildLanePinJsonPack matches LanePin v0.2 schema (lv1_3, no lv13, selfNotes, enemyNotes) and merges duplicates', () => {
  const items = [
    {
      videoId: 'vid00000001',
      url: 'https://www.youtube.com/watch?v=vid00000001',
      title: '【グウェン vs ジェイス】レーン戦解説',
      publishedAt: '2026-12-07T09:00:00Z',
      contentKind: 'matchup_guide',
      memoValueScore: 4.5,
      targetScope: 'matchup',
      myChampion: 'グウェン',
      enemyChampion: 'ジェイス',
      body: '・Lv1〜3：プッシュを譲ってLv3から反撃\n・注意：強化Qのポーク\n・勝ち筋：Wでレンジを切ってオールイン',
      lv1_3: 'プッシュを譲ってLv3から反撃',
      keyThreat: '強化Qポーク',
      winCon: 'Wでレンジ無効化してオールイン',
      selfMemo: 'Q4スタック維持を意識する',
      enemyMemo: 'メレーQ飛びつき後のEノックバックに注意',
    },
    {
      videoId: 'vid00000002',
      url: 'https://www.youtube.com/watch?v=vid00000002',
      title: 'グウェン vs ジェイス 追加ポイント',
      publishedAt: '2026-12-06T09:00:00Z',
      contentKind: 'matchup_guide',
      memoValueScore: 4.0,
      targetScope: 'matchup',
      myChampion: 'Gwen',
      enemyChampion: 'Jayce',
      body: '・Lv6以降はRスロウで強制トレード',
      lv1_3: '',
      keyThreat: '',
      winCon: '',
      selfMemo: '',
      enemyMemo: '',
    },
  ];

  const built = buildLanePinJsonPack(items, {
    name: '@evinmotv YouTube Notes',
    author: '@evinmotv',
    patch: '25.24',
    exportedAt: '2026-12-07T10:00:00.000Z',
  });

  assert.equal(built.importable, true);
  assert.equal(built.pack.format, 'lanepin-pack');
  assert.equal(built.pack.version, 2);
  assert.equal(built.pack.notes.length, 1); // merged duplicate Gwen vs Jayce
  assert.equal(built.pack.notes[0].myChampion, 'Gwen');
  assert.equal(built.pack.notes[0].enemyChampion, 'Jayce');
  assert.equal(built.pack.notes[0].lv1_3, 'プッシュを譲ってLv3から反撃');
  assert.ok(!('lv13' in built.pack.notes[0]));
  assert.equal(built.pack.notes[0].quickNotes.length, 2);
  assert.equal(built.pack.selfNotes.length, 1);
  assert.equal(built.pack.selfNotes[0].champion, 'Gwen');
  assert.equal(built.pack.enemyNotes.length, 1);
  assert.equal(built.pack.enemyNotes[0].champion, 'Jayce');

  const check = validateLanePinJsonPack(built.pack);
  assert.equal(check.valid, true, check.errors.join('; '));

  // Verify validator catches legacy lv13 key
  const broken = structuredClone(built.pack);
  broken.notes[0].lv13 = 'broken';
  const brokenCheck = validateLanePinJsonPack(broken);
  assert.equal(brokenCheck.valid, false);
  assert.match(brokenCheck.errors.join(' '), /lv13/);
});

test('buildGeminiExtractRequest passes YouTube URL via fileData and sanitizes output', () => {
  const screeningItem = {
    videoId: '_FEotY7J99M',
    candidate: {
      videoId: '_FEotY7J99M',
      url: 'https://www.youtube.com/watch?v=_FEotY7J99M',
      title: '【グウェン vs ジェイス】対面解説',
      channelName: 'えびンモTV',
      publishedAt: '2026-12-07T09:00:00Z',
      chapters: ['0:00 Lv1〜3'],
    },
    scores: {
      contentKind: { choice: 'matchup_guide' },
      memoValueScore: { score: 4.4 },
    },
  };

  const req = buildGeminiExtractRequest(screeningItem);
  assert.equal(
    req.contents[0].parts[0].fileData.fileUri,
    'https://www.youtube.com/watch?v=_FEotY7J99M',
  );
  assert.equal(req.generationConfig.mediaResolution, 'MEDIA_RESOLUTION_LOW');
  assert.equal(req.generationConfig.responseMimeType, 'application/json');

  const sanitized = sanitizeGeminiExtraction(
    {
      targetScope: 'matchup',
      myChampion: 'グウェン',
      enemyChampion: 'ジェイス',
      lv1_3: 'Lv1はミニオン受け、Lv3でW合わせてトレード',
      keyThreat: 'キャノンQEバースト',
      winCon: 'W内側でスキルを透かしてRオールイン',
      body: '',
      selfMemo: 'Qスタック管理',
      enemyMemo: '',
    },
    screeningItem,
  );
  assert.equal(sanitized.myChampion, 'Gwen');
  assert.equal(sanitized.enemyChampion, 'Jayce');
  assert.match(sanitized.body, /・Lv1〜3：/);
  assert.match(sanitized.body, /・勝ち筋：/);

  const draft = buildDraftNoteCandidate(screeningItem);
  assert.equal(draft.targetScope, 'matchup');
  assert.equal(draft.myChampion, 'Gwen');
  assert.equal(draft.enemyChampion, 'Jayce');
});

test('buildDraftNoteCandidate attributes champion_guide to discussed champion even when --my-champion is set', () => {
  const gwenGuideItem = {
    videoId: 'gwenGuide01',
    candidate: {
      videoId: 'gwenGuide01',
      url: 'https://www.youtube.com/watch?v=gwenGuide01',
      title: 'グウェン完全ガイド：最新ビルドと立ち回り',
      channelName: 'TopGuide',
      publishedAt: '2026-12-07T09:00:00Z',
      description: 'グウェンのQスタックとWの使い方を解説',
      chapters: [],
    },
    scores: {
      contentKind: { choice: 'champion_guide' },
      memoValueScore: { score: 4.1 },
    },
  };

  const draft = buildDraftNoteCandidate(gwenGuideItem, { defaultMyChampion: 'Renekton' });
  assert.equal(draft.targetScope, 'self');
  assert.equal(draft.myChampion, 'Gwen');
  assert.equal(draft.enemyChampion, '');

  // Still pairs --my-champion for matchup_guide mentioning a single enemy champion
  const matchupItem = {
    ...gwenGuideItem,
    scores: { contentKind: { choice: 'matchup_guide' }, memoValueScore: { score: 4.2 } },
  };
  const matchupDraft = buildDraftNoteCandidate(matchupItem, { defaultMyChampion: 'Renekton' });
  assert.equal(matchupDraft.targetScope, 'matchup');
  assert.equal(matchupDraft.myChampion, 'Renekton');
  assert.equal(matchupDraft.enemyChampion, 'Gwen');
});

test('runPipeline end-to-end works for dry-run and draft file output with LanePin JSON + Markdown', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'lanepin-e2e-'));
  try {
    const candidatesFile = path.join(tmpDir, 'candidates.json');
    await writeFile(
      candidatesFile,
      JSON.stringify({
        channelName: 'えびンモTV',
        channelId: 'UCqWIpAZsfdtfh6qNDs1XQNA',
        videos: [
          {
            videoId: '_FEotY7J99M',
            title: '【グウェン vs ジェイス】トップ対面解説',
            publishedAt: '2026-12-07T09:00:00Z',
            description: '0:00 Lv1の立ち回り\n03:00 パワースパイク解説',
          },
          {
            videoId: 'zzzzzzzzzzz',
            title: '雑談配信の切り抜き',
            publishedAt: '2026-12-05T09:00:00Z',
            description: '日常トーク',
          },
        ],
      }),
      'utf8',
    );

    const k0 = questionKeysForIndex(0);
    const k1 = questionKeysForIndex(1);
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        answers: {
          [k0.isLanepinUsable]: { noul: 0.92 },
          [k0.contentKind]: { choice: 'matchup_guide' },
          [k0.isRecentMeta]: { noul: 0.98 },
          [k0.memoValueScore]: { score: 3.3 }, // -> 4.3/5
          [k1.isLanepinUsable]: { noul: 0.05 },
          [k1.contentKind]: { choice: 'entertainment_other' },
          [k1.isRecentMeta]: { noul: 0.9 },
          [k1.memoValueScore]: { score: 0.2 }, // -> 1.2/5
        },
        usage: { total_input_tokens: 512, total_output_tokens: 0, total_tokens: 512 },
      }),
    });

    // Mode 1: --dry-run
    const dryOpts = parseCliArgs([`--candidates-file=${candidatesFile}`, '--dry-run']);
    const dryRes = await runPipeline(dryOpts, { apiKey: 'test-key', fetchImpl: mockFetch });
    assert.equal(dryRes.mode, 'dry-run');
    assert.equal(dryRes.filesWritten.length, 0);
    assert.equal(dryRes.screening.accepted.length, 1);
    assert.equal(dryRes.screening.rejected.length, 1);

    // Mode 2: Draft output
    const outDir = path.join(tmpDir, 'out');
    const draftOpts = parseCliArgs([
      `--candidates-file=${candidatesFile}`,
      `--out-dir=${outDir}`,
      '--patch=25.24',
    ]);
    const draftRes = await runPipeline(draftOpts, { apiKey: 'test-key', fetchImpl: mockFetch });
    assert.equal(draftRes.mode, 'draft');
    assert.equal(draftRes.packImportable, true);
    assert.equal(draftRes.filesWritten.length, 3);

    const packJson = JSON.parse(await readFile(path.join(outDir, 'lanepin-pack.json'), 'utf8'));
    assert.equal(validateLanePinJsonPack(packJson).valid, true);
    assert.equal(packJson.notes[0].myChampion, 'Gwen');
    assert.equal(packJson.notes[0].enemyChampion, 'Jayce');
    assert.equal(packJson.notes[0].lv1_3, '0:00 Lv1の立ち回り');

    const mdText = await readFile(path.join(outDir, 'lanepin-notes.md'), 'utf8');
    assert.match(mdText, /グウェン \(Gwen\) vs ジェイス \(Jayce\)/);
    assert.match(mdText, /除外された動画 \(1件\)/);

    // Markdown builder standalone check
    const standaloneMd = buildLanePinMarkdown({
      sourceLabel: '@evinmotv',
      sourceUrl: 'https://www.youtube.com/@evinmotv',
      generatedAt: '2026-12-07T10:00:00Z',
      screening: draftRes.screening,
      extractedItems: [],
      packResult: { counts: { matchupNotes: 0, selfNotes: 0, enemyNotes: 0, macroOnly: 0 } },
    });
    assert.match(standaloneMd, /LanePin YouTube メモ候補/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
