import type { SheetEntry } from '../types';

export interface ColumnMapping {
  enemyCol: number;
  notesCol: number;
  difficultyCol: number | null;
  myChampionCol: number | null;
}

/**
 * Normalizes a Google Sheets share/edit/pubhtml URL into a direct CSV export URL.
 * Rejects non-HTTPS URLs and localhost/loopback addresses.
 */
export function normalizeGoogleSheetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are allowed for public sheet imports.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  ) {
    throw new Error('Localhost URLs are not allowed for external sheet imports.');
  }

  if (host === 'docs.google.com') {
    const path = parsed.pathname;

    // Published-to-web URL: /spreadsheets/d/e/<PUB_ID>/pubhtml
    if (path.includes('/spreadsheets/d/e/')) {
      const pubBase = path.includes('/pubhtml')
        ? `${path.slice(0, path.indexOf('/pubhtml'))}/pub`
        : path;
      const gid = parsed.searchParams.get('gid');
      return gid
        ? `https://docs.google.com${pubBase}?output=csv&gid=${encodeURIComponent(gid)}`
        : `https://docs.google.com${pubBase}?output=csv`;
    }

    // Standard Google Sheets link: /spreadsheets/d/<ID>/edit#gid=123
    const match = path.match(/^\/spreadsheets\/d\/([^/]+)/);
    if (match && match[1] && match[1] !== 'e') {
      const sheetId = match[1];
      let gid = parsed.searchParams.get('gid');
      if (!gid && parsed.hash) {
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        gid = hashParams.get('gid');
      }
      return gid
        ? `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${encodeURIComponent(gid)}`
        : `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;
    }
  }

  return parsed.toString();
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 (Japanese/English), BOM,
 * quoted fields, escaped quotes (""), and embedded newlines.
 */
export function parseCsv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

/**
 * Auto-detects typical LoL matchup spreadsheet columns from header names.
 */
export function detectColumns(headers: string[]): ColumnMapping {
  const normalized = headers.map((h) => h.trim().toLowerCase());

  const findIndex = (patterns: RegExp[]): number =>
    normalized.findIndex((h) => patterns.some((p) => p.test(h)));

  let enemyCol = findIndex([
    /^(enemy|opponent|matchup|champion|champ|vs|lane opponent)$/,
    /(enemy|opponent|matchup|champion|champ|対面|相手|チャンプ)/,
  ]);
  if (enemyCol < 0) {
    enemyCol = 0;
  }

  const myColIdx = findIndex([
    /^(my\s*champ|my\s*champion|your\s*champ|pick|ally)$/,
    /(自分|使用チャンプ|my\s*champ)/,
  ]);
  const myChampionCol = myColIdx >= 0 && myColIdx !== enemyCol ? myColIdx : null;

  const diffIdx = findIndex([
    /^(difficulty|threat|tier|rating|hard|lane difficulty)$/,
    /(difficulty|threat|難易度|有利不利)/,
  ]);
  const difficultyCol =
    diffIdx >= 0 && diffIdx !== enemyCol && diffIdx !== myChampionCol ? diffIdx : null;

  let notesCol = findIndex([
    /^(notes?|tips?|gameplan|strategy|summary|advice|description)$/,
    /(notes?|tips?|gameplan|strategy|メモ|対策|解説|立ち回り|コメント)/,
  ]);
  if (notesCol < 0 || notesCol === enemyCol) {
    // Pick the first remaining column not already assigned
    const fallback = headers.findIndex(
      (_, idx) => idx !== enemyCol && idx !== difficultyCol && idx !== myChampionCol,
    );
    notesCol = fallback >= 0 ? fallback : Math.min(1, Math.max(0, headers.length - 1));
  }

  return {
    enemyCol,
    notesCol,
    difficultyCol,
    myChampionCol,
  };
}

/**
 * Converts parsed CSV rows (with header at row 0) into LanePin SheetEntry items.
 */
export function mapCsvToSheetEntries(
  rows: string[][],
  mapping: ColumnMapping,
  defaultMyChampion?: string,
): SheetEntry[] {
  if (rows.length < 2) {
    return [];
  }
  const headers = rows[0];
  const entries: SheetEntry[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const enemy = (r[mapping.enemyCol] ?? '').trim();
    if (!enemy) {
      continue;
    }
    const notes = (r[mapping.notesCol] ?? '').trim();
    const difficulty =
      mapping.difficultyCol !== null ? (r[mapping.difficultyCol] ?? '').trim() || null : null;
    const rowMyChamp =
      mapping.myChampionCol !== null ? (r[mapping.myChampionCol] ?? '').trim() || null : null;

    const extra: Record<string, string> = {};
    headers.forEach((headerName, idx) => {
      if (
        idx !== mapping.enemyCol &&
        idx !== mapping.notesCol &&
        idx !== mapping.difficultyCol &&
        idx !== mapping.myChampionCol
      ) {
        const val = (r[idx] ?? '').trim();
        if (headerName.trim() && val) {
          extra[headerName.trim()] = val;
        }
      }
    });

    entries.push({
      enemyChampion: enemy,
      myChampion: rowMyChamp ?? (defaultMyChampion?.trim() || null),
      difficulty,
      notes,
      extra,
    });
  }

  return entries;
}
