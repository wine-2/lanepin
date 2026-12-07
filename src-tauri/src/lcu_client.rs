use crate::champion_ids::champion_name_from_id;
use crate::models::{deserialize_null_default, GameStatus, MatchState, PlayerInfo};
use serde::Deserialize;
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Strictly minimal read-only subset of `/lol-champ-select/v1/session`.
/// Riot policy compliance:
/// - No memory reading.
/// - No summoner name, Riot ID, PUUID, account ID, or teammate history fields are defined or read.
/// - Reads only local player champion/position and publicly visible enemy champion IDs.
#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LcuChampSelectSession {
    #[serde(deserialize_with = "deserialize_null_default")]
    pub local_player_cell_id: i64,
    #[serde(deserialize_with = "deserialize_null_default")]
    pub my_team: Vec<LcuTeamMember>,
    #[serde(deserialize_with = "deserialize_null_default")]
    pub their_team: Vec<LcuTeamMember>,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LcuTeamMember {
    #[serde(deserialize_with = "deserialize_null_default")]
    pub cell_id: i64,
    #[serde(deserialize_with = "deserialize_null_default")]
    pub champion_id: i64,
    #[serde(deserialize_with = "deserialize_null_default")]
    pub champion_pick_intent: i64,
    #[serde(deserialize_with = "deserialize_null_default")]
    pub assigned_position: String,
}

#[derive(Clone, PartialEq, Eq)]
pub struct LcuLockfile {
    pub process_name: String,
    pub pid: u32,
    pub port: u16,
    pub password: String,
    pub protocol: String,
}

impl fmt::Debug for LcuLockfile {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("LcuLockfile")
            .field("process_name", &self.process_name)
            .field("pid", &self.pid)
            .field("port", &self.port)
            .field("password", &"<redacted>")
            .field("protocol", &self.protocol)
            .finish()
    }
}

#[derive(Debug)]
pub enum LcuPollOutcome {
    /// Active champ select session with at least one identifiable champion.
    ChampSelect(MatchState),
    /// Lockfile missing, client closed, or not currently in champ select (404 / no picks yet).
    Inactive,
    /// Unexpected non-404 HTTP status or connection/parse error (silently ignored in app flow).
    Error(String),
}

/// Parses `<process>:<pid>:<port>:<password>:<protocol>` from League's `lockfile`.
pub fn parse_lockfile_content(raw: &str) -> Option<LcuLockfile> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parts: Vec<&str> = trimmed.split(':').collect();
    if parts.len() != 5 {
        return None;
    }
    let process_name = parts[0].trim();
    let pid: u32 = parts[1].trim().parse().ok()?;
    let port: u16 = parts[2].trim().parse().ok()?;
    let password = parts[3].trim();
    let protocol = parts[4].trim();

    if process_name.is_empty() || port == 0 || password.is_empty() {
        return None;
    }
    if !protocol.eq_ignore_ascii_case("https") && !protocol.eq_ignore_ascii_case("http") {
        return None;
    }

    Some(LcuLockfile {
        process_name: process_name.to_string(),
        pid,
        port,
        password: password.to_string(),
        protocol: protocol.to_ascii_lowercase(),
    })
}

/// Extracts `product_install_full_path` from Riot's `league_of_legends.live.product_settings.yaml`.
pub fn parse_product_install_path(yaml_content: &str) -> Option<PathBuf> {
    for line in yaml_content.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("product_install_full_path:") {
            let value = rest.trim().trim_matches('"').trim_matches('\'').trim();
            if !value.is_empty() {
                return Some(PathBuf::from(value));
            }
        }
    }
    None
}

fn candidate_lockfile_paths() -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(explicit) = std::env::var("LANEPIN_LCU_LOCKFILE") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            candidates.push(PathBuf::from(trimmed));
        }
    }

    // Check Riot Client product metadata for non-default custom install paths (non-invasive file read).
    let metadata_yaml = Path::new(
        r"C:\ProgramData\Riot Games\Metadata\league_of_legends.live\league_of_legends.live.product_settings.yaml",
    );
    if let Ok(content) = fs::read_to_string(metadata_yaml) {
        if let Some(install_dir) = parse_product_install_path(&content) {
            candidates.push(install_dir.join("lockfile"));
        }
    }

    let standard_paths = [
        r"C:\Riot Games\League of Legends\lockfile",
        r"D:\Riot Games\League of Legends\lockfile",
        r"E:\Riot Games\League of Legends\lockfile",
        r"F:\Riot Games\League of Legends\lockfile",
        r"C:\Program Files\Riot Games\League of Legends\lockfile",
        r"C:\Program Files (x86)\Riot Games\League of Legends\lockfile",
    ];
    for p in standard_paths {
        let path = PathBuf::from(p);
        if !candidates.contains(&path) {
            candidates.push(path);
        }
    }

    candidates
}

pub fn discover_lcu_lockfile() -> Option<LcuLockfile> {
    for path in candidate_lockfile_paths() {
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Some(parsed) = parse_lockfile_content(&raw) {
                return Some(parsed);
            }
        }
    }
    None
}

/// Builds a dedicated reqwest client ONLY for local `127.0.0.1` LCU HTTPS requests.
/// External HTTP(S) requests MUST NEVER use this client.
pub fn build_local_lcu_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .danger_accept_invalid_certs(true)
        .timeout(Duration::from_millis(1500))
        .build()
        .map_err(|e| format!("Failed to build local LCU HTTP client: {}", e))
}

fn normalize_lcu_position(pos: &str) -> String {
    match pos.trim().to_ascii_lowercase().as_str() {
        "top" => "TOP".to_string(),
        "jungle" | "jgl" => "JUNGLE".to_string(),
        "middle" | "mid" => "MIDDLE".to_string(),
        "bottom" | "bot" | "adc" => "BOTTOM".to_string(),
        "utility" | "support" | "sup" => "UTILITY".to_string(),
        _ => String::new(),
    }
}

/// Converts a minimal LCU champ-select session payload into LanePin's `MatchState`.
/// Returns `None` when neither local player champion nor any enemy champion is visible yet.
pub fn parse_champ_select_session(session: &LcuChampSelectSession) -> Option<MatchState> {
    let me = session
        .my_team
        .iter()
        .find(|m| m.cell_id == session.local_player_cell_id);

    let my_champion = me.and_then(|m| {
        let champ_id = if m.champion_id > 0 {
            m.champion_id
        } else if m.champion_pick_intent > 0 {
            m.champion_pick_intent
        } else {
            0
        };
        if champ_id > 0 {
            champion_name_from_id(champ_id).map(|s| s.to_string())
        } else {
            None
        }
    });

    let my_pos = me
        .map(|m| normalize_lcu_position(&m.assigned_position))
        .unwrap_or_default();

    let enemies: Vec<PlayerInfo> = session
        .their_team
        .iter()
        .filter(|m| m.champion_id > 0)
        .filter_map(|m| {
            let champ_name = champion_name_from_id(m.champion_id)?;
            Some(PlayerInfo {
                champion_name: champ_name.to_string(),
                position: normalize_lcu_position(&m.assigned_position),
                // Never populate summoner identity in champ select.
                summoner_name: String::new(),
                team: "ENEMY".to_string(),
                is_active_player: false,
            })
        })
        .collect();

    if my_champion.is_none() && enemies.is_empty() {
        return None;
    }

    let matched_enemy = if !my_pos.is_empty() {
        enemies
            .iter()
            .find(|e| e.position == my_pos)
            .or_else(|| enemies.first())
            .map(|e| e.champion_name.clone())
    } else {
        enemies.first().map(|e| e.champion_name.clone())
    };

    Some(MatchState {
        status: GameStatus::ChampSelect,
        is_demo: false,
        my_champion,
        my_position: if my_pos.is_empty() {
            None
        } else {
            Some(my_pos)
        },
        enemies,
        matched_enemy: matched_enemy.clone(),
        selected_enemy: matched_enemy,
        game_time: 0.0,
    })
}

/// Polls local LCU `GET https://127.0.0.1:<port>/lol-champ-select/v1/session` (read-only).
/// Always fails gracefully without throwing so unsupported LCU changes never disrupt the app.
pub async fn fetch_champ_select_state(client: &reqwest::Client) -> LcuPollOutcome {
    let Some(lockfile) = discover_lcu_lockfile() else {
        return LcuPollOutcome::Inactive;
    };

    // Hardcode 127.0.0.1 strictly so no external host can ever be contacted.
    let url = format!(
        "https://127.0.0.1:{}/lol-champ-select/v1/session",
        lockfile.port
    );

    let resp = match client
        .get(&url)
        .basic_auth("riot", Some(&lockfile.password))
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return LcuPollOutcome::Inactive,
    };

    let status = resp.status();
    if status.as_u16() == 404 {
        return LcuPollOutcome::Inactive;
    }
    if !status.is_success() {
        return LcuPollOutcome::Error(format!("http_{}", status.as_u16()));
    }

    match resp.json::<LcuChampSelectSession>().await {
        Ok(session) => match parse_champ_select_session(&session) {
            Some(state) => LcuPollOutcome::ChampSelect(state),
            None => LcuPollOutcome::Inactive,
        },
        Err(e) => LcuPollOutcome::Error(format!("parse_error: {}", e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_and_rejects_invalid_lockfiles() {
        let valid = parse_lockfile_content("LeagueClient:12345:54321:secret-pass_123:https\n")
            .expect("valid lockfile");
        assert_eq!(valid.process_name, "LeagueClient");
        assert_eq!(valid.pid, 12345);
        assert_eq!(valid.port, 54321);
        assert_eq!(valid.password, "secret-pass_123");
        assert_eq!(valid.protocol, "https");

        let debug_repr = format!("{:?}", valid);
        assert!(debug_repr.contains("<redacted>"));
        assert!(!debug_repr.contains("secret-pass_123"));

        assert!(parse_lockfile_content("").is_none());
        assert!(parse_lockfile_content("LeagueClient:123:0:pass:https").is_none());
        assert!(parse_lockfile_content("LeagueClient:123:54321::https").is_none());
        assert!(parse_lockfile_content("LeagueClient:123:54321:pass:ftp").is_none());
        assert!(parse_lockfile_content("malformed").is_none());
    }

    #[test]
    fn extracts_install_path_from_product_settings_yaml() {
        let yaml = r#"
product_install_full_path: "D:/Games/Riot Games/League of Legends"
product_install_root: "D:/Games/Riot Games"
"#;
        let path = parse_product_install_path(yaml).expect("install path");
        assert_eq!(path, PathBuf::from("D:/Games/Riot Games/League of Legends"));
    }

    #[test]
    fn parses_champ_select_session_with_role_match_and_ignores_identity_fields() {
        let json = r#"{
            "localPlayerCellId": 1,
            "myTeam": [
                {
                    "cellId": 1,
                    "championId": 0,
                    "championPickIntent": 58,
                    "assignedPosition": "top",
                    "summonerId": 99999,
                    "puuid": "should-never-be-read"
                },
                {
                    "cellId": 2,
                    "championId": 234,
                    "championPickIntent": 0,
                    "assignedPosition": "jungle"
                }
            ],
            "theirTeam": [
                {
                    "cellId": 5,
                    "championId": 64,
                    "assignedPosition": "jungle"
                },
                {
                    "cellId": 6,
                    "championId": 875,
                    "assignedPosition": "top"
                },
                {
                    "cellId": 7,
                    "championId": 0,
                    "assignedPosition": "middle"
                }
            ]
        }"#;

        let session: LcuChampSelectSession =
            serde_json::from_str(json).expect("deserialize champ select");
        let state = parse_champ_select_session(&session).expect("parsed champ select state");

        assert_eq!(state.status, GameStatus::ChampSelect);
        assert!(!state.is_demo);
        assert_eq!(state.my_champion.as_deref(), Some("Renekton"));
        assert_eq!(state.my_position.as_deref(), Some("TOP"));
        assert_eq!(state.enemies.len(), 2);
        assert_eq!(state.matched_enemy.as_deref(), Some("Sett"));
        assert_eq!(state.selected_enemy.as_deref(), Some("Sett"));
        // Verify zero summoner names stored
        assert!(state.enemies.iter().all(|e| e.summoner_name.is_empty()));
    }

    #[test]
    fn falls_back_to_first_visible_enemy_and_handles_null_fields() {
        let json = r#"{
            "localPlayerCellId": 0,
            "myTeam": [
                {
                    "cellId": 0,
                    "championId": 36,
                    "championPickIntent": null,
                    "assignedPosition": null
                }
            ],
            "theirTeam": [
                {
                    "cellId": 5,
                    "championId": 122,
                    "assignedPosition": ""
                },
                {
                    "cellId": 6,
                    "championId": 82,
                    "assignedPosition": null
                }
            ]
        }"#;

        let session: LcuChampSelectSession =
            serde_json::from_str(json).expect("deserialize with nulls");
        let state = parse_champ_select_session(&session).expect("parsed state");
        assert_eq!(state.my_champion.as_deref(), Some("Dr. Mundo"));
        assert_eq!(state.my_position, None);
        assert_eq!(state.matched_enemy.as_deref(), Some("Darius"));
        assert_eq!(state.selected_enemy.as_deref(), Some("Darius"));
        assert_eq!(state.enemies.len(), 2);
    }
}
