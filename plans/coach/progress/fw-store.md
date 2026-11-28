# fw-store: crash-safe settings.json, plus the F1/F2 test gaps (card #147)

Branch `fw-store` from `fixwave2` (4b7f680f). Worktree `/home/dgx-personal/projects/yames-fw-store`.
Source: `plans/coach/progress/fw-kept-settings-review.md` (in yames-fw-kept), findings F1 to F4.

## Commits

| Commit | What | Verdict |
|---|---|---|
| 8579336e | Vendor tauri-plugin-store 2.4.2 unchanged under `src-tauri/vendor/tauri-plugin-store`, `[patch.crates-io]` in `src-tauri/Cargo.toml` | setup |
| 52544c9f | F1 and F2 tests | KEPT (proven: each fails with its guard removed) |
| 0db8844d | Crash-safe save and `.bak` fallback (F3) | FIXED |
| 7574f0b5 | Fixes from review 1: write outside the store lock, never overwrite an unreadable file, reload without fallback, bad file never rotated into `.bak` | FIXED |
| 0e7eb461 | Fix from review 2: one writer per path across store objects | FIXED |

## F3: how saves work now
Everything is in `vendor/tauri-plugin-store/src/durable.rs`. The edits to `store.rs` are marked `Yames:`.

**Save:**
- Write `settings.json.tmp`, fsync it, rename `settings.json` to `settings.json.bak`, rename the tmp file over `settings.json`, then fsync the directory (Unix only).
- Renames and reads retry 6 times (5 to 80 ms) only on the Windows lock errors 5, 32 and 33.
- A failed final rename puts the original back.
- The snapshot is taken under the store mutex. The write runs after the mutex is released; autosave writes on `spawn_blocking`.
- An older snapshot never overwrites a newer one. Writes are ordered per path for the whole process.

**Startup load:**
- Reads `settings.json`. If it is missing or does not parse, reads `settings.json.bak`.
- A file that does not parse is renamed to `<name>.corrupt-<unix ms>`, so it is kept and never overwritten.
- Each event is reported once to stderr, to `tracing`, and to `settings.json.recovery.log`.
- A file that exists but can't be read makes the policy Refuse: no save this run, so the file survives to the next launch.
- A first launch (neither file present) behaves exactly as before.

**reload():** reads the main file only, as upstream does.

**Diagnostics channel:** Yames has no general one. `findings.rs` holds playing findings, and the session logs are per session. The recovery log and the `.corrupt-*` files are the trail.

## Evidence
`src-tauri/src/settings_store_durability.rs` has 16 tests, run by `cargo test --lib`:
- A truncated main file falls back to `.bak`.
- An interrupted write (mid-temp-write, and before the rename) leaves the original intact.
- A crash between the two renames loads `.bak`.
- An unparsable `.bak` alone, and both files unparsable, give defaults, and the broken files are kept byte for byte through later saves.
- An unreadable file is never overwritten.
- Older jobs are dropped, including across a store that was reopened.
- Rollback on a failed final rename.
- Retry bounds.
- A tripwire against a pristine upstream `store.rs`.

Mutation checks:
- Reverting `store.rs` to upstream fails the tripwire.
- Reverting each review fix fails its test: 4 of 4, plus 1 of 1 for the shared writer.

For F1 and F2, I removed `publish({ status: "unavailable" })` and `|| askTakeGate()`, and the new tests failed.

Gates: cargo test --lib 1429 passed, 0 failed, `tsc --noEmit` OK, full vitest (575 files, 54806 tests) OK, and `settings.spec.ts` plus `coach-settings.spec.ts` (25 tests) OK.

## Rust lines changed outside the vendored plugin
- `src-tauri/src/lib.rs`: three lines, `#[cfg(test)] mod settings_store_durability;`.
- `src-tauri/Cargo.toml`: the `[patch.crates-io]` block.
- `src-tauri/Cargo.lock`: tauri-plugin-store now comes from a path.

No change to commands, the engine or the audio callback. Settings are never saved on the audio callback. The calibration write-back (`commands.rs` ~1573) runs on the timing thread and only calls `set()`, which no longer waits for an fsync.

## For the owner
- **Behaviour change:** deleting `settings.json` no longer resets settings, because the `.bak` brings them back. To reset by hand, delete `settings.json.bak` too.
- **Refuse case:** when the file is locked at startup, changes made during that run are lost. This is logged only, with no UI notice.
- **Windows:** renames are not write-through (`MOVEFILE_WRITE_THROUGH`). NTFS keeps the rename atomic but may not make it durable at the moment the save returns. The temp name is fixed, which is safe because only one instance runs.
- **Untested here:** Windows, macOS and Android were not run. The code is the same on every platform except the directory fsync (Unix only) and the lock-code retry (Windows only).
