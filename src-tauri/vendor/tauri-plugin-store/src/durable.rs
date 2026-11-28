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
// - Renames and reads retry briefly on Windows when the file is held open by
//   another process (antivirus, indexer, backup). A store file that exists but
//   still cannot be read is never overwritten: saves are refused for the rest
//   of the run, so the next launch can read it.
// - Only the load at startup falls back to the `.bak`; `reload()` reads the
//   file alone, as upstream, so it cannot bring older values back mid-run.
// - The file is written outside the store's mutex (`Persist::prepare` under
//   the lock, `SaveJob::run` after it), so a `set` from the UI thread never
//   waits for an fsync. A job older than one already written is dropped.
//   Writes to one path are serialized process-wide, across store objects.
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
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex, OnceLock,
    },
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
    /// Not a crash: the last rename fails, and the error path runs as it would.
    FinalRenameFails,
}

/// Writes `bytes` to `path` crash-safely. `rotate` moves the current file to
/// `.bak` first; pass false when the current file is not known to be good.
pub fn write_atomic(path: &Path, bytes: &[u8], rotate: bool) -> io::Result<()> {
    write_steps(path, bytes, rotate, None, &mut false)
}

/// [`write_atomic`] that stops at `at` as if the process died there.
#[doc(hidden)]
pub fn write_atomic_crashing(path: &Path, bytes: &[u8], at: CrashAt) -> io::Result<()> {
    write_steps(path, bytes, true, Some(at), &mut false)
}

fn crash(at: CrashAt) -> io::Error {
    io::Error::other(format!("simulated crash at {at:?}"))
}

/// `told_bak`: a failed `.bak` refresh was already reported for this file; it
/// can repeat on every autosave, so it is reported once.
fn write_steps(
    path: &Path,
    bytes: &[u8],
    rotate: bool,
    crash_at: Option<CrashAt>,
    told_bak: &mut bool,
) -> io::Result<()> {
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
            Err(e) => {
                if !std::mem::replace(told_bak, true) {
                    report(path, &format!("could not refresh {}: {e}", bak.display()));
                }
            }
        }
    }
    if crash_at == Some(CrashAt::AfterBackup) {
        return Err(crash(CrashAt::AfterBackup));
    }

    let last = if crash_at == Some(CrashAt::FinalRenameFails) {
        Err(io::Error::other("simulated rename failure"))
    } else {
        rename_retrying(&tmp, path)
    };
    if let Err(e) = last {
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

fn read_retrying(file: &Path) -> io::Result<Vec<u8>> {
    retry(
        RENAME_ATTEMPTS,
        || fs::read(file),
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
    /// Read but did not parse; moved aside unless `moved` is false.
    Corrupt(crate::Error, bool),
}

fn read_one(file: &Path, store: &Path, deserialize: DeserializeFn) -> Read {
    let bytes = match read_retrying(file) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Read::Missing(e),
        Err(e) => return Read::Unreadable(e),
    };
    match deserialize(&bytes) {
        Ok(map) => Read::Parsed(map),
        Err(e) => {
            let kept = quarantine(file, store);
            let moved = kept.is_some();
            let kept = kept.map_or("left in place".to_string(), |p| {
                format!("kept as {}", p.display())
            });
            report(
                store,
                &format!("{} does not parse ({e}); {kept}", file.display()),
            );
            Read::Corrupt(crate::Error::Deserialize(e), moved)
        }
    }
}

/// What a save may do with the store file on disk.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SavePolicy {
    /// Move the current file to `.bak`, then replace it (it is known good, or
    /// absent).
    Rotate,
    /// Replace it without keeping it: it did not parse and could not be moved
    /// aside, so it must not become the `.bak`.
    Replace,
    /// Do not write: it exists but could not be read, and writing would lose it.
    Refuse,
}

/// What a load found.
pub struct Loaded {
    /// The settings, or the error upstream would have returned (a missing file
    /// stays `Io(NotFound)`, as before).
    pub result: crate::Result<HashMap<String, JsonValue>>,
    pub policy: SavePolicy,
}

/// Reads the store file, falling back to its `.bak` when the file is missing
/// or does not parse. Never writes the store file or its `.bak`.
pub fn read_with_fallback(path: &Path, deserialize: DeserializeFn) -> Loaded {
    let (main_err, policy, main_bad) = match read_one(path, path, deserialize) {
        Read::Parsed(map) => {
            return Loaded {
                result: Ok(map),
                policy: SavePolicy::Rotate,
            }
        }
        Read::Missing(e) => (crate::Error::Io(e), SavePolicy::Rotate, false),
        Read::Unreadable(e) => {
            report(
                path,
                &format!("cannot be read ({e}); settings will not be saved until the next launch"),
            );
            (crate::Error::Io(e), SavePolicy::Refuse, true)
        }
        Read::Corrupt(e, moved) => {
            let policy = if moved { SavePolicy::Rotate } else { SavePolicy::Replace };
            (e, policy, true)
        }
    };

    let bak = backup_path(path);
    let result = match read_one(&bak, path, deserialize) {
        Read::Parsed(map) => {
            let why = if main_bad { "was damaged or unreadable" } else { "is missing" };
            report(
                path,
                &format!("the file {why}; loaded the last good copy from {}", bak.display()),
            );
            Ok(map)
        }
        Read::Missing(_) | Read::Corrupt(..) | Read::Unreadable(_) => {
            if main_bad {
                report(path, "no readable copy left; starting from defaults");
            }
            Err(main_err)
        }
    };
    Loaded { result, policy }
}

/// Upstream's load, for `reload()`: the store file alone, no fallback, no
/// renames.
pub fn read_main(path: &Path, deserialize: DeserializeFn) -> crate::Result<HashMap<String, JsonValue>> {
    let bytes = read_retrying(path)?;
    deserialize(&bytes).map_err(crate::Error::Deserialize)
}

#[derive(Debug)]
struct WriterState {
    /// The newest job written; an older one arriving later is dropped.
    written: u64,
    policy: SavePolicy,
    /// A failed `.bak` refresh was already reported for this file.
    told_bak: bool,
}

/// One per file for the whole process, so every store object for a path (a
/// store closed and opened again while its last write is still running)
/// shares one writer and one generation count, and two writes never share the
/// temp file at once.
#[derive(Debug)]
struct Shared {
    next: AtomicU64,
    writer: Mutex<WriterState>,
}

fn shared_for(path: &Path) -> Arc<Shared> {
    static FILES: OnceLock<Mutex<HashMap<PathBuf, Arc<Shared>>>> = OnceLock::new();
    FILES
        .get_or_init(Default::default)
        .lock()
        .unwrap()
        .entry(path.to_path_buf())
        .or_insert_with(|| {
            Arc::new(Shared {
                next: AtomicU64::new(0),
                writer: Mutex::new(WriterState {
                    written: 0,
                    policy: SavePolicy::Rotate,
                    told_bak: false,
                }),
            })
        })
        .clone()
}

/// The store file's persistence state, held by the store.
#[derive(Debug, Clone)]
pub struct Persist {
    path: PathBuf,
    shared: Arc<Shared>,
}

impl Persist {
    pub fn new(path: PathBuf) -> Self {
        let shared = shared_for(&path);
        Self { path, shared }
    }

    /// The load at startup: falls back to `.bak` and sets what saves may do.
    /// Waits for a write already running for this file, so it never reads
    /// between that write's two renames.
    pub fn load_at_startup(&self, deserialize: DeserializeFn) -> crate::Result<HashMap<String, JsonValue>> {
        let mut w = self.shared.writer.lock().unwrap();
        let loaded = read_with_fallback(&self.path, deserialize);
        w.policy = loaded.policy;
        loaded.result
    }

    /// What saves may do now.
    pub fn policy(&self) -> SavePolicy {
        self.shared.writer.lock().unwrap().policy
    }

    /// Takes a snapshot to write. Cheap and never waits for a write; call it
    /// under the store's lock and run the job after releasing it.
    pub fn prepare(&self, bytes: Vec<u8>) -> SaveJob {
        SaveJob {
            path: self.path.clone(),
            bytes,
            generation: self.shared.next.fetch_add(1, Ordering::SeqCst) + 1,
            shared: self.shared.clone(),
        }
    }
}

/// One snapshot of the store, to be written by [`SaveJob::run`].
pub struct SaveJob {
    path: PathBuf,
    bytes: Vec<u8>,
    generation: u64,
    shared: Arc<Shared>,
}

impl SaveJob {
    /// Writes the snapshot, unless a newer one is already on disk. Jobs for one
    /// file run one at a time.
    pub fn run(self) -> crate::Result<()> {
        let mut w = self.shared.writer.lock().unwrap();
        if w.written >= self.generation {
            return Ok(());
        }
        match w.policy {
            SavePolicy::Refuse => {
                return Err(crate::Error::Io(io::Error::other(format!(
                    "{} could not be read at startup; not overwriting it",
                    self.path.display()
                ))))
            }
            policy => write_steps(
                &self.path,
                &self.bytes,
                policy == SavePolicy::Rotate,
                None,
                &mut w.told_bak,
            )?,
        }
        w.written = self.generation;
        w.policy = SavePolicy::Rotate;
        Ok(())
    }
}
