import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildJevDecisionRequest,
  callJevDecisionsApi,
  chunkCandidates,
  CONTENT_KIND_CRITERIA,
  evaluateCandidateDecision,
  JEV_MODEL,
  normalizeDecisionScore,
  parseJevDecisionResponse,
  questionKeysForIndex,
  screenVideosWithJev,
} from '../src/jev.mjs';

function makeCandidate(i, overrides = {}) {
  return {
    videoId: `vid${String(i).padStart(8, '0')}`,
    title: `【レネクトン vs セト】対面解説 #${i}`,
    channelName: 'えびンモTV',
    channelId: 'UCqWIpAZsfdtfh6qNDs1XQNA',
    publishedAt: '2026-12-01T12:00:00Z',
    description: 'Lv1〜3の立ち回りと勝ち筋を解説',
    ...overrides,
  };
}

test('normalizeDecisionScore converts 0-based (0..4) scores to 1..5 and rejects invalid values', () => {
  assert.equal(normalizeDecisionScore(0), 1);
  assert.equal(normalizeDecisionScore(2.5), 3.5);
  assert.equal(normalizeDecisionScore(4), 5);
  assert.equal(normalizeDecisionScore(-0.01), null);
  assert.equal(normalizeDecisionScore(4.01), null);
  assert.equal(normalizeDecisionScore(Number.NaN), null);
  assert.equal(normalizeDecisionScore(undefined), null);
});

test('buildJevDecisionRequest builds all 4 required axes with gemini-decision-1', () => {
  const candidates = [makeCandidate(0), makeCandidate(1)];
  const req = buildJevDecisionRequest(candidates, {
    targetPatch: '25.24',
    referenceDate: '2026-12-07',
  });

  assert.equal(req.model, JEV_MODEL);
  assert.equal(Object.keys(req.questions).length, 8);
  assert.match(req.input, /\[VIDEO_0\]/);
  assert.match(req.input, /\[VIDEO_1\]/);

  const keys = questionKeysForIndex(0);
  assert.equal(req.questions[keys.isLanepinUsable].type, 'noul');
  assert.equal(req.questions[keys.contentKind].type, 'choice');
  assert.deepEqual(
    Object.keys(req.questions[keys.contentKind].criteria),
    Object.keys(CONTENT_KIND_CRITERIA),
  );
  assert.equal(req.questions[keys.isRecentMeta].type, 'noul');
  assert.equal(req.questions[keys.memoValueScore].type, 'score');
  assert.equal(req.questions[keys.memoValueScore].criteria.length, 5);
});

test('chunkCandidates splits safely by 1000-question cap and by maxInputChars', () => {
  const many = Array.from({ length: 260 }, (_, i) => makeCandidate(i));
  const byCount = chunkCandidates(many, { maxVideosPerBatch: 300 }); // capped at 250
  assert.equal(byCount.length, 2);
  assert.equal(byCount[0].length, 250);
  assert.equal(byCount[1].length, 10);

  const fewLong = Array.from({ length: 6 }, (_, i) =>
    makeCandidate(i, { description: 'A'.repeat(800) }),
  );
  const byChars = chunkCandidates(fewLong, { maxInputChars: 2200 });
  assert.ok(byChars.length >= 2);
  assert.equal(
    byChars.reduce((acc, b) => acc + b.length, 0),
    6,
  );
});

test('evaluateCandidateDecision applies +1 score normalization, thresholds, and fail-closed checks', () => {
  const c0 = makeCandidate(0);
  const k0 = questionKeysForIndex(0);

  // Passing candidate (rawScore 2.5 -> normalized 3.5 >= 3.0)
  const passAnswers = {
    [k0.isLanepinUsable]: { noul: 0.91, confidence: 0.88 },
    [k0.contentKind]: { choice: 'matchup_guide', confidence: 0.95 },
    [k0.isRecentMeta]: { noul: 0.96, confidence: 0.94 },
    [k0.memoValueScore]: { score: 2.5, confidence: 0.8 },
  };
  const passEval = evaluateCandidateDecision(c0, 0, passAnswers);
  assert.equal(passEval.accepted, true);
  assert.equal(passEval.scores.memoValueScore.rawScore, 2.5);
  assert.equal(passEval.scores.memoValueScore.score, 3.5);
  assert.deepEqual(passEval.rejectReasons, []);

  // Entertainment + low score + stale + not usable -> structured rejectReasons
  const rejectAnswers = {
    [k0.isLanepinUsable]: { noul: 0.12 },
    [k0.contentKind]: { choice: 'entertainment_other' },
    [k0.isRecentMeta]: { noul: 0.2 },
    [k0.memoValueScore]: { score: 0.8 }, // -> 1.8/5
  };
  const rejectEval = evaluateCandidateDecision(c0, 0, rejectAnswers);
  assert.equal(rejectEval.accepted, false);
  const codes = rejectEval.rejectReasons.map((r) => r.code);
  assert.deepEqual(codes, [
    'not_lanepin_usable',
    'disallowed_content_kind',
    'stale_meta',
    'low_memo_value',
  ]);

  // Fail-closed: missing or out-of-range answers must reject
  const missingEval = evaluateCandidateDecision(c0, 0, {
    [k0.isLanepinUsable]: { noul: 0.99 },
    [k0.contentKind]: { choice: 'unknown_kind' },
    [k0.memoValueScore]: { score: 9.9 },
  });
  assert.equal(missingEval.accepted, false);
  assert.ok(missingEval.rejectReasons.filter((r) => r.code === 'missing_answer').length >= 3);
});

test('callJevDecisionsApi masks API key in errors and retries 429/5xx', async () => {
  const secretKey = ['AIza', 'SyFakeSecretKey', '1234567890abcdef'].join('');

  // Rejects non-HTTPS
  await assert.rejects(
    () =>
      callJevDecisionsApi({
        apiKey: secretKey,
        body: {},
        endpoint: 'http://example.com/decisions',
        fetch: async () => ({ ok: true, json: async () => ({}) }),
      }),
    /https:\/\//,
  );

  // Masks secret echoed by HTTP error body
  await assert.rejects(
    () =>
      callJevDecisionsApi({
        apiKey: secretKey,
        body: {},
        maxAttempts: 1,
        fetch: async (_url, init) => {
          assert.equal(init.headers['x-goog-api-key'], secretKey);
          return {
            ok: false,
            status: 400,
            text: async () => `Bad request with leaked key ${secretKey}`,
          };
        },
      }),
    (err) => {
      assert.match(err.message, /HTTP 400/);
      assert.ok(!err.message.includes(secretKey), 'API key must never appear in error message');
      assert.match(err.message, /\[REDACTED\]/);
      return true;
    },
  );

  // Masks secret in network error and retries on 429
  let calls = 0;
  const okResp = await callJevDecisionsApi({
    apiKey: secretKey,
    body: { model: JEV_MODEL },
    maxAttempts: 2,
    retryDelayMs: 0,
    fetch: async () => {
      calls += 1;
      if (calls === 1) {
        return { ok: false, status: 429, text: async () => 'Rate limit' };
      }
      return { ok: true, status: 200, json: async () => ({ answers: {}, usage: {} }) };
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(okResp, { answers: {}, usage: {} });
});

test('screenVideosWithJev aggregates batches, keeps outputTokens=0, and sorts accepted by score', async () => {
  const candidates = [makeCandidate(0), makeCandidate(1), makeCandidate(2)];
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    const answers = {};
    const qKeys = Object.keys(body.questions);
    const count = qKeys.length / 4;
    for (let i = 0; i < count; i += 1) {
      const k = questionKeysForIndex(i);
      const instr = body.questions[k.isLanepinUsable].instructions;
      const isSecond = instr.includes('vid00000001');
      const isThird = instr.includes('vid00000002');
      answers[k.isLanepinUsable] = { noul: isSecond ? 0.2 : 0.95 };
      answers[k.contentKind] = { choice: isSecond ? 'entertainment_other' : 'matchup_guide' };
      answers[k.isRecentMeta] = { noul: 0.95 };
      answers[k.memoValueScore] = { score: isThird ? 3.8 : isSecond ? 0.5 : 2.6 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        answers,
        usage: { total_input_tokens: 400, total_output_tokens: 0, total_tokens: 400 },
      }),
    };
  };

  const result = await screenVideosWithJev({
    candidates,
    apiKey: 'fake-key',
    batchSize: 2,
    fetch: mockFetch,
  });

  assert.equal(result.batches, 2);
  assert.equal(result.usage.inputTokens, 800);
  assert.equal(result.usage.outputTokens, 0);
  assert.equal(result.accepted.length, 2);
  assert.equal(result.rejected.length, 1);
  // Highest memoValueScore first (4.8 > 3.6)
  assert.equal(result.accepted[0].videoId, 'vid00000002');
  assert.equal(result.accepted[0].scores.memoValueScore.score, 4.8);
  assert.equal(result.accepted[1].videoId, 'vid00000000');
  assert.equal(result.accepted[1].scores.memoValueScore.score, 3.6);
});

test('parseJevDecisionResponse throws on malformed response without answers', () => {
  assert.throws(() => parseJevDecisionResponse([makeCandidate(0)], {}), /answers/);
});
