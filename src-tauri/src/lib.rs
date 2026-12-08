pub mod champion_ids;
pub mod fetcher;
pub mod lcu_client;
pub mod live_client;
pub mod logger;
pub mod models;
pub mod storage;

use crate::fetcher::fetch_remote_csv;
use crate::lcu_client::{build_local_lcu_client, fetch_champ_select_state, LcuPollOutcome};
use crate::live_client::{
    build_local_live_client, fetch_live_game_data, LiveClientTracker, LivePollOutcome,
};
use crate::models::{
    compute_default_overlay_position, AppData, ChampionMemo, GameStatus, ImportedSheet,
    LogicalWorkArea, MatchEndedPayload, MatchState, MatchupNote, OverlayMode, OverlaySettings,
    ShortcutRegistrationStatus, ShortcutSlotStatus, DEFAULT_OVERLAY_HEIGHT, DEFAULT_OVERLAY_WIDTH,
};
use crate::storage::LocalStore;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Position, Size, WebviewWindow,
    WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

struct RegisteredShortcuts {
    peek: Option<Shortcut>,
    lock: Option<Shortcut>,
    cycle_scope: Option<Shortcut>,
}

const RELEASES_LATEST_URL: &str = "https://github.com/wine-2/lanepin/releases/latest";

struct AppState {
    app_data_dir: PathBuf,
    is_packaged_msix: bool,
    store: Mutex<LocalStore>,
    tracker: Mutex<LiveClientTracker>,
    last_match_ended: Mutex<Option<MatchEndedPayload>>,
    shortcuts: Mutex<RegisteredShortcuts>,
    shortcut_status: Mutex<ShortcutRegistrationStatus>,
    shortcut_capture: AtomicBool,
    peek_generation: AtomicU64,
    overlay_bounds_generation: AtomicU64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchCsvResult {
    pub normalized_url: String,
    pub csv_text: String,
}

fn log_event(app: &AppHandle, source: &str, message: &str) {
    let state = app.state::<AppState>();
    let _ = logger::append_log_entry(&state.app_data_dir, source, message);
}

fn emit_data_updated(app: &AppHandle, data: &AppData) {
    if let Err(e) = app.emit("data-updated", data) {
        log_event(app, "WINDOW", &format!("emit data-updated failed: {}", e));
    }
}

fn emit_match_state(app: &AppHandle, state: &MatchState) {
    if let Err(e) = app.emit("match-state-updated", state) {
        log_event(
            app,
            "WINDOW",
            &format!("emit match-state-updated failed: {}", e),
        );
    }
}

fn emit_shortcut_status(app: &AppHandle, status: &ShortcutRegistrationStatus) {
    if let Err(e) = app.emit("shortcut-status-updated", status) {
        log_event(
            app,
            "SHORTCUT",
            &format!("emit shortcut-status-updated failed: {}", e),
        );
    }
}

fn capture_overlay_logical_bounds(win: &WebviewWindow, settings: &mut OverlaySettings) {
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    if let Ok(pos) = win.outer_position() {
        let logical: LogicalPosition<f64> = pos.to_logical(scale);
        settings.x = logical.x.round() as i32;
        settings.y = logical.y.round() as i32;
    }
    if let Ok(size) = win.outer_size() {
        let logical: LogicalSize<f64> = size.to_logical(scale);
        settings.width = (logical.width.round() as u32).clamp(220, 900);
        settings.height = (logical.height.round() as u32).clamp(120, 700);
    }
}

fn show_postgame_window(app: &AppHandle, payload: &MatchEndedPayload) {
    let state = app.state::<AppState>();
    if let Ok(mut guard) = state.last_match_ended.lock() {
        *guard = Some(payload.clone());
    }
    if let Some(win) = app.get_webview_window("postgame") {
        let _ = win.set_always_on_top(true);
        if let Err(e) = win.show() {
            log_event(app, "WINDOW", &format!("postgame show failed: {}", e));
        }
        let _ = win.set_focus();
    }
    let _ = app.emit("match-ended", payload);
}

fn apply_overlay_window_settings(app: &AppHandle, settings: &OverlaySettings) {
    if let Some(win) = app.get_webview_window("overlay") {
        if let Err(e) = win.set_always_on_top(true) {
            log_event(app, "WINDOW", &format!("overlay set_always_on_top failed: {}", e));
        }
        if let Err(e) = win.set_ignore_cursor_events(settings.locked) {
            log_event(
                app,
                "WINDOW",
                &format!("overlay set_ignore_cursor_events failed: {}", e),
            );
        }
        if let Err(e) = win.set_position(Position::Logical(LogicalPosition::new(
            settings.x as f64,
            settings.y as f64,
        ))) {
            log_event(app, "WINDOW", &format!("overlay set_position failed: {}", e));
        }
        if let Err(e) = win.set_size(Size::Logical(LogicalSize::new(
            settings.width as f64,
            settings.height as f64,
        ))) {
            log_event(app, "WINDOW", &format!("overlay set_size failed: {}", e));
        }
    }
}

fn overlay_temporarily_unlocked(settings: &OverlaySettings) -> bool {
    settings.click_through_lock && !settings.locked
}

fn sync_overlay_visibility_for_match(app: &AppHandle, match_state: &MatchState) {
    let state = app.state::<AppState>();
    let settings = match state.store.lock() {
        Ok(guard) => guard.data().settings.clone(),
        Err(_) => return,
    };

    if let Some(win) = app.get_webview_window("overlay") {
        match match_state.status {
            GameStatus::InGame | GameStatus::ChampSelect => {
                if settings.mode == OverlayMode::Pin || overlay_temporarily_unlocked(&settings) {
                    if let Err(e) = win.set_always_on_top(true) {
                        log_event(app, "WINDOW", &format!("sync set_always_on_top failed: {}", e));
                    }
                    if let Err(e) = win.show() {
                        log_event(app, "WINDOW", &format!("sync show failed: {}", e));
                    }
                } else if let Err(e) = win.hide() {
                    log_event(app, "WINDOW", &format!("sync hide failed: {}", e));
                }
            }
            GameStatus::Idle | GameStatus::PostGame => {
                if !overlay_temporarily_unlocked(&settings) {
                    if let Err(e) = win.hide() {
                        log_event(app, "WINDOW", &format!("sync idle hide failed: {}", e));
                    }
                }
            }
        }
    }
}

/// Counteracts borderless game Z-order changes without reopening a hidden overlay.
fn reassert_overlay_topmost(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("overlay") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.set_always_on_top(true);
        }
    }
}

fn try_register_one(
    app: &AppHandle,
    label: &str,
    raw: &str,
    already: &[Option<&Shortcut>],
) -> (Option<Shortcut>, ShortcutSlotStatus) {
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        return (
            None,
            ShortcutSlotStatus {
                shortcut: String::new(),
                registered: false,
                error: None,
            },
        );
    }

    let sc: Shortcut = match trimmed.parse() {
        Ok(parsed) => parsed,
        Err(e) => {
            let err_msg = format!("Invalid {} shortcut '{}': {:?}", label, trimmed, e);
            return (
                None,
                ShortcutSlotStatus {
                    shortcut: trimmed,
                    registered: false,
                    error: Some(err_msg),
                },
            );
        }
    };

    if already.iter().flatten().any(|existing| *existing == &sc) {
        let err_msg = format!("Duplicate shortcut '{}'", trimmed);
        return (
            None,
            ShortcutSlotStatus {
                shortcut: trimmed,
                registered: false,
                error: Some(err_msg),
            },
        );
    }

    match app.global_shortcut().register(sc) {
        Ok(()) => (
            Some(sc),
            ShortcutSlotStatus {
                shortcut: trimmed,
                registered: true,
                error: None,
            },
        ),
        Err(e) => (
            None,
            ShortcutSlotStatus {
                shortcut: trimmed,
                registered: false,
                error: Some(e.to_string()),
            },
        ),
    }
}

/// Registers each of the 3 global shortcuts completely independently so a single conflict
/// (e.g. another app owning one key) never blocks the remaining shortcuts.
fn register_configured_shortcuts(
    app: &AppHandle,
    settings: &OverlaySettings,
) -> ShortcutRegistrationStatus {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let (parsed_peek, peek_status) = try_register_one(app, "peek", &settings.peek_shortcut, &[]);
    let (parsed_lock, lock_status) = try_register_one(
        app,
        "lock",
        &settings.lock_shortcut,
        &[parsed_peek.as_ref()],
    );
    let (parsed_cycle, cycle_status) = try_register_one(
        app,
        "cycleScope",
        &settings.cycle_scope_shortcut,
        &[parsed_peek.as_ref(), parsed_lock.as_ref()],
    );

    let reg_status = ShortcutRegistrationStatus {
        peek: peek_status,
        lock: lock_status,
        cycle_scope: cycle_status,
    };

    let state = app.state::<AppState>();
    if let Ok(mut guard) = state.shortcuts.lock() {
        guard.peek = parsed_peek;
        guard.lock = parsed_lock;
        guard.cycle_scope = parsed_cycle;
    }
    if let Ok(mut guard) = state.shortcut_status.lock() {
        *guard = reg_status.clone();
    }

    log_event(
        app,
        "SHORTCUT",
        &format!(
            "registered peek='{}'({}) lock='{}'({}) cycle='{}'({}) errors=[{:?}, {:?}, {:?}]",
            reg_status.peek.shortcut,
            reg_status.peek.registered,
            reg_status.lock.shortcut,
            reg_status.lock.registered,
            reg_status.cycle_scope.shortcut,
            reg_status.cycle_scope.registered,
            reg_status.peek.error,
            reg_status.lock.error,
            reg_status.cycle_scope.error
        ),
    );

    emit_shortcut_status(app, &reg_status);
    reg_status
}

fn is_retryable_shortcut_failure(raw: &str, slot: &ShortcutSlotStatus) -> bool {
    if raw.trim().is_empty() || slot.registered {
        return false;
    }
    match slot.error.as_deref() {
        Some(err) => {
            !err.starts_with("Duplicate shortcut") && !err.starts_with("Invalid ")
        }
        None => false,
    }
}

fn has_retryable_shortcut_failure(
    settings: &OverlaySettings,
    status: &ShortcutRegistrationStatus,
) -> bool {
    is_retryable_shortcut_failure(&settings.peek_shortcut, &status.peek)
        || is_retryable_shortcut_failure(&settings.lock_shortcut, &status.lock)
        || is_retryable_shortcut_failure(&settings.cycle_scope_shortcut, &status.cycle_scope)
}

/// Retries only OS-conflicted (e.g. "HotKey already registered") shortcut slots without
/// disturbing shortcuts that are already registered. Used right after startup to recover
/// silently when a previous LanePin instance is still releasing its hotkeys during upgrade.
fn retry_unregistered_shortcuts(app: &AppHandle) -> ShortcutRegistrationStatus {
    let state = app.state::<AppState>();
    let settings = match state.store.lock() {
        Ok(guard) => guard.data().settings.clone(),
        Err(_) => return ShortcutRegistrationStatus::default(),
    };
    let mut reg_status = match state.shortcut_status.lock() {
        Ok(guard) => guard.clone(),
        Err(_) => return ShortcutRegistrationStatus::default(),
    };
    let (mut peek_sc, mut lock_sc, mut cycle_sc) = match state.shortcuts.lock() {
        Ok(guard) => (guard.peek.clone(), guard.lock.clone(), guard.cycle_scope.clone()),
        Err(_) => (None, None, None),
    };

    let mut changed = false;

    if is_retryable_shortcut_failure(&settings.peek_shortcut, &reg_status.peek) {
        let (parsed, status) = try_register_one(
            app,
            "peek",
            &settings.peek_shortcut,
            &[lock_sc.as_ref(), cycle_sc.as_ref()],
        );
        if status.registered {
            peek_sc = parsed;
            reg_status.peek = status;
            changed = true;
        }
    }

    if is_retryable_shortcut_failure(&settings.lock_shortcut, &reg_status.lock) {
        let (parsed, status) = try_register_one(
            app,
            "lock",
            &settings.lock_shortcut,
            &[peek_sc.as_ref(), cycle_sc.as_ref()],
        );
        if status.registered {
            lock_sc = parsed;
            reg_status.lock = status;
            changed = true;
        }
    }

    if is_retryable_shortcut_failure(&settings.cycle_scope_shortcut, &reg_status.cycle_scope) {
        let (parsed, status) = try_register_one(
            app,
            "cycleScope",
            &settings.cycle_scope_shortcut,
            &[peek_sc.as_ref(), lock_sc.as_ref()],
        );
        if status.registered {
            cycle_sc = parsed;
            reg_status.cycle_scope = status;
            changed = true;
        }
    }

    if changed {
        if let Ok(mut guard) = state.shortcuts.lock() {
            guard.peek = peek_sc;
            guard.lock = lock_sc;
            guard.cycle_scope = cycle_sc;
        }
        if let Ok(mut guard) = state.shortcut_status.lock() {
            *guard = reg_status.clone();
        }
        log_event(
            app,
            "SHORTCUT",
            &format!(
                "retry recovered peek='{}'({}) lock='{}'({}) cycle='{}'({})",
                reg_status.peek.shortcut,
                reg_status.peek.registered,
                reg_status.lock.shortcut,
                reg_status.lock.registered,
                reg_status.cycle_scope.shortcut,
                reg_status.cycle_scope.registered,
            ),
        );
        emit_shortcut_status(app, &reg_status);
    }

    reg_status
}

fn has_unregistered_configured_shortcut(
    settings: &OverlaySettings,
    status: &ShortcutRegistrationStatus,
) -> bool {
    (!settings.peek_shortcut.trim().is_empty() && !status.peek.registered)
        || (!settings.lock_shortcut.trim().is_empty() && !status.lock.registered)
        || (!settings.cycle_scope_shortcut.trim().is_empty() && !status.cycle_scope.registered)
}

fn should_register_shortcuts(
    capturing: bool,
    previous: &OverlaySettings,
    settings: &OverlaySettings,
    status: &ShortcutRegistrationStatus,
) -> bool {
    !capturing
        && (previous.peek_shortcut != settings.peek_shortcut
            || previous.lock_shortcut != settings.lock_shortcut
            || previous.cycle_scope_shortcut != settings.cycle_scope_shortcut
            || has_unregistered_configured_shortcut(settings, status))
}

#[tauri::command]
fn set_shortcut_capture(app: AppHandle, active: bool) -> Result<(), String> {
    let state = app.state::<AppState>();
    if state.shortcut_capture.load(Ordering::SeqCst) == active {
        return Ok(());
    }
    if active {
        let result = app.global_shortcut().unregister_all();
        // The plugin clears its registration map even if the OS call fails.
        // Mark capture active so cleanup also repairs a partial failure.
        state.shortcut_capture.store(true, Ordering::SeqCst);
        result.map_err(|e| e.to_string())
    } else {
        let settings = state
            .store
            .lock()
            .map_err(|_| "Store lock poisoned".to_string())?
            .data()
            .settings
            .clone();
        register_configured_shortcuts(&app, &settings);
        state.shortcut_capture.store(false, Ordering::SeqCst);
        Ok(())
    }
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
        match win.hide() {
            Ok(()) => log_event(app, "SHORTCUT", "peek triggered -> hidden"),
            Err(e) => log_event(app, "SHORTCUT", &format!("peek hide failed: {e}")),
        }
        return;
    }

    let _ = win.set_ignore_cursor_events(settings.locked);
    let _ = win.set_always_on_top(true);
    if let Err(e) = win.show() {
        log_event(app, "SHORTCUT", &format!("peek show failed: {e}"));
        return;
    }
    log_event(app, "SHORTCUT", "peek triggered -> visible");

    if settings.mode == OverlayMode::Peek
        && settings.peek_duration_ms > 0
        && !overlay_temporarily_unlocked(&settings)
    {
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
                .map(|g| {
                    let settings = &g.data().settings;
                    settings.mode == OverlayMode::Peek && !overlay_temporarily_unlocked(settings)
                })
                .unwrap_or(false);
            if should_hide {
                if let Some(overlay) = app_handle.get_webview_window("overlay") {
                    let _ = overlay.hide();
                }
            }
        });
    }
}

fn apply_overlay_lock_state_on_main_thread(
    app: &AppHandle,
    locked: bool,
    match_state: MatchState,
) {
    let handle = app.clone();
    if let Err(e) = app.run_on_main_thread(move || {
        if let Some(win) = handle.get_webview_window("overlay") {
            if let Err(err) = win.set_ignore_cursor_events(locked) {
                log_event(
                    &handle,
                    "WINDOW",
                    &format!("lock_toggle set_ignore_cursor_events({}) failed: {}", locked, err),
                );
            }
            if !locked {
                let _ = win.set_always_on_top(true);
                let _ = win.unminimize();
                if let Err(err) = win.show() {
                    log_event(&handle, "WINDOW", &format!("unlock show failed: {}", err));
                }
                if let Err(err) = win.set_focus() {
                    log_event(&handle, "WINDOW", &format!("unlock set_focus failed: {}", err));
                }
            } else if handle
                .state::<AppState>()
                .store
                .lock()
                .map(|store| store.data().settings.mode == OverlayMode::Peek)
                .unwrap_or(false)
            {
                sync_overlay_visibility_for_match(&handle, &match_state);
            }
        }
    }) {
        log_event(
            app,
            "WINDOW",
            &format!("run_on_main_thread for lock toggle failed: {}", e),
        );
    }
}

fn handle_toggle_lock_action(app: &AppHandle) {
    let state = app.state::<AppState>();
    let updated = {
        let Ok(mut store) = state.store.lock() else {
            return;
        };
        let mut settings = store.data().settings.clone();
        if !settings.click_through_lock {
            return;
        }
        settings.locked = !settings.locked;
        store.update_settings(settings)
    };

    match updated {
        Ok(data) => {
            log_event(
                app,
                "SHORTCUT",
                &format!("lock hotkey triggered -> locked={}", data.settings.locked),
            );
            let match_state = state
                .tracker
                .lock()
                .map(|t| t.state())
                .unwrap_or_default();
            apply_overlay_lock_state_on_main_thread(app, data.settings.locked, match_state);
            emit_data_updated(app, &data);
        }
        Err(e) => {
            log_event(
                app,
                "SHORTCUT",
                &format!("lock toggle failed to persist settings: {}", e),
            );
        }
    }
}

fn handle_cycle_scope_action(app: &AppHandle) {
    match app.emit("overlay-cycle-scope", ()) {
        Ok(()) => log_event(app, "SHORTCUT", "cycle scope triggered"),
        Err(e) => log_event(app, "SHORTCUT", &format!("cycle scope emit failed: {e}")),
    }
}

#[tauri::command]
fn get_app_data(state: tauri::State<'_, AppState>) -> Result<AppData, String> {
    let store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
    Ok(store.data().clone())
}

#[tauri::command]
fn get_shortcut_status(
    state: tauri::State<'_, AppState>,
) -> Result<ShortcutRegistrationStatus, String> {
    let guard = state
        .shortcut_status
        .lock()
        .map_err(|_| "Shortcut status lock poisoned".to_string())?;
    Ok(guard.clone())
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
    mut settings: OverlaySettings,
    resize_overlay: Option<bool>,
) -> Result<AppData, String> {
    let current_sc_status = state
        .shortcut_status
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();

    let (prev_settings, data) = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        let prev = store.data().settings.clone();
        settings.locked = if prev.click_through_lock == settings.click_through_lock {
            prev.locked
        } else {
            settings.click_through_lock
        };
        settings.x = prev.x;
        settings.y = prev.y;
        if !resize_overlay.unwrap_or(false) {
            settings.width = prev.width;
            settings.height = prev.height;
        }
        let data = store.update_settings(settings)?;
        (prev, data)
    };

    if should_register_shortcuts(
        state.shortcut_capture.load(Ordering::SeqCst),
        &prev_settings,
        &data.settings,
        &current_sc_status,
    ) {
        register_configured_shortcuts(&app, &data.settings);
    }

    if let Some(win) = app.get_webview_window("overlay") {
        if prev_settings.locked != data.settings.locked {
            if let Err(err) = win.set_ignore_cursor_events(data.settings.locked) {
                log_event(&app, "WINDOW", &format!("update click-through failed: {err}"));
            }
        }
        if resize_overlay.unwrap_or(false) {
            if let Err(err) = win.set_size(LogicalSize::new(data.settings.width, data.settings.height)) {
                log_event(&app, "WINDOW", &format!("apply preset size failed: {err}"));
            }
        }
    }
    let match_state = state
        .tracker
        .lock()
        .map(|t| t.state())
        .unwrap_or_default();
    if prev_settings.mode != data.settings.mode
        || prev_settings.enable_champ_select_detection != data.settings.enable_champ_select_detection
    {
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
fn get_last_match_ended(
    state: tauri::State<'_, AppState>,
) -> Result<Option<MatchEndedPayload>, String> {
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
    // Show/sync overlay BEFORE emitting match state so WebView2 is visible on update.
    sync_overlay_visibility_for_match(&app, &updated);
    emit_match_state(&app, &updated);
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
        sync_overlay_visibility_for_match(&app, &match_state);
        emit_match_state(&app, &match_state);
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
        if !settings.click_through_lock {
            return Ok(store.data().clone());
        }
        settings.locked = locked;
        store.update_settings(settings)?
    };
    let match_state = state
        .tracker
        .lock()
        .map(|t| t.state())
        .unwrap_or_default();
    apply_overlay_lock_state_on_main_thread(&app, locked, match_state);
    emit_data_updated(&app, &data);
    Ok(data)
}

fn primary_monitor_work_area(app: &AppHandle) -> Option<LogicalWorkArea> {
    let monitor = app
        .get_webview_window("overlay")
        .and_then(|win| win.primary_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor().max(0.5);
    let work = monitor.work_area();
    let pos: LogicalPosition<f64> = work.position.to_logical(scale);
    let size: LogicalSize<f64> = work.size.to_logical(scale);
    Some(LogicalWorkArea {
        x: pos.x.round() as i32,
        y: pos.y.round() as i32,
        width: size.width.round().max(0.0) as u32,
        height: size.height.round().max(0.0) as u32,
    })
}

fn reset_settings_bounds(settings: &mut OverlaySettings, work_area: Option<LogicalWorkArea>) {
    settings.width = DEFAULT_OVERLAY_WIDTH;
    settings.height = DEFAULT_OVERLAY_HEIGHT;
    let (x, y) = compute_default_overlay_position(work_area, settings.width, settings.height);
    settings.x = x;
    settings.y = y;
}

#[tauri::command]
fn reset_overlay_bounds(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<AppData, String> {
    let work_area = primary_monitor_work_area(&app);
    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        let mut settings = store.data().settings.clone();
        reset_settings_bounds(&mut settings, work_area);
        store.update_settings(settings)?
    };
    if let Some(win) = app.get_webview_window("overlay") {
        if let Err(e) = win.set_position(Position::Logical(LogicalPosition::new(
            data.settings.x as f64,
            data.settings.y as f64,
        ))) {
            log_event(&app, "WINDOW", &format!("reset set_position failed: {}", e));
        }
        if let Err(e) = win.set_size(Size::Logical(LogicalSize::new(
            data.settings.width as f64,
            data.settings.height as f64,
        ))) {
            log_event(&app, "WINDOW", &format!("reset set_size failed: {}", e));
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

fn save_overlay_bounds(app: &AppHandle, state: &AppState) -> Result<(), String> {
    let Some(win) = app.get_webview_window("overlay") else {
        return Err("Overlay window not found".to_string());
    };

    let data = {
        let mut store = state.store.lock().map_err(|_| "Store lock poisoned".to_string())?;
        let mut settings = store.data().settings.clone();
        capture_overlay_logical_bounds(&win, &mut settings);
        if settings == store.data().settings {
            return Ok(());
        }
        store.update_settings(settings)?
    };
    emit_data_updated(app, &data);
    Ok(())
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

#[tauri::command]
fn is_msix_package(state: tauri::State<'_, AppState>) -> bool {
    state.is_packaged_msix
}

#[tauri::command]
fn open_releases_page(state: tauri::State<'_, AppState>) -> Result<(), String> {
    if state.is_packaged_msix {
        return Err("Microsoft Store builds update automatically via Microsoft Store.".to_string());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", RELEASES_LATEST_URL])
            .spawn()
            .map_err(|e| format!("Failed to open browser: {}", e))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = RELEASES_LATEST_URL;
        Ok(())
    }
}

#[cfg(windows)]
mod windows_runtime;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(windows)]
    let (context, package_data_dir) = {
        if !windows_runtime::webview2_available() {
            windows_runtime::show_startup_error(concat!(
                "Microsoft Edge WebView2 ランタイムが必要です。Microsoft 公式サイトから ",
                "Evergreen Runtime をインストールし、LanePin を再起動してください。\n\n",
                "LanePin requires Microsoft Edge WebView2 Runtime. Install the Evergreen Runtime ",
                "from Microsoft, then reopen LanePin.\n\n",
                "https://developer.microsoft.com/microsoft-edge/webview2/"
            ));
            return;
        }

        let package_data_dir = match windows_runtime::package_local_data_dir() {
            Ok(path) => path,
            Err(error) => {
                windows_runtime::show_startup_error(&format!(
                    "LanePin のデータ保存先を開けませんでした。\n\nCould not open LanePin's app data folder.\n{error}"
                ));
                return;
            }
        };
        let mut context = context;
        if let Some(local_state) = &package_data_dir {
            for window in &mut context.config_mut().app.windows {
                window.data_directory = Some(local_state.join("WebView2"));
            }
        }
        (context, package_data_dir)
    };

    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    let state = app.state::<AppState>();
                    if event.state() != ShortcutState::Pressed
                        || state.shortcut_capture.load(Ordering::SeqCst)
                    {
                        return;
                    }
                    let (is_peek, is_lock, is_cycle_scope) = {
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
        .setup(move |app| {
            #[cfg(not(windows))]
            let package_data_dir: Option<PathBuf> = None;
            let is_packaged_msix = package_data_dir.is_some();
            let app_data_dir = if let Some(path) = package_data_dir {
                path
            } else {
                app.path().app_data_dir()?
            };
            logger::install_panic_hook(app_data_dir.clone());
            let mut store = LocalStore::open(&app_data_dir)?;
            if store.needs_monitor_position_init() {
                let work_area = primary_monitor_work_area(app.handle());
                let _ = store.apply_initial_monitor_position(work_area);
            }
            let initial_settings = store.data().settings.clone();

            let _ = logger::append_log_entry(
                &app_data_dir,
                "STARTUP",
                &format!(
                    "LanePin v{} started (mode={:?}, locked={}, champ_select_lcu={})",
                    env!("CARGO_PKG_VERSION"),
                    initial_settings.mode,
                    initial_settings.locked,
                    initial_settings.enable_champ_select_detection
                ),
            );

            app.manage(AppState {
                app_data_dir,
                is_packaged_msix,
                store: Mutex::new(store),
                tracker: Mutex::new(LiveClientTracker::new(3)),
                last_match_ended: Mutex::new(None),
                shortcuts: Mutex::new(RegisteredShortcuts {
                    peek: None,
                    lock: None,
                    cycle_scope: None,
                }),
                shortcut_status: Mutex::new(ShortcutRegistrationStatus::default()),
                shortcut_capture: AtomicBool::new(false),
                peek_generation: AtomicU64::new(0),
                overlay_bounds_generation: AtomicU64::new(0),
            });

            apply_overlay_window_settings(app.handle(), &initial_settings);
            let initial_sc_status = register_configured_shortcuts(app.handle(), &initial_settings);

            // If startup hit a transient OS hotkey conflict (e.g. previous LanePin instance
            // still releasing hotkeys right after an upgrade/relaunch), silently retry a few
            // times on the main thread so shortcuts self-heal without surfacing any error.
            if has_retryable_shortcut_failure(&initial_settings, &initial_sc_status) {
                let retry_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    for delay_ms in [500_u64, 1500, 3000] {
                        tokio::time::sleep(Duration::from_millis(delay_ms)).await;
                        let should_attempt = {
                            let Some(state) = retry_handle.try_state::<AppState>() else {
                                break;
                            };
                            if state.shortcut_capture.load(Ordering::SeqCst) {
                                false
                            } else {
                                let settings = state.store.lock().ok().map(|s| s.data().settings.clone());
                                let status = state.shortcut_status.lock().ok().map(|s| s.clone());
                                match (settings, status) {
                                    (Some(s), Some(st)) => has_retryable_shortcut_failure(&s, &st),
                                    _ => false,
                                }
                            }
                        };
                        if !should_attempt {
                            break;
                        }
                        let inner = retry_handle.clone();
                        let _ = retry_handle.run_on_main_thread(move || {
                            let state = inner.state::<AppState>();
                            if !state.shortcut_capture.load(Ordering::SeqCst) {
                                let _ = retry_unregistered_shortcuts(&inner);
                            }
                        });
                    }
                });
            }

            // Spawn background poller:
            // 1. Official Riot Live Client Data API (127.0.0.1:2999, always highest priority)
            // 2. Optional read-only LCU champ-select session (127.0.0.1:<port>, only when enabled & not in-game)
            let poll_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let local_live_client = match build_local_live_client() {
                    Ok(c) => c,
                    Err(e) => {
                        log_event(&poll_handle, "LIVE_API", &e);
                        return;
                    }
                };
                let local_lcu_client = match build_local_lcu_client() {
                    Ok(c) => Some(c),
                    Err(e) => {
                        log_event(&poll_handle, "LCU_API", &e);
                        None
                    }
                };

                let mut ticker = tokio::time::interval(Duration::from_millis(2500));
                let mut last_live_log_key = String::new();
                let mut last_lcu_log_key = String::new();
                let mut reassert_ticks: u8 = 0;

                loop {
                    ticker.tick().await;

                    let live_outcome = fetch_live_game_data(&local_live_client).await;
                    let live_key = live_outcome.log_key();
                    if live_key != last_live_log_key {
                        if live_key != "disconnected" || !last_live_log_key.is_empty() {
                            log_event(&poll_handle, "LIVE_API", &format!("status={}", live_key));
                        }
                        last_live_log_key = live_key;
                    }

                    let live_payload = match live_outcome {
                        LivePollOutcome::Connected(raw) => Some(raw),
                        _ => None,
                    };

                    let (mut changed, mut state_snapshot, ended_payload, enable_lcu, previous_status) = {
                        let app_state = poll_handle.state::<AppState>();
                        let enable_lcu = app_state
                            .store
                            .lock()
                            .map(|s| s.data().settings.enable_champ_select_detection)
                            .unwrap_or(false);
                        let Ok(mut tracker) = app_state.tracker.lock() else {
                            continue;
                        };
                        let previous_status = tracker.state().status;
                        let (c, ended) = tracker.apply_poll_result(live_payload);
                        (c, tracker.state(), ended, enable_lcu, previous_status)
                    };

                    // Poll optional LCU champ-select only when not InGame and not Demo.
                    if state_snapshot.status != GameStatus::InGame && !state_snapshot.is_demo {
                        let lcu_state_opt = if enable_lcu {
                            if let Some(ref lcu_client) = local_lcu_client {
                                match fetch_champ_select_state(lcu_client).await {
                                    LcuPollOutcome::ChampSelect(cs) => {
                                        let key = "champ_select".to_string();
                                        if key != last_lcu_log_key {
                                            log_event(&poll_handle, "LCU_API", "status=champ_select");
                                            last_lcu_log_key = key;
                                        }
                                        Some(cs)
                                    }
                                    LcuPollOutcome::Inactive => {
                                        let key = "inactive".to_string();
                                        if key != last_lcu_log_key && !last_lcu_log_key.is_empty() {
                                            log_event(&poll_handle, "LCU_API", "status=inactive");
                                        }
                                        last_lcu_log_key = key;
                                        None
                                    }
                                    LcuPollOutcome::Error(err) => {
                                        let key = format!("error:{}", err);
                                        if key != last_lcu_log_key {
                                            log_event(&poll_handle, "LCU_API", &key);
                                            last_lcu_log_key = key;
                                        }
                                        None
                                    }
                                }
                            } else {
                                None
                            }
                        } else {
                            None
                        };

                        {
                            let app_state = poll_handle.state::<AppState>();
                            if let Ok(mut tracker) = app_state.tracker.lock() {
                                if tracker.apply_champ_select_state(lcu_state_opt) {
                                    changed = true;
                                    state_snapshot = tracker.state();
                                }
                            };
                        }
                    }

                    if previous_status != state_snapshot.status {
                        reassert_ticks = if matches!(
                            state_snapshot.status,
                            GameStatus::InGame | GameStatus::ChampSelect
                        ) {
                            4
                        } else {
                            0
                        };
                        sync_overlay_visibility_for_match(&poll_handle, &state_snapshot);
                    } else if reassert_ticks > 0 {
                        reassert_ticks -= 1;
                        let app = poll_handle.clone();
                        let _ = poll_handle
                            .run_on_main_thread(move || reassert_overlay_topmost(&app));
                    }

                    if changed {
                        log_event(
                            &poll_handle,
                            "MATCH",
                            &format!(
                                "state={:?} my={:?} enemy={:?}",
                                state_snapshot.status,
                                state_snapshot.my_champion,
                                state_snapshot.selected_enemy
                            ),
                        );
                        emit_match_state(&poll_handle, &state_snapshot);
                    }

                    if let Some(payload) = ended_payload {
                        show_postgame_window(&poll_handle, &payload);
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "overlay"
                && matches!(event, WindowEvent::Moved(_) | WindowEvent::Resized(_))
            {
                let app = window.app_handle().clone();
                let Some(state) = app.try_state::<AppState>() else {
                    return;
                };
                let generation = state.overlay_bounds_generation.fetch_add(1, Ordering::Relaxed) + 1;
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    let handle = app.clone();
                    let _ = app.run_on_main_thread(move || {
                        let state = handle.state::<AppState>();
                        if state.overlay_bounds_generation.load(Ordering::Relaxed) == generation {
                            if let Err(err) = save_overlay_bounds(&handle, &state) {
                                log_event(&handle, "WINDOW", &err);
                            }
                        }
                    });
                });
            }
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    let app = window.app_handle();
                    if let Some(state) = app.try_state::<AppState>() {
                        let _ = save_overlay_bounds(app, &state);
                    }
                    // Release OS global hotkeys immediately so a relaunch or upgrade
                    // does not hit "HotKey already registered".
                    let _ = app.global_shortcut().unregister_all();
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_data,
            get_shortcut_status,
            set_shortcut_capture,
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
            reset_overlay_bounds,
            set_overlay_visible,
            trigger_overlay_peek,
            fetch_csv_url,
            show_postgame_popup,
            hide_postgame_popup,
            log_client_error,
            is_msix_package,
            open_releases_page,
        ])
        .run(context)
        .expect("error while running LanePin application");
}

#[cfg(test)]
mod tests {
    use super::{
        has_retryable_shortcut_failure, is_retryable_shortcut_failure, reset_settings_bounds,
        should_register_shortcuts, FetchCsvResult, LogicalWorkArea, OverlaySettings, Shortcut,
        ShortcutRegistrationStatus, ShortcutSlotStatus,
    };

    #[test]
    fn reset_settings_bounds_restores_right_middle_position_and_size_only() {
        let mut settings = OverlaySettings {
            x: 1920,
            y: -400,
            width: 600,
            height: 500,
            opacity: 0.72,
            font_size: 16,
            ..OverlaySettings::default()
        };
        reset_settings_bounds(&mut settings, None);
        let defaults = OverlaySettings::default();
        assert_eq!(settings.x, defaults.x);
        assert_eq!(settings.y, defaults.y);
        assert_eq!(settings.width, defaults.width);
        assert_eq!(settings.height, defaults.height);
        assert_eq!(settings.opacity, 0.72);
        assert_eq!(settings.font_size, 16);

        // With explicit 2560x1440 monitor work area, resets to right-middle of that display
        reset_settings_bounds(
            &mut settings,
            Some(LogicalWorkArea {
                x: 0,
                y: 0,
                width: 2560,
                height: 1400,
            }),
        );
        assert_eq!(settings.x, 2176);
        assert_eq!(settings.y, 140);
        assert_eq!(settings.width, 360);
        assert_eq!(settings.height, 280);
        assert_eq!(settings.opacity, 0.72);
    }

    #[test]
    fn default_and_conflict_avoid_shortcuts_parse_for_global_registration() {
        let defaults = OverlaySettings::default();
        let shortcuts = [
            defaults.peek_shortcut.parse::<Shortcut>().expect("display toggle"),
            defaults.lock_shortcut.parse::<Shortcut>().expect("edit toggle"),
            defaults.cycle_scope_shortcut.parse::<Shortcut>().expect("note slot switch"),
        ];
        assert_ne!(shortcuts[0], shortcuts[1]);
        assert_ne!(shortcuts[0], shortcuts[2]);
        assert_ne!(shortcuts[1], shortcuts[2]);

        let alt_shortcuts = [
            "Ctrl+Alt+1".parse::<Shortcut>().expect("alt display toggle"),
            "Ctrl+Alt+2".parse::<Shortcut>().expect("alt edit toggle"),
            "Ctrl+Alt+3".parse::<Shortcut>().expect("alt note slot switch"),
        ];
        assert_ne!(alt_shortcuts[0], alt_shortcuts[1]);
        assert_ne!(alt_shortcuts[0], alt_shortcuts[2]);
        assert_ne!(alt_shortcuts[1], alt_shortcuts[2]);
    }

    #[test]
    fn changing_settings_during_capture_does_not_reinstall_global_shortcuts() {
        let previous = OverlaySettings::default();
        let settings = OverlaySettings {
            peek_shortcut: "F9".into(),
            ..previous.clone()
        };
        let status = ShortcutRegistrationStatus::default();
        assert!(!should_register_shortcuts(true, &previous, &settings, &status));
        assert!(should_register_shortcuts(false, &previous, &settings, &status));
    }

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

    #[test]
    fn classifies_only_os_hotkey_conflicts_as_retryable_on_startup() {
        let os_conflict = ShortcutSlotStatus {
            shortcut: "Ctrl+Shift+1".into(),
            registered: false,
            error: Some("HotKey already registered: HotKey { id: 1 }".into()),
        };
        let duplicate = ShortcutSlotStatus {
            shortcut: "Ctrl+Shift+1".into(),
            registered: false,
            error: Some("Duplicate shortcut 'Ctrl+Shift+1'".into()),
        };
        let invalid = ShortcutSlotStatus {
            shortcut: "BadKey".into(),
            registered: false,
            error: Some("Invalid peek shortcut 'BadKey': err".into()),
        };
        let ok = ShortcutSlotStatus {
            shortcut: "Ctrl+Shift+1".into(),
            registered: true,
            error: None,
        };

        assert!(is_retryable_shortcut_failure("Ctrl+Shift+1", &os_conflict));
        assert!(!is_retryable_shortcut_failure("", &os_conflict));
        assert!(!is_retryable_shortcut_failure("Ctrl+Shift+1", &duplicate));
        assert!(!is_retryable_shortcut_failure("BadKey", &invalid));
        assert!(!is_retryable_shortcut_failure("Ctrl+Shift+1", &ok));

        let settings = OverlaySettings::default();
        let status = ShortcutRegistrationStatus {
            peek: ok.clone(),
            lock: os_conflict,
            cycle_scope: ok,
        };
        assert!(has_retryable_shortcut_failure(&settings, &status));
    }
}
