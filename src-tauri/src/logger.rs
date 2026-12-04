use std::fs::{self, OpenOptions};
use std::io::Write;
use std::panic::PanicHookInfo;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub const LOG_FILE_NAME: &str = "lanepin.log";
/// Cap log file size at 512 KiB; when exceeded, keep the most recent half.
pub const MAX_LOG_BYTES: u64 = 512 * 1024;
const MAX_SINGLE_MESSAGE_CHARS: usize = 8192;

static LOG_WRITE_LOCK: Mutex<()> = Mutex::new(());

/// Formats a Unix timestamp (seconds) as UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`)
/// without any external crate dependency.
pub fn format_utc_timestamp(unix_secs: u64) -> String {
    let secs_of_day = unix_secs % 86_400;
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;

    // Civil-from-days algorithm (Howard Hinnant, public domain)
    let z = (unix_secs / 86_400) as i64 + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365; // [0, 399]
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = doy - (153 * mp + 2) / 5 + 1; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 }; // [1, 12]
    let year = y + if m <= 2 { 1 } else { 0 };

    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        year, m, d, hour, minute, second
    )
}

fn current_utc_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format_utc_timestamp(secs)
}

fn sanitize_message(message: &str) -> String {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return "(empty message)".to_string();
    }
    let normalized = trimmed.replace('\r', "");
    if normalized.chars().count() > MAX_SINGLE_MESSAGE_CHARS {
        let mut truncated: String = normalized.chars().take(MAX_SINGLE_MESSAGE_CHARS).collect();
        truncated.push_str("...[truncated]");
        truncated
    } else {
        normalized
    }
}

fn trim_log_if_needed(log_path: &Path, max_bytes: u64) -> Result<(), String> {
    let Ok(meta) = fs::metadata(log_path) else {
        return Ok(());
    };
    if meta.len() <= max_bytes {
        return Ok(());
    }
    let bytes = fs::read(log_path).map_err(|e| format!("Failed to read log for trimming: {}", e))?;
    let keep_target = (max_bytes / 2) as usize;
    let slice_start = bytes.len().saturating_sub(keep_target);
    let tail = &bytes[slice_start..];
    // Align to the next newline so we keep whole UTF-8 lines.
    let aligned = match tail.iter().position(|&b| b == b'\n') {
        Some(pos) if pos + 1 < tail.len() => &tail[pos + 1..],
        _ => tail,
    };
    let safe_tail = String::from_utf8_lossy(aligned);
    fs::write(log_path, safe_tail.as_bytes())
        .map_err(|e| format!("Failed to rewrite trimmed log: {}", e))?;
    Ok(())
}

/// Appends a timestamped log line to `<app_data_dir>/lanepin.log`.
pub fn append_log_entry(app_data_dir: &Path, source: &str, message: &str) -> Result<(), String> {
    append_log_entry_with_cap(app_data_dir, source, message, MAX_LOG_BYTES)
}

fn append_log_entry_with_cap(
    app_data_dir: &Path,
    source: &str,
    message: &str,
    max_bytes: u64,
) -> Result<(), String> {
    let _guard = LOG_WRITE_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed to create log directory {:?}: {}", app_data_dir, e))?;

    let log_path = app_data_dir.join(LOG_FILE_NAME);
    let _ = trim_log_if_needed(&log_path, max_bytes);

    let line = format!(
        "[{}] [{}] {}\n",
        current_utc_timestamp(),
        source,
        sanitize_message(message)
    );

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
        .map_err(|e| format!("Failed to open log file {:?}: {}", log_path, e))?;

    file.write_all(line.as_bytes())
        .map_err(|e| format!("Failed to write log entry: {}", e))?;
    Ok(())
}

fn format_panic_info(info: &PanicHookInfo<'_>) -> String {
    let payload = if let Some(s) = info.payload().downcast_ref::<&str>() {
        (*s).to_string()
    } else if let Some(s) = info.payload().downcast_ref::<String>() {
        s.clone()
    } else {
        "Box<dyn Any> panic payload".to_string()
    };

    let location = match info.location() {
        Some(loc) => format!("{}:{}:{}", loc.file(), loc.line(), loc.column()),
        None => "unknown location".to_string(),
    };

    let thread_name = std::thread::current()
        .name()
        .unwrap_or("unnamed")
        .to_string();

    format!("thread '{}' panicked at {}: {}", thread_name, location, payload)
}

/// Installs a panic hook that appends Rust panics to `<app_data_dir>/lanepin.log`
/// before forwarding to the previous panic hook.
pub fn install_panic_hook(app_data_dir: PathBuf) {
    let prev_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let msg = format_panic_info(info);
        let _ = append_log_entry(&app_data_dir, "RUST_PANIC", &msg);
        prev_hook(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn formats_utc_timestamps_accurately() {
        assert_eq!(format_utc_timestamp(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_utc_timestamp(1_700_000_000), "2023-11-14T22:13:20Z");
        assert_eq!(format_utc_timestamp(1_709_164_800), "2024-02-29T00:00:00Z");
    }

    #[test]
    fn appends_utf8_log_entries_to_lanepin_log() {
        let dir = tempdir().expect("tempdir");
        append_log_entry(dir.path(), "CLIENT_ERROR", "TypeError: lv1_3 が未定義です")
            .expect("append log");

        let content = fs::read_to_string(dir.path().join(LOG_FILE_NAME)).expect("read log");
        assert!(content.contains("[CLIENT_ERROR]"));
        assert!(content.contains("TypeError: lv1_3 が未定義です"));
    }

    #[test]
    fn trims_log_file_when_exceeding_max_size() {
        let dir = tempdir().expect("tempdir");
        let cap = 256;
        for i in 0..20 {
            append_log_entry_with_cap(
                dir.path(),
                "CLIENT_ERROR",
                &format!("entry-{:02}-payload-0123456789abcdef", i),
                cap,
            )
            .expect("append");
        }

        let log_path = dir.path().join(LOG_FILE_NAME);
        let meta = fs::metadata(&log_path).expect("metadata");
        assert!(
            meta.len() <= cap + 128,
            "log file should stay bounded near cap, got {} bytes",
            meta.len()
        );
        let content = fs::read_to_string(&log_path).expect("read");
        assert!(content.contains("entry-19-payload"));
    }
}
