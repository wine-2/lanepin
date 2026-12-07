import { formatChampionJa, makeMatchupKey, normalizeChampionName, toCanonicalChampionName } from './champions.mjs';

function trimNonEmpty(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function formatSourceQuickNote(item) {
  const scorePart = typeof item.memoValueScore === 'number' ? ` [Jev ${item.memoValueScore.toFixed(1)}/5]` : '';
  const titlePart = trimNonEmpty(item.title).slice(0, 70);
  const urlPart = trimNonEmpty(item.url);
  return `出典: ${titlePart}${scorePart}${urlPart ? ` ${urlPart}` : ''}`.trim();
}

function mergeBodyText(existing, incoming) {
  const a = trimNonEmpty(existing);
  const b = trimNonEmpty(incoming);
  if (!a) return b;
  if (!b || a.includes(b)) return a;
  return `${a}\n---\n${b}`;
}

/**
 * Builds a LanePin v0.2 compliant `LanePinJsonPack` (matching `src/types.ts`, `src/lib/notesLogic.ts`
 * `parseJsonPack()`, and `src-tauri/src/models.rs` serde keys including `lv1_3`).
 */
export function buildLanePinJsonPack(
  extractedItems,
  {
    name = 'YouTube Jev Notes',
    author = 'YouTube',
    patch = 'Current',
    exportedAt = new Date().toISOString(),
  } = {},
) {
  const matchupMap = new Map();
  const selfMap = new Map();
  const enemyMap = new Map();
  const unmappedMacro = [];

  for (const item of extractedItems) {
    if (!item || typeof item !== 'object') continue;
    const myChampion = toCanonicalChampionName(item.myChampion || '');
    const enemyChampion = toCanonicalChampionName(item.enemyChampion || '');
    const sourceQuickNote = {
      text: formatSourceQuickNote(item),
      createdAt: item.publishedAt || exportedAt,
    };

    let mappedAny = false;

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
        existing.quickNotes.push(sourceQuickNote);
        existing.updatedAt = exportedAt;
      } else {
        matchupMap.set(key, {
          myChampion,
          enemyChampion,
          body,
          lv1_3,
          keyThreat,
          winCon,
          quickNotes: [sourceQuickNote],
          updatedAt: exportedAt,
        });
      }
      mappedAny = true;
    }

    const selfBody = trimNonEmpty(item.selfMemo || (item.targetScope === 'self' ? item.body : ''));
    if (myChampion && selfBody) {
      const key = normalizeChampionName(myChampion);
      const withSource = `${selfBody}\n（出典: ${trimNonEmpty(item.url) || trimNonEmpty(item.title)}）`;
      const existing = selfMap.get(key);
      if (existing) {
        existing.body = mergeBodyText(existing.body, withSource);
        existing.updatedAt = exportedAt;
      } else {
        selfMap.set(key, {
          champion: myChampion,
          body: withSource,
          updatedAt: exportedAt,
        });
      }
      mappedAny = true;
    }

    const enemyBody = trimNonEmpty(item.enemyMemo || (item.targetScope === 'enemy' ? item.body : ''));
    if (enemyChampion && enemyBody) {
      const key = normalizeChampionName(enemyChampion);
      const withSource = `${enemyBody}\n（出典: ${trimNonEmpty(item.url) || trimNonEmpty(item.title)}）`;
      const existing = enemyMap.get(key);
      if (existing) {
        existing.body = mergeBodyText(existing.body, withSource);
        existing.updatedAt = exportedAt;
      } else {
        enemyMap.set(key, {
          champion: enemyChampion,
          body: withSource,
          updatedAt: exportedAt,
        });
      }
      mappedAny = true;
    }

    if (!mappedAny) {
      unmappedMacro.push(item);
    }
  }

  const notes = [...matchupMap.values()];
  const selfNotes = [...selfMap.values()];
  const enemyNotes = [...enemyMap.values()];

  const pack = {
    format: 'lanepin-pack',
    version: selfNotes.length > 0 || enemyNotes.length > 0 ? 2 : 1,
    name: trimNonEmpty(name) || 'YouTube Jev Notes',
    author: trimNonEmpty(author) || 'YouTube',
    patch: trimNonEmpty(patch) || 'Current',
    exportedAt,
    notes,
    ...(selfNotes.length > 0 ? { selfNotes } : {}),
    ...(enemyNotes.length > 0 ? { enemyNotes } : {}),
  };

  return {
    pack,
    importable: notes.length > 0 || selfNotes.length > 0 || enemyNotes.length > 0,
    counts: {
      matchupNotes: notes.length,
      selfNotes: selfNotes.length,
      enemyNotes: enemyNotes.length,
      macroOnly: unmappedMacro.length,
    },
    unmappedMacro,
  };
}

/**
 * Validates that a generated JSON pack conforms strictly to LanePin v0.2's
 * `parseJsonPack()` (src/lib/notesLogic.ts) and Rust `models.rs` serde rules.
 */
export function validateLanePinJsonPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    return { valid: false, errors: ['Pack must be a JSON object'] };
  }
  if (pack.format !== 'lanepin-pack') {
    errors.push(`format must be "lanepin-pack" (got ${JSON.stringify(pack.format)})`);
  }
  if (pack.version !== 1 && pack.version !== 2) {
    errors.push(`version must be 1 or 2 (got ${JSON.stringify(pack.version)})`);
  }
  if (!Array.isArray(pack.notes)) {
    errors.push('notes must be an array');
  }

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
    if (!trimNonEmpty(n.myChampion)) errors.push(`notes[${idx}].myChampion is required`);
    if (!trimNonEmpty(n.enemyChampion)) errors.push(`notes[${idx}].enemyChampion is required`);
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
      if (!trimNonEmpty(m.champion)) errors.push(`${label}[${idx}].champion is required`);
      if (!trimNonEmpty(m.body)) errors.push(`${label}[${idx}].body is required`);
      if (typeof m.updatedAt !== 'string') errors.push(`${label}[${idx}].updatedAt must be a string`);
    });
  };
  validateChampList(selfNotes, 'selfNotes');
  validateChampList(enemyNotes, 'enemyNotes');

  return { valid: errors.length === 0, errors };
}

function escapeMdCell(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

/**
 * Generates an easy-to-read Markdown document for pasting into LanePin or reviewing screening picks.
 */
export function buildLanePinMarkdown({
  sourceLabel,
  sourceUrl,
  generatedAt,
  screening,
  extractedItems,
  packResult,
  extractMode = 'draft',
}) {
  const lines = [
    `# LanePin YouTube メモ候補 (${sourceLabel})`,
    '',
    `- 生成日時: ${generatedAt}`,
    sourceUrl ? `- 参照元: ${sourceUrl}` : null,
    `- 抽出モード: ${extractMode === 'gemini' ? 'Gemini 動画抽出 (`--extract-with-gemini`)' : '軽量ドラフト（生成API呼び出しなし）'}`,
    `- Jev スクリーニング: 合格 **${screening.accepted.length}件** / 除外 **${screening.rejected.length}件** （計 ${screening.results.length}件, ${screening.batches}バッチ）`,
    `- Jev トークン消費: input=${screening.usage.inputTokens}, output=${screening.usage.outputTokens}, total=${screening.usage.totalTokens}`,
    `- LanePin JSON パック内訳: 対面メモ ${packResult.counts.matchupNotes}件 / 自チャンプ共通 ${packResult.counts.selfNotes}件 / 敵チャンプ対策 ${packResult.counts.enemyNotes}件 / マクロ・一般 ${packResult.counts.macroOnly}件`,
    '',
    '> **LanePin への取り込み方法**:',
    '> 1. `lanepin-pack.json` が出力されている場合、LanePin の「インポート（JSONパック）」へそのまま貼り付けて一括取り込みできます。',
    '> 2. 個別に貼りたい場合は、下の各コードブロックをそのまま LanePin のメモ欄へコピペしてください。',
    '',
  ].filter((l) => l !== null);

  const matchups = extractedItems.filter((x) => x.targetScope === 'matchup' && x.myChampion && x.enemyChampion);
  const selfItems = extractedItems.filter((x) => x.targetScope === 'self' && x.myChampion);
  const enemyItems = extractedItems.filter((x) => x.targetScope === 'enemy' && x.enemyChampion);
  const macroItems = extractedItems.filter(
    (x) => !matchups.includes(x) && !selfItems.includes(x) && !enemyItems.includes(x),
  );

  const renderSection = (heading, items, labelBuilder) => {
    if (items.length === 0) return;
    lines.push(`## ${heading} (${items.length}件)`, '');
    for (const item of items) {
      const scoreLabel = typeof item.memoValueScore === 'number' ? `${item.memoValueScore.toFixed(2)}/5` : '-';
      lines.push(`### ${labelBuilder(item)}`);
      lines.push(`- 動画: [${item.title}](${item.url})`);
      lines.push(`- 公開日: ${item.publishedAt || '不明'} / 種別: \`${item.contentKind}\` / Jevスコア: **${scoreLabel}**`);
      lines.push('');
      lines.push('```text');
      lines.push(trimNonEmpty(item.body) || '（メモ本文なし）');
      lines.push('```');
      lines.push('');
    }
  };

  renderSection(
    '対面メモ候補（Matchup）',
    matchups,
    (item) => `${formatChampionJa(item.myChampion)} vs ${formatChampionJa(item.enemyChampion)}`,
  );
  renderSection(
    '自チャンプ共通メモ候補（Self）',
    selfItems,
    (item) => `${formatChampionJa(item.myChampion)}`,
  );
  renderSection(
    '敵チャンプ対策メモ候補（Enemy）',
    enemyItems,
    (item) => `vs ${formatChampionJa(item.enemyChampion)}`,
  );
  renderSection('レーン共通・マクロ参考動画（Macro / Reference）', macroItems, (item) => item.title || item.videoId);

  if (screening.rejected.length > 0) {
    lines.push(`## 除外された動画 (${screening.rejected.length}件)`, '');
    lines.push('| 動画ID | 種別 | 実用性 | 鮮度 | スコア | 除外理由 | タイトル |');
    lines.push('| --- | --- | ---: | ---: | ---: | --- | --- |');
    for (const r of screening.rejected) {
      const usable = r.scores.isLanepinUsable.prob !== null ? r.scores.isLanepinUsable.prob.toFixed(2) : '?';
      const recent = r.scores.isRecentMeta.prob !== null ? r.scores.isRecentMeta.prob.toFixed(2) : '?';
      const score = r.scores.memoValueScore.score !== null ? `${r.scores.memoValueScore.score.toFixed(2)}` : '?';
      const reasons = r.rejectReasons.map((x) => x.code).join(', ');
      lines.push(
        `| \`${escapeMdCell(r.videoId)}\` | \`${escapeMdCell(r.scores.contentKind.choice || '?')}\` | ${usable} | ${recent} | ${score} | ${escapeMdCell(reasons)} | ${escapeMdCell((r.candidate?.title || '').slice(0, 50))} |`,
      );
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}
