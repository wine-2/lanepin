use crate::models::{GameStatus, MatchEndedPayload, MatchState, PlayerInfo};
use crate::storage::normalize_champion_name;
use serde::Deserialize;
use std::time::Duration;

/// Official Riot Live Client Data API endpoint (read-only, localhost only).
pub const LIVE_CLIENT_ALL_GAME_DATA_URL: &str =
    "https://127.0.0.1:2999/liveclientdata/allgamedata";

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AllGameDataResponse {
    pub active_player: ActivePlayerDto,
    pub all_players: Vec<PlayerDto>,
    pub game_data: GameDataDto,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ActivePlayerDto {
    pub summoner_name: String,
    pub riot_id: String,
    pub riot_id_game_name: String,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerDto {
    pub champion_name: String,
    pub position: String,
    pub summoner_name: String,
    pub riot_id: String,
    pub riot_id_game_name: String,
    pub team: String,
}

#[derive(Debug, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GameDataDto {
    pub game_time: f64,
}

/// Builds a dedicated reqwest client ONLY for localhost 127.0.0.1:2999 (Riot's local self-signed cert).
/// External HTTP(S) requests MUST NEVER use this client.
pub fn build_local_live_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .danger_accept_invalid_certs(true)
        .timeout(Duration::from_millis(1800))
        .build()
        .map_err(|e| format!("Failed to build Live Client Data HTTP client: {}", e))
}

pub async fn fetch_live_game_data(client: &reqwest::Client) -> Option<AllGameDataResponse> {
    let resp = client.get(LIVE_CLIENT_ALL_GAME_DATA_URL).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    resp.json::<AllGameDataResponse>().await.ok()
}

fn normalize_position(pos: &str) -> String {
    match pos.trim().to_uppercase().as_str() {
        "TOP" => "TOP".to_string(),
        "JUNGLE" | "JGL" => "JUNGLE".to_string(),
        "MIDDLE" | "MID" => "MIDDLE".to_string(),
        "BOTTOM" | "BOT" | "ADC" => "BOTTOM".to_string(),
        "UTILITY" | "SUPPORT" | "SUP" => "UTILITY".to_string(),
        "" | "NONE" => String::new(),
        other => other.to_string(),
    }
}

fn matches_active_player(active: &ActivePlayerDto, player: &PlayerDto) -> bool {
    if !active.riot_id.is_empty() && !player.riot_id.is_empty() {
        if active.riot_id.eq_ignore_ascii_case(&player.riot_id) {
            return true;
        }
    }
    if !active.summoner_name.is_empty() && !player.summoner_name.is_empty() {
        if active
            .summoner_name
            .eq_ignore_ascii_case(&player.summoner_name)
        {
            return true;
        }
    }
    if !active.riot_id_game_name.is_empty() && !player.riot_id_game_name.is_empty() {
        if active
            .riot_id_game_name
            .eq_ignore_ascii_case(&player.riot_id_game_name)
        {
            return true;
        }
    }
    false
}

/// Parses Riot's `allgamedata` payload into LanePin's MatchState.
pub fn parse_live_game_data(data: &AllGameDataResponse) -> Option<MatchState> {
    if data.all_players.is_empty() {
        return None;
    }

    let me = data
        .all_players
        .iter()
        .find(|p| matches_active_player(&data.active_player, p))?;

    let my_pos = normalize_position(&me.position);
    let enemies: Vec<PlayerInfo> = data
        .all_players
        .iter()
        .filter(|p| !p.team.eq_ignore_ascii_case(&me.team))
        .map(|p| PlayerInfo {
            champion_name: p.champion_name.clone(),
            position: normalize_position(&p.position),
            summoner_name: if !p.riot_id.is_empty() {
                p.riot_id.clone()
            } else {
                p.summoner_name.clone()
            },
            team: p.team.clone(),
            is_active_player: false,
        })
        .collect();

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
        status: GameStatus::InGame,
        is_demo: false,
        my_champion: Some(me.champion_name.clone()),
        my_position: if my_pos.is_empty() {
            None
        } else {
            Some(my_pos)
        },
        enemies,
        matched_enemy: matched_enemy.clone(),
        selected_enemy: matched_enemy,
        game_time: data.game_data.game_time,
    })
}

/// Pure state machine tracking live polls, lane-swap overrides, demo mode, and match-end detection.
pub struct LiveClientTracker {
    state: MatchState,
    manual_enemy_override: Option<String>,
    consecutive_misses: u32,
    miss_threshold: u32,
}

impl LiveClientTracker {
    pub fn new(miss_threshold: u32) -> Self {
        Self {
            state: MatchState::default(),
            manual_enemy_override: None,
            consecutive_misses: 0,
            miss_threshold: miss_threshold.max(1),
        }
    }

    pub fn state(&self) -> MatchState {
        self.state.clone()
    }

    /// Manually select any enemy champion (1-click lane swap support).
    pub fn select_enemy(&mut self, enemy_champion: &str) -> Result<MatchState, String> {
        let target_norm = normalize_champion_name(enemy_champion);
        if target_norm.is_empty() {
            return Err("Enemy champion cannot be empty".to_string());
        }
        let resolved = self
            .state
            .enemies
            .iter()
            .find(|e| normalize_champion_name(&e.champion_name) == target_norm)
            .map(|e| e.champion_name.clone())
            .unwrap_or_else(|| enemy_champion.trim().to_string());

        self.manual_enemy_override = Some(resolved.clone());
        self.state.selected_enemy = Some(resolved);
        Ok(self.state.clone())
    }

    /// Starts a realistic demo match so the user can test overlay & lane-swap without launching LoL.
    pub fn start_demo(&mut self, my_champion: &str, enemy_champion: &str) -> MatchState {
        let my_champ = if my_champion.trim().is_empty() {
            "Renekton".to_string()
        } else {
            my_champion.trim().to_string()
        };
        let main_enemy = if enemy_champion.trim().is_empty() {
            "Sett".to_string()
        } else {
            enemy_champion.trim().to_string()
        };

        let mut filler_enemies = vec![
            ("Lee Sin", "JUNGLE"),
            ("Orianna", "MIDDLE"),
            ("Jinx", "BOTTOM"),
            ("Thresh", "UTILITY"),
        ];
        // Avoid duplicating the chosen primary enemy in the filler list
        filler_enemies
            .retain(|(c, _)| normalize_champion_name(c) != normalize_champion_name(&main_enemy));

        let mut enemies = vec![PlayerInfo {
            champion_name: main_enemy.clone(),
            position: "TOP".to_string(),
            summoner_name: "DemoEnemyTop#JP1".to_string(),
            team: "CHAOS".to_string(),
            is_active_player: false,
        }];
        for (champ, pos) in filler_enemies {
            enemies.push(PlayerInfo {
                champion_name: champ.to_string(),
                position: pos.to_string(),
                summoner_name: format!("Demo{}#JP1", pos),
                team: "CHAOS".to_string(),
                is_active_player: false,
            });
        }

        self.manual_enemy_override = None;
        self.consecutive_misses = 0;
        self.state = MatchState {
            status: GameStatus::InGame,
            is_demo: true,
            my_champion: Some(my_champ),
            my_position: Some("TOP".to_string()),
            enemies,
            matched_enemy: Some(main_enemy.clone()),
            selected_enemy: Some(main_enemy),
            game_time: 185.0,
        };
        self.state.clone()
    }

    /// Ends the current demo match and returns the MatchEndedPayload for the 1-line post-game popup.
    pub fn end_demo(&mut self) -> Option<(MatchState, MatchEndedPayload)> {
        if !self.state.is_demo || self.state.status != GameStatus::InGame {
            return None;
        }
        let my_champ = self.state.my_champion.clone()?;
        let enemy_champ = self
            .state
            .selected_enemy
            .clone()
            .or_else(|| self.state.matched_enemy.clone())?;

        self.manual_enemy_override = None;
        self.consecutive_misses = 0;
        self.state.status = GameStatus::PostGame;
        self.state.is_demo = false;

        let payload = MatchEndedPayload {
            my_champion: my_champ,
            enemy_champion: enemy_champ,
            is_demo: true,
        };
        Some((self.state.clone(), payload))
    }

    /// Feeds one poll result from `127.0.0.1:2999`.
    /// Returns `(state_changed, optional_match_ended_payload)`.
    pub fn apply_poll_result(
        &mut self,
        poll: Option<AllGameDataResponse>,
    ) -> (bool, Option<MatchEndedPayload>) {
        // Do not overwrite an active demo match with idle live polls.
        if self.state.is_demo && poll.is_none() {
            return (false, None);
        }

        if let Some(raw) = poll {
            if let Some(mut parsed) = parse_live_game_data(&raw) {
                self.consecutive_misses = 0;

                // Preserve manual lane-swap override if still in the same match & enemy still exists.
                let same_my_champ = self.state.status == GameStatus::InGame
                    && !self.state.is_demo
                    && self.state.my_champion == parsed.my_champion;

                if same_my_champ {
                    if let Some(ref manual) = self.manual_enemy_override {
                        if parsed
                            .enemies
                            .iter()
                            .any(|e| normalize_champion_name(&e.champion_name) == normalize_champion_name(manual))
                        {
                            parsed.selected_enemy = Some(manual.clone());
                        } else {
                            self.manual_enemy_override = None;
                        }
                    }
                } else {
                    self.manual_enemy_override = None;
                }

                let changed = self.state.status != parsed.status
                    || self.state.is_demo != parsed.is_demo
                    || self.state.my_champion != parsed.my_champion
                    || self.state.my_position != parsed.my_position
                    || self.state.matched_enemy != parsed.matched_enemy
                    || self.state.selected_enemy != parsed.selected_enemy
                    || self.state.enemies != parsed.enemies;

                self.state = parsed;
                return (changed, None);
            }
        }

        // Poll missed (game not running or just ended)
        if self.state.status == GameStatus::InGame && !self.state.is_demo {
            self.consecutive_misses += 1;
            if self.consecutive_misses >= self.miss_threshold {
                let my_champ = self.state.my_champion.clone().unwrap_or_default();
                let enemy_champ = self
                    .state
                    .selected_enemy
                    .clone()
                    .or_else(|| self.state.matched_enemy.clone())
                    .unwrap_or_default();

                self.consecutive_misses = 0;
                self.manual_enemy_override = None;
                self.state.status = GameStatus::PostGame;

                let ended = if !my_champ.is_empty() && !enemy_champ.is_empty() {
                    Some(MatchEndedPayload {
                        my_champion: my_champ,
                        enemy_champion: enemy_champ,
                        is_demo: false,
                    })
                } else {
                    None
                };
                return (true, ended);
            }
        }

        (false, None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_live_json() -> &'static str {
        r#"{
          "activePlayer": {
            "summonerName": "TopMain#JP1",
            "riotId": "TopMain#JP1",
            "riotIdGameName": "TopMain"
          },
          "allPlayers": [
            { "championName": "Renekton", "position": "TOP", "summonerName": "TopMain#JP1", "riotId": "TopMain#JP1", "team": "ORDER" },
            { "championName": "Viego", "position": "JUNGLE", "summonerName": "Jg#JP1", "riotId": "Jg#JP1", "team": "ORDER" },
            { "championName": "Ahri", "position": "MIDDLE", "summonerName": "Mid#JP1", "riotId": "Mid#JP1", "team": "ORDER" },
            { "championName": "Kai'Sa", "position": "BOTTOM", "summonerName": "Bot#JP1", "riotId": "Bot#JP1", "team": "ORDER" },
            { "championName": "Nautilus", "position": "UTILITY", "summonerName": "Sup#JP1", "riotId": "Sup#JP1", "team": "ORDER" },
            { "championName": "Sett", "position": "TOP", "summonerName": "EnemyTop#JP1", "riotId": "EnemyTop#JP1", "team": "CHAOS" },
            { "championName": "Lee Sin", "position": "JUNGLE", "summonerName": "EnemyJg#JP1", "riotId": "EnemyJg#JP1", "team": "CHAOS" },
            { "championName": "Orianna", "position": "MIDDLE", "summonerName": "EnemyMid#JP1", "riotId": "EnemyMid#JP1", "team": "CHAOS" },
            { "championName": "Jinx", "position": "BOTTOM", "summonerName": "EnemyBot#JP1", "riotId": "EnemyBot#JP1", "team": "CHAOS" },
            { "championName": "Thresh", "position": "UTILITY", "summonerName": "EnemySup#JP1", "riotId": "EnemySup#JP1", "team": "CHAOS" }
          ],
          "gameData": {
            "gameTime": 245.5
          }
        }"#
    }

    #[test]
    fn deserializes_live_client_data_and_auto_matches_lane_opponent() {
        let dto: AllGameDataResponse =
            serde_json::from_str(sample_live_json()).expect("valid json");
        let state = parse_live_game_data(&dto).expect("parsed match state");
        assert_eq!(state.status, GameStatus::InGame);
        assert_eq!(state.my_champion.as_deref(), Some("Renekton"));
        assert_eq!(state.my_position.as_deref(), Some("TOP"));
        assert_eq!(state.enemies.len(), 5);
        assert_eq!(state.matched_enemy.as_deref(), Some("Sett"));
        assert_eq!(state.selected_enemy.as_deref(), Some("Sett"));
    }

    #[test]
    fn manual_lane_swap_persists_across_polls_and_triggers_postgame_with_selected_enemy() {
        let mut tracker = LiveClientTracker::new(2);
        let dto1: AllGameDataResponse =
            serde_json::from_str(sample_live_json()).expect("valid json");

        let (changed, ended) = tracker.apply_poll_result(Some(dto1));
        assert!(changed);
        assert!(ended.is_none());
        assert_eq!(tracker.state().selected_enemy.as_deref(), Some("Sett"));

        // User swaps to enemy mid (Orianna) due to lane swap
        let swapped = tracker.select_enemy("Orianna").expect("select enemy");
        assert_eq!(swapped.selected_enemy.as_deref(), Some("Orianna"));

        // Subsequent poll must keep Orianna selected
        let dto2: AllGameDataResponse =
            serde_json::from_str(sample_live_json()).expect("valid json");
        let (_changed, ended2) = tracker.apply_poll_result(Some(dto2));
        assert!(ended2.is_none());
        assert_eq!(tracker.state().selected_enemy.as_deref(), Some("Orianna"));

        // First miss: tolerate transient glitch
        let (changed_m1, ended_m1) = tracker.apply_poll_result(None);
        assert!(!changed_m1);
        assert!(ended_m1.is_none());

        // Second miss: match ended! Emits Renekton vs Orianna
        let (changed_m2, ended_m2) = tracker.apply_poll_result(None);
        assert!(changed_m2);
        let payload = ended_m2.expect("match ended payload");
        assert_eq!(payload.my_champion, "Renekton");
        assert_eq!(payload.enemy_champion, "Orianna");
        assert!(!payload.is_demo);
        assert_eq!(tracker.state().status, GameStatus::PostGame);

        // Further misses do not re-emit match-ended
        let (_c, ended_m3) = tracker.apply_poll_result(None);
        assert!(ended_m3.is_none());
    }

    #[test]
    fn demo_match_flow_works_without_lol() {
        let mut tracker = LiveClientTracker::new(2);
        let started = tracker.start_demo("Renekton", "Sett");
        assert_eq!(started.status, GameStatus::InGame);
        assert!(started.is_demo);
        assert_eq!(started.enemies.len(), 5);
        assert_eq!(started.selected_enemy.as_deref(), Some("Sett"));

        // Idle polls should not wipe out an active demo match
        let (changed, ended) = tracker.apply_poll_result(None);
        assert!(!changed);
        assert!(ended.is_none());
        assert_eq!(tracker.state().status, GameStatus::InGame);

        // Ending demo emits post-game payload
        let (after, payload) = tracker.end_demo().expect("demo ended");
        assert_eq!(after.status, GameStatus::PostGame);
        assert_eq!(payload.my_champion, "Renekton");
        assert_eq!(payload.enemy_champion, "Sett");
        assert!(payload.is_demo);
    }
}
