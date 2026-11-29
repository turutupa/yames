//! Tests for the crash-safe settings store (card #147).
//!
//! The patch lives in the vendored tauri-plugin-store
//! (`vendor/tauri-plugin-store/src/durable.rs`, wired into `store.rs`). Its
//! tests live here so `cargo test --lib` runs them: a path dependency's own
//! tests are not part of this crate's test binary.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use serde_json::{json, Value};
use tauri_plugin_store::durable::{
    backup_path, is_windows_lock_code, read_main, read_with_fallback, recovery_log_path, retry,
    temp_path, write_atomic, write_atomic_crashing, CrashAt, Persist, SavePolicy,
};

/// The plugin's default deserializer (`lib.rs::default_deserialize`).
fn de(bytes: &[u8]) -> Result<HashMap<String, Value>, Box<dyn std::error::Error + Send + Sync>> {
    serde_json::from_slice(bytes).map_err(Into::into)
}

fn bytes(v: Value) -> Vec<u8> {
    serde_json::to_vec_pretty(&v).unwrap()
}

/// A fresh directory per test; never a fixed path.
fn scratch(tag: &str) -> PathBuf {
    static N: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!(
        "yames-store-{tag}-{}-{nanos}-{}",
        std::process::id(),
        N.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// Files in `dir` whose name contains `needle`.
fn named(dir: &Path, needle: &str) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.file_name().unwrap().to_string_lossy().contains(needle))
        .collect();
    v.sort();
    v
}

fn load(path: &Path) -> Option<HashMap<String, Value>> {
    read_with_fallback(path, de).result.ok()
}

#[test]
fn a_save_replaces_the_file_and_keeps_the_previous_one_as_bak() {
    let dir = scratch("rotate");
    let path = dir.join("settings.json");
    write_atomic(&path, &bytes(json!({"v": 1})), true).unwrap();
    assert!(!backup_path(&path).exists(), "nothing to keep on the first save");
    write_atomic(&path, &bytes(json!({"v": 2})), true).unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(2));
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bytes(json!({"v": 1})));
    assert!(!temp_path(&path).exists(), "the temp file is renamed, not left behind");
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn a_truncated_main_file_falls_back_to_the_bak() {
    let dir = scratch("truncated");
    let path = dir.join("settings.json");
    write_atomic(&path, &bytes(json!({"v": 1, "theme": "dark"})), true).unwrap();
    write_atomic(&path, &bytes(json!({"v": 2, "theme": "dark"})), true).unwrap();
    // What upstream's in-place `fs::write` left after a crash or a full disk.
    let full = fs::read(&path).unwrap();
    let torn = full[..full.len() / 2].to_vec();
    fs::write(&path, &torn).unwrap();

    let got = load(&path).expect("the .bak is loaded");
    assert_eq!(got["v"], json!(1));
    assert_eq!(got["theme"], json!("dark"));

    // The torn file is kept for diagnosis, and moved out of the way of saves.
    assert!(!path.exists());
    let kept = named(&dir, "settings.json.corrupt-");
    assert_eq!(kept.len(), 1, "{kept:?}");
    assert_eq!(fs::read(&kept[0]).unwrap(), torn);
    let log = fs::read_to_string(recovery_log_path(&path)).unwrap();
    assert!(log.contains("last good copy"), "{log}");

    // The next save writes a whole file and leaves the good .bak alone.
    let bak_before = fs::read(backup_path(&path)).unwrap();
    write_atomic(&path, &bytes(json!({"v": 3})), true).unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(3));
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bak_before);
    assert_eq!(fs::read(&kept[0]).unwrap(), torn);
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn a_write_interrupted_before_the_rename_leaves_the_original_intact() {
    for at in [CrashAt::MidTempWrite, CrashAt::BeforeRename] {
        let dir = scratch("interrupted");
        let path = dir.join("settings.json");
        write_atomic(&path, &bytes(json!({"v": 1})), true).unwrap();
        let before = fs::read(&path).unwrap();

        assert!(write_atomic_crashing(&path, &bytes(json!({"v": 2, "pad": "x".repeat(64)})), at).is_err());

        assert_eq!(fs::read(&path).unwrap(), before, "{at:?}: the original is untouched");
        assert_eq!(load(&path).unwrap()["v"], json!(1), "{at:?}");
        assert!(named(&dir, "corrupt").is_empty(), "{at:?}: nothing was damaged");
        // The leftover temp file does not get in the way of the next save.
        write_atomic(&path, &bytes(json!({"v": 3})), true).unwrap();
        assert_eq!(load(&path).unwrap()["v"], json!(3), "{at:?}");
        let _ = fs::remove_dir_all(dir);
    }
}

#[test]
fn a_crash_between_the_two_renames_loads_the_bak() {
    let dir = scratch("between");
    let path = dir.join("settings.json");
    write_atomic(&path, &bytes(json!({"v": 1})), true).unwrap();
    assert!(write_atomic_crashing(&path, &bytes(json!({"v": 2})), CrashAt::AfterBackup).is_err());
    assert!(!path.exists());
    assert_eq!(load(&path).unwrap()["v"], json!(1));
    // The next save writes the file and keeps the good .bak.
    write_atomic(&path, &bytes(json!({"v": 3})), true).unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(3));
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bytes(json!({"v": 1})));
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn a_failed_final_rename_puts_the_original_back() {
    let dir = scratch("rollback");
    let path = dir.join("settings.json");
    write_atomic(&path, &bytes(json!({"v": 1})), true).unwrap();
    write_atomic(&path, &bytes(json!({"v": 2})), true).unwrap();
    assert!(write_atomic_crashing(&path, &bytes(json!({"v": 3})), CrashAt::FinalRenameFails).is_err());
    assert_eq!(fs::read(&path).unwrap(), bytes(json!({"v": 2})), "the store file is not left missing");
    assert!(!temp_path(&path).exists(), "an ordinary failure cleans up");
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn an_unparsable_bak_alone_gives_defaults_and_keeps_the_broken_file() {
    let dir = scratch("bakonly");
    let path = dir.join("settings.json");
    let garbage = b"{\"v\": 1, \"the".to_vec();
    fs::write(backup_path(&path), &garbage).unwrap();

    // An error, which `build_inner` turns into the defaults, as for a first launch.
    assert!(read_with_fallback(&path, de).result.is_err());
    assert!(!path.exists(), "the load writes nothing in its place");
    let kept = named(&dir, "settings.json.bak.corrupt-");
    assert_eq!(kept.len(), 1, "{kept:?}");
    assert_eq!(fs::read(&kept[0]).unwrap(), garbage);

    // Saving the defaults afterwards does not overwrite the broken copy.
    write_atomic(&path, &bytes(json!({})), true).unwrap();
    write_atomic(&path, &bytes(json!({"v": 2})), true).unwrap();
    assert_eq!(fs::read(&kept[0]).unwrap(), garbage);
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn both_files_unparsable_gives_defaults_and_keeps_both() {
    let dir = scratch("bothbad");
    let path = dir.join("settings.json");
    fs::write(&path, b"{\"main").unwrap();
    fs::write(backup_path(&path), b"{\"bak").unwrap();

    assert!(read_with_fallback(&path, de).result.is_err());
    let main_kept = named(&dir, "settings.json.corrupt-");
    let bak_kept = named(&dir, "settings.json.bak.corrupt-");
    assert_eq!(main_kept.len(), 1);
    assert_eq!(bak_kept.len(), 1);
    assert_eq!(fs::read(&main_kept[0]).unwrap(), b"{\"main");
    assert_eq!(fs::read(&bak_kept[0]).unwrap(), b"{\"bak");
    let log = fs::read_to_string(recovery_log_path(&path)).unwrap();
    assert!(log.contains("starting from defaults"), "{log}");

    write_atomic(&path, &bytes(json!({"v": 1})), true).unwrap();
    write_atomic(&path, &bytes(json!({"v": 2})), true).unwrap();
    assert_eq!(fs::read(&main_kept[0]).unwrap(), b"{\"main");
    assert_eq!(fs::read(&bak_kept[0]).unwrap(), b"{\"bak");
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn a_missing_store_is_a_first_launch_and_logs_nothing() {
    let dir = scratch("fresh");
    let path = dir.join("settings.json");
    let loaded = read_with_fallback(&path, de);
    match loaded.result {
        Err(tauri_plugin_store::Error::Io(e)) => assert_eq!(e.kind(), std::io::ErrorKind::NotFound),
        other => panic!("expected NotFound as upstream, got {:?}", other.map(|_| ())),
    }
    assert_eq!(loaded.policy, SavePolicy::Rotate);
    assert!(!recovery_log_path(&path).exists());
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn without_rotation_a_save_does_not_touch_the_bak() {
    let dir = scratch("norotate");
    let path = dir.join("settings.json");
    fs::write(backup_path(&path), bytes(json!({"v": 0}))).unwrap();
    fs::write(&path, b"unreadable stand-in").unwrap();
    write_atomic(&path, &bytes(json!({"v": 1})), false).unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(1));
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bytes(json!({"v": 0})));
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn renames_retry_a_locked_destination_briefly_then_give_up() {
    use std::io::{Error, ErrorKind};
    let transient = |e: &Error| e.kind() == ErrorKind::PermissionDenied;

    let mut calls = 0;
    let mut pauses = vec![];
    let ok = retry(
        6,
        || {
            calls += 1;
            if calls < 3 {
                Err(Error::from(ErrorKind::PermissionDenied))
            } else {
                Ok(calls)
            }
        },
        transient,
        |n| pauses.push(n),
    );
    assert_eq!(ok.unwrap(), 3);
    assert_eq!(pauses, vec![1, 2]);

    let mut calls = 0;
    let err = retry(
        6,
        || -> std::io::Result<()> {
            calls += 1;
            Err(Error::from(ErrorKind::PermissionDenied))
        },
        transient,
        |_| {},
    );
    assert!(err.is_err());
    assert_eq!(calls, 6, "bounded");

    let mut calls = 0;
    let _ = retry(
        6,
        || -> std::io::Result<()> {
            calls += 1;
            Err(Error::from(ErrorKind::NotFound))
        },
        transient,
        |_| {},
    );
    assert_eq!(calls, 1, "other errors are not retried");

    // ERROR_ACCESS_DENIED, ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION.
    assert!(is_windows_lock_code(5) && is_windows_lock_code(32) && is_windows_lock_code(33));
    assert!(!is_windows_lock_code(2) && !is_windows_lock_code(112));
}

/// The vendored store must route its save and load through `durable`. Fails if
/// the vendored copy is replaced by a pristine upstream one.
#[test]
fn the_vendored_store_saves_and_loads_through_durable() {
    let src = include_str!("../vendor/tauri-plugin-store/src/store.rs");
    assert!(src.contains("self.persist.prepare(bytes)"));
    assert!(src.contains("self.persist.load_at_startup("));
    assert!(src.contains("store_inner.load_at_startup("));
    assert!(src.contains("job.run()"));
    assert!(!src.contains("fs::write("), "no in-place write left");
    assert!(!src.contains("fs::read("), "no unchecked read left");
}

#[test]
fn a_store_file_that_cannot_be_read_is_never_overwritten() {
    let dir = scratch("unreadable");
    let path = dir.join("settings.json");
    // Something at the path that exists and cannot be read as a file.
    fs::create_dir(&path).unwrap();
    fs::write(path.join("inside"), b"keep me").unwrap();
    fs::write(backup_path(&path), bytes(json!({"v": 1}))).unwrap();

    let persist = Persist::new(path.clone());
    // The .bak still gives this run its settings ...
    assert_eq!(persist.load_at_startup(de).unwrap()["v"], json!(1));
    assert_eq!(persist.policy(), SavePolicy::Refuse);
    // ... but no save replaces what could not be read, and the .bak stays.
    assert!(persist.prepare(bytes(json!({"v": 2}))).run().is_err());
    assert!(path.is_dir());
    assert_eq!(fs::read(path.join("inside")).unwrap(), b"keep me");
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bytes(json!({"v": 1})));
    let log = fs::read_to_string(recovery_log_path(&path)).unwrap();
    assert!(log.contains("will not be saved"), "{log}");
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn an_older_snapshot_never_overwrites_a_newer_one() {
    let dir = scratch("order");
    let path = dir.join("settings.json");
    let persist = Persist::new(path.clone());
    let _ = persist.load_at_startup(de);
    let older = persist.prepare(bytes(json!({"v": 1})));
    let newer = persist.prepare(bytes(json!({"v": 2})));
    newer.run().unwrap();
    older.run().unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(2));
    assert!(!backup_path(&path).exists(), "the dropped job wrote nothing");
    persist.prepare(bytes(json!({"v": 3}))).run().unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(3));
    assert_eq!(fs::read(backup_path(&path)).unwrap(), bytes(json!({"v": 2})));
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn reload_reads_the_file_alone_and_moves_nothing() {
    let dir = scratch("reload");
    let path = dir.join("settings.json");
    fs::write(&path, b"{\"torn").unwrap();
    fs::write(backup_path(&path), bytes(json!({"v": 1}))).unwrap();
    assert!(read_main(&path, de).is_err(), "no fallback mid-run");
    assert_eq!(fs::read(&path).unwrap(), b"{\"torn");
    assert!(named(&dir, "corrupt").is_empty());
    assert!(!recovery_log_path(&path).exists());
    let _ = fs::remove_dir_all(dir);
}

/// A damaged file that cannot be moved aside must not become the `.bak`.
#[cfg(unix)]
#[test]
fn a_damaged_file_that_cannot_be_moved_aside_is_not_rotated_into_the_bak() {
    use std::os::unix::fs::PermissionsExt;
    let dir = scratch("stuck");
    let path = dir.join("settings.json");
    fs::write(&path, b"{\"torn").unwrap();
    fs::write(backup_path(&path), bytes(json!({"v": 1}))).unwrap();
    // A read-only directory: files can be read, not renamed.
    fs::set_permissions(&dir, fs::Permissions::from_mode(0o555)).unwrap();
    let persist = Persist::new(path.clone());
    let got = persist.load_at_startup(de);
    let policy = persist.policy();
    fs::set_permissions(&dir, fs::Permissions::from_mode(0o755)).unwrap();
    if named(&dir, "corrupt").is_empty() {
        assert_eq!(got.unwrap()["v"], json!(1));
        assert_eq!(policy, SavePolicy::Replace);
    } else {
        // Running as root: the rename went through anyway; nothing to check.
        assert_eq!(policy, SavePolicy::Rotate);
    }
    let _ = fs::remove_dir_all(dir);
}

#[test]
fn a_store_reopened_while_its_last_write_is_pending_shares_one_writer() {
    let dir = scratch("reopen");
    let path = dir.join("settings.json");
    let first = Persist::new(path.clone());
    let _ = first.load_at_startup(de);
    let stale = first.prepare(bytes(json!({"v": 1})));
    // The store is closed and opened again; the new object saves first.
    let second = Persist::new(path.clone());
    let _ = second.load_at_startup(de);
    second.prepare(bytes(json!({"v": 2}))).run().unwrap();
    stale.run().unwrap();
    assert_eq!(load(&path).unwrap()["v"], json!(2), "the older object's snapshot is dropped");
    let _ = fs::remove_dir_all(dir);
}
