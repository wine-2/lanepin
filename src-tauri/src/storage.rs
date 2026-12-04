use crate::models::{AppData, ImportedSheet, MatchupNote, OverlaySettings, QuickNoteEntry};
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

pub struct LocalStore {
    file_path: PathBuf,
    data: AppData,
}

impl LocalStore {
    pub fn open(dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(dir)
            .map_err(|e| format!("Failed to create app data directory {:?}: {}", dir, e))?;
        let file_path = dir.join(DATA_FILE_NAME);
        let data = if file_path.exists() {
            let raw = fs::read_to_string(&file_path)
                .map_err(|e| format!("Failed to read local store: {}", e))?;
            serde_json::from_str::<AppData>(&raw)
                .map_err(|e| format!("Failed to parse local store JSON: {}", e))?
        } else {
            AppData::default()
        };
        Ok(Self { file_path, data })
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
        if key == "::" || normalize_champion_name(&note.my_champion).is_empty() || normalize_champion_name(&note.enemy_champion).is_empty() {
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
        self.persist()?;
        Ok(self.data.clone())
    }

    pub fn update_settings(&mut self, mut settings: OverlaySettings) -> Result<AppData, String> {
        settings.opacity = settings.opacity.clamp(0.3, 1.0);
        settings.width = settings.width.clamp(220, 900);
        settings.height = settings.height.clamp(120, 700);
        settings.language = match settings.language.as_deref().map(str::trim) {
            Some("ja") => Some("ja".to_string()),
            Some("en") => Some("en".to_string()),
            _ => None,
        };
        self.data.settings = settings;
        self.persist()?;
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
                .append_quick_note("renekton", "sett", "W温存してシールド破壊！")
                .expect("quick 2");
        }

        let reloaded = LocalStore::open(dir.path()).expect("reopen");
        let key = make_matchup_key("Renekton", "Sett");
        let note = reloaded.data().notes.get(&key).expect("note exists");
        assert_eq!(note.lv1_3, "Lv1は無理せずLv3の強化Wでシールドを割る");
        assert_eq!(note.quick_notes.len(), 2);
        // Newest quick note must be at index 0
        assert_eq!(note.quick_notes[0].text, "W温存してシールド破壊！");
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
    fn loads_legacy_settings_json_without_language_field() {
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
}
