import type {
  AppData,
  ChampionMemo,
  LanePinJsonPack,
  Language,
  MatchupNote,
  MemoScope,
  ResolvedMatchupView,
  SheetReferenceMatch,
} from '../types';
import { makeMatchupKey, normalizeChampionName, toCanonicalChampionName } from './champions';

function asSafeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export const MEMO_SCOPES: readonly MemoScope[] = ['matchup', 'self', 'enemy'] as const;

export function nextMemoScope(current: MemoScope): MemoScope {
  const idx = MEMO_SCOPES.indexOf(current);
  return MEMO_SCOPES[(idx + 1) % MEMO_SCOPES.length];
}

/**
 * Synthesizes legacy v0.1 3-line fields (lv1_3 / keyThreat / winCon) into a readable
 * free-text bullet memo when `body` is empty.
 */
export function synthesizeLegacyNoteBody(
  note: Partial<MatchupNote> | null | undefined,
  lang: Language = 'ja',
): string {
  if (!note || typeof note !== 'object') return '';
  const lv1 = asSafeString(note.lv1_3).trim();
  const threat = asSafeString(note.keyThreat).trim();
  const win = asSafeString(note.winCon).trim();

  const lines: string[] = [];
  if (lang === 'ja') {
    if (lv1) lines.push(`・Lv1〜3：${lv1}`);
    if (threat) lines.push(`・注意：${threat}`);
    if (win) lines.push(`・勝ち筋：${win}`);
  } else {
    if (lv1) lines.push(`• Lv1–3: ${lv1}`);
    if (threat) lines.push(`• Threat: ${threat}`);
    if (win) lines.push(`• Win Con: ${win}`);
  }
  return lines.join('\n');
}

/**
 * Returns the effective free-text body for a MatchupNote:
 * - If `note.body` is non-empty, returns `note.body`.
 * - Otherwise automatically synthesizes from legacy `lv1_3` / `keyThreat` / `winCon`.
 */
export function getMatchupNoteBody(
  note: Partial<MatchupNote> | null | undefined,
  lang: Language = 'ja',
): string {
  if (!note || typeof note !== 'object') return '';
  const body = asSafeString(note.body);
  if (body.trim().length > 0) {
    return body;
  }
  return synthesizeLegacyNoteBody(note, lang);
}

/**
 * Returns the 1-click 3-line starter template string for the active language.
 */
export function getThreeLineTemplate(lang: Language = 'ja'): string {
  return lang === 'ja'
    ? '・Lv1〜3：\n・注意：\n・勝ち筋：'
    : '• Lv1–3: \n• Threat: \n• Win Con: ';
}

/**
 * Inserts the 3-line starter template into an existing memo draft cleanly.
 */
export function insertThreeLineTemplate(currentText: string, lang: Language = 'ja'): string {
  const template = getThreeLineTemplate(lang);
  const trimmedEnd = currentText.trimEnd();
  if (!trimmedEnd) {
    return template;
  }
  return `${trimmedEnd}\n${template}`;
}

export function hasChampionMemoContent(memo: ChampionMemo | null | undefined): boolean {
  if (!memo || typeof memo !== 'object') return false;
  return asSafeString(memo.body).trim().length > 0;
}

export function hasNoteContent(note: MatchupNote | null | undefined): boolean {
  if (!note || typeof note !== 'object') return false;
  const quickNotes = Array.isArray(note.quickNotes) ? note.quickNotes : [];
  return (
    asSafeString(note.body).trim().length > 0 ||
    asSafeString(note.lv1_3).trim().length > 0 ||
    asSafeString(note.keyThreat).trim().length > 0 ||
    asSafeString(note.winCon).trim().length > 0 ||
    quickNotes.some((q) => q && typeof q === 'object' && asSafeString(q.text).trim().length > 0)
  );
}

/**
 * Resolves the 3-slot + reference display model for a (myChampion, enemyChampion) matchup:
 * - Slot 1 (Matchup): personal free-text / legacy 3-line + post-game quick notes
 * - Slot 2 (Self): personal champion-wide fundamentals memo for `myChampion`
 * - Slot 3 (Enemy): universal counter memo for `enemyChampion`
 * - Tier 2 (Optional reference below): matching rows from imported public sheets with attribution.
 */
export function resolveMatchupDisplay(
  data: AppData | null | undefined,
  myChampion: string,
  enemyChampion: string,
): ResolvedMatchupView {
  const safeMy = asSafeString(myChampion);
  const safeEnemy = asSafeString(enemyChampion);
  const rawMyNorm = normalizeChampionName(safeMy);
  const rawEnemyNorm = normalizeChampionName(safeEnemy);
  const myNorm = normalizeChampionName(toCanonicalChampionName(safeMy));
  const enemyNorm = normalizeChampionName(toCanonicalChampionName(safeEnemy));

  const notesMap = data && data.notes && typeof data.notes === 'object' ? data.notes : {};
  const key = makeMatchupKey(safeMy, safeEnemy);
  const canonicalKey = makeMatchupKey(
    toCanonicalChampionName(safeMy),
    toCanonicalChampionName(safeEnemy),
  );
  const personalNote =
    myNorm && enemyNorm ? (notesMap[key] ?? notesMap[canonicalKey] ?? null) : null;
  const hasPersonalContent = hasNoteContent(personalNote);

  const selfMap =
    data && data.selfNotes && typeof data.selfNotes === 'object' ? data.selfNotes : {};
  const selfNote = myNorm ? (selfMap[rawMyNorm] ?? selfMap[myNorm] ?? null) : null;
  const hasSelfContent = hasChampionMemoContent(selfNote);

  const enemyMap =
    data && data.enemyNotes && typeof data.enemyNotes === 'object' ? data.enemyNotes : {};
  const enemyNote = enemyNorm ? (enemyMap[rawEnemyNorm] ?? enemyMap[enemyNorm] ?? null) : null;
  const hasEnemyContent = hasChampionMemoContent(enemyNote);

  const sheets = data && Array.isArray(data.sheets) ? data.sheets : [];
  const sheetReferences: SheetReferenceMatch[] = [];
  if (enemyNorm) {
    for (const sheet of sheets) {
      if (!sheet || typeof sheet !== 'object') continue;
      const sheetMyNorm = sheet.myChampion
        ? normalizeChampionName(toCanonicalChampionName(asSafeString(sheet.myChampion)))
        : '';
      const entries = Array.isArray(sheet.entries) ? sheet.entries : [];
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        const entryEnemyNorm = normalizeChampionName(
          toCanonicalChampionName(asSafeString(entry.enemyChampion)),
        );
        if (entryEnemyNorm !== enemyNorm) {
          continue;
        }
        const entryMyNorm = entry.myChampion
          ? normalizeChampionName(toCanonicalChampionName(asSafeString(entry.myChampion)))
          : sheetMyNorm;
        // If the sheet or entry specifies a champion, require it to match myChampion (when known)
        if (entryMyNorm && myNorm && entryMyNorm !== myNorm) {
          continue;
        }
        sheetReferences.push({
          sheetId: asSafeString(sheet.id),
          sheetName: asSafeString(sheet.name),
          author: asSafeString(sheet.author),
          patch: asSafeString(sheet.patch),
          sourceUrl: asSafeString(sheet.sourceUrl),
          entry,
        });
      }
    }
  }

  return {
    myChampion: safeMy,
    enemyChampion: safeEnemy,
    personalNote,
    hasPersonalContent,
    selfNote,
    hasSelfContent,
    enemyNote,
    hasEnemyContent,
    sheetReferences,
  };
}

/**
 * Exports matchup notes (plus optional self/enemy champion memos) as a lightweight shareable JSON pack.
 */
export function exportJsonPack(
  notes: MatchupNote[],
  meta: { name: string; author: string; patch: string },
  extras?: { selfNotes?: ChampionMemo[]; enemyNotes?: ChampionMemo[] },
): string {
  const selfNotes = extras?.selfNotes?.filter((m) => m.champion.trim() && m.body.trim()) ?? [];
  const enemyNotes = extras?.enemyNotes?.filter((m) => m.champion.trim() && m.body.trim()) ?? [];

  const pack: LanePinJsonPack = {
    format: 'lanepin-pack',
    version: selfNotes.length > 0 || enemyNotes.length > 0 ? 2 : 1,
    name: meta.name.trim() || 'My LanePin Notes',
    author: meta.author.trim() || 'Anonymous',
    patch: meta.patch.trim() || 'Current',
    exportedAt: new Date().toISOString(),
    notes,
    ...(selfNotes.length > 0 ? { selfNotes } : {}),
    ...(enemyNotes.length > 0 ? { enemyNotes } : {}),
  };
  return JSON.stringify(pack, null, 2);
}

function parseChampionMemoList(raw: unknown): ChampionMemo[] {
  if (!Array.isArray(raw)) return [];
  const out: ChampionMemo[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const champion = typeof rec.champion === 'string' ? rec.champion.trim() : '';
    const body = typeof rec.body === 'string' ? rec.body : '';
    if (!champion || !body.trim()) continue;
    out.push({
      champion,
      body,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
    });
  }
  return out;
}

/**
 * Validates and parses a LanePin JSON pack (v1 legacy 3-line or v2 free-text + selfNotes/enemyNotes)
 * or a raw MatchupNote[] array for import.
 */
export function parseJsonPack(rawJson: string): {
  meta: { name: string; author: string; patch: string };
  notes: MatchupNote[];
  selfNotes: ChampionMemo[];
  enemyNotes: ChampionMemo[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax.');
  }

  let rawNotes: unknown[] = [];
  let rawSelfNotes: unknown = [];
  let rawEnemyNotes: unknown = [];
  let meta = { name: 'Imported Pack', author: 'Unknown', patch: '' };

  if (Array.isArray(parsed)) {
    rawNotes = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const hasNotesArray = Array.isArray(obj.notes);
    const hasChampNotes = Array.isArray(obj.selfNotes) || Array.isArray(obj.enemyNotes);
    if (!hasNotesArray && !hasChampNotes) {
      throw new Error('JSON pack must contain a "notes" array.');
    }
    rawNotes = hasNotesArray ? (obj.notes as unknown[]) : [];
    rawSelfNotes = obj.selfNotes;
    rawEnemyNotes = obj.enemyNotes;
    meta = {
      name: typeof obj.name === 'string' ? obj.name : 'Imported Pack',
      author: typeof obj.author === 'string' ? obj.author : 'Unknown',
      patch: typeof obj.patch === 'string' ? obj.patch : '',
    };
  } else {
    throw new Error('Unsupported JSON pack format.');
  }

  const notes: MatchupNote[] = [];
  for (const item of rawNotes) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const myChampion = typeof rec.myChampion === 'string' ? rec.myChampion.trim() : '';
    const enemyChampion = typeof rec.enemyChampion === 'string' ? rec.enemyChampion.trim() : '';
    if (!myChampion || !enemyChampion) continue;

    const quickNotes = Array.isArray(rec.quickNotes)
      ? rec.quickNotes
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .map((q) => ({
            text: typeof q.text === 'string' ? q.text : '',
            createdAt: typeof q.createdAt === 'string' ? q.createdAt : '',
          }))
          .filter((q) => q.text.trim().length > 0)
      : [];

    notes.push({
      myChampion,
      enemyChampion,
      body: typeof rec.body === 'string' ? rec.body : '',
      lv1_3:
        typeof rec.lv1_3 === 'string'
          ? rec.lv1_3
          : typeof rec.lv13 === 'string'
            ? rec.lv13
            : '',
      keyThreat: typeof rec.keyThreat === 'string' ? rec.keyThreat : '',
      winCon: typeof rec.winCon === 'string' ? rec.winCon : '',
      quickNotes,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
    });
  }

  const selfNotes = parseChampionMemoList(rawSelfNotes);
  const enemyNotes = parseChampionMemoList(rawEnemyNotes);

  if (notes.length === 0 && selfNotes.length === 0 && enemyNotes.length === 0) {
    throw new Error('No valid matchup notes found in JSON pack.');
  }

  return { meta, notes, selfNotes, enemyNotes };
}
