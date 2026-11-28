// Yames: crash-safe persistence for the store file. Not part of upstream
// tauri-plugin-store 2.4.2; see the `[patch.crates-io]` note in
// src-tauri/Cargo.toml and Personal board card #147.
//
// Upstream `StoreInner::save` wrote the file in place with `fs::write`, which
// truncates and then writes, and `build_inner` ignored a file it could not
// parse. A crash or a full disk mid-write left a torn file, the next launch
// started from defaults, and its first autosave wrote over what was left.
//
// Here:
// - A save writes `<file>.tmp` in the same directory, fsyncs it, moves the
//   current `<file>` to `<file>.bak`, then renames the temp file over `<file>`
//   and fsyncs the directory (on Unix; Windows has no directory handle to
//   sync). A crash at any point leaves either the old `<file>`, or the old
//   copy as `<file>.bak` with no `<file>`; both load the last good settings.
// - A load reads `<file>`; when it is missing or does not parse, it reads
//   `<file>.bak`. A file that does not parse is renamed aside to
//   `<name>.corrupt-<unix ms>` so later saves never overwrite it, and the event
//   is written once to stderr, to `tracing`, and to `<file>.recovery.log` next
//   to the store.
// - Renames retry briefly on Windows when the destination is held open by
//   another process (antivirus, indexer, backup).
//
// Same code on Linux, Windows, macOS, Android and iOS. Saves run on the
// thread that calls `Store::save` or on the autosave task, never on the audio
// callback.

use crate::DeserializeFn;
use serde_json::Value as JsonValue;
use std::{
    collections::HashMap,
    ffi::OsString,
    fs::{self, File, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

/// `<file>` + `suffix`, in the same directory.
pub fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name: OsString = path.file_name().map(Into::into).unwrap_or_default();
    name.push(suffix);
    path.with_file_name(name)
}

/// The last good copy kept next to the store file.
pub fn backup_path(path: &Path) -> PathBuf {
    sibling(path, ".bak")
}

/// The temp file a save writes before renaming it over the store file.
pub fn temp_path(path: &Path) -> PathBuf {
    sibling(path, ".tmp")
}

/// Where recoveries are recorded, one line each.
pub fn recovery_log_path(path: &Path) -> PathBuf {
    sibling(path, ".recovery.log")
}

/// A point inside [`write_atomic`] where a test can stop it, as a crash would:
/// the function returns at once and cleans nothing up.
#[doc(hidden)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CrashAt {
    /// Half of the bytes are in the temp file, nothing synced or renamed.
    MidTempWrite,
    /// The temp file is complete and synced; nothing renamed yet.
    BeforeRename,
    /// The old file has become the `.bak`; the temp file is not yet renamed.
    AfterBackup,
}

/// Writes `bytes` to `path` crash-safely. `rotate` moves the current file to
/// `.bak` first; pass false when the current file is not known to be good.
pub fn write_atomic(path: &Path, bytes: &[u8], rotate: bool) -> io::Result<()> {
    write_steps(path, bytes, rotate, None)
}

/// [`write_atomic`] that stops at `at` as if the process died there.
#[doc(hidden)]
pub fn write_atomic_crashing(path: &Path, bytes: &[u8], at: CrashAt) -> io::Result<()> {
    write_steps(path, bytes, true, Some(at))
}

fn crash(at: CrashAt) -> io::Error {
    io::Error::other(format!("simulated crash at {at:?}"))
}

fn write_steps(path: &Path, bytes: &[u8], rotate: bool, crash_at: Option<CrashAt>) -> io::Result<()> {
    let dir = path.parent().expect("invalid store path");
    fs::create_dir_all(dir)?;
    let tmp = temp_path(path);

    let written = (|| {
        let mut file = File::create(&tmp)?;
        if crash_at == Some(CrashAt::MidTempWrite) {
            file.write_all(&bytes[..bytes.len() / 2])?;
            return Err(crash(CrashAt::MidTempWrite));
        }
        file.write_all(bytes)?;
        file.sync_all()
    })();
    if let Err(e) = written {
        if crash_at.is_none() {
            // Disk full or similar: the original is untouched; free the space.
            let _ = fs::remove_file(&tmp);
        }
        return Err(e);
    }
    if crash_at == Some(CrashAt::BeforeRename) {
        return Err(crash(CrashAt::BeforeRename));
    }

    let bak = backup_path(path);
    let mut rotated = false;
    if rotate && path.exists() {
        match rename_retrying(path, &bak) {
            Ok(()) => rotated = true,
            // The original is still in place and the rename below replaces it
            // atomically; only the .bak stays one save older.
            Err(e) => report(path, &format!("could not refresh {}: {e}", bak.display())),
        }
    }
    if crash_at == Some(CrashAt::AfterBackup) {
        return Err(crash(CrashAt::AfterBackup));
    }

    if let Err(e) = rename_retrying(&tmp, path) {
        if rotated {
            // Put the old file back so the store file is not left missing.
            let _ = rename_retrying(&bak, path);
        }
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }
    sync_dir(dir);
    Ok(())
}

#[cfg(unix)]
fn sync_dir(dir: &Path) {
    // Makes the renames themselves durable. Best effort: some filesystems
    // refuse to fsync a directory, and the data file is already synced.
    if let Ok(d) = File::open(dir) {
        let _ = d.sync_all();
    }
}

#[cfg(not(unix))]
fn sync_dir(_dir: &Path) {}

/// Windows error codes that mean "someone else has the file open right now":
/// ERROR_ACCESS_DENIED, ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION.
#[doc(hidden)]
pub fn is_windows_lock_code(code: i32) -> bool {
    matches!(code, 5 | 32 | 33)
}

fn is_transient(e: &io::Error) -> bool {
    cfg!(windows) && e.raw_os_error().is_some_and(is_windows_lock_code)
}

const RENAME_ATTEMPTS: u32 = 6;

/// Runs `op` up to `attempts` times while it fails with an error `transient`
/// accepts, calling `pause(n)` between tries.
#[doc(hidden)]
pub fn retry<T>(
    attempts: u32,
    mut op: impl FnMut() -> io::Result<T>,
    transient: impl Fn(&io::Error) -> bool,
    mut pause: impl FnMut(u32),
) -> io::Result<T> {
    let mut n = 1;
    loop {
        match op() {
            Err(e) if n < attempts && transient(&e) => {
                pause(n);
                n += 1;
            }
            other => return other,
        }
    }
}

fn rename_retrying(from: &Path, to: &Path) -> io::Result<()> {
    // 5 + 10 + 20 + 40 + 80 ms at most, and only on Windows lock errors.
    retry(
        RENAME_ATTEMPTS,
        || fs::rename(from, to),
        is_transient,
        |n| std::thread::sleep(Duration::from_millis(5 << (n - 1))),
    )
}

fn unix_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

/// Records a recovery event: stderr, `tracing`, and one line in
/// `<file>.recovery.log`.
fn report(path: &Path, message: &str) {
    eprintln!("[store] {}: {message}", path.display());
    tracing::warn!("store {}: {message}", path.display());
    if let Ok(mut log) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(recovery_log_path(path))
    {
        let _ = writeln!(log, "{} {message}", unix_ms());
    }
}

/// Moves an unparsable file aside so no later save can overwrite it.
fn quarantine(file: &Path, store: &Path) -> Option<PathBuf> {
    let stamp = unix_ms();
    let mut target = sibling(file, &format!(".corrupt-{stamp}"));
    let mut n = 1;
    while target.exists() {
        target = sibling(file, &format!(".corrupt-{stamp}-{n}"));
        n += 1;
    }
    match rename_retrying(file, &target) {
        Ok(()) => Some(target),
        Err(e) => {
            report(store, &format!("could not move {} aside: {e}", file.display()));
            None
        }
    }
}

enum Read {
    Parsed(HashMap<String, JsonValue>),
    Missing(io::Error),
    /// Unreadable for a reason other than "not found"; left where it is.
    Unreadable(io::Error),
    /// Read but did not parse; moved aside.
    Corrupt(crate::Error),
}

fn read_one(file: &Path, store: &Path, deserialize: DeserializeFn) -> Read {
    let bytes = match fs::read(file) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Read::Missing(e),
        Err(e) => return Read::Unreadable(e),
    };
    match deserialize(&bytes) {
        Ok(map) => Read::Parsed(map),
        Err(e) => {
            let kept = quarantine(file, store);
            let kept = kept.map_or("left in place".to_string(), |p| {
                format!("kept as {}", p.display())
            });
            report(
                store,
                &format!("{} does not parse ({e}); {kept}", file.display()),
            );
            Read::Corrupt(crate::Error::Deserialize(e))
        }
    }
}

/// What a load found.
pub struct Loaded {
    /// The settings, or the error upstream would have returned (a missing file
    /// stays `Io(NotFound)`, as before).
    pub result: crate::Result<HashMap<String, JsonValue>>,
    /// False when the store file exists but could not be read, so the next save
    /// must not move it into `.bak`.
    pub rotate_on_save: bool,
}

/// Reads the store file, falling back to its `.bak` when the file is missing
/// or does not parse. Never writes the store file or its `.bak`.
pub fn read_with_fallback(path: &Path, deserialize: DeserializeFn) -> Loaded {
    let main_err = match read_one(path, path, deserialize) {
        Read::Parsed(map) => {
            return Loaded {
                result: Ok(map),
                rotate_on_save: true,
            }
        }
        Read::Missing(e) => (crate::Error::Io(e), true, false),
        Read::Unreadable(e) => {
            report(path, &format!("cannot be read ({e})"));
            (crate::Error::Io(e), false, true)
        }
        Read::Corrupt(e) => (e, true, true),
    };
    let (main_err, rotate_on_save, main_bad) = main_err;

    let bak = backup_path(path);
    let result = match read_one(&bak, path, deserialize) {
        Read::Parsed(map) => {
            let why = if main_bad { "was damaged" } else { "is missing" };
            report(
                path,
                &format!("the file {why}; loaded the last good copy from {}", bak.display()),
            );
            Ok(map)
        }
        Read::Missing(_) | Read::Corrupt(_) | Read::Unreadable(_) => {
            if main_bad {
                report(path, "no readable copy left; starting from defaults");
            }
            Err(main_err)
        }
    };
    Loaded {
        result,
        rotate_on_save,
    }
}
