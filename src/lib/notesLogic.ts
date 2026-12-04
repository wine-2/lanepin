import type {
  AppData,
  LanePinJsonPack,
  MatchupNote,
  ResolvedMatchupView,
  SheetReferenceMatch,
} from '../types';
import { makeMatchupKey, normalizeChampionName, toCanonicalChampionName } from './champions';

function asSafeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function hasNoteContent(note: MatchupNote | null | undefined): boolean {
  if (!note || typeof note !== 'object') return false;
  const quickNotes = Array.isArray(note.quickNotes) ? note.quickNotes : [];
  return (
    asSafeString(note.lv1_3).trim().length > 0 ||
    asSafeString(note.keyThreat).trim().length > 0 ||
    asSafeString(note.winCon).trim().length > 0 ||
    quickNotes.some((q) => q && typeof q === 'object' && asSafeString(q.text).trim().length > 0)
  );
}

/**
 * Resolves the 2-tier display model for a (myChampion, enemyChampion) matchup:
 * - Tier 1 (ALWAYS top priority): the user's own personal 3-line + quick notes.
 * - Tier 2 (Optional reference below): matching rows from imported public sheets with attribution.
 */
export function resolveMatchupDisplay(
  data: AppData | null | undefined,
  myChampion: string,
  enemyChampion: string,
): ResolvedMatchupView {
  const safeMy = asSafeString(myChampion);
  const safeEnemy = asSafeString(enemyChampion);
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
    sheetReferences,
  };
}

/**
 * Exports matchup notes as a lightweight shareable LanePin JSON pack (Reddit/Discord).
 */
export function exportJsonPack(
  notes: MatchupNote[],
  meta: { name: string; author: string; patch: string },
): string {
  const pack: LanePinJsonPack = {
    format: 'lanepin-pack',
    version: 1,
    name: meta.name.trim() || 'My LanePin Notes',
    author: meta.author.trim() || 'Anonymous',
    patch: meta.patch.trim() || 'Current',
    exportedAt: new Date().toISOString(),
    notes,
  };
  return JSON.stringify(pack, null, 2);
}

/**
 * Validates and parses a LanePin JSON pack (or raw MatchupNote[]) for import.
 */
export function parseJsonPack(rawJson: string): {
  meta: { name: string; author: string; patch: string };
  notes: MatchupNote[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON syntax.');
  }

  let rawNotes: unknown[];
  let meta = { name: 'Imported Pack', author: 'Unknown', patch: '' };

  if (Array.isArray(parsed)) {
    rawNotes = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.notes)) {
      throw new Error('JSON pack must contain a "notes" array.');
    }
    rawNotes = obj.notes;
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

  if (notes.length === 0) {
    throw new Error('No valid matchup notes found in JSON pack.');
  }

  return { meta, notes };
}
