export type GameStatus = 'idle' | 'in_game' | 'post_game';

export interface PlayerInfo {
  championName: string;
  position: string;
  summonerName: string;
  team: string;
  isActivePlayer: boolean;
}

export interface MatchState {
  status: GameStatus;
  isDemo: boolean;
  myChampion: string | null;
  myPosition: string | null;
  enemies: PlayerInfo[];
  matchedEnemy: string | null;
  selectedEnemy: string | null;
  gameTime: number;
}

export interface MatchEndedPayload {
  myChampion: string;
  enemyChampion: string;
  isDemo: boolean;
}

export interface QuickNoteEntry {
  text: string;
  createdAt: string;
}

export interface MatchupNote {
  myChampion: string;
  enemyChampion: string;
  lv1_3: string;
  keyThreat: string;
  winCon: string;
  quickNotes: QuickNoteEntry[];
  updatedAt: string;
}

export interface SheetEntry {
  enemyChampion: string;
  myChampion?: string | null;
  difficulty?: string | null;
  notes: string;
  extra: Record<string, string>;
}

export interface ImportedSheet {
  id: string;
  name: string;
  author: string;
  patch: string;
  sourceUrl: string;
  myChampion?: string | null;
  importedAt: string;
  entries: SheetEntry[];
}

export type OverlayMode = 'pin' | 'peek';

export type Language = 'ja' | 'en';

export interface OverlaySettings {
  mode: OverlayMode;
  opacity: number;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  peekShortcut: string;
  lockShortcut: string;
  peekDurationMs: number;
  onboardingDismissed: boolean;
  language?: Language | null;
}

export interface AppData {
  version: number;
  notes: Record<string, MatchupNote>;
  sheets: ImportedSheet[];
  settings: OverlaySettings;
}

export interface SheetReferenceMatch {
  sheetId: string;
  sheetName: string;
  author: string;
  patch: string;
  sourceUrl: string;
  entry: SheetEntry;
}

export interface ResolvedMatchupView {
  myChampion: string;
  enemyChampion: string;
  personalNote: MatchupNote | null;
  hasPersonalContent: boolean;
  sheetReferences: SheetReferenceMatch[];
}

export interface LanePinJsonPack {
  format: 'lanepin-pack';
  version: 1;
  name: string;
  author: string;
  patch: string;
  exportedAt: string;
  notes: MatchupNote[];
}

export interface FetchCsvResult {
  normalizedUrl: string;
  csvText: string;
}

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = {
  mode: 'pin',
  opacity: 0.88,
  locked: true,
  x: 24,
  y: 120,
  width: 340,
  height: 250,
  peekShortcut: 'Alt+M',
  lockShortcut: 'Alt+L',
  peekDurationMs: 2500,
  onboardingDismissed: false,
  language: null,
};

export const DEFAULT_APP_DATA: AppData = {
  version: 1,
  notes: {},
  sheets: [],
  settings: DEFAULT_OVERLAY_SETTINGS,
};

export const DEFAULT_MATCH_STATE: MatchState = {
  status: 'idle',
  isDemo: false,
  myChampion: null,
  myPosition: null,
  enemies: [],
  matchedEnemy: null,
  selectedEnemy: null,
  gameTime: 0,
};
