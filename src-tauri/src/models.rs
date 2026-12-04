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
    #[serde(rename = "lv1_3", alias = "lv13", default)]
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
        assert!(
            !obj.contains_key("lv13"),
            "MatchupNote must never serialize the broken camelCase key 'lv13'"
        );
        assert_eq!(
            json_keys(&val),
            expected_keys(&[
                "myChampion",
                "enemyChampion",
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

        // Re-serializing legacy note upgrades the key to lv1_3
        let reserialized = serde_json::to_value(&legacy).expect("reserialize legacy");
        assert_eq!(
            reserialized.get("lv1_3").and_then(|v| v.as_str()),
            Some("Legacy lv13 note content")
        );
        assert!(reserialized.get("lv13").is_none());

        // Missing lv1_3 defaults cleanly to empty string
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

        let mut extra = HashMap::new();
        extra.insert("runes".to_string(), "PTA".to_string());

        let app_data = AppData {
            version: 1,
            notes,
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
            expected_keys(&["version", "notes", "sheets", "settings"])
        );

        let note_val = &val["notes"]["renekton::sett"];
        assert_eq!(
            json_keys(note_val),
            expected_keys(&[
                "myChampion",
                "enemyChampion",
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
            ])
        );

        let match_state = MatchState {
            status: GameStatus::InGame,
            is_demo: true,
            my_champion: Some("Renekton".into()),
            my_position: Some("TOP".into()),
            enemies: vec![PlayerInfo {
                champion_name: "Sett".into(),
                position: "TOP".into(),
                summoner_name: "EnemyTop".into(),
                team: "CHAOS".into(),
                is_active_player: false,
            }],
            matched_enemy: Some("Sett".into()),
            selected_enemy: Some("Sett".into()),
            game_time: 120.0,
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
        assert_eq!(serde_json::to_value(GameStatus::InGame).unwrap(), "in_game");
        assert_eq!(
            serde_json::to_value(GameStatus::PostGame).unwrap(),
            "post_game"
        );
        assert_eq!(serde_json::to_value(OverlayMode::Pin).unwrap(), "pin");
        assert_eq!(serde_json::to_value(OverlayMode::Peek).unwrap(), "peek");
    }
}
