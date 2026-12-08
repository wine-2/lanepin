use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashMap;

/// Deserializes explicit JSON `null` values cleanly as `T::default()`
/// (standard `#[serde(default)]` only handles missing keys, not explicit `null`).
pub(crate) fn deserialize_null_default<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    T: Default + Deserialize<'de>,
    D: Deserializer<'de>,
{
    Ok(Option::<T>::deserialize(deserializer)?.unwrap_or_default())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum GameStatus {
    #[default]
    Idle,
    ChampSelect,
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
pub struct ShortcutSlotStatus {
    pub shortcut: String,
    pub registered: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ShortcutRegistrationStatus {
    pub peek: ShortcutSlotStatus,
    pub lock: ShortcutSlotStatus,
    pub cycle_scope: ShortcutSlotStatus,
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
    #[serde(default)]
    pub body: String,
    #[serde(rename = "lv1_3", alias = "lv13", default)]
    pub lv1_3: String,
    pub key_threat: String,
    pub win_con: String,
    pub quick_notes: Vec<QuickNoteEntry>,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ChampionMemo {
    pub champion: String,
    pub body: String,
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

pub const DEFAULT_PEEK_SHORTCUT: &str = "Ctrl+Shift+1";
pub const DEFAULT_LOCK_SHORTCUT: &str = "Ctrl+Shift+2";
pub const DEFAULT_CYCLE_SCOPE_SHORTCUT: &str = "Ctrl+Shift+3";

pub const LEGACY_DEFAULT_OVERLAY_X: i32 = 24;
pub const LEGACY_DEFAULT_OVERLAY_Y: i32 = 120;
pub const DEFAULT_OVERLAY_WIDTH: u32 = 360;
pub const DEFAULT_OVERLAY_HEIGHT: u32 = 280;
pub const FALLBACK_DEFAULT_OVERLAY_X: i32 = 1536;
pub const FALLBACK_DEFAULT_OVERLAY_Y: i32 = 140;
pub const OVERLAY_RIGHT_MARGIN: i32 = 24;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LogicalWorkArea {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// Computes the default overlay position along the right-middle edge of the primary monitor,
/// avoiding LoL Practice Tool (top-left), scoreboard/FPS (top-right), minimap (bottom-right),
/// chat (bottom-left), and the center combat area.
pub fn compute_default_overlay_position(
    work_area: Option<LogicalWorkArea>,
    overlay_width: u32,
    overlay_height: u32,
) -> (i32, i32) {
    let Some(area) = work_area else {
        return (FALLBACK_DEFAULT_OVERLAY_X, FALLBACK_DEFAULT_OVERLAY_Y);
    };
    if area.width == 0 || area.height == 0 {
        return (FALLBACK_DEFAULT_OVERLAY_X, FALLBACK_DEFAULT_OVERLAY_Y);
    }

    let ow = overlay_width as i32;
    let oh = overlay_height as i32;
    let aw = area.width as i32;
    let ah = area.height as i32;

    let min_x = area.x;
    let max_x = (area.x + aw - ow).max(min_x);
    let desired_x = area.x + aw - ow - OVERLAY_RIGHT_MARGIN;
    let x = desired_x.clamp(min_x, max_x);

    let min_y = area.y;
    let max_y = (area.y + ah - oh).max(min_y);
    let desired_y = area.y + FALLBACK_DEFAULT_OVERLAY_Y;
    let y = desired_y.clamp(min_y, max_y);

    (x, y)
}

fn default_preset() -> String {
    "recommended".to_string()
}

fn default_overlay_layout() -> String {
    "compact_stack".to_string()
}

fn default_font_size() -> u32 {
    13
}

fn default_peek_shortcut() -> String {
    DEFAULT_PEEK_SHORTCUT.to_string()
}

fn default_lock_shortcut() -> String {
    DEFAULT_LOCK_SHORTCUT.to_string()
}

fn default_cycle_scope_shortcut() -> String {
    DEFAULT_CYCLE_SCOPE_SHORTCUT.to_string()
}

fn default_enable_champ_select_detection() -> bool {
    false
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OverlaySettings {
    pub mode: OverlayMode,
    pub opacity: f64,
    pub click_through_lock: bool,
    pub locked: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    #[serde(default = "default_peek_shortcut")]
    pub peek_shortcut: String,
    #[serde(default = "default_lock_shortcut")]
    pub lock_shortcut: String,
    pub peek_duration_ms: u64,
    pub onboarding_dismissed: bool,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default = "default_preset")]
    pub preset: String,
    #[serde(default = "default_overlay_layout")]
    pub overlay_layout: String,
    #[serde(default = "default_font_size")]
    pub font_size: u32,
    #[serde(default = "default_cycle_scope_shortcut")]
    pub cycle_scope_shortcut: String,
    #[serde(default = "default_enable_champ_select_detection")]
    pub enable_champ_select_detection: bool,
    #[serde(default)]
    pub tutorial_completed: bool,
}

impl Default for OverlaySettings {
    fn default() -> Self {
        Self {
            mode: OverlayMode::Pin,
            opacity: 0.96,
            click_through_lock: false,
            locked: false,
            x: FALLBACK_DEFAULT_OVERLAY_X,
            y: FALLBACK_DEFAULT_OVERLAY_Y,
            width: DEFAULT_OVERLAY_WIDTH,
            height: DEFAULT_OVERLAY_HEIGHT,
            peek_shortcut: default_peek_shortcut(),
            lock_shortcut: default_lock_shortcut(),
            peek_duration_ms: 2500,
            onboarding_dismissed: true,
            language: None,
            preset: default_preset(),
            overlay_layout: default_overlay_layout(),
            font_size: default_font_size(),
            cycle_scope_shortcut: default_cycle_scope_shortcut(),
            enable_champ_select_detection: default_enable_champ_select_detection(),
            tutorial_completed: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppData {
    pub version: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub notes: HashMap<String, MatchupNote>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub self_notes: HashMap<String, ChampionMemo>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub enemy_notes: HashMap<String, ChampionMemo>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub sheets: Vec<ImportedSheet>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub settings: OverlaySettings,
}

impl Default for AppData {
    fn default() -> Self {
        Self {
            version: 3,
            notes: HashMap::new(),
            self_notes: HashMap::new(),
            enemy_notes: HashMap::new(),
            sheets: Vec::new(),
            settings: OverlaySettings::default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    fn json_keys(val: &serde_json::Value) -> BTreeSet<String> {
        val.as_object()
            .expect("expected JSON object")
            .keys()
            .cloned()
            .collect()
    }

    fn expected_keys(keys: &[&str]) -> BTreeSet<String> {
        keys.iter().map(|k| (*k).to_string()).collect()
    }

    #[test]
    fn matchup_note_serializes_lv1_3_key_and_not_lv13() {
        let note = MatchupNote {
            my_champion: "Renekton".into(),
            enemy_champion: "Sett".into(),
            body: "・Lv1〜3：我慢\n・勝ち筋：強化Wでシールド破壊".into(),
            lv1_3: "Concede Lv1 push, trade Lv3".into(),
            key_threat: "E into full-grit W".into(),
            win_con: "Empowered W breaks shield".into(),
            quick_notes: vec![QuickNoteEntry {
                text: "Save E2 for W".into(),
                created_at: "1700000000".into(),
            }],
            updated_at: "1700000001".into(),
        };

        let val = serde_json::to_value(&note).expect("serialize MatchupNote");
        let obj = val.as_object().expect("MatchupNote must serialize as object");

        assert_eq!(
            obj.get("lv1_3").and_then(|v| v.as_str()),
            Some("Concede Lv1 push, trade Lv3")
        );
        assert_eq!(
            obj.get("body").and_then(|v| v.as_str()),
            Some("・Lv1〜3：我慢\n・勝ち筋：強化Wでシールド破壊")
        );
        assert!(
            !obj.contains_key("lv13"),
            "MatchupNote must never serialize the broken camelCase key 'lv13'"
        );
        assert_eq!(
            json_keys(&val),
            expected_keys(&[
                "myChampion",
                "enemyChampion",
                "body",
                "lv1_3",
                "keyThreat",
                "winCon",
                "quickNotes",
                "updatedAt",
            ])
        );
    }

    #[test]
    fn matchup_note_deserializes_standard_lv1_3_and_legacy_lv13_keys() {
        let standard_json = r#"{
            "myChampion": "Aatrox",
            "enemyChampion": "Darius",
            "lv1_3": "Poke with Q1 from max range",
            "keyThreat": "Ghost E all-in",
            "winCon": "Short Q combos before Lv6",
            "quickNotes": [],
            "updatedAt": "1700000000"
        }"#;
        let standard: MatchupNote =
            serde_json::from_str(standard_json).expect("deserialize standard lv1_3");
        assert_eq!(standard.lv1_3, "Poke with Q1 from max range");

        let legacy_json = r#"{
            "myChampion": "Aatrox",
            "enemyChampion": "Darius",
            "lv13": "Legacy lv13 note content",
            "keyThreat": "Ghost E all-in",
            "winCon": "Short Q combos before Lv6",
            "quickNotes": [],
            "updatedAt": "1700000000"
        }"#;
        let legacy: MatchupNote =
            serde_json::from_str(legacy_json).expect("deserialize legacy lv13");
        assert_eq!(legacy.lv1_3, "Legacy lv13 note content");

        let reserialized = serde_json::to_value(&legacy).expect("reserialize legacy");
        assert_eq!(
            reserialized.get("lv1_3").and_then(|v| v.as_str()),
            Some("Legacy lv13 note content")
        );
        assert!(reserialized.get("lv13").is_none());

        let missing_json = r#"{
            "myChampion": "Aatrox",
            "enemyChampion": "Darius"
        }"#;
        let missing: MatchupNote =
            serde_json::from_str(missing_json).expect("deserialize missing lv1_3");
        assert_eq!(missing.lv1_3, "");
    }

    #[test]
    fn all_app_data_and_ipc_json_keys_match_typescript_types() {
        let mut notes = HashMap::new();
        notes.insert(
            "renekton::sett".to_string(),
            MatchupNote {
                my_champion: "Renekton".into(),
                enemy_champion: "Sett".into(),
                body: "Free-form matchup memo".into(),
                lv1_3: "Lv3 spike".into(),
                key_threat: "W true damage".into(),
                win_con: "Empowered W".into(),
                quick_notes: vec![QuickNoteEntry {
                    text: "Hold W".into(),
                    created_at: "1700000000".into(),
                }],
                updated_at: "1700000001".into(),
            },
        );

        let mut self_notes = HashMap::new();
        self_notes.insert(
            "renekton".to_string(),
            ChampionMemo {
                champion: "Renekton".into(),
                body: "Manage 50 fury before trading".into(),
                updated_at: "1700000002".into(),
            },
        );

        let mut enemy_notes = HashMap::new();
        enemy_notes.insert(
            "sett".to_string(),
            ChampionMemo {
                champion: "Sett".into(),
                body: "Respect Lv1 E cheese, dodge W center".into(),
                updated_at: "1700000003".into(),
            },
        );

        let mut extra = HashMap::new();
        extra.insert("runes".to_string(), "PTA".to_string());

        let app_data = AppData {
            version: 3,
            notes,
            self_notes,
            enemy_notes,
            sheets: vec![ImportedSheet {
                id: "sheet-1".into(),
                name: "Top Sheet".into(),
                author: "Author".into(),
                patch: "15.10".into(),
                source_url: "https://example.com/sheet.csv".into(),
                my_champion: Some("Renekton".into()),
                imported_at: "1700000000".into(),
                entries: vec![SheetEntry {
                    enemy_champion: "Sett".into(),
                    my_champion: Some("Renekton".into()),
                    difficulty: Some("Skill".into()),
                    notes: "Hold W".into(),
                    extra,
                }],
            }],
            settings: OverlaySettings::default(),
        };

        let val = serde_json::to_value(&app_data).expect("serialize AppData");
        assert_eq!(
            json_keys(&val),
            expected_keys(&[
                "version",
                "notes",
                "selfNotes",
                "enemyNotes",
                "sheets",
                "settings",
            ])
        );

        let note_val = &val["notes"]["renekton::sett"];
        assert_eq!(
            json_keys(note_val),
            expected_keys(&[
                "myChampion",
                "enemyChampion",
                "body",
                "lv1_3",
                "keyThreat",
                "winCon",
                "quickNotes",
                "updatedAt",
            ])
        );
        assert_eq!(
            json_keys(&note_val["quickNotes"][0]),
            expected_keys(&["text", "createdAt"])
        );

        assert_eq!(
            json_keys(&val["selfNotes"]["renekton"]),
            expected_keys(&["champion", "body", "updatedAt"])
        );
        assert_eq!(
            json_keys(&val["enemyNotes"]["sett"]),
            expected_keys(&["champion", "body", "updatedAt"])
        );

        let sheet_val = &val["sheets"][0];
        assert_eq!(
            json_keys(sheet_val),
            expected_keys(&[
                "id",
                "name",
                "author",
                "patch",
                "sourceUrl",
                "myChampion",
                "importedAt",
                "entries",
            ])
        );
        assert_eq!(
            json_keys(&sheet_val["entries"][0]),
            expected_keys(&["enemyChampion", "myChampion", "difficulty", "notes", "extra"])
        );

        assert_eq!(
            json_keys(&val["settings"]),
            expected_keys(&[
                "mode",
                "opacity",
                "clickThroughLock",
                "locked",
                "x",
                "y",
                "width",
                "height",
                "peekShortcut",
                "lockShortcut",
                "peekDurationMs",
                "onboardingDismissed",
                "language",
                "preset",
                "overlayLayout",
                "fontSize",
                "cycleScopeShortcut",
                "enableChampSelectDetection",
                "tutorialCompleted",
            ])
        );

        let match_state = MatchState {
            status: GameStatus::ChampSelect,
            is_demo: false,
            my_champion: Some("Renekton".into()),
            my_position: Some("TOP".into()),
            enemies: vec![PlayerInfo {
                champion_name: "Sett".into(),
                position: "TOP".into(),
                summoner_name: String::new(),
                team: "ENEMY".into(),
                is_active_player: false,
            }],
            matched_enemy: Some("Sett".into()),
            selected_enemy: Some("Sett".into()),
            game_time: 0.0,
        };
        let match_val = serde_json::to_value(&match_state).expect("serialize MatchState");
        assert_eq!(
            json_keys(&match_val),
            expected_keys(&[
                "status",
                "isDemo",
                "myChampion",
                "myPosition",
                "enemies",
                "matchedEnemy",
                "selectedEnemy",
                "gameTime",
            ])
        );
        assert_eq!(
            json_keys(&match_val["enemies"][0]),
            expected_keys(&[
                "championName",
                "position",
                "summonerName",
                "team",
                "isActivePlayer",
            ])
        );

        let shortcut_status = ShortcutRegistrationStatus {
            peek: ShortcutSlotStatus {
                shortcut: "Ctrl+Shift+1".into(),
                registered: true,
                error: None,
            },
            lock: ShortcutSlotStatus {
                shortcut: "Ctrl+Shift+2".into(),
                registered: true,
                error: None,
            },
            cycle_scope: ShortcutSlotStatus {
                shortcut: "Ctrl+Shift+3".into(),
                registered: false,
                error: Some("conflict".into()),
            },
        };
        let sc_val = serde_json::to_value(&shortcut_status).expect("serialize ShortcutRegistrationStatus");
        assert_eq!(json_keys(&sc_val), expected_keys(&["peek", "lock", "cycleScope"]));
        assert_eq!(
            json_keys(&sc_val["peek"]),
            expected_keys(&["shortcut", "registered", "error"])
        );

        let ended = MatchEndedPayload {
            my_champion: "Renekton".into(),
            enemy_champion: "Sett".into(),
            is_demo: false,
        };
        let ended_val = serde_json::to_value(&ended).expect("serialize MatchEndedPayload");
        assert_eq!(
            json_keys(&ended_val),
            expected_keys(&["myChampion", "enemyChampion", "isDemo"])
        );

        assert_eq!(serde_json::to_value(GameStatus::Idle).unwrap(), "idle");
        assert_eq!(
            serde_json::to_value(GameStatus::ChampSelect).unwrap(),
            "champ_select"
        );
        assert_eq!(serde_json::to_value(GameStatus::InGame).unwrap(), "in_game");
        assert_eq!(
            serde_json::to_value(GameStatus::PostGame).unwrap(),
            "post_game"
        );
        assert_eq!(serde_json::to_value(OverlayMode::Pin).unwrap(), "pin");
        assert_eq!(serde_json::to_value(OverlayMode::Peek).unwrap(), "peek");
    }

    #[test]
    fn v01_and_v02_app_data_deserialize_cleanly_with_v03_defaults() {
        let v01_json = r#"{
            "version": 1,
            "notes": {
                "renekton::sett": {
                    "myChampion": "Renekton",
                    "enemyChampion": "Sett",
                    "lv13": "Lv1は我慢、Lv3で強化W",
                    "keyThreat": "フルチャージW確定ダメージ",
                    "winCon": "強化Wでシールド破壊",
                    "quickNotes": [
                        { "text": "E2で中心を避ける", "createdAt": "1700000000" }
                    ],
                    "updatedAt": "1700000001"
                }
            },
            "sheets": [],
            "settings": {
                "mode": "pin",
                "opacity": 0.88,
                "locked": true,
                "x": 24,
                "y": 120,
                "width": 340,
                "height": 250,
                "peekShortcut": "Alt+M",
                "lockShortcut": "Alt+L",
                "peekDurationMs": 2500,
                "onboardingDismissed": true
            }
        }"#;

        let parsed: AppData =
            serde_json::from_str(v01_json).expect("v0.1 lanepin-data.json must deserialize cleanly");
        assert_eq!(parsed.version, 1);
        assert!(parsed.self_notes.is_empty());
        assert!(parsed.enemy_notes.is_empty());

        let note = parsed.notes.get("renekton::sett").expect("note exists");
        assert_eq!(note.body, "");
        assert_eq!(note.lv1_3, "Lv1は我慢、Lv3で強化W");
        assert_eq!(note.key_threat, "フルチャージW確定ダメージ");
        assert_eq!(note.win_con, "強化Wでシールド破壊");
        assert_eq!(note.quick_notes.len(), 1);

        assert_eq!(parsed.settings.preset, "recommended");
        assert_eq!(parsed.settings.overlay_layout, "compact_stack");
        assert_eq!(parsed.settings.font_size, 13);
        assert_eq!(parsed.settings.cycle_scope_shortcut, "Ctrl+Shift+3");
        assert!(!parsed.settings.enable_champ_select_detection);
        assert!(!parsed.settings.tutorial_completed);
        assert_eq!(parsed.settings.language, None);
    }

    #[test]
    fn computes_right_middle_default_overlay_position_across_resolutions() {
        // Fallback without monitor info assumes 1920x1080
        assert_eq!(
            compute_default_overlay_position(None, DEFAULT_OVERLAY_WIDTH, DEFAULT_OVERLAY_HEIGHT),
            (1536, 140)
        );

        // Standard 1920x1080 work area (with 40px taskbar)
        assert_eq!(
            compute_default_overlay_position(
                Some(LogicalWorkArea {
                    x: 0,
                    y: 0,
                    width: 1920,
                    height: 1040,
                }),
                360,
                280,
            ),
            (1536, 140)
        );

        // 2560x1440 QHD display
        assert_eq!(
            compute_default_overlay_position(
                Some(LogicalWorkArea {
                    x: 0,
                    y: 0,
                    width: 2560,
                    height: 1400,
                }),
                360,
                280,
            ),
            (2176, 140)
        );

        // Monitor with non-zero origin and tight height clamps cleanly inside work area
        assert_eq!(
            compute_default_overlay_position(
                Some(LogicalWorkArea {
                    x: 100,
                    y: 50,
                    width: 400,
                    height: 300,
                }),
                360,
                280,
            ),
            (116, 70)
        );
    }
}
