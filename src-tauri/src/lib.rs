pub mod fetcher;
pub mod live_client;
pub mod logger;
pub mod models;
pub mod storage;

use crate::fetcher::fetch_remote_csv;
use crate::live_client::{build_local_live_client, fetch_live_game_data, LiveClientTracker};
use crate::models::{
    AppData, ChampionMemo, GameStatus, ImportedSheet, MatchEndedPayload, MatchState, MatchupNote,
    OverlayMode, OverlaySettings,
};
use crate::storage::LocalStore;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

struct RegisteredShortcuts {
    peek: Option<Shortcut>,
    lock: Option<Shortcut>,
    cycle_scope: Option<Shortcut>,
}

struct AppState {
    app_data_dir: PathBuf,
    store: Mutex<LocalStore>,
    tracker: Mutex<LiveClientTracker>,
    last_match_ended: Mutex<Option<MatchEndedPayload>>,
    shortcuts: Mutex<RegisteredShortcuts>,
    peek_generation: AtomicU64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchCsvResult {
    pub normalized_url: String,
    pub csv_text: String,
}

fn emit_data_updated(app: &AppHandle, data: &AppData) {
    let _ = app.emit("data-updated", data);
}

fn emit_match_state(app: &AppHandle, state: &MatchState) {
    let _ = app.emit("match-state-updated", state);
}

fn show_postgame_window(app: &AppHandle, payload: &MatchEndedPayload) {
    let state = app.state::<AppState>();
    if let Ok(mut guard) = state.last_match_ended.lock() {
        *guard = Some(payload.clone());
    }
    let _ = app.emit("match-ended", payload);
    if let Some(win) = app.get_webview_window("postgame") {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn apply_overlay_window_settings(app: &AppHandle, settings: &OverlaySettings) {
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_always_on_top(true);
        let _ = win.set_ignore_cursor_events(settings.locked);
        let _ = win.set_position(Position::Physical(PhysicalPosition::new(
            settings.x, settings.y,
        )));
        let _ = win.set_size(Size::Physical(PhysicalSize::new(
            settings.width,
            settings.height,
        )));
        if !settings.locked {
            let _ = win.show();
        }
    }
}

fn sync_overlay_visibility_for_match(app: &AppHandle, match_state: &MatchState) {
    let state = app.state::<AppState>();
    let settings = match state.store.lock() {
        Ok(guard) => guard.data().settings.clone(),
        Err(_) => return,
    };

    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_ignore_cursor_events(settings.locked);
        match match_state.status {
            GameStatus::InGame => {
                if settings.mode == OverlayMode::Pin || !settings.locked {
                    let _ = win.show();
                } else {
                    let _ = win.hide();
                }
            }
            GameStatus::Idle | GameStatus::PostGame => {
                if settings.locked {
                    let _ = win.hide();
                }
            }
        }
    }
}

fn register_configured_shortcuts(app: &AppHandle, settings: &OverlaySettings) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let mut parsed_peek: Option<Shortcut> = None;
    let mut parsed_lock: Option<Shortcut> = None;
    let mut parsed_cycle: Option<Shortcut> = None;

    if !settings.peek_shortcut.trim().is_empty() {
        let sc: Shortcut = settings
            .peek_shortcut
            .trim()
            .parse()
            .map_err(|e| format!("Invalid peek shortcut '{}': {:?}", settings.peek_shortcut, e))?;
        gs.register(sc)
            .map_err(|e| format!("Failed to register peek shortcut '{}': {}", settings.peek_shortcut, e))?;
        parsed_peek = Some(sc);
    }

    if !settings.lock_shortcut.trim().is_empty() {
        let sc: Shortcut = settings
            .lock_shortcut
            .trim()
            .parse()
            .map_err(|e| format!("Invalid lock shortcut '{}': {:?}", settings.lock_shortcut, e))?;
        // Only register if distinct from peek shortcut
        if parsed_peek.as_ref() != Some(&sc) {
            gs.register(sc).map_err(|e| {
                format!(
                    "Failed to register lock shortcut '{}': {}",
                    settings.lock_shortcut, e
                )
            })?;
            parsed_lock = Some(sc);
        }
    }

    if !settings.cycle_scope_shortcut.trim().is_empty() {
        let sc: Shortcut = settings
            .cycle_scope_shortcut
            .trim()
            .parse()
            .map_err(|e| {
                format!(
                    "Invalid cycle scope shortcut '{}': {:?}",
                    settings.cycle_scope_shortcut, e
                )
            })?;
        // Only register if distinct from peek and lock shortcuts
        if parsed_peek.as_ref() != Some(&sc) && parsed_lock.as_ref() != Some(&sc) {
            gs.register(sc).map_err(|e| {
                format!(
                    "Failed to register cycle scope shortcut '{}': {}",
                    settings.cycle_scope_shortcut, e
                )
            })?;
            parsed_cycle = Some(sc);
        }
    }

    let state = app.state::<AppState>();
    if let Ok(mut guard) = state.shortcuts.lock() {
        guard.peek = parsed_peek;
        guard.lock = parsed_lock;
        guard.cycle_scope = parsed_cycle;
    }

    Ok(())
}

fn handle_peek_action(app: &AppHandle) {
    let state = app.state::<AppState>();
    let settings = match state.store.lock() {
        Ok(guard) => guard.data().settings.clone(),
        Err(_) => return,
    };

    let Some(win) = app.get_webview_window("overlay") else {
        return;
    };

    let is_visible = win.is_visible().unwrap_or(false);
    if is_visible {
        state.peek_generation.fetch_add(1, Ordering::SeqCst);
        let _ = win.hide();
        return;
    }

    let _ = win.set_ignore_cursor_events(settings.locked);
    let _ = win.set_always_on_top(true);
    let _ = win.show();

    if settings.mode == OverlayMode::Peek && settings.peek_duration_ms > 0 && settings.locked {
        let gen = state.peek_generation.fetch_add(1, Ordering::SeqCst) + 1;
        let duration_ms = settings.peek_duration_ms;
        let app_handle = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(duration_ms)).await;
            let state = app_handle.state::<AppState>();
            if state.peek_generation.load(Ordering::SeqCst) != gen {
                return;
            }
            let should_hide = state
                .store
                .lock()
                .map(|g| g.data().settings.mode == OverlayMode::Peek && g.data().settings.locked)
                .unwrap_or(false);
            if should_hide {
                if let Some(overlay) = app_handle.get_webview_window("overlay") {
                    let _ = overlay.hide();
                }
            }
        });
    }
}

fn handle_toggle_lock_action(app: &AppHandle) {
    let state = app.state::<AppState>();
    let updated = {
        let Ok(mut store) = state.store.lock() else {
            return;
        };
        let mut settings = store.data().settings.clone();
        // Capture latest overlay window bounds before re-locking
        if !settings.locked {
            if let Some(win) = app.get_webview_window("overlay") {
                if let Ok(pos) = win.outer_position() {
                    settings.x = pos.x;
                    settings.y = pos.y;
                }
                if let Ok(size) = win.outer_size() {
                    settings.width = size.width;
                    settings.height = size.height;
                }
            }
        }
        settings.locked = !settings.locked;
        store.update_settings(settings)
    };

    if let Ok(data) = updated {
        if let Some(win) = app.get_webview_window("overlay") {
            let _ = win.set_ignore_cursor_events(data.settings.locked);
            if !data.settings.locked {
                let _ = win.set_always_on_top(true);
                let _ = win.show();
                let _ = win.set_focus();
            }
        }
        emit_data_updated(app, &data);
    }
}

fn handle_cycle_scope_action(app: &AppHandle) {
    let _ = app.emit("overlay-cycle-scope", ());
}

#[tauri::command]
fn get_app_data(state: tauri::State<'_, AppState>) -> Result<AppData, String> {
    let store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
    Ok(store.data().clone())
}

#[tauri::command]
fn save_matchup_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    note: MatchupNote,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.upsert_note(note)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn delete_matchup_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    my_champion: String,
    enemy_champion: String,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.delete_note(&my_champion, &enemy_champion)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn append_quick_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    my_champion: String,
    enemy_champion: String,
    text: String,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.append_quick_note(&my_champion, &enemy_champion, &text)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn save_self_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    memo: ChampionMemo,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.upsert_self_note(memo)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn delete_self_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    champion: String,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.delete_self_note(&champion)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn save_enemy_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    memo: ChampionMemo,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.upsert_enemy_note(memo)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn delete_enemy_note(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    champion: String,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.delete_enemy_note(&champion)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn save_imported_sheet(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    sheet: ImportedSheet,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.upsert_sheet(sheet)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn delete_imported_sheet(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    sheet_id: String,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.delete_sheet(&sheet_id)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn import_json_pack(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    notes: Vec<MatchupNote>,
    self_notes: Option<Vec<ChampionMemo>>,
    enemy_notes: Option<Vec<ChampionMemo>>,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.import_pack_merge(
            notes,
            self_notes.unwrap_or_default(),
            enemy_notes.unwrap_or_default(),
        )?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    settings: OverlaySettings,
) -> Result<AppData, String> {
    let prev_settings = {
        let store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.data().settings.clone()
    };

    let shortcuts_changed = prev_settings.peek_shortcut != settings.peek_shortcut
        || prev_settings.lock_shortcut != settings.lock_shortcut
        || prev_settings.cycle_scope_shortcut != settings.cycle_scope_shortcut;

    if shortcuts_changed {
        register_configured_shortcuts(&app, &settings)?;
    }

    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        store.update_settings(settings)?
    };

    apply_overlay_window_settings(&app, &data.settings);
    let match_state = state
        .tracker
        .lock()
        .map(|t| t.state())
        .unwrap_or_default();
    if prev_settings.mode != data.settings.mode {
        sync_overlay_visibility_for_match(&app, &match_state);
    }

    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn get_match_state(state: tauri::State<'_, AppState>) -> Result<MatchState, String> {
    let tracker = state
        .tracker
        .lock()
        .map_err(|_| "Tracker lock poisoned".to_string())?;
    Ok(tracker.state())
}

#[tauri::command]
fn get_last_match_ended(state: tauri::State<'_, AppState>) -> Result<Option<MatchEndedPayload>, String> {
    let guard = state
        .last_match_ended
        .lock()
        .map_err(|_| "Match ended lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
fn select_enemy(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    enemy_champion: String,
) -> Result<MatchState, String> {
    let updated = {
        let mut tracker = state
            .tracker
            .lock()
            .map_err(|_| "Tracker lock poisoned".to_string())?;
        tracker.select_enemy(&enemy_champion)?
    };
    emit_match_state(&app, &updated);
    Ok(updated)
}

#[tauri::command]
fn start_demo_match(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    my_champion: Option<String>,
    enemy_champion: Option<String>,
) -> Result<MatchState, String> {
    let updated = {
        let mut tracker = state
            .tracker
            .lock()
            .map_err(|_| "Tracker lock poisoned".to_string())?;
        tracker.start_demo(
            my_champion.as_deref().unwrap_or("Renekton"),
            enemy_champion.as_deref().unwrap_or("Sett"),
        )
    };
    emit_match_state(&app, &updated);
    sync_overlay_visibility_for_match(&app, &updated);
    Ok(updated)
}

#[tauri::command]
fn end_demo_match(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<Option<MatchEndedPayload>, String> {
    let result = {
        let mut tracker = state
            .tracker
            .lock()
            .map_err(|_| "Tracker lock poisoned".to_string())?;
        tracker.end_demo()
    };

    if let Some((match_state, payload)) = result {
        emit_match_state(&app, &match_state);
        sync_overlay_visibility_for_match(&app, &match_state);
        show_postgame_window(&app, &payload);
        Ok(Some(payload))
    } else {
        Ok(None)
    }
}

#[tauri::command]
fn set_overlay_locked(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    locked: bool,
) -> Result<AppData, String> {
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        let mut settings = store.data().settings.clone();
        if locked && !settings.locked {
            if let Some(win) = app.get_webview_window("overlay") {
                if let Ok(pos) = win.outer_position() {
                    settings.x = pos.x;
                    settings.y = pos.y;
                }
                if let Ok(size) = win.outer_size() {
                    settings.width = size.width;
                    settings.height = size.height;
                }
            }
        }
        settings.locked = locked;
        store.update_settings(settings)?
    };
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_ignore_cursor_events(locked);
        if !locked {
            let _ = win.set_always_on_top(true);
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
fn set_overlay_visible(app: AppHandle, visible: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("overlay") {
        if visible {
            let _ = win.set_always_on_top(true);
            win.show().map_err(|e| e.to_string())?;
        } else {
            win.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn trigger_overlay_peek(app: AppHandle) -> Result<(), String> {
    handle_peek_action(&app);
    Ok(())
}

#[tauri::command]
fn save_overlay_bounds(app: AppHandle, state: tauri::State<'_, AppState>) -> Result<AppData, String> {
    let Some(win) = app.get_webview_window("overlay") else {
        return Err("Overlay window not found".to_string());
    };
    let pos = win.outer_position().map_err(|e| e.to_string())?;
    let size = win.outer_size().map_err(|e| e.to_string())?;

    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        let mut settings = store.data().settings.clone();
        settings.x = pos.x;
        settings.y = pos.y;
        settings.width = size.width;
        settings.height = size.height;
        store.update_settings(settings)?
    };
    emit_data_updated(&app, &data);
    Ok(data)
}

#[tauri::command]
async fn fetch_csv_url(url: String) -> Result<FetchCsvResult, String> {
    let (normalized_url, csv_text) = fetch_remote_csv(&url).await?;
    Ok(FetchCsvResult {
        normalized_url,
        csv_text,
    })
}

#[tauri::command]
fn show_postgame_popup(
    app: AppHandle,
    my_champion: String,
    enemy_champion: String,
    is_demo: Option<bool>,
) -> Result<(), String> {
    let payload = MatchEndedPayload {
        my_champion,
        enemy_champion,
        is_demo: is_demo.unwrap_or(true),
    };
    show_postgame_window(&app, &payload);
    Ok(())
}

#[tauri::command]
fn hide_postgame_popup(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("postgame") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
fn log_client_error(state: tauri::State<'_, AppState>, message: String) -> Result<(), String> {
    logger::append_log_entry(&state.app_data_dir, "CLIENT_ERROR", &message)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let (is_peek, is_lock, is_cycle_scope) = {
                        let state = app.state::<AppState>();
                        let res = match state.shortcuts.lock() {
                            Ok(guard) => (
                                guard.peek.as_ref() == Some(shortcut),
                                guard.lock.as_ref() == Some(shortcut),
                                guard.cycle_scope.as_ref() == Some(shortcut),
                            ),
                            Err(_) => (false, false, false),
                        };
                        res
                    };
                    if is_peek {
                        handle_peek_action(app);
                    } else if is_lock {
                        handle_toggle_lock_action(app);
                    } else if is_cycle_scope {
                        handle_cycle_scope_action(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app_data_dir: {}", e))?;
            logger::install_panic_hook(app_data_dir.clone());
            let store = LocalStore::open(&app_data_dir)?;
            let initial_settings = store.data().settings.clone();

            app.manage(AppState {
                app_data_dir,
                store: Mutex::new(store),
                tracker: Mutex::new(LiveClientTracker::new(2)),
                last_match_ended: Mutex::new(None),
                shortcuts: Mutex::new(RegisteredShortcuts {
                    peek: None,
                    lock: None,
                    cycle_scope: None,
                }),
                peek_generation: AtomicU64::new(0),
            });

            apply_overlay_window_settings(app.handle(), &initial_settings);
            // Ignore shortcut registration failures on startup so another app owning Alt+M never blocks launch.
            let _ = register_configured_shortcuts(app.handle(), &initial_settings);

            // Spawn background Live Client Data API poller (127.0.0.1:2999 read-only, 2.5s interval).
            let poll_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let Ok(local_client) = build_local_live_client() else {
                    return;
                };
                let mut ticker = tokio::time::interval(Duration::from_millis(2500));
                loop {
                    ticker.tick().await;
                    let poll_res = fetch_live_game_data(&local_client).await;
                    let (changed, state_snapshot, ended_payload) = {
                        let app_state = poll_handle.state::<AppState>();
                        let Ok(mut tracker) = app_state.tracker.lock() else {
                            continue;
                        };
                        let (changed, ended) = tracker.apply_poll_result(poll_res);
                        (changed, tracker.state(), ended)
                    };

                    if changed {
                        emit_match_state(&poll_handle, &state_snapshot);
                        sync_overlay_visibility_for_match(&poll_handle, &state_snapshot);
                    }
                    if let Some(payload) = ended_payload {
                        show_postgame_window(&poll_handle, &payload);
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_data,
            save_matchup_note,
            delete_matchup_note,
            append_quick_note,
            save_self_note,
            delete_self_note,
            save_enemy_note,
            delete_enemy_note,
            save_imported_sheet,
            delete_imported_sheet,
            import_json_pack,
            update_settings,
            get_match_state,
            get_last_match_ended,
            select_enemy,
            start_demo_match,
            end_demo_match,
            set_overlay_locked,
            set_overlay_visible,
            trigger_overlay_peek,
            save_overlay_bounds,
            fetch_csv_url,
            show_postgame_popup,
            hide_postgame_popup,
            log_client_error,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LanePin application");
}

#[cfg(test)]
mod tests {
    use super::FetchCsvResult;

    #[test]
    fn fetch_csv_result_serializes_expected_camel_case_keys() {
        let res = FetchCsvResult {
            normalized_url: "https://example.com/sheet.csv".to_string(),
            csv_text: "a,b\n1,2".to_string(),
        };
        let val = serde_json::to_value(&res).expect("serialize FetchCsvResult");
        let obj = val.as_object().expect("JSON object");
        assert_eq!(obj.len(), 2);
        assert_eq!(
            obj.get("normalizedUrl").and_then(|v| v.as_str()),
            Some("https://example.com/sheet.csv")
        );
        assert_eq!(
            obj.get("csvText").and_then(|v| v.as_str()),
            Some("a,b\n1,2")
        );
    }
}
