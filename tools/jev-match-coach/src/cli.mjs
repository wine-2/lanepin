#!/usr/bin/env node
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCoachDigest } from './digest.mjs';
import { loadGeminiApiKey, loadRiotApiKey, maskSecret } from './env.mjs';
import {
  buildCoachReviewMarkdown,
  buildLanePinJsonPack,
  validateLanePinJsonPack,
} from './formatter.mjs';
import {
  DEFAULT_DIAGNOSIS_THRESHOLDS,
  diagnoseMatchesWithJev,
  formatJevDiagnosisReport,
} from './jev.mjs';
import {
  buildDeterministicMemoProposal,
  DEFAULT_GEMINI_ENHANCE_MODEL,
  enhanceProposalWithGemini,
} from './proposer.mjs';
import {
  ALLOWED_REGIONAL_ROUTING,
  fetchOnlineMatchBundles,
  loadOfflineMatchBundles,
  normalizeRegionalRouting,
} from './riot.mjs';

const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT_BASE = path.join(TOOL_ROOT, 'out');

export const HELP_TEXT = `
LanePin Jev Match Coach CLI (ゼロ外部依存・独立ツール)

Riot Match-V5 + Timeline 生JSON (2〜4MB) を coach_digest (~4〜9KB / 約1/480圧縮) へ変換し、
Gemini Decisions API (gemini-decision-1 / Jev, 出力 0 tokens) で敗因・レーン戦診断を実行、
LanePin へそのまま取り込める対面メモ追記提案 (lanepin-pack.json + coach-review.md) を生成します。

使い方:
  # オンライン Riot Match-V5 取得（要 RIOT_API_KEY + GEMINI_API_KEY）
  node src/cli.mjs --riot-id=wine#9021 --region=asia --count=3
  node src/cli.mjs --riot-id=wine#9021 --region=asia --count=1 --dry-run

  # オフライン JSON 入力（要 GEMINI_API_KEY のみ）
  node src/cli.mjs --match-file=./match.json --timeline-file=./timeline.json --champion=Renekton
  node src/cli.mjs --bundle-file=./bundle.json --riot-id=wine#9021 --out-dir=./out/sample

入力オプション:
  --riot-id=<Name#Tag>          対象プレイヤーの Riot ID（オンライン取得およびオフライン対象特定に使用）
  --puuid=<id>                  対象プレイヤーの PUUID（オンライン取得およびオフライン対象特定に使用）
  --champion=<name>             オフライン入力時の対象チャンプ指定（日英対応、例: Renekton / レネクトン）
  --region=<region>             Riot API リージョン (既定: asia / 指定可: ${ALLOWED_REGIONAL_ROUTING.join(', ')}, jp1, kr 等)
  --count=<1..20>               オンライン取得する直近試合数 (既定: 3)
  --queue=<queueId>             オンライン取得時のキュー絞り込み (例: 420 = ソロランク)
  --match-id=<matchId>          オンラインで特定の Match ID を1件だけ取得
  --match-file=<path>           オフライン Match-V5 JSON パス (--timeline-file と併用)
  --timeline-file=<path>        オフライン Match-V5 Timeline JSON パス
  --bundle-file=<path>          オフライン { match, timeline } または配列形式のバンドル JSON パス

Jev 診断・メモ出力オプション:
  --min-update-prob=<0..1>      should_update_lanepin_memo 採用閾値 (既定: ${DEFAULT_DIAGNOSIS_THRESHOLDS.minUpdateMemoProb})
  --include-all-notes           Jev の追記推奨判定に関わらず全試合を lanepin-pack.json に含める
  --enhance-with-gemini         gemini-2.5-flash でメモ文面をさらに自然な日本語へ整える (失敗時は決定論的ビルダーへフォールバック)
  --gemini-model=<model>        --enhance-with-gemini 時のモデル名 (既定: ${DEFAULT_GEMINI_ENHANCE_MODEL})
  --max-enhance=<n>             --enhance-with-gemini 実行の上限試合数 (既定: 5)
  --out-dir=<path>              出力ディレクトリ (既定: tools/jev-match-coach/out/<slug>-<date>)
  --dry-run                     圧縮＋Jev診断のみ実行（ファイル出力・Gemini追記生成なし）
  --json                        結果を JSON 形式で標準出力へ出力
  -h, --help                    このヘルプを表示
`.trim();

function parseBoundedNumber(raw, min, max, flagName) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${flagName} は ${min}〜${max} の数値で指定してください: ${raw}`);
  }
  return n;
}

function parsePositiveInt(raw, flagName, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n <= 0 || n > max) {
    throw new Error(
      max < Number.MAX_SAFE_INTEGER
        ? `${flagName} は 1〜${max} の整数で指定してください: ${raw}`
        : `${flagName} は 1 以上の整数で指定してください: ${raw}`,
    );
  }
  return n;
}

export function todayJstDate(nowMs = Date.now()) {
  return new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10);
}

export function parseCliArgs(argv) {
  const opts = {
    help: false,
    riotId: null,
    puuid: null,
    champion: null,
    region: 'asia',
    count: 3,
    queue: null,
    matchId: null,
    matchFile: null,
    timelineFile: null,
    bundleFile: null,
    minUpdateMemoProb: DEFAULT_DIAGNOSIS_THRESHOLDS.minUpdateMemoProb,
    includeAllNotes: false,
    enhanceWithGemini: false,
    geminiModel: DEFAULT_GEMINI_ENHANCE_MODEL,
    maxEnhance: 5,
    outDir: null,
    dryRun: false,
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
      continue;
    }
    if (arg === '--dry-run') {
      opts.dryRun = true;
      continue;
    }
    if (arg === '--json') {
      opts.json = true;
      continue;
    }
    if (arg === '--include-all-notes') {
      opts.includeAllNotes = true;
      continue;
    }
    if (arg === '--enhance-with-gemini') {
      opts.enhanceWithGemini = true;
      continue;
    }

    const eqIdx = arg.indexOf('=');
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const takeValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        throw new Error(`${flag} に値が必要です`);
      }
      i += 1;
      return argv[i];
    };

    switch (flag) {
      case '--riot-id':
        opts.riotId = takeValue().trim() || null;
        break;
      case '--puuid':
        opts.puuid = takeValue().trim() || null;
        break;
      case '--champion':
        opts.champion = takeValue().trim() || null;
        break;
      case '--region':
        opts.region = normalizeRegionalRouting(takeValue());
        break;
      case '--count':
        opts.count = parsePositiveInt(takeValue(), '--count', 20);
        break;
      case '--queue':
        opts.queue = parsePositiveInt(takeValue(), '--queue');
        break;
      case '--match-id':
        opts.matchId = takeValue().trim() || null;
        break;
      case '--match-file':
        opts.matchFile = takeValue().trim() || null;
        break;
      case '--timeline-file':
        opts.timelineFile = takeValue().trim() || null;
        break;
      case '--bundle-file':
        opts.bundleFile = takeValue().trim() || null;
        break;
      case '--min-update-prob':
        opts.minUpdateMemoProb = parseBoundedNumber(takeValue(), 0, 1, '--min-update-prob');
        break;
      case '--gemini-model':
        opts.geminiModel = takeValue().trim() || DEFAULT_GEMINI_ENHANCE_MODEL;
        break;
      case '--max-enhance':
        opts.maxEnhance = parsePositiveInt(takeValue(), '--max-enhance');
        break;
      case '--out-dir':
        opts.outDir = takeValue().trim() || null;
        break;
      default:
        throw new Error(`未知のオプションです: ${arg}`);
    }
  }

  return opts;
}

function slugify(value) {
  const s = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'match-coach';
}

function summarizeCompression(digests) {
  const totalRawBytes = digests.reduce((sum, d) => sum + (d?.compression?.rawBytes || 0), 0);
  const totalDigestBytes = digests.reduce((sum, d) => sum + (d?.compression?.digestBytes || 0), 0);
  const overallRatio = totalDigestBytes > 0 ? Number((totalRawBytes / totalDigestBytes).toFixed(1)) : 1;
  const overallRatioLabel = `1/${Math.max(1, Math.round(totalRawBytes / Math.max(1, totalDigestBytes)))}`;
  const savedPercent =
    totalRawBytes > 0 ? Number(((1 - totalDigestBytes / totalRawBytes) * 100).toFixed(2)) : 0;
  return {
    totalRawBytes,
    totalDigestBytes,
    overallRatio,
    overallRatioLabel,
    savedPercent,
  };
}

export async function runPipeline(
  opts,
  {
    geminiApiKey = null,
    riotApiKey = null,
    fetchImpl = globalThis.fetch,
    now = () => new Date(),
  } = {},
) {
  const isOffline = Boolean(opts.matchFile || opts.timelineFile || opts.bundleFile);
  const isOnline = !isOffline && Boolean(opts.riotId || opts.puuid || opts.matchId);
  if (opts.bundleFile && (opts.matchFile || opts.timelineFile)) {
    throw new Error('--bundle-file と --match-file / --timeline-file は併用できません');
  }

  if (!isOffline && !isOnline) {
    throw new Error(
      '入力ソースを指定してください: オフライン (--match-file + --timeline-file / --bundle-file) または オンライン (--riot-id / --puuid / --match-id)。--help で使い方を確認できます。',
    );
  }

  const currentDate = now();
  const generatedAt = currentDate.toISOString();
  const referenceDate = todayJstDate(currentDate.getTime());

  let loaded;
  if (isOffline) {
    loaded = await loadOfflineMatchBundles({
      matchFile: opts.matchFile,
      timelineFile: opts.timelineFile,
      bundleFile: opts.bundleFile,
    });
  } else {
    const resolvedRiotKey = riotApiKey ?? loadRiotApiKey();
    loaded = await fetchOnlineMatchBundles({
      riotId: opts.riotId,
      puuid: opts.puuid,
      matchId: opts.matchId,
      region: opts.region,
      count: opts.count,
      queue: opts.queue,
      apiKey: resolvedRiotKey,
      fetch: fetchImpl,
    });
  }

  // Stage 1: Compress Match-V5 + Timeline -> coach_digest
  const digests = loaded.bundles.map((bundle) =>
    buildCoachDigest({
      match: bundle.match,
      timeline: bundle.timeline,
      puuid: opts.puuid || bundle.targetHints?.puuid || null,
      riotId: opts.riotId || bundle.targetHints?.riotId || null,
      champion: opts.champion || bundle.targetHints?.champion || null,
      rawBytes: bundle.rawBytes,
    }),
  );

  const compressionSummary = summarizeCompression(digests);
  const resolvedGeminiKey = geminiApiKey ?? loadGeminiApiKey();

  // Stage 2: Jev (gemini-decision-1) 5-axis diagnosis (0 output tokens)
  const diagnosisResult = await diagnoseMatchesWithJev({
    digests,
    apiKey: resolvedGeminiKey,
    thresholds: { minUpdateMemoProb: opts.minUpdateMemoProb },
    fetch: fetchImpl,
  });

  if (opts.dryRun) {
    return {
      mode: 'dry-run',
      generatedAt,
      referenceDate,
      source: {
        sourceType: loaded.sourceType,
        sourceLabel: loaded.sourceLabel,
        matchCount: digests.length,
      },
      compressionSummary,
      digests,
      diagnosisResult,
      filesWritten: [],
    };
  }

  // Stage 3: Build LanePin matchup memo proposals (deterministic default, optional Gemini polish)
  const enhanceUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  const enhanceErrors = [];
  const items = [];
  let enhancedCount = 0;

  for (let idx = 0; idx < digests.length; idx += 1) {
    const digest = digests[idx];
    const diagnosis = diagnosisResult.results[idx];
    const includedInPack = Boolean(diagnosis.shouldUpdateMemo || opts.includeAllNotes);

    let proposal = buildDeterministicMemoProposal(digest, diagnosis, { referenceDate });

    if (opts.enhanceWithGemini && includedInPack && enhancedCount < opts.maxEnhance) {
      enhancedCount += 1;
      try {
        const res = await enhanceProposalWithGemini({
          digest,
          diagnosis,
          baseProposal: proposal,
          apiKey: resolvedGeminiKey,
          model: opts.geminiModel,
          fetch: fetchImpl,
        });
        proposal = res.proposal;
        enhanceUsage.inputTokens += res.usage.inputTokens;
        enhanceUsage.outputTokens += res.usage.outputTokens;
        enhanceUsage.totalTokens += res.usage.totalTokens;
      } catch (err) {
        enhanceErrors.push({
          matchId: digest.meta.matchId,
          error: maskSecret(err?.message || String(err), [resolvedGeminiKey, riotApiKey]),
        });
        // Safe fallback: retain deterministic proposal
      }
    }

    items.push({ digest, diagnosis, proposal, includedInPack });
  }

  const packProposals = items.filter((x) => x.includedInPack).map((x) => x.proposal);
  const packResult = buildLanePinJsonPack(packProposals, {
    name: `Jev Match Coach (${loaded.sourceLabel})`,
    author: opts.riotId || digests[0]?.meta?.riotId || 'Jev Match Coach',
    patch: digests[0]?.meta?.patch || 'Current',
    exportedAt: generatedAt,
  });
  if (packResult.importable) {
    const validation = validateLanePinJsonPack(packResult.pack);
    if (!validation.valid) {
      throw new Error(`LanePin JSON パック検証に失敗しました: ${validation.errors.join('; ')}`);
    }
  }

  const markdown = buildCoachReviewMarkdown({
    sourceLabel: loaded.sourceLabel,
    generatedAt,
    compressionSummary,
    diagnosisResult,
    items,
    packResult,
    enhanceMode: opts.enhanceWithGemini ? 'gemini' : 'deterministic',
    includeAllNotes: opts.includeAllNotes,
  });

  const defaultSlug = slugify(opts.riotId || digests[0]?.meta?.matchId || loaded.sourceLabel);
  const outDir = opts.outDir
    ? path.resolve(opts.outDir)
    : path.join(DEFAULT_OUT_BASE, `${defaultSlug}-${referenceDate}`);
  await mkdir(outDir, { recursive: true });

  const filesWritten = [];

  const digestPath = path.join(outDir, 'coach-digest.json');
  const digestPayload = {
    generatedAt,
    referenceDate,
    source: {
      sourceType: loaded.sourceType,
      sourceLabel: loaded.sourceLabel,
      matchCount: digests.length,
    },
    compressionSummary,
    jevModel: diagnosisResult.model,
    jevUsage: diagnosisResult.usage,
    enhanceMode: opts.enhanceWithGemini ? 'gemini' : 'deterministic',
    enhanceUsage,
    enhanceErrors,
    matches: items.map(({ digest, diagnosis, proposal, includedInPack }) => ({
      digest,
      diagnosis,
      proposal,
      includedInPack,
    })),
  };
  await writeFile(digestPath, `${JSON.stringify(digestPayload, null, 2)}\n`, 'utf8');
  filesWritten.push(digestPath);

  const reviewPath = path.join(outDir, 'coach-review.md');
  await writeFile(reviewPath, markdown, 'utf8');
  filesWritten.push(reviewPath);

  const candidatePackPath = path.join(outDir, 'lanepin-pack.json');
  let packPath = null;
  if (packResult.importable) {
    packPath = candidatePackPath;
    await writeFile(packPath, `${JSON.stringify(packResult.pack, null, 2)}\n`, 'utf8');
    filesWritten.push(packPath);
  } else {
    // Clean up any stale lanepin-pack.json left over from an earlier run in the same outDir.
    await rm(candidatePackPath, { force: true });
  }

  return {
    mode: opts.enhanceWithGemini ? 'gemini' : 'deterministic',
    generatedAt,
    referenceDate,
    outDir,
    source: digestPayload.source,
    compressionSummary,
    digests,
    diagnosisResult,
    enhanceUsage,
    enhanceErrors,
    packCounts: packResult.counts,
    packImportable: packResult.importable,
    packPath,
    filesWritten,
  };
}

async function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`引数エラー: ${maskSecret(err.message, [process.env.GEMINI_API_KEY, process.env.RIOT_API_KEY])}`);
    process.exitCode = 1;
    return;
  }

  if (opts.help) {
    console.log(HELP_TEXT);
    return;
  }

  try {
    const result = await runPipeline(opts);
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    const cs = result.compressionSummary;
    console.log(
      `対象ソース: ${result.source.sourceLabel} (${result.source.matchCount}試合) | 圧縮: ${cs.totalRawBytes}B → ${cs.totalDigestBytes}B (${cs.overallRatioLabel}, ${cs.savedPercent}%削減)`,
    );
    console.log(formatJevDiagnosisReport(result.digests, result.diagnosisResult));

    if (result.mode === 'dry-run') {
      console.log('\n[dry-run] ファイル出力・Gemini追記生成はスキップしました。');
      return;
    }

    console.log(`\n出力先: ${result.outDir}`);
    for (const f of result.filesWritten) {
      console.log(`  - ${f}`);
    }
    if (!result.packImportable) {
      console.log(
        '  (注) Jev の追記推奨に該当する試合が 0 件のため lanepin-pack.json は生成していません。coach-review.md を確認するか --include-all-notes を指定してください。',
      );
    }
    if (result.enhanceErrors.length > 0) {
      console.warn(
        `\n警告: Gemini 追記生成で ${result.enhanceErrors.length} 件失敗したため決定論的ビルダーへフォールバックしました。`,
      );
    }
  } catch (err) {
    const masked = maskSecret(err?.message || String(err), [
      process.env.GEMINI_API_KEY,
      process.env.RIOT_API_KEY,
    ]);
    console.error(`エラー: ${masked}`);
    process.exitCode = 1;
  }
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectEntry) {
  await main();
}
