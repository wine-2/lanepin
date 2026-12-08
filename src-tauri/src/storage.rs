use crate::logger;
use crate::models::{
    compute_default_overlay_position, AppData, ChampionMemo, ImportedSheet, LogicalWorkArea,
    MatchupNote, OverlaySettings, QuickNoteEntry, DEFAULT_CYCLE_SCOPE_SHORTCUT,
    DEFAULT_LOCK_SHORTCUT, DEFAULT_PEEK_SHORTCUT, FALLBACK_DEFAULT_OVERLAY_X,
    FALLBACK_DEFAULT_OVERLAY_Y, LEGACY_DEFAULT_OVERLAY_X, LEGACY_DEFAULT_OVERLAY_Y,
};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const DATA_FILE_NAME: &str = "lanepin-data.json";

/// Normalizes champion names so spacing/punctuation/casing variants resolve to the same key.
/// Preserves Unicode characters (including Japanese/Korean/etc.).
pub fn normalize_champion_name(name: &str) -> String {
    name.trim()
        .to_lowercase()
        .chars()
        .filter(|c| !matches!(c, ' ' | '\t' | '\n' | '\r' | '\'' | '’' | '.' | '-' | '_'))
        .collect()
}

pub fn make_matchup_key(my_champion: &str, enemy_champion: &str) -> String {
    format!(
        "{}::{}",
        normalize_champion_name(my_champion),
        normalize_champion_name(enemy_champion)
    )
}

pub fn now_iso_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{}", secs)
}

/// Migrates complete previous default sets, including v0.1 files that predate scope switching.
fn migrate_legacy_default_shortcuts(settings: &mut OverlaySettings, had_cycle_key: bool) -> bool {
    let peek = settings.peek_shortcut.trim();
    let lock = settings.lock_shortcut.trim();
    let cycle = settings.cycle_scope_shortcut.trim();
    let legacy_defaults = peek.eq_ignore_ascii_case("Alt+M")
        && lock.eq_ignore_ascii_case("Alt+L")
        && (!had_cycle_key || cycle.eq_ignore_ascii_case("Alt+N"));
    let function_key_defaults = peek.eq_ignore_ascii_case("F6")
        && lock.eq_ignore_ascii_case("F7")
        && cycle.eq_ignore_ascii_case("F8");

    if legacy_defaults || function_key_defaults {
        settings.peek_shortcut = DEFAULT_PEEK_SHORTCUT.to_string();
        settings.lock_shortcut = DEFAULT_LOCK_SHORTCUT.to_string();
        settings.cycle_scope_shortcut = DEFAULT_CYCLE_SCOPE_SHORTCUT.to_string();
        true
    } else {
        false
    }
}

fn migrate_legacy_default_position(settings: &mut OverlaySettings) -> bool {
    if settings.x == LEGACY_DEFAULT_OVERLAY_X && settings.y == LEGACY_DEFAULT_OVERLAY_Y {
        settings.x = FALLBACK_DEFAULT_OVERLAY_X;
        settings.y = FALLBACK_DEFAULT_OVERLAY_Y;
        true
    } else {
        false
    }
}

pub struct LocalStore {
    file_path: PathBuf,
    data: AppData,
    needs_monitor_position_init: bool,
}

fn parse_existing_store(raw: &str) -> Result<(AppData, bool, bool), String> {
    let json: serde_json::Value =
        serde_json::from_str(raw).map_err(|e| format!("Failed to parse local store JSON: {}", e))?;
    let settings_obj = json.get("settings").and_then(|v| v.as_object());
    let had_cycle_key = settings_obj
        .map(|obj| obj.contains_key("cycleScopeShortcut"))
        .unwrap_or(false);
    let legacy_overlay = settings_obj
        .map(|obj| !obj.contains_key("clickThroughLock"))
        .unwrap_or(true);
    let mut parsed = serde_json::from_value::<AppData>(json)
        .map_err(|e| format!("Failed to parse local store JSON: {}", e))?;
    let mut migrated = migrate_legacy_default_shortcuts(&mut parsed.settings, had_cycle_key);
    let mut needs_monitor_position_init = false;
    if migrate_legacy_default_position(&mut parsed.settings) {
        migrated = true;
        needs_monitor_position_init = true;
    }
    // Legacy slider edits set the preset to "custom", even at the old default value.
    if legacy_overlay && parsed.settings.opacity == 0.88 && parsed.settings.preset != "custom" {
        parsed.settings.opacity = OverlaySettings::default().opacity;
    }
    migrated |= legacy_overlay || parsed.settings.locked != parsed.settings.click_through_lock;
    parsed.settings.locked = parsed.settings.click_through_lock;
    Ok((parsed, migrated, needs_monitor_position_init))
}

impl LocalStore {
    pub fn open(dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(dir)
            .map_err(|e| format!("Failed to create app data directory {:?}: {}", dir, e))?;
        let file_path = dir.join(DATA_FILE_NAME);
        let mut migrated = false;
        let mut needs_monitor_position_init = false;
        let data = if file_path.exists() {
            let raw = fs::read_to_string(&file_path)
                .map_err(|e| format!("Failed to read local store: {}", e))?;
            match parse_existing_store(&raw) {
                Ok((parsed, did_migrate, needs_pos_init)) => {
                    migrated = did_migrate;
                    needs_monitor_position_init = needs_pos_init;
                    parsed
                }
                Err(parse_err) => {
                    // Recover cleanly from truncated/corrupt JSON instead of failing startup.
                    let backup_name = format!(
                        "{}.corrupt.{}.bak",
                        DATA_FILE_NAME,
                        now_iso_timestamp()
                    );
                    let backup_path = dir.join(backup_name);
                    let _ = fs::rename(&file_path, &backup_path);
                    let _ = logger::append_log_entry(
                        dir,
                        "STORAGE",
                        &format!(
                            "Recovered from unreadable store ({}); backed up to {:?}",
                            parse_err, backup_path
                        ),
                    );
                    needs_monitor_position_init = true;
                    migrated = true;
                    AppData::default()
                }
            }
        } else {
            needs_monitor_position_init = true;
            AppData::default()
        };
        let store = Self {
            file_path,
            data,
            needs_monitor_position_init,
        };
        if migrated {
            let _ = store.persist();
        }
        Ok(store)
    }

    pub fn needs_monitor_position_init(&self) -> bool {
        self.needs_monitor_position_init
    }

    /// Computes and persists monitor-aware right-middle placement for brand-new installs
    /// or stores migrated away from the legacy (24, 120) position.
    pub fn apply_initial_monitor_position(
        &mut self,
        work_area: Option<LogicalWorkArea>,
    ) -> Result<bool, String> {
        if !self.needs_monitor_position_init {
            return Ok(false);
        }
        self.needs_monitor_position_init = false;
        let (x, y) = compute_default_overlay_position(
            work_area,
            self.data.settings.width,
            self.data.settings.height,
        );
        if self.data.settings.x == x && self.data.settings.y == y {
            return Ok(false);
        }
        self.data.settings.x = x;
        self.data.settings.y = y;
        self.persist()?;
        Ok(true)
    }

    pub fn data(&self) -> &AppData {
        &self.data
    }

    pub fn persist(&self) -> Result<(), String> {
        let json = serde_json::to_string_pretty(&self.data)
            .map_err(|e| format!("Failed to serialize app data: {}", e))?;
        let tmp_path = self.file_path.with_extension("json.tmp");
        fs::write(&tmp_path, json.as_bytes())
            .map_err(|e| format!("Failed to write temp store file: {}", e))?;
        // On Windows, fs::rename fails if destination exists on older std or certain FS,
        // so remove target if rename returns an error and retry.
        if let Err(_) = fs::rename(&tmp_path, &self.file_path) {
            if self.file_path.exists() {
                fs::remove_file(&self.file_path)
                    .map_err(|e| format!("Failed to replace old store file: {}", e))?;
            }
            fs::rename(&tmp_path, &self.file_path)
                .map_err(|e| format!("Failed to finalize store file: {}", e))?;
        }
        Ok(())
    }

    pub fn upsert_note(&mut self, mut note: MatchupNote) -> Result<AppData, String> {
        let key = make_matchup_key(&note.my_champion, &note.enemy_champion);
        if key == "::"
            || normalize_champion_name(&note.my_champion).is_empty()
            || normalize_champion_name(&note.enemy_champion).is_empty()
        {
            return Err("Both myChampion and enemyChampion are required".to_string());
        }
        note.updated_at = now_iso_timestamp();
        self.data.notes.insert(key, note);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn delete_note(&mut self, my_champion: &str, enemy_champion: &str) -> Result<AppData, String> {
        let key = make_matchup_key(my_champion, enemy_champion);
        self.data.notes.remove(&key);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn append_quick_note(
        &mut self,
        my_champion: &str,
        enemy_champion: &str,
        text: &str,
    ) -> Result<AppData, String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Err("Quick note cannot be empty".to_string());
        }
        let key = make_matchup_key(my_champion, enemy_champion);
        if normalize_champion_name(my_champion).is_empty()
            || normalize_champion_name(enemy_champion).is_empty()
        {
            return Err("Both myChampion and enemyChampion are required".to_string());
        }
        let ts = now_iso_timestamp();
        let entry = QuickNoteEntry {
            text: trimmed.to_string(),
            created_at: ts.clone(),
        };
        let note = self.data.notes.entry(key).or_insert_with(|| MatchupNote {
            my_champion: my_champion.trim().to_string(),
            enemy_champion: enemy_champion.trim().to_string(),
            body: String::new(),
            lv1_3: String::new(),
            key_threat: String::new(),
            win_con: String::new(),
            quick_notes: Vec::new(),
            updated_at: ts.clone(),
        });
        // Latest post-game quick note always goes to the top (index 0).
        note.quick_notes.insert(0, entry);
        note.updated_at = ts;
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn upsert_self_note(&mut self, mut memo: ChampionMemo) -> Result<AppData, String> {
        let key = normalize_champion_name(&memo.champion);
        if key.is_empty() {
            return Err("Champion name is required".to_string());
        }
        memo.champion = memo.champion.trim().to_string();
        memo.updated_at = now_iso_timestamp();
        self.data.self_notes.insert(key, memo);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn delete_self_note(&mut self, champion: &str) -> Result<AppData, String> {
        let key = normalize_champion_name(champion);
        self.data.self_notes.remove(&key);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn upsert_enemy_note(&mut self, mut memo: ChampionMemo) -> Result<AppData, String> {
        let key = normalize_champion_name(&memo.champion);
        if key.is_empty() {
            return Err("Champion name is required".to_string());
        }
        memo.champion = memo.champion.trim().to_string();
        memo.updated_at = now_iso_timestamp();
        self.data.enemy_notes.insert(key, memo);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn delete_enemy_note(&mut self, champion: &str) -> Result<AppData, String> {
        let key = normalize_champion_name(champion);
        self.data.enemy_notes.remove(&key);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn upsert_sheet(&mut self, mut sheet: ImportedSheet) -> Result<AppData, String> {
        if sheet.id.trim().is_empty() {
            sheet.id = format!("sheet-{}", now_iso_timestamp());
        }
        if sheet.imported_at.trim().is_empty() {
            sheet.imported_at = now_iso_timestamp();
        }
        if let Some(existing) = self.data.sheets.iter_mut().find(|s| s.id == sheet.id) {
            *existing = sheet;
        } else {
            self.data.sheets.push(sheet);
        }
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn delete_sheet(&mut self, sheet_id: &str) -> Result<AppData, String> {
        self.data.sheets.retain(|s| s.id != sheet_id);
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn import_notes_merge(&mut self, notes: Vec<MatchupNote>) -> Result<AppData, String> {
        self.import_pack_merge(notes, Vec::new(), Vec::new())
    }

    pub fn import_pack_merge(
        &mut self,
        notes: Vec<MatchupNote>,
        self_notes: Vec<ChampionMemo>,
        enemy_notes: Vec<ChampionMemo>,
    ) -> Result<AppData, String> {
        let ts = now_iso_timestamp();
        for mut note in notes {
            if normalize_champion_name(&note.my_champion).is_empty()
                || normalize_champion_name(&note.enemy_champion).is_empty()
            {
                continue;
            }
            let key = make_matchup_key(&note.my_champion, &note.enemy_champion);
            if note.updated_at.is_empty() {
                note.updated_at = ts.clone();
            }
            self.data.notes.insert(key, note);
        }
        for mut memo in self_notes {
            let key = normalize_champion_name(&memo.champion);
            if key.is_empty() {
                continue;
            }
            memo.champion = memo.champion.trim().to_string();
            if memo.updated_at.is_empty() {
                memo.updated_at = ts.clone();
            }
            self.data.self_notes.insert(key, memo);
        }
        for mut memo in enemy_notes {
            let key = normalize_champion_name(&memo.champion);
            if key.is_empty() {
                continue;
            }
            memo.champion = memo.champion.trim().to_string();
            if memo.updated_at.is_empty() {
                memo.updated_at = ts.clone();
            }
            self.data.enemy_notes.insert(key, memo);
        }
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn update_settings(&mut self, mut settings: OverlaySettings) -> Result<AppData, String> {
        settings.opacity = settings.opacity.clamp(0.3, 1.0);
        settings.width = settings.width.clamp(220, 900);
        settings.height = settings.height.clamp(120, 700);
        settings.font_size = settings.font_size.clamp(11, 18);
        settings.preset = match settings.preset.trim() {
            "recommended" | "minimal" | "study" | "custom" => settings.preset.trim().to_string(),
            _ => "custom".to_string(),
        };
        settings.overlay_layout = match settings.overlay_layout.trim() {
            "compact_stack" | "matchup_only" | "all_stack" | "tabs" => {
                settings.overlay_layout.trim().to_string()
            }
            _ => "compact_stack".to_string(),
        };
        settings.language = match settings.language.as_deref().map(str::trim) {
            Some("ja") => Some("ja".to_string()),
            Some("en") => Some("en".to_string()),
            _ => None,
        };
        let previous = std::mem::replace(&mut self.data.settings, settings);
        if let Err(err) = self.persist() {
            self.data.settings = previous;
            return Err(err);
        }
        Ok(self.data.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn normalizes_champion_names_consistently() {
        assert_eq!(normalize_champion_name("K'Sante"), "ksante");
        assert_eq!(normalize_champion_name("k'sante "), "ksante");
        assert_eq!(normalize_champion_name("Dr. Mundo"), "drmundo");
        assert_eq!(normalize_champion_name("Lee Sin"), "leesin");
        assert_eq!(normalize_champion_name("レネクトン"), "レネクトン");
        assert_eq!(
            make_matchup_key("Renekton", "K'Sante"),
            make_matchup_key("renekton", "ksante")
        );
    }

    #[test]
    fn persists_and_reloads_utf8_notes_and_quick_notes() {
        let dir = tempdir().expect("tempdir");
        {
            let mut store = LocalStore::open(dir.path()).expect("open");
            store
                .upsert_note(MatchupNote {
                    my_champion: "Renekton".into(),
                    enemy_champion: "Sett".into(),
                    body: "・Lv1〜3：我慢\n・勝ち筋：強化W".into(),
                    lv1_3: "Lv1は無理せずLv3の強化Wでシールドを割る".into(),
                    key_threat: "EスタンからのフルチャージW真ダメージ".into(),
                    win_con: "ショートトレード後E2で離脱".into(),
                    quick_notes: vec![],
                    updated_at: String::new(),
                })
                .expect("upsert");

            store
                .append_quick_note("Renekton", "Sett", "First post-game line")
                .expect("quick 1");
            store
                .append_quick_note("renekton", "sett", "W温存してシールド破壊")
                .expect("quick 2");
        }

        let reloaded = LocalStore::open(dir.path()).expect("reopen");
        let key = make_matchup_key("Renekton", "Sett");
        let note = reloaded.data().notes.get(&key).expect("note exists");
        assert_eq!(note.lv1_3, "Lv1は無理せずLv3の強化Wでシールドを割る");
        assert_eq!(note.quick_notes.len(), 2);
        assert_eq!(note.quick_notes[0].text, "W温存してシールド破壊");
        assert_eq!(note.quick_notes[1].text, "First post-game line");
    }

    #[test]
    fn append_quick_note_creates_note_when_missing() {
        let dir = tempdir().expect("tempdir");
        let mut store = LocalStore::open(dir.path()).expect("open");
        let data = store
            .append_quick_note("Aatrox", "Irelia", "Respect level 1 passive stacks")
            .expect("append");
        let key = make_matchup_key("Aatrox", "Irelia");
        let note = data.notes.get(&key).expect("created note");
        assert_eq!(note.my_champion, "Aatrox");
        assert_eq!(note.enemy_champion, "Irelia");
        assert_eq!(note.quick_notes.len(), 1);
        assert_eq!(note.quick_notes[0].text, "Respect level 1 passive stacks");
    }

    #[test]
    fn migrates_legacy_overlay_defaults_and_preserves_custom_opacity() {
        for (preset, opacity, expected) in [
            ("recommended", 0.88, 0.96),
            ("recommended", 0.9, 0.9),
            ("custom", 0.88, 0.88),
            ("minimal", 0.82, 0.82),
        ] {
            let dir = tempdir().expect("tempdir");
            let path = dir.path().join(DATA_FILE_NAME);
            let legacy = serde_json::json!({
                "version": 3,
                "settings": { "preset": preset, "opacity": opacity, "locked": true }
            });
            fs::write(&path, legacy.to_string()).expect("write legacy settings");

            let store = LocalStore::open(dir.path()).expect("open");
            assert_eq!(store.data().settings.opacity, expected);
            assert!(!store.data().settings.click_through_lock);
            assert!(!store.data().settings.locked);

            let migrated: AppData = serde_json::from_slice(&fs::read(path).expect("read migration"))
                .expect("parse migration");
            assert_eq!(migrated.settings, store.data().settings);
        }
    }

    #[test]
    fn restores_click_through_preference_and_dragged_bounds_on_reopen() {
        let dir = tempdir().expect("tempdir");
        let mut store = LocalStore::open(dir.path()).expect("open");
        let settings = OverlaySettings {
            opacity: 0.88,
            click_through_lock: true,
            locked: false,
            x: -215,
            y: 314,
            ..store.data().settings.clone()
        };
        store.update_settings(settings).expect("save");

        let reopened = LocalStore::open(dir.path()).expect("reopen");
        let settings = &reopened.data().settings;
        assert_eq!(settings.opacity, 0.88);
        assert!(settings.click_through_lock);
        assert!(settings.locked);
        assert_eq!((settings.x, settings.y), (-215, 314));
    }

    #[test]
    fn migrates_alt_defaults_and_persists() {
        let dir = tempdir().expect("tempdir");
        let v02_json = r#"{
            "version": 2,
            "notes": {},
            "sheets": [],
            "settings": {
                "mode": "pin",
                "opacity": 0.9,
                "locked": true,
                "x": 40,
                "y": 140,
                "width": 360,
                "height": 260,
                "peekShortcut": "Alt+M",
                "lockShortcut": "Alt+L",
                "cycleScopeShortcut": "Alt+N",
                "peekDurationMs": 2500,
                "onboardingDismissed": true
            }
        }"#;
        fs::write(dir.path().join(DATA_FILE_NAME), v02_json).expect("write v0.2 json");

        let store = LocalStore::open(dir.path()).expect("open v0.2 store");
        assert_eq!(store.data().settings.peek_shortcut, "Ctrl+Shift+1");
        assert_eq!(store.data().settings.lock_shortcut, "Ctrl+Shift+2");
        assert_eq!(store.data().settings.cycle_scope_shortcut, "Ctrl+Shift+3");
        assert!(!store.data().settings.enable_champ_select_detection);
        assert_eq!(store.data().settings.opacity, 0.9);
        assert_eq!(store.data().settings.x, 40);

        let persisted = fs::read_to_string(dir.path().join(DATA_FILE_NAME)).expect("read");
        assert!(persisted.contains("\"peekShortcut\": \"Ctrl+Shift+1\""));
        assert!(persisted.contains("\"lockShortcut\": \"Ctrl+Shift+2\""));
        assert!(persisted.contains("\"cycleScopeShortcut\": \"Ctrl+Shift+3\""));
    }

    #[test]
    fn migrates_v03_function_key_defaults_and_persists() {
        let dir = tempdir().expect("tempdir");
        let path = dir.path().join(DATA_FILE_NAME);
        fs::write(
            &path,
            r#"{"version":3,"settings":{"peekShortcut":"F6","lockShortcut":"F7","cycleScopeShortcut":"F8"}}"#,
        )
        .expect("write v0.3 defaults");

        let store = LocalStore::open(dir.path()).expect("migrate v0.3 defaults");
        let persisted: AppData =
            serde_json::from_slice(&fs::read(path).expect("read migrated file")).expect("parse");
        assert_eq!(store.data().settings, OverlaySettings::default());
        assert_eq!(persisted.settings, store.data().settings);
    }

    #[test]
    fn preserves_each_customized_v03_shortcut_set() {
        for (peek, lock, cycle) in [
            ("Ctrl+1", "F7", "F8"),
            ("F6", "Alt+L", "F8"),
            ("F6", "F7", ""),
            ("Alt+M", "Alt+L", "F8"),
        ] {
            let dir = tempdir().expect("tempdir");
            let path = dir.path().join(DATA_FILE_NAME);
            let original = serde_json::json!({
                "version": 3,
                "settings": {
                    "peekShortcut": peek,
                    "lockShortcut": lock,
                    "cycleScopeShortcut": cycle
                }
            })
            .to_string();
            fs::write(&path, &original).expect("write custom shortcuts");

            let store = LocalStore::open(dir.path()).expect("open custom store");
            assert_eq!(store.data().settings.peek_shortcut, peek);
            assert_eq!(store.data().settings.lock_shortcut, lock);
            assert_eq!(store.data().settings.cycle_scope_shortcut, cycle);
            let persisted: AppData = serde_json::from_slice(
                &fs::read(path).expect("read store after overlay migration"),
            )
            .expect("parse migrated store");
            assert_eq!(persisted.settings, store.data().settings);
        }
    }

    #[test]
    fn preserves_user_customized_shortcuts_without_overwriting() {
        let dir = tempdir().expect("tempdir");
        let custom_json = r#"{
            "version": 2,
            "notes": {},
            "sheets": [],
            "settings": {
                "peekShortcut": "Alt+P",
                "lockShortcut": "Alt+L",
                "cycleScopeShortcut": "Alt+N"
            }
        }"#;
        fs::write(dir.path().join(DATA_FILE_NAME), custom_json).expect("write custom json");

        let store = LocalStore::open(dir.path()).expect("open custom store");
        assert_eq!(store.data().settings.peek_shortcut, "Alt+P");
        assert_eq!(store.data().settings.lock_shortcut, "Alt+L");
        assert_eq!(store.data().settings.cycle_scope_shortcut, "Alt+N");
    }

    #[test]
    fn loads_legacy_v01_settings_and_migrates_default_shortcuts() {
        let dir = tempdir().expect("tempdir");
        let legacy_json = r#"{
            "version": 1,
            "notes": {},
            "sheets": [],
            "settings": {
                "mode": "pin",
                "opacity": 0.9,
                "locked": true,
                "x": 40,
                "y": 140,
                "width": 360,
                "height": 260,
                "peekShortcut": "Alt+M",
                "lockShortcut": "Alt+L",
                "peekDurationMs": 2500,
                "onboardingDismissed": true
            }
        }"#;
        fs::write(dir.path().join(DATA_FILE_NAME), legacy_json).expect("write legacy json");

        let store = LocalStore::open(dir.path()).expect("open legacy store");
        assert_eq!(store.data().settings.language, None);
        assert_eq!(store.data().settings.opacity, 0.9);
        assert_eq!(store.data().settings.x, 40);
        assert!(store.data().settings.onboarding_dismissed);
        assert_eq!(store.data().settings.preset, "recommended");
        assert_eq!(store.data().settings.overlay_layout, "compact_stack");
        assert_eq!(store.data().settings.font_size, 13);
        assert_eq!(store.data().settings.peek_shortcut, "Ctrl+Shift+1");
        assert_eq!(store.data().settings.lock_shortcut, "Ctrl+Shift+2");
        assert_eq!(store.data().settings.cycle_scope_shortcut, "Ctrl+Shift+3");
        assert!(!store.data().settings.enable_champ_select_detection);
    }

    #[test]
    fn persists_and_deletes_self_and_enemy_champion_memos() {
        let dir = tempdir().expect("tempdir");
        {
            let mut store = LocalStore::open(dir.path()).expect("open");
            store
                .upsert_self_note(ChampionMemo {
                    champion: "Renekton".into(),
                    body: "怒り50を常に意識する".into(),
                    updated_at: String::new(),
                })
                .expect("upsert self");
            store
                .upsert_enemy_note(ChampionMemo {
                    champion: "K'Sante".into(),
                    body: "Wの構え中はCC無効に注意".into(),
                    updated_at: String::new(),
                })
                .expect("upsert enemy");
        }

        let mut reloaded = LocalStore::open(dir.path()).expect("reopen");
        assert_eq!(
            reloaded
                .data()
                .self_notes
                .get("renekton")
                .map(|m| m.body.as_str()),
            Some("怒り50を常に意識する")
        );
        assert_eq!(
            reloaded
                .data()
                .enemy_notes
                .get("ksante")
                .map(|m| m.body.as_str()),
            Some("Wの構え中はCC無効に注意")
        );

        reloaded.delete_self_note("Renekton").expect("delete self");
        reloaded.delete_enemy_note("K'Sante").expect("delete enemy");
        assert!(reloaded.data().self_notes.is_empty());
        assert!(reloaded.data().enemy_notes.is_empty());
    }

    #[test]
    fn persists_and_reloads_language_setting() {
        let dir = tempdir().expect("tempdir");
        {
            let mut store = LocalStore::open(dir.path()).expect("open");
            let mut settings = store.data().settings.clone();
            settings.language = Some("ja".to_string());
            store.update_settings(settings).expect("save ja");
        }

        let reloaded = LocalStore::open(dir.path()).expect("reopen");
        assert_eq!(reloaded.data().settings.language.as_deref(), Some("ja"));

        {
            let mut store = LocalStore::open(dir.path()).expect("open 2");
            let mut settings = store.data().settings.clone();
            settings.language = Some("en".to_string());
            store.update_settings(settings).expect("save en");
        }

        let reloaded_en = LocalStore::open(dir.path()).expect("reopen 2");
        assert_eq!(reloaded_en.data().settings.language.as_deref(), Some("en"));
    }

    #[test]
    fn loads_legacy_lv13_notes_and_persists_with_lv1_3_key() {
        let dir = tempdir().expect("tempdir");
        let legacy_json = r#"{
            "version": 1,
            "notes": {
                "renekton::sett": {
                    "myChampion": "Renekton",
                    "enemyChampion": "Sett",
                    "lv13": "Legacy Lv1-3 plan",
                    "keyThreat": "W true damage",
                    "winCon": "Empowered W",
                    "quickNotes": [],
                    "updatedAt": "1700000000"
                }
            },
            "sheets": [],
            "settings": {}
        }"#;
        fs::write(dir.path().join(DATA_FILE_NAME), legacy_json).expect("write legacy json");

        let store = LocalStore::open(dir.path()).expect("open legacy store");
        let note = store
            .data()
            .notes
            .get("renekton::sett")
            .expect("legacy note exists");
        assert_eq!(note.lv1_3, "Legacy Lv1-3 plan");

        store.persist().expect("persist migrated json");
        let persisted_raw =
            fs::read_to_string(dir.path().join(DATA_FILE_NAME)).expect("read persisted json");
        assert!(persisted_raw.contains("\"lv1_3\": \"Legacy Lv1-3 plan\""));
        assert!(!persisted_raw.contains("\"lv13\""));
    }

    #[test]
    fn migrates_legacy_top_left_default_position_to_right_middle_and_preserves_custom_positions() {
        // Legacy untouched (24, 120) migrates to fallback (1536, 140) and flags monitor init
        let dir_legacy = tempdir().expect("tempdir legacy");
        let legacy_path = dir_legacy.path().join(DATA_FILE_NAME);
        fs::write(
            &legacy_path,
            r#"{"version":3,"settings":{"x":24,"y":120,"width":360,"height":280,"clickThroughLock":false}}"#,
        )
        .expect("write legacy pos");

        let mut store = LocalStore::open(dir_legacy.path()).expect("open legacy");
        assert_eq!(store.data().settings.x, FALLBACK_DEFAULT_OVERLAY_X);
        assert_eq!(store.data().settings.y, FALLBACK_DEFAULT_OVERLAY_Y);
        assert!(store.needs_monitor_position_init());

        // Applying a 2560x1440 monitor updates and persists to (2176, 140)
        let changed = store
            .apply_initial_monitor_position(Some(LogicalWorkArea {
                x: 0,
                y: 0,
                width: 2560,
                height: 1400,
            }))
            .expect("apply monitor pos");
        assert!(changed);
        assert_eq!((store.data().settings.x, store.data().settings.y), (2176, 140));
        assert!(!store.needs_monitor_position_init());

        let reopened = LocalStore::open(dir_legacy.path()).expect("reopen migrated");
        assert_eq!((reopened.data().settings.x, reopened.data().settings.y), (2176, 140));
        assert!(!reopened.needs_monitor_position_init());

        // Custom user position near old default (24, 121) is NOT overwritten
        let dir_custom = tempdir().expect("tempdir custom");
        fs::write(
            dir_custom.path().join(DATA_FILE_NAME),
            r#"{"version":3,"settings":{"x":24,"y":121,"width":360,"height":280,"clickThroughLock":false}}"#,
        )
        .expect("write custom pos");
        let mut custom_store = LocalStore::open(dir_custom.path()).expect("open custom");
        assert_eq!((custom_store.data().settings.x, custom_store.data().settings.y), (24, 121));
        assert!(!custom_store.needs_monitor_position_init());
        let custom_changed = custom_store
            .apply_initial_monitor_position(Some(LogicalWorkArea {
                x: 0,
                y: 0,
                width: 2560,
                height: 1400,
            }))
            .expect("noop custom");
        assert!(!custom_changed);
        assert_eq!((custom_store.data().settings.x, custom_store.data().settings.y), (24, 121));
    }

    #[test]
    fn persists_tutorial_completed_setting_and_defaults_false_for_legacy_data() {
        let dir = tempdir().expect("tempdir");
        fs::write(
            dir.path().join(DATA_FILE_NAME),
            r#"{"version":3,"notes":{},"sheets":[],"settings":{"clickThroughLock":false}}"#,
        )
        .expect("write v0.4.0 json");

        let mut store = LocalStore::open(dir.path()).expect("open");
        assert!(!store.data().settings.tutorial_completed);

        let mut updated = store.data().settings.clone();
        updated.tutorial_completed = true;
        store.update_settings(updated).expect("save tutorialCompleted");

        let reopened = LocalStore::open(dir.path()).expect("reopen");
        assert!(reopened.data().settings.tutorial_completed);
    }

    #[test]
    fn recovers_cleanly_from_corrupt_or_empty_store_without_failing_startup() {
        for broken in ["", "{not valid json", "   \n  "] {
            let dir = tempdir().expect("tempdir");
            fs::write(dir.path().join(DATA_FILE_NAME), broken).expect("write broken json");

            let store = LocalStore::open(dir.path()).expect("recover cleanly");
            assert!(store.data().notes.is_empty());
            assert_eq!(store.data().settings.opacity, 0.96);
            assert!(store.needs_monitor_position_init());

            // Corrupt file should be backed up rather than silently lost
            let has_backup = fs::read_dir(dir.path())
                .expect("read_dir")
                .filter_map(|e| e.ok())
                .any(|e| {
                    e.file_name()
                        .to_string_lossy()
                        .starts_with("lanepin-data.json.corrupt.")
                });
            assert!(has_backup, "expected backup file for broken store");
        }
    }

    #[test]
    fn loads_json_with_explicit_null_collections_cleanly() {
        let dir = tempdir().expect("tempdir");
        fs::write(
            dir.path().join(DATA_FILE_NAME),
            r#"{"version":3,"notes":null,"selfNotes":null,"enemyNotes":null,"sheets":null,"settings":null}"#,
        )
        .expect("write null json");

        let store = LocalStore::open(dir.path()).expect("open null fields");
        assert!(store.data().notes.is_empty());
        assert!(store.data().sheets.is_empty());
        assert_eq!(store.data().settings.opacity, 0.96);
    }
}
