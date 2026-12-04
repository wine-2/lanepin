import type {
  AppData,
  LanePinJsonPack,
  MatchupNote,
  ResolvedMatchupView,
  SheetReferenceMatch,
} from '../types';
import { makeMatchupKey, normalizeChampionName, toCanonicalChampionName } from './champions';

export function hasNoteContent(note: MatchupNote | null | undefined): boolean {
  if (!note) return false;
  return (
    note.lv1_3.trim().length > 0 ||
    note.keyThreat.trim().length > 0 ||
    note.winCon.trim().length > 0 ||
    note.quickNotes.some((q) => q.text.trim().length > 0)
  );
}

/**
 * Resolves the 2-tier display model for a (myChampion, enemyChampion) matchup:
 * - Tier 1 (ALWAYS top priority): the user's own personal 3-line + quick notes.
 * - Tier 2 (Optional reference below): matching rows from imported public sheets with attribution.
 */
export function resolveMatchupDisplay(
  data: AppData,
  myChampion: string,
  enemyChampion: string,
): ResolvedMatchupView {
  const myNorm = normalizeChampionName(toCanonicalChampionName(myChampion));
  const enemyNorm = normalizeChampionName(toCanonicalChampionName(enemyChampion));

  const key = makeMatchupKey(myChampion, enemyChampion);
  const canonicalKey = makeMatchupKey(
    toCanonicalChampionName(myChampion),
    toCanonicalChampionName(enemyChampion),
  );
  const personalNote =
    myNorm && enemyNorm ? (data.notes[key] ?? data.notes[canonicalKey] ?? null) : null;
  const hasPersonalContent = hasNoteContent(personalNote);

  const sheetReferences: SheetReferenceMatch[] = [];
  if (enemyNorm) {
    for (const sheet of data.sheets) {
      const sheetMyNorm = sheet.myChampion
        ? normalizeChampionName(toCanonicalChampionName(sheet.myChampion))
        : '';
      for (const entry of sheet.entries) {
        const entryEnemyNorm = normalizeChampionName(toCanonicalChampionName(entry.enemyChampion));
        if (entryEnemyNorm !== enemyNorm) {
          continue;
        }
        const entryMyNorm = entry.myChampion
          ? normalizeChampionName(toCanonicalChampionName(entry.myChampion))
          : sheetMyNorm;
        // If the sheet or entry specifies a champion, require it to match myChampion (when known)
        if (entryMyNorm && myNorm && entryMyNorm !== myNorm) {
          continue;
        }
        sheetReferences.push({
          sheetId: sheet.id,
          sheetName: sheet.name,
          author: sheet.author,
          patch: sheet.patch,
          sourceUrl: sheet.sourceUrl,
          entry,
        });
      }
    }
  }

  return {
    myChampion,
    enemyChampion,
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
      lv1_3: typeof rec.lv1_3 === 'string' ? rec.lv1_3 : '',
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
