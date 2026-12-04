use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum GameStatus {
    #[default]
    Idle,
    InGame,
    PostGame,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerInfo {
    pub champion_name: String,
    pub position: String,
    pub summoner_name: String,
    pub team: String,
    pub is_active_player: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MatchState {
    pub status: GameStatus,
    pub is_demo: bool,
    pub my_champion: Option<String>,
    pub my_position: Option<String>,
    pub enemies: Vec<PlayerInfo>,
    pub matched_enemy: Option<String>,
    pub selected_enemy: Option<String>,
    pub game_time: f64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchEndedPayload {
    pub my_champion: String,
    pub enemy_champion: String,
    pub is_demo: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct QuickNoteEntry {
    pub text: String,
    pub created_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MatchupNote {
    pub my_champion: String,
    pub enemy_champion: String,
    pub lv1_3: String,
    pub key_threat: String,
    pub win_con: String,
    pub quick_notes: Vec<QuickNoteEntry>,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SheetEntry {
    pub enemy_champion: String,
    pub my_champion: Option<String>,
    pub difficulty: Option<String>,
    pub notes: String,
    pub extra: HashMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ImportedSheet {
    pub id: String,
    pub name: String,
    pub author: String,
    pub patch: String,
    pub source_url: String,
    pub my_champion: Option<String>,
    pub imported_at: String,
    pub entries: Vec<SheetEntry>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum OverlayMode {
    #[default]
    Pin,
    Peek,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OverlaySettings {
    pub mode: OverlayMode,
    pub opacity: f64,
    pub locked: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub peek_shortcut: String,
    pub lock_shortcut: String,
    pub peek_duration_ms: u64,
    pub onboarding_dismissed: bool,
    #[serde(default)]
    pub language: Option<String>,
}

impl Default for OverlaySettings {
    fn default() -> Self {
        Self {
            mode: OverlayMode::Pin,
            opacity: 0.88,
            locked: true,
            x: 24,
            y: 120,
            width: 340,
            height: 250,
            peek_shortcut: "Alt+M".to_string(),
            lock_shortcut: "Alt+L".to_string(),
            peek_duration_ms: 2500,
            onboarding_dismissed: false,
            language: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppData {
    pub version: u32,
    pub notes: HashMap<String, MatchupNote>,
    pub sheets: Vec<ImportedSheet>,
    pub settings: OverlaySettings,
}

impl Default for AppData {
    fn default() -> Self {
        Self {
            version: 1,
            notes: HashMap::new(),
            sheets: Vec::new(),
            settings: OverlaySettings::default(),
        }
    }
}
