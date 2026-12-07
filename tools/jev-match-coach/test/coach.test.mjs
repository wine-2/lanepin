import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parseCliArgs, runPipeline } from '../src/cli.mjs';
import { buildCoachDigest } from '../src/digest.mjs';
import { validateLanePinJsonPack } from '../src/formatter.mjs';
import {
  buildJevDiagnosisRequest, callJevDecisionsApi, diagnoseMatchesWithJev,
  normalizeDecisionScore, questionKeysForIndex,
} from '../src/jev.mjs';
import { fetchRiotJson } from '../src/riot.mjs';
import { makeBundle } from './fixture.mjs';

function makeDigest(options) {
  return buildCoachDigest({ ...makeBundle(options), champion: 'レネクトン' });
}

function decisionResponse(body, memo = 0.9) {
  const answers = {};
  for (let index = 0; index < Object.keys(body.questions).length / 5; index++) {
    const keys = questionKeysForIndex(index);
    answers[keys.primaryIssue] = { choice: 'early_gank_death' };
    answers[keys.diedToGank] = { noul: 0.95 };
    answers[keys.lostEarlyTrade] = { noul: 0.8 };
    answers[keys.shouldUpdateLanepinMemo] = { noul: memo };
    answers[keys.lanePerformanceScore] = { score: 1.25 };
  }
  return Response.json({ answers, usage: { total_input_tokens: 100, total_output_tokens: 0 } });
}

test('compresses a multi-MB timeline and computes exact snapshot differences and bytes', () => {
  const digest = makeDigest({ large: true });
  assert.equal(digest.meta.myChampion, 'Renekton');
  assert.equal(digest.meta.enemyChampion, 'Darius');
  assert.equal(digest.meta.lane, 'TOP');
  assert.equal(digest.meta.kpPercent, 50);
  assert.ok(digest.compression.rawBytes > 2_000_000);
  assert.ok(digest.compression.digestBytes < 10_000);
  assert.equal(digest.compression.digestBytes, Buffer.byteLength(JSON.stringify(digest)));
  assert.equal(digest.compression.ratioLabel,
    `1/${Math.round(digest.compression.rawBytes / digest.compression.digestBytes)}`);
  assert.deepEqual(digest.snapshots.map(({ minute, diff }) => [minute, diff.cs, diff.gold, diff.xp, diff.level, diff.phaseCsPerMin]), [
    [5, -5, -350, -300, 0, -1], [10, -10, -700, -600, 0, -1], [15, -15, -1050, -900, 0, -1],
  ]);
  assert.ok(!JSON.stringify(digest).includes('victimDamageReceived'));
});

test('classifies all deaths and selects lane and team turning points', () => {
  const { deaths, keyMoments } = makeDigest();
  assert.deepEqual(deaths.map(({ timeLabel, category }) => [timeLabel, category]), [
    ['3:15', 'solo_kill'], ['6:12', 'gank_death'], ['19:40', 'teamfight_death'], ['26:35', 'solo_kill'],
  ]);
  assert.deepEqual(deaths[1].involvedEnemies.map(({ champion }) => champion), ['Lee Sin', 'Darius']);
  assert.equal(keyMoments.lane.length, 3);
  assert.ok(keyMoments.lane.some(({ summary }) => /プレート/.test(summary)));
  assert.ok(keyMoments.team.length <= 5);
  assert.ok(keyMoments.team.some(({ summary }) => /ドラゴン/.test(summary)));
  assert.ok(keyMoments.team.some(({ summary }) => /バロン/.test(summary)));
  assert.ok(keyMoments.team.some(({ summary }) => /集団戦/.test(summary)));
});

test('rejects mismatched match/timeline IDs and supports Riot ID and PUUID lookup', () => {
  const bundle = makeBundle();
  assert.equal(buildCoachDigest({ ...bundle, riotId: 'sample#jp1' }).meta.myChampion, 'Renekton');
  assert.equal(buildCoachDigest({ ...bundle, puuid: 'fixture-7' }).meta.enemyChampion, 'Vi');
  bundle.timeline.metadata.matchId = 'JP1_other';
  assert.throws(() => buildCoachDigest({ ...bundle, puuid: 'fixture-1' }), /一致しません/);
});

test('uses champion levels immediately before a death, including intervening level-ups', () => {
  const bundle = makeBundle();
  bundle.timeline.info.frames[4].events.push(
    { type: 'LEVEL_UP', timestamp: 190_000, participantId: 1, level: 4 },
    { type: 'LEVEL_UP', timestamp: 191_000, participantId: 6, level: 4 },
    { type: 'LEVEL_UP', timestamp: 210_000, participantId: 1, level: 5 },
  );
  const { deaths } = buildCoachDigest({ ...bundle, champion: 'Renekton' });
  assert.deepEqual(deaths.slice(0, 2).map(({ myLevel, enemyLevel }) => [myLevel, enemyLevel]), [[4, 4], [6, 6]]);
});

test('maps the five decision axes, normalizes zero-based scores and splits batches', async () => {
  const digest = makeDigest();
  const calls = [];
  const report = await diagnoseMatchesWithJev({
    digests: [digest, digest, digest],
    batchSize: 2,
    apiKey: 'fixture-key',
    fetch: async (url, options) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/decisions');
      assert.equal(options.headers['x-goog-api-key'], 'fixture-key');
      const body = JSON.parse(options.body);
      calls.push(body);
      return decisionResponse(body);
    },
  });
  assert.deepEqual(calls.map(({ questions }) => Object.keys(questions).length), [10, 5]);
  assert.deepEqual(Object.values(calls[1].questions).map(({ type }) => type), ['choice', 'noul', 'noul', 'noul', 'score']);
  assert.equal(Object.values(calls[1].questions).at(-1).criteria.length, 5);
  assert.deepEqual(report.usage, { inputTokens: 200, outputTokens: 0, totalTokens: 200 });
  const result = report.results[0];
  assert.equal(result.axes.primaryIssue.choice, 'early_gank_death');
  assert.equal(result.axes.diedToGank.prob, 0.95);
  assert.equal(result.axes.lostEarlyTrade.prob, 0.8);
  assert.equal(result.axes.shouldUpdateLanepinMemo.prob, 0.9);
  assert.equal(result.axes.lanePerformanceScore.score, 2.25);
  assert.equal(normalizeDecisionScore(0), 1);
  assert.equal(normalizeDecisionScore(4), 5);
  assert.throws(() => buildJevDiagnosisRequest(Array(201).fill(digest)), /1000/);
});

test('masks API keys from Riot and Jev HTTP errors', async () => {
  const apiKey = 'mock-secret-value';
  const fetch = async (url, { headers, redirect }) => {
    assert.ok(!url.includes(apiKey));
    assert.equal(redirect, 'error');
    assert.ok(Object.values(headers).includes(apiKey));
    return new Response(apiKey, { status: 403 });
  };
  const redacted = (error) => error.message.includes('[REDACTED]') && !error.message.includes(apiKey);
  await assert.rejects(fetchRiotJson({ url: 'https://asia.api.riotgames.com/lol/match/v5/matches/JP1_1', apiKey, fetch }), redacted);
  await assert.rejects(callJevDecisionsApi({ body: buildJevDiagnosisRequest([makeDigest()]), apiKey, fetch }), redacted);
});

test('runs offline CLI pipeline, validates pack, falls back safely and removes stale pack', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'lanepin-coach-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bundleFile = join(root, 'bundle.json');
  const outDir = join(root, 'out');
  await writeFile(bundleFile, JSON.stringify(makeBundle()));
  const args = [`--bundle-file=${bundleFile}`, '--champion=Renekton', `--out-dir=${outDir}`, '--json'];
  let memo = 0.1;
  let enhanceCalls = 0;
  let enhanceSucceeds = false;
  const deps = {
    geminiApiKey: 'test-key',
    fetchImpl: async (url, { body }) => {
      if (url.endsWith(':generateContent')) {
        enhanceCalls++;
        if (enhanceSucceeds) {
          const text = JSON.stringify({
            lv1_3: '序盤は短い交換で体力を残す',
            keyThreat: '押す前に川の視界を取る',
            winCon: '味方が合流してから仕掛ける',
          });
          return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
        }
        return new Response('test-key', { status: 400 });
      }
      return decisionResponse(JSON.parse(body), memo);
    },
  };
  const dry = await runPipeline(parseCliArgs([...args, '--dry-run', '--enhance-with-gemini']), deps);
  assert.equal(dry.mode, 'dry-run');
  assert.deepEqual(dry.filesWritten, []);
  assert.equal(enhanceCalls, 0);
  const force = await runPipeline(parseCliArgs([...args, '--include-all-notes', '--enhance-with-gemini']), deps);
  assert.equal(enhanceCalls, 1);
  assert.match(force.enhanceErrors[0].error, /\[REDACTED\]/);
  const pack = JSON.parse(await readFile(force.packPath, 'utf8'));
  assert.equal(validateLanePinJsonPack(pack).valid, true);
  assert.equal(pack.version, 2);
  assert.match(pack.notes[0].lv1_3, /3:15/);
  assert.match(pack.notes[0].quickNotes[0].text, /6:12ガンク死/);
  assert.equal(Object.hasOwn(pack.notes[0], 'lv13'), false);
  const invalid = structuredClone(pack);
  invalid.notes[0].lv13 = 'legacy';
  assert.equal(validateLanePinJsonPack(invalid).valid, false);
  assert.match(await readFile(join(outDir, 'coach-review.md'), 'utf8'), /Renekton/);
  await runPipeline(parseCliArgs(args), deps);
  await assert.rejects(readFile(force.packPath), { code: 'ENOENT' });
  memo = 0.99;
  enhanceSucceeds = true;
  const qualifies = await runPipeline(parseCliArgs([...args, '--enhance-with-gemini']), deps);
  assert.equal(qualifies.packImportable, true);
  const enhanced = JSON.parse(await readFile(qualifies.packPath, 'utf8')).notes[0];
  assert.match(enhanced.lv1_3, /3:15.*序盤は短い交換で体力を残す/);
  assert.match(enhanced.winCon, /味方が合流してから仕掛ける/);
  assert.equal(enhanced.quickNotes[0].text, pack.notes[0].quickNotes[0].text);
});

test('online pipeline resolves Riot ID, fetches its match and timeline, then diagnoses offline from them', async () => {
  const { match, timeline } = makeBundle();
  const calls = [];
  const opts = parseCliArgs(['--riot-id=Sample#JP1', '--region=asia', '--count=1', '--dry-run']);
  const result = await runPipeline(opts, {
    geminiApiKey: 'mock-gemini',
    riotApiKey: 'mock-riot',
    fetchImpl: async (url, { headers, body }) => {
      const { hostname, pathname, searchParams } = new URL(url);
      if (hostname === 'generativelanguage.googleapis.com') return decisionResponse(JSON.parse(body));
      assert.equal(hostname, 'asia.api.riotgames.com');
      assert.equal(headers['X-Riot-Token'], 'mock-riot');
      calls.push(pathname);
      if (pathname.endsWith('/by-riot-id/Sample/JP1')) {
        return Response.json({ puuid: 'fixture-1', gameName: 'Sample', tagLine: 'JP1' });
      }
      if (pathname.endsWith('/by-puuid/fixture-1/ids')) {
        assert.equal(searchParams.get('count'), '1');
        return Response.json([match.metadata.matchId]);
      }
      if (pathname.endsWith('/timeline')) return Response.json(timeline);
      assert.ok(pathname.endsWith(`/${match.metadata.matchId}`));
      return Response.json(match);
    },
  });
  assert.equal(calls.length, 4);
  assert.equal(result.source.sourceType, 'riot-api');
  assert.equal(result.digests[0].meta.myChampion, 'Renekton');
  assert.equal(result.diagnosisResult.results[0].valid, true);
});
