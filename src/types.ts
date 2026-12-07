export type GameStatus = 'idle' | 'champ_select' | 'in_game' | 'post_game';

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

export interface ShortcutSlotStatus {
  shortcut: string;
  registered: boolean;
  error: string | null;
}

export interface ShortcutRegistrationStatus {
  peek: ShortcutSlotStatus;
  lock: ShortcutSlotStatus;
  cycleScope: ShortcutSlotStatus;
}

export interface QuickNoteEntry {
  text: string;
  createdAt: string;
}

export interface MatchupNote {
  myChampion: string;
  enemyChampion: string;
  body: string;
  lv1_3: string;
  keyThreat: string;
  winCon: string;
  quickNotes: QuickNoteEntry[];
  updatedAt: string;
}

export interface ChampionMemo {
  champion: string;
  body: string;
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

export type OverlayPreset = 'recommended' | 'minimal' | 'study' | 'custom';
export type PresetId = Exclude<OverlayPreset, 'custom'>;

export type OverlayLayout = 'compact_stack' | 'matchup_only' | 'all_stack' | 'tabs';

export type MemoScope = 'matchup' | 'self' | 'enemy';

export type Language = 'ja' | 'en';

export interface OverlaySettings {
  mode: OverlayMode;
  opacity: number;
  clickThroughLock: boolean;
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
  preset: OverlayPreset;
  overlayLayout: OverlayLayout;
  fontSize: number;
  cycleScopeShortcut: string;
  enableChampSelectDetection: boolean;
  tutorialCompleted?: boolean;
}

export interface AppData {
  version: number;
  notes: Record<string, MatchupNote>;
  selfNotes: Record<string, ChampionMemo>;
  enemyNotes: Record<string, ChampionMemo>;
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
  selfNote: ChampionMemo | null;
  hasSelfContent: boolean;
  enemyNote: ChampionMemo | null;
  hasEnemyContent: boolean;
  sheetReferences: SheetReferenceMatch[];
}

export interface LanePinJsonPack {
  format: 'lanepin-pack';
  version: 1 | 2;
  name: string;
  author: string;
  patch: string;
  exportedAt: string;
  notes: MatchupNote[];
  selfNotes?: ChampionMemo[];
  enemyNotes?: ChampionMemo[];
}

export interface FetchCsvResult {
  normalizedUrl: string;
  csvText: string;
}

export const APP_VERSION = '0.4.1';

export const RIOT_LEGAL_JIBBER_JABBER =
  "LanePin isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = {
  mode: 'pin',
  opacity: 0.96,
  clickThroughLock: false,
  locked: false,
  x: 1536,
  y: 140,
  width: 360,
  height: 280,
  peekShortcut: 'Ctrl+Shift+1',
  lockShortcut: 'Ctrl+Shift+2',
  peekDurationMs: 2500,
  onboardingDismissed: true,
  language: null,
  preset: 'recommended',
  overlayLayout: 'compact_stack',
  fontSize: 13,
  cycleScopeShortcut: 'Ctrl+Shift+3',
  enableChampSelectDetection: false,
  tutorialCompleted: false,
};

export const DEFAULT_APP_DATA: AppData = {
  version: 3,
  notes: {},
  selfNotes: {},
  enemyNotes: {},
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

export const DEFAULT_SHORTCUT_STATUS: ShortcutRegistrationStatus = {
  peek: { shortcut: DEFAULT_OVERLAY_SETTINGS.peekShortcut, registered: true, error: null },
  lock: { shortcut: DEFAULT_OVERLAY_SETTINGS.lockShortcut, registered: true, error: null },
  cycleScope: { shortcut: DEFAULT_OVERLAY_SETTINGS.cycleScopeShortcut, registered: true, error: null },
};
