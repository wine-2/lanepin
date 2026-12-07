#!/usr/bin/env node
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGeminiApiKey, maskSecret } from './env.mjs';
import {
  buildDraftNoteCandidate,
  DEFAULT_GEMINI_EXTRACT_MODEL,
  extractNoteWithGemini,
} from './extractor.mjs';
import {
  buildLanePinJsonPack,
  buildLanePinMarkdown,
  validateLanePinJsonPack,
} from './formatter.mjs';
import {
  CONTENT_KIND_CRITERIA,
  DEFAULT_JEV_THRESHOLDS,
  formatJevScreeningReport,
  screenVideosWithJev,
} from './jev.mjs';
import { fetchChannelVideos, loadCandidatesFromFile } from './youtube.mjs';

const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT_BASE = path.join(TOOL_ROOT, 'out');

export const HELP_TEXT = `
LanePin Jev YouTube Notes CLI (ゼロ外部依存・独立ツール)

使い方:
  node src/cli.mjs --channel=@evinmotv --dry-run
  node src/cli.mjs --channel=https://www.youtube.com/@evinmotv
  node src/cli.mjs --channel=@evinmotv --extract-with-gemini --max-extract=3 --out-dir=./out/evinmotv
  node src/cli.mjs --candidates-file=./candidates.json --dry-run --json

入力オプション (いずれか必須):
  --channel=<handle|URL|UC...>  YouTubeチャンネル (@evinmotv / チャンネルURL / UC...ID / RSS URL)
  --candidates-file=<path>      ローカル JSON ファイルから動画候補を読み込む
  --limit=<n>                   Jev へ送る候補動画の最大件数
  --no-shorts                   Shorts 動画を事前除外する

Jev スクリーニング設定 (gemini-decision-1):
  --allowed-kinds=<csv>         許可する種別 (既定: matchup_guide,champion_guide,macro_general)
                                選択肢: ${Object.keys(CONTENT_KIND_CRITERIA).join(', ')}
  --min-usable-prob=<0..1>      is_lanepin_usable 確率の下限 (既定: ${DEFAULT_JEV_THRESHOLDS.minUsableProb})
  --min-recent-prob=<0..1>      is_recent_meta 確率の下限 (既定: ${DEFAULT_JEV_THRESHOLDS.minRecentProb})
  --min-score=<1..5>            memo_value_score 下限 (+1正規化後, 既定: ${DEFAULT_JEV_THRESHOLDS.minMemoScore})
  --patch=<patch>               対象パッチ表記 (例: 25.24)
  --reference-date=<YYYY-MM-DD> 鮮度判定の基準日 (既定: 本日のJST日付)
  --my-champion=<name>          自チャンプのデフォルトヒント (例: Renekton / レネクトン)

出力・抽出モード:
  --dry-run                     スクリーニングのみ実行（ファイル出力・Gemini動画抽出なし）
  --extract-with-gemini         合格動画を Gemini 生成APIで超簡潔な日本語メモへ抽出する
  --gemini-model=<model>        動画抽出モデル (既定: ${DEFAULT_GEMINI_EXTRACT_MODEL})
  --max-extract=<n>             --extract-with-gemini 実行時の最大抽出件数 (既定: 5)
  --out-dir=<path>              出力ディレクトリ (既定: tools/jev-youtube-notes/out/<slug>-<date>)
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

function parsePositiveInt(raw, flagName) {
  const n = Number.parseInt(String(raw), 10);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${flagName} は 1 以上の整数で指定してください: ${raw}`);
  }
  return n;
}

export function todayJstDate(nowMs = Date.now()) {
  return new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10);
}

export function parseCliArgs(argv) {
  const opts = {
    help: false,
    channel: null,
    candidatesFile: null,
    limit: null,
    noShorts: false,
    dryRun: false,
    json: false,
    extractWithGemini: false,
    geminiModel: DEFAULT_GEMINI_EXTRACT_MODEL,
    maxExtract: 5,
    outDir: null,
    patch: null,
    referenceDate: null,
    myChampion: null,
    allowedContentKinds: [...DEFAULT_JEV_THRESHOLDS.allowedContentKinds],
    minUsableProb: DEFAULT_JEV_THRESHOLDS.minUsableProb,
    minRecentProb: DEFAULT_JEV_THRESHOLDS.minRecentProb,
    minMemoScore: DEFAULT_JEV_THRESHOLDS.minMemoScore,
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
    if (arg === '--no-shorts') {
      opts.noShorts = true;
      continue;
    }
    if (arg === '--extract-with-gemini') {
      opts.extractWithGemini = true;
      continue;
    }

    const eqIdx = arg.indexOf('=');
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const takeValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) throw new Error(`${flag} に値が必要です`);
      i += 1;
      return argv[i];
    };

    switch (flag) {
      case '--channel':
        opts.channel = takeValue().trim() || null;
        break;
      case '--candidates-file':
        opts.candidatesFile = takeValue().trim() || null;
        break;
      case '--limit':
        opts.limit = parsePositiveInt(takeValue(), '--limit');
        break;
      case '--out-dir':
        opts.outDir = takeValue().trim() || null;
        break;
      case '--patch':
        opts.patch = takeValue().trim() || null;
        break;
      case '--reference-date':
        opts.referenceDate = takeValue().trim() || null;
        break;
      case '--my-champion':
        opts.myChampion = takeValue().trim() || null;
        break;
      case '--gemini-model':
        opts.geminiModel = takeValue().trim() || DEFAULT_GEMINI_EXTRACT_MODEL;
        break;
      case '--max-extract':
        opts.maxExtract = parsePositiveInt(takeValue(), '--max-extract');
        break;
      case '--min-usable-prob':
        opts.minUsableProb = parseBoundedNumber(takeValue(), 0, 1, '--min-usable-prob');
        break;
      case '--min-recent-prob':
        opts.minRecentProb = parseBoundedNumber(takeValue(), 0, 1, '--min-recent-prob');
        break;
      case '--min-score':
        opts.minMemoScore = parseBoundedNumber(takeValue(), 1, 5, '--min-score');
        break;
      case '--allowed-kinds': {
        const list = takeValue()
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const invalid = list.filter((k) => !(k in CONTENT_KIND_CRITERIA));
        if (invalid.length > 0 || list.length === 0) {
          throw new Error(
            `--allowed-kinds に不正な値があります: ${invalid.join(', ')} (選択肢: ${Object.keys(CONTENT_KIND_CRITERIA).join(', ')})`,
          );
        }
        opts.allowedContentKinds = list;
        break;
      }
      default:
        if (arg.startsWith('-')) {
          throw new Error(`未知のオプションです: ${arg}`);
        }
        if (!opts.channel) {
          opts.channel = arg.trim();
        } else {
          throw new Error(`余分な引数です: ${arg}`);
        }
        break;
    }
  }

  return opts;
}

function slugify(value) {
  const s = String(value || '')
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'youtube-notes';
}

export async function runPipeline(
  opts,
  {
    apiKey = null,
    fetchImpl = globalThis.fetch,
    now = () => new Date(),
  } = {},
) {
  if (!opts.channel && !opts.candidatesFile) {
    throw new Error('--channel または --candidates-file のいずれかを指定してください（--help で使い方を確認）');
  }

  const currentDate = now();
  const generatedAt = currentDate.toISOString();
  const referenceDate = opts.referenceDate || todayJstDate(currentDate.getTime());

  const source = opts.candidatesFile
    ? await loadCandidatesFromFile(opts.candidatesFile, {
        limit: opts.limit,
        excludeShorts: opts.noShorts,
      })
    : await fetchChannelVideos(opts.channel, {
        fetch: fetchImpl,
        limit: opts.limit,
        excludeShorts: opts.noShorts,
      });

  const resolvedKey = apiKey ?? loadGeminiApiKey();

  const screening = await screenVideosWithJev({
    candidates: source.videos,
    apiKey: resolvedKey,
    targetPatch: opts.patch,
    referenceDate,
    myChampion: opts.myChampion,
    thresholds: {
      allowedContentKinds: opts.allowedContentKinds,
      minUsableProb: opts.minUsableProb,
      minRecentProb: opts.minRecentProb,
      minMemoScore: opts.minMemoScore,
    },
    fetch: fetchImpl,
  });

  if (opts.dryRun) {
    return {
      mode: 'dry-run',
      generatedAt,
      referenceDate,
      source: {
        channelId: source.channelId,
        channelName: source.channelName,
        handle: source.handle,
        sourceUrl: source.sourceUrl,
        rssUrl: source.rssUrl,
        totalFetched: source.totalFetched,
        evaluatedCount: source.videos.length,
      },
      screening,
      filesWritten: [],
    };
  }

  // Mode 2: Build note candidates (draft by default, or Gemini video extraction if enabled)
  const extractedItems = [];
  const extractUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  const extractErrors = [];

  const geminiLimit = opts.extractWithGemini ? opts.maxExtract : 0;
  for (let idx = 0; idx < screening.accepted.length; idx += 1) {
    const item = screening.accepted[idx];
    if (opts.extractWithGemini && idx < geminiLimit) {
      try {
        const res = await extractNoteWithGemini({
          screeningItem: item,
          apiKey: resolvedKey,
          model: opts.geminiModel,
          defaultMyChampion: opts.myChampion,
          fetch: fetchImpl,
        });
        extractedItems.push(res.note);
        extractUsage.inputTokens += res.usage.inputTokens;
        extractUsage.outputTokens += res.usage.outputTokens;
        extractUsage.totalTokens += res.usage.totalTokens;
      } catch (err) {
        extractErrors.push({
          videoId: item.videoId,
          error: maskSecret(err?.message || String(err), resolvedKey),
        });
        // Fallback to draft so the video is not lost
        extractedItems.push(buildDraftNoteCandidate(item, { defaultMyChampion: opts.myChampion }));
      }
    } else {
      extractedItems.push(buildDraftNoteCandidate(item, { defaultMyChampion: opts.myChampion }));
    }
  }

  const sourceLabel = source.handle || source.channelName || source.channelId || 'YouTube';
  const packResult = buildLanePinJsonPack(extractedItems, {
    name: `${sourceLabel} YouTube Notes`,
    author: sourceLabel,
    patch: opts.patch || 'Current',
    exportedAt: generatedAt,
  });

  const markdown = buildLanePinMarkdown({
    sourceLabel,
    sourceUrl: source.sourceUrl,
    generatedAt,
    screening,
    extractedItems,
    packResult,
    extractMode: opts.extractWithGemini ? 'gemini' : 'draft',
  });

  const outDir = opts.outDir
    ? path.resolve(opts.outDir)
    : path.join(DEFAULT_OUT_BASE, `${slugify(source.handle || source.channelName)}-${referenceDate}`);
  await mkdir(outDir, { recursive: true });

  const filesWritten = [];
  const reportPath = path.join(outDir, 'screening-report.json');
  const reportPayload = {
    generatedAt,
    referenceDate,
    extractMode: opts.extractWithGemini ? 'gemini' : 'draft',
    source: {
      channelId: source.channelId,
      channelName: source.channelName,
      handle: source.handle,
      sourceUrl: source.sourceUrl,
      rssUrl: source.rssUrl,
      totalFetched: source.totalFetched,
      evaluatedCount: source.videos.length,
    },
    screening,
    extractUsage,
    extractErrors,
    packCounts: packResult.counts,
    packImportable: packResult.importable,
  };
  await writeFile(reportPath, `${JSON.stringify(reportPayload, null, 2)}\n`, 'utf8');
  filesWritten.push(reportPath);

  const mdPath = path.join(outDir, 'lanepin-notes.md');
  await writeFile(mdPath, markdown, 'utf8');
  filesWritten.push(mdPath);

  const candidatePackPath = path.join(outDir, 'lanepin-pack.json');
  let packPath = null;
  if (packResult.importable) {
    const validation = validateLanePinJsonPack(packResult.pack);
    if (!validation.valid) {
      throw new Error(`LanePin JSON パック検証に失敗しました: ${validation.errors.join('; ')}`);
    }
    packPath = candidatePackPath;
    await writeFile(packPath, `${JSON.stringify(packResult.pack, null, 2)}\n`, 'utf8');
    filesWritten.push(packPath);
  } else {
    // Remove any stale lanepin-pack.json left over from an earlier run in the same outDir.
    await rm(candidatePackPath, { force: true });
  }

  return {
    mode: opts.extractWithGemini ? 'gemini' : 'draft',
    generatedAt,
    referenceDate,
    outDir,
    source: reportPayload.source,
    screening,
    extractUsage,
    extractErrors,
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
    console.error(`引数エラー: ${err.message}`);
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

    console.log(
      `対象ソース: ${result.source.channelName} (${result.source.channelId || result.source.sourceUrl}) | 取得 ${result.source.totalFetched}件 → 判定 ${result.source.evaluatedCount}件`,
    );
    console.log(formatJevScreeningReport(result.screening));

    if (result.mode === 'dry-run') {
      console.log('\n[dry-run] ファイル出力・Gemini動画抽出はスキップしました。');
      return;
    }

    console.log(`\n出力先: ${result.outDir}`);
    for (const f of result.filesWritten) {
      console.log(`  - ${f}`);
    }
    if (!result.packImportable) {
      console.log(
        '  (注) チャンプ／対面が特定できたメモが 0 件のため lanepin-pack.json は生成していません。lanepin-notes.md を参照するか --my-champion / --extract-with-gemini を指定してください。',
      );
    }
    if (result.extractErrors.length > 0) {
      console.warn(`\n警告: Gemini動画抽出で ${result.extractErrors.length} 件失敗したためドラフトへフォールバックしました。`);
    }
  } catch (err) {
    console.error(`エラー: ${maskSecret(err?.message || String(err), process.env.GEMINI_API_KEY)}`);
    process.exitCode = 1;
  }
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectEntry) {
  await main();
}
