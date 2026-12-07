import { findChampionByName, formatChampionJa, makeMatchupKey, normalizeChampionName, toCanonicalChampionName } from './champions.mjs';
import { PRIMARY_ISSUE_LABELS_JA } from './jev.mjs';

function trimNonEmpty(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function mergeBodyText(existing, incoming) {
  const a = trimNonEmpty(existing);
  const b = trimNonEmpty(incoming);
  if (!a) return b;
  if (!b || a.includes(b)) return a;
  return `${a}\n---\n${b}`;
}

function signed(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '-';
  return n > 0 ? `+${n}` : `${n}`;
}

function escapeMdCell(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

/**
 * Builds a LanePin v2 `LanePinJsonPack` strictly compliant with `src/types.ts`,
 * `src/lib/notesLogic.ts` (`parseJsonPack()`), and `src-tauri/src/models.rs`
 * (`format: "lanepin-pack"`, `version: 2`, `lv1_3` key, no `lv13`, canonical Riot English names).
 */
export function buildLanePinJsonPack(
  proposals,
  {
    name = 'Jev Match Coach Notes',
    author = 'Jev Match Coach',
    patch = null,
    exportedAt = new Date().toISOString(),
  } = {},
) {
  const matchupMap = new Map();
  const selfMap = new Map();
  let detectedPatch = trimNonEmpty(patch);

  for (const item of proposals) {
    if (!item || typeof item !== 'object') continue;
    if (!detectedPatch && trimNonEmpty(item.patch)) {
      detectedPatch = trimNonEmpty(item.patch);
    }
    const myChampion = toCanonicalChampionName(item.myChampion || '');
    const enemyChampion = toCanonicalChampionName(item.enemyChampion || '');
    const quickNote = trimNonEmpty(item.quickNoteText)
      ? {
          text: trimNonEmpty(item.quickNoteText),
          createdAt: trimNonEmpty(item.playedAt) || exportedAt,
        }
      : null;

    if (item.targetScope === 'matchup' && myChampion && enemyChampion) {
      const key = makeMatchupKey(myChampion, enemyChampion);
      const existing = matchupMap.get(key);
      const body = trimNonEmpty(item.body);
      const lv1_3 = trimNonEmpty(item.lv1_3);
      const keyThreat = trimNonEmpty(item.keyThreat);
      const winCon = trimNonEmpty(item.winCon);

      if (existing) {
        existing.body = mergeBodyText(existing.body, body);
        if (!existing.lv1_3 && lv1_3) existing.lv1_3 = lv1_3;
        if (!existing.keyThreat && keyThreat) existing.keyThreat = keyThreat;
        if (!existing.winCon && winCon) existing.winCon = winCon;
        if (quickNote) existing.quickNotes.push(quickNote);
        existing.updatedAt = exportedAt;
      } else {
        matchupMap.set(key, {
          myChampion,
          enemyChampion,
          body,
          lv1_3,
          keyThreat,
          winCon,
          quickNotes: quickNote ? [quickNote] : [],
          updatedAt: exportedAt,
        });
      }
      continue;
    }

    if (myChampion && trimNonEmpty(item.body)) {
      const key = normalizeChampionName(myChampion);
      const existing = selfMap.get(key);
      const block = quickNote ? `${trimNonEmpty(item.body)}\n${quickNote.text}` : trimNonEmpty(item.body);
      if (existing) {
        existing.body = mergeBodyText(existing.body, block);
        existing.updatedAt = exportedAt;
      } else {
        selfMap.set(key, {
          champion: myChampion,
          body: block,
          updatedAt: exportedAt,
        });
      }
    }
  }

  const notes = [...matchupMap.values()];
  const selfNotes = [...selfMap.values()];

  const pack = {
    format: 'lanepin-pack',
    version: 2,
    name: trimNonEmpty(name) || 'Jev Match Coach Notes',
    author: trimNonEmpty(author) || 'Jev Match Coach',
    patch: detectedPatch || 'Current',
    exportedAt,
    notes,
    ...(selfNotes.length > 0 ? { selfNotes } : {}),
  };

  return {
    pack,
    importable: notes.length > 0 || selfNotes.length > 0,
    counts: {
      matchupNotes: notes.length,
      selfNotes: selfNotes.length,
    },
  };
}

/**
 * Validates that a generated JSON pack conforms strictly to LanePin `parseJsonPack()`
 * (`src/lib/notesLogic.ts`) and Rust `models.rs` serde rules (`lv1_3`, never `lv13`).
 */
export function validateLanePinJsonPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    return { valid: false, errors: ['Pack must be a JSON object'] };
  }
  if (pack.format !== 'lanepin-pack') {
    errors.push(`format must be "lanepin-pack" (got ${JSON.stringify(pack.format)})`);
  }
  if (pack.version !== 2) {
    errors.push(`version must be 2 (got ${JSON.stringify(pack.version)})`);
  }
  if (!Array.isArray(pack.notes)) {
    errors.push('notes must be an array');
  }
  for (const field of ['name', 'author', 'patch', 'exportedAt']) {
    if (!trimNonEmpty(pack[field])) errors.push(`${field} must be a non-empty string`);
  }
  for (const field of ['selfNotes', 'enemyNotes']) {
    if (Object.hasOwn(pack, field) && !Array.isArray(pack[field])) errors.push(`${field} must be an array`);
  }
  const isCanonicalChampion = (value) => typeof value === 'string' && findChampionByName(value)?.id === value;

  const notes = Array.isArray(pack.notes) ? pack.notes : [];
  const selfNotes = Array.isArray(pack.selfNotes) ? pack.selfNotes : [];
  const enemyNotes = Array.isArray(pack.enemyNotes) ? pack.enemyNotes : [];

  if (notes.length === 0 && selfNotes.length === 0 && enemyNotes.length === 0) {
    errors.push('LanePin parseJsonPack requires at least one entry in notes, selfNotes, or enemyNotes');
  }

  notes.forEach((n, idx) => {
    if (!n || typeof n !== 'object') {
      errors.push(`notes[${idx}] must be an object`);
      return;
    }
    if (!isCanonicalChampion(n.myChampion)) errors.push(`notes[${idx}].myChampion must be a canonical Riot name`);
    if (!isCanonicalChampion(n.enemyChampion)) errors.push(`notes[${idx}].enemyChampion must be a canonical Riot name`);
    if (typeof n.body !== 'string') errors.push(`notes[${idx}].body must be a string`);
    if (typeof n.lv1_3 !== 'string') errors.push(`notes[${idx}].lv1_3 must be a string`);
    if ('lv13' in n) errors.push(`notes[${idx}] must never contain legacy broken key "lv13"`);
    if (typeof n.keyThreat !== 'string') errors.push(`notes[${idx}].keyThreat must be a string`);
    if (typeof n.winCon !== 'string') errors.push(`notes[${idx}].winCon must be a string`);
    if (!Array.isArray(n.quickNotes)) {
      errors.push(`notes[${idx}].quickNotes must be an array`);
    } else {
      n.quickNotes.forEach((q, qIdx) => {
        if (!q || typeof q.text !== 'string' || !q.text.trim()) {
          errors.push(`notes[${idx}].quickNotes[${qIdx}].text must be a non-empty string`);
        }
        if (typeof q?.createdAt !== 'string') {
          errors.push(`notes[${idx}].quickNotes[${qIdx}].createdAt must be a string`);
        }
      });
    }
    if (typeof n.updatedAt !== 'string') errors.push(`notes[${idx}].updatedAt must be a string`);
  });

  const validateChampList = (list, label) => {
    list.forEach((m, idx) => {
      if (!m || typeof m !== 'object') {
        errors.push(`${label}[${idx}] must be an object`);
        return;
      }
      if (!isCanonicalChampion(m.champion)) errors.push(`${label}[${idx}].champion must be a canonical Riot name`);
      if (!trimNonEmpty(m.body)) errors.push(`${label}[${idx}].body is required`);
      if (typeof m.updatedAt !== 'string') errors.push(`${label}[${idx}].updatedAt must be a string`);
    });
  };
  validateChampList(selfNotes, 'selfNotes');
  validateChampList(enemyNotes, 'enemyNotes');

  return { valid: errors.length === 0, errors };
}

function formatBytesKb(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

/**
 * Generates an easy-to-read Japanese post-game review (`coach-review.md`)
 * with compression stats, Jev 5-axis diagnosis, 5/10/15m lane diffs, deaths,
 * key moments, and ready-to-copy LanePin memo blocks.
 */
export function buildCoachReviewMarkdown({
  sourceLabel,
  generatedAt,
  compressionSummary,
  diagnosisResult,
  items,
  packResult,
  enhanceMode = 'deterministic',
  includeAllNotes = false,
}) {
  const lines = [
    `# LanePin 試合振り返り & 対面メモ追記提案 (${sourceLabel})`,
    '',
    `- 生成日時: ${generatedAt}`,
    `- 対象試合数: **${items.length}試合**`,
    `- JSON 圧縮率: **${formatBytesKb(compressionSummary.totalRawBytes)} → ${formatBytesKb(compressionSummary.totalDigestBytes)} (${compressionSummary.overallRatioLabel}, ${compressionSummary.savedPercent}% 削減)**`,
    `- Jev 診断 (${diagnosisResult.model}): input=${diagnosisResult.usage.inputTokens}, output=${diagnosisResult.usage.outputTokens}, total=${diagnosisResult.usage.totalTokens} (${diagnosisResult.batches}バッチ)`,
    `- メモ生成モード: ${enhanceMode === 'gemini' ? 'Gemini 仕上げ (`--enhance-with-gemini`)' : '決定論的ビルダー（追加課金ゼロ・実データ厳密準拠）'}${includeAllNotes ? ' / 全試合出力 (`--include-all-notes`)' : ''}`,
    `- LanePin JSON パック出力: 対面メモ **${packResult.counts.matchupNotes}件** / 自チャンプメモ **${packResult.counts.selfNotes}件**`,
    '',
    '> **LanePin への取り込み方法**:',
    '> 1. `lanepin-pack.json` が出力されている場合、LanePin 本体の「インポート（JSONパック）」へ貼り付けて取り込めます。',
    '> 2. 手動で追記したい場合は、各試合の「LanePin コピペ用メモ」コードブロックをそのまま貼り付けてください。',
    '',
  ];

  for (const item of items) {
    const { digest, diagnosis, proposal, includedInPack } = item;
    const m = digest.meta;
    const c = digest.compression;
    const ax = diagnosis.axes;
    const matchupTitle = m.enemyChampion
      ? `${formatChampionJa(m.myChampion)} vs ${formatChampionJa(m.enemyChampion)}`
      : formatChampionJa(m.myChampion);

    const scoreStr =
      ax.lanePerformanceScore.score !== null ? `${ax.lanePerformanceScore.score.toFixed(2)} / 5.0` : 'N/A';
    const issueCode = ax.primaryIssue.choice || 'unknown';
    const issueLabel = PRIMARY_ISSUE_LABELS_JA[issueCode] || '不明';

    lines.push(`## ${matchupTitle} — ${m.win ? 'WIN' : 'LOSS'} (\`${m.matchId}\`)`, '');
    lines.push(
      `- 基本戦績: **${m.kda.kills}/${m.kda.deaths}/${m.kda.assists}** (KDA ${m.kda.ratio}) / KP **${m.kpPercent}%** / CS **${m.totalCs}** (${m.csPerMin}/分) / 試合時間 ${m.durationLabel} / Patch \`${m.patch}\` / ${m.lane} (${m.teamSide})`,
    );
    lines.push(
      `- 視界: VisionScore **${m.vision.score}** / 制御ワード **${m.vision.controlWards}** / 設置 ${m.vision.wardsPlaced} / 破壊 ${m.vision.wardsKilled}`,
    );
    lines.push(
      `- データ圧縮: ${formatBytesKb(c.rawBytes)} → ${formatBytesKb(c.digestBytes)} (**${c.ratioLabel}**, ${c.savedPercent}% 削減)`,
    );
    lines.push('');

    lines.push('### Jev 5軸診断 (`gemini-decision-1`)', '');
    lines.push('| 診断軸 | 結果 | 補足 |');
    lines.push('| --- | --- | --- |');
    lines.push(`| 主な課題 (\`primary_issue\`) | **${escapeMdCell(issueLabel)}** | \`${escapeMdCell(issueCode)}\` |`);
    lines.push(
      `| レーン戦総合評価 (\`lane_performance_score\`) | **${scoreStr}** | raw=${ax.lanePerformanceScore.rawScore ?? '?'} (+1正規化済) |`,
    );
    lines.push(
      `| ガンク死の痛手 (\`died_to_gank\`) | ${ax.diedToGank.prob !== null ? `${(ax.diedToGank.prob * 100).toFixed(0)}%` : 'N/A'} | レーンガンク死 ${digest.deathSummary.gankDeaths}回 |`,
    );
    lines.push(
      `| 序盤トレード不利 (\`lost_early_trade\`) | ${ax.lostEarlyTrade.prob !== null ? `${(ax.lostEarlyTrade.prob * 100).toFixed(0)}%` : 'N/A'} | 序盤ソロ死 ${digest.deathSummary.soloLaneDeaths}回 |`,
    );
    lines.push(
      `| LanePin メモ追記推奨 (\`should_update_lanepin_memo\`) | **${diagnosis.shouldUpdateMemo ? '推奨 (YES)' : '任意 (NO)'}** | 確率 ${ax.shouldUpdateLanepinMemo.prob !== null ? `${(ax.shouldUpdateLanepinMemo.prob * 100).toFixed(0)}%` : 'N/A'} / パック収録: ${includedInPack ? '収録済' : '除外'} |`,
    );
    lines.push('');

    if (digest.snapshots.length > 0) {
      lines.push('### 5分 / 10分 / 15分 対面差スナップショット', '');
      lines.push('| 時点 | 自CS (フェーズCS/分) | 対面CS | CS差 | Gold差 | XP差 | Lv差 |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
      for (const s of digest.snapshots) {
        const enemyCs = s.enemy ? `${s.enemy.cs} (${s.enemy.phaseCsPerMin}/m)` : '-';
        lines.push(
          `| ${s.minute}分 (${s.phaseLabel}) | ${s.my.cs} (${s.my.phaseCsPerMin}/m) | ${enemyCs} | ${signed(s.diff?.cs)} | ${signed(s.diff?.gold)} | ${signed(s.diff?.xp)} | ${signed(s.diff?.level)} |`,
        );
      }
      lines.push('');
    }

    lines.push(`### 全デスログ (${digest.deaths.length}回)`, '');
    if (digest.deaths.length === 0) {
      lines.push('- ノーデス試合です。', '');
    } else {
      lines.push('| # | 時刻 | Lv | エリア | 種別 | 関与敵チャンプ |');
      lines.push('| ---: | --- | --- | --- | --- | --- |');
      for (const d of digest.deaths) {
        const enemies = d.involvedEnemies.map((e) => `${e.champion}(${e.role})`).join(', ') || d.killer.champion;
        lines.push(
          `| ${d.index} | ${d.timeLabel} | Lv${d.myLevel}${d.enemyLevel ? ` vs ${d.enemyLevel}` : ''} | ${escapeMdCell(d.areaLabel)} | ${escapeMdCell(d.categoryLabel)} | ${escapeMdCell(enemies)} |`,
        );
      }
      lines.push('');
    }

    lines.push('### 転換点（Key Moments）', '');
    lines.push('**レーン戦転換点（上位3件）**');
    if (digest.keyMoments.lane.length === 0) {
      lines.push('- （特筆すべき序盤イベントなし）');
    } else {
      for (const km of digest.keyMoments.lane) {
        lines.push(`- **${km.timeLabel}** ${km.summary}`);
      }
    }
    lines.push('');
    lines.push('**チーム転換点（上位5件）**');
    if (digest.keyMoments.team.length === 0) {
      lines.push('- （特筆すべきチームイベントなし）');
    } else {
      for (const km of digest.keyMoments.team) {
        lines.push(`- **${km.timeLabel}** ${km.summary}`);
      }
    }
    lines.push('');

    lines.push('### LanePin コピペ用メモ提案', '');
    lines.push('```text');
    lines.push(proposal.body);
    lines.push('```');
    lines.push('');
    lines.push(`- QuickNote 追記案: \`${proposal.quickNoteText}\``);
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}
