import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseCliArgs, runPipeline } from '../src/cli.mjs';
import { loadGeminiApiKey, maskSecret } from '../src/env.mjs';
import { validateLanePinJsonPack } from '../src/formatter.mjs';
import { questionKeysForIndex } from '../src/jev.mjs';

test('maskSecret redacts explicit secret and AIza-shaped keys', () => {
  const secret = 'my-secret-token-123';
  const syntheticGoogleKey = ['AIza', 'SyAbCdEfGhIjKlMnOpQrStUvWxYz123456'].join('');
  assert.equal(maskSecret(`failed with ${secret} here`, secret), 'failed with [REDACTED] here');
  assert.equal(
    maskSecret(`error ${syntheticGoogleKey}`, ''),
    'error [REDACTED]',
  );
});

test('loadGeminiApiKey reads env directly and falls back to Windows User env', () => {
  assert.equal(
    loadGeminiApiKey({ env: { GEMINI_API_KEY: ' direct-key ' }, platform: 'linux' }),
    'direct-key',
  );

  let calledPs = false;
  const fromWin = loadGeminiApiKey({
    env: {},
    platform: 'win32',
    execFileSyncImpl: (cmd, args) => {
      calledPs = cmd === 'powershell.exe' && args.join(' ').includes('GEMINI_API_KEY');
      return 'win-user-key\r\n';
    },
  });
  assert.equal(calledPs, true);
  assert.equal(fromWin, 'win-user-key');

  assert.throws(
    () => loadGeminiApiKey({ env: {}, platform: 'linux' }),
    /GEMINI_API_KEY が見つかりません/,
  );
});

test('parseCliArgs validates flags, bounds, and allowed-kinds', () => {
  const opts = parseCliArgs([
    '--channel=@evinmotv',
    '--limit=10',
    '--min-score=3.5',
    '--min-usable-prob=0.6',
    '--min-recent-prob=0.7',
    '--allowed-kinds=matchup_guide,champion_guide',
    '--extract-with-gemini',
    '--max-extract=2',
    '--no-shorts',
  ]);
  assert.equal(opts.channel, '@evinmotv');
  assert.equal(opts.limit, 10);
  assert.equal(opts.minMemoScore, 3.5);
  assert.equal(opts.minUsableProb, 0.6);
  assert.equal(opts.minRecentProb, 0.7);
  assert.deepEqual(opts.allowedContentKinds, ['matchup_guide', 'champion_guide']);
  assert.equal(opts.extractWithGemini, true);
  assert.equal(opts.maxExtract, 2);
  assert.equal(opts.noShorts, true);

  assert.throws(() => parseCliArgs(['--min-score=6']), /1〜5/);
  assert.throws(() => parseCliArgs(['--min-usable-prob=1.5']), /0〜1/);
  assert.throws(() => parseCliArgs(['--allowed-kinds=bogus']), /不正な値/);
  assert.throws(() => parseCliArgs(['--unknown-flag']), /未知のオプション/);
});

test('runPipeline --extract-with-gemini invokes Gemini generateContent and produces valid LanePin pack', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'lanepin-gemini-e2e-'));
  try {
    const candidatesFile = path.join(tmpDir, 'candidates.json');
    await writeFile(
      candidatesFile,
      JSON.stringify([
        {
          videoId: '_FEotY7J99M',
          title: '【グウェン vs ジェイス】完全ガイド',
          channelName: 'えびンモTV',
          publishedAt: '2026-12-07T09:00:00Z',
        },
      ]),
      'utf8',
    );

    const k0 = questionKeysForIndex(0);
    const seenEndpoints = [];
    const mockFetch = async (url, init) => {
      seenEndpoints.push(url);
      assert.equal(init.headers['x-goog-api-key'], 'secret-api-key');
      if (url.endsWith('/decisions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              [k0.isLanepinUsable]: { noul: 0.96 },
              [k0.contentKind]: { choice: 'matchup_guide' },
              [k0.isRecentMeta]: { noul: 0.99 },
              [k0.memoValueScore]: { score: 3.7 },
            },
            usage: { total_input_tokens: 300, total_output_tokens: 0, total_tokens: 300 },
          }),
        };
      }
      if (url.includes(':generateContent')) {
        const reqBody = JSON.parse(init.body);
        assert.equal(
          reqBody.contents[0].parts[0].fileData.fileUri,
          'https://www.youtube.com/watch?v=_FEotY7J99M',
        );
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        targetScope: 'matchup',
                        myChampion: 'Gwen',
                        enemyChampion: 'Jayce',
                        lv1_3: 'Lv1は我慢、Lv3でW合わせてショートトレード',
                        keyThreat: 'キャノン強化QEのポーク',
                        winCon: 'W内側でスキルを透かしLv6のRスロウで仕留める',
                        body: '・Lv1〜3：Lv1我慢、Lv3でW合わせ\n・注意：キャノン強化QEポーク\n・勝ち筋：Wで射程を切ってLv6オールイン',
                        selfMemo: 'Q4スタックを維持してトレードする',
                        enemyMemo: '強化QEのクールダウン中に前へ出る',
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: 180, totalTokenCount: 1680 },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const outDir = path.join(tmpDir, 'out');
    const opts = parseCliArgs([
      `--candidates-file=${candidatesFile}`,
      '--extract-with-gemini',
      '--max-extract=1',
      `--out-dir=${outDir}`,
    ]);
    const res = await runPipeline(opts, { apiKey: 'secret-api-key', fetchImpl: mockFetch });
    assert.equal(res.mode, 'gemini');
    assert.equal(seenEndpoints.length, 2);
    assert.equal(res.extractUsage.outputTokens, 180);

    const pack = JSON.parse(await readFile(path.join(outDir, 'lanepin-pack.json'), 'utf8'));
    assert.equal(validateLanePinJsonPack(pack).valid, true);
    assert.equal(pack.version, 2);
    assert.equal(pack.notes[0].lv1_3, 'Lv1は我慢、Lv3でW合わせてショートトレード');
    assert.equal(pack.selfNotes.length, 1);
    assert.equal(pack.enemyNotes.length, 1);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('runPipeline removes stale lanepin-pack.json when a rerun produces no importable notes', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'lanepin-stale-pack-'));
  try {
    const candidatesFile = path.join(tmpDir, 'candidates.json');
    const outDir = path.join(tmpDir, 'out');
    await writeFile(
      candidatesFile,
      JSON.stringify([
        {
          videoId: 'macroVid001',
          title: 'ウェーブ管理の基礎講座',
          channelName: 'MacroChannel',
          publishedAt: '2026-12-07T09:00:00Z',
        },
      ]),
      'utf8',
    );

    const k0 = questionKeysForIndex(0);
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        answers: {
          [k0.isLanepinUsable]: { noul: 0.9 },
          [k0.contentKind]: { choice: 'macro_general' },
          [k0.isRecentMeta]: { noul: 0.95 },
          [k0.memoValueScore]: { score: 3.0 },
        },
        usage: { total_input_tokens: 200, total_output_tokens: 0, total_tokens: 200 },
      }),
    });

    // Seed a stale lanepin-pack.json in outDir before rerunning
    const { mkdir } = await import('node:fs/promises');
    const { existsSync } = await import('node:fs');
    await mkdir(outDir, { recursive: true });
    const stalePackPath = path.join(outDir, 'lanepin-pack.json');
    await writeFile(stalePackPath, '{"stale":true}\n', 'utf8');
    assert.equal(existsSync(stalePackPath), true);

    const opts = parseCliArgs([`--candidates-file=${candidatesFile}`, `--out-dir=${outDir}`]);
    const res = await runPipeline(opts, { apiKey: 'test-key', fetchImpl: mockFetch });
    assert.equal(res.packImportable, false);
    assert.equal(existsSync(stalePackPath), false);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
