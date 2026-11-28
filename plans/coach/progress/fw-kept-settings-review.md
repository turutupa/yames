# fw-kept review: warm-up note names settings key

Reviewer: independent read-only review, 2026-11-27. Scope: 726ddba9, 870ac2a7, 78a4c352, 588dd57e and the fw-kept
tests (b4d2dc5f). Files: `src/ipc.ts:19-23`, `src/coach/warmupNoteNames.ts`, `src/test/parity/manifest.json:1766-1770`,
`src/containers/coach/WarmupNoteNamesRow.tsx`, `WarmupNoteNamesOffer.tsx`, and tauri-plugin-store 2.4.2 (`store.rs`).

**Verdict: MERGE.** Nothing found that loses or corrupts other settings, and nothing that saves without the player's press.
The findings below are LOW test gaps and one existing durability risk. None of them blocks the merge.

## How the Rust side works (checked in tauri-plugin-store 2.4.2 source)

- JS `load("settings.json")` and every Rust `app_handle.store("settings.json")` call get the **same** `Store`. `build_inner`
  returns the existing resource for that path, so the app has one in-memory map for the file.
- `Store::save` (the flush) cancels the pending debounced autosave, then runs `StoreInner::save` while holding the store
  mutex. `StoreInner::save` serializes the **whole** map and writes it with `fs::write`. The debounced autosave takes the
  same mutex and does the same thing.
- So a flush and a normal save can't interleave. Each write is a full, current snapshot, and the later one wins with a
  superset of the data. A flush can't drop another feature's key. All it does is write that feature's pending in-memory
  value about 100 ms early, which is harmless.

## Questions asked

| Question | Answer |
|---|---|
| Can concurrent saves from other features lose data? | No. There is one shared map, full-snapshot writes, and a mutex (see above). |
| Can the flush race a normal save? | No. The mutex serializes them, and `save()` cancels the pending debounce. |
| Old app version reading a file with the new key? | Safe. `load()` does `cache.extend(...)` and re-serializes the whole map, so unknown keys survive. The value is a plain string or `null`. |
| Downgrade then upgrade? | Safe for the same reason. The key comes back intact. |
| Crash mid-write? | Pre-existing risk, not new. See F3. |
| Is the save queue correct? | Yes. Saves are serialized through `writes`. The previous value comes from the confirmed snapshot inside the queue. The new value is published only after the flush. The `saving` flag is counted. |
| Rollback on failure? | Correct, and tested, when the rollback itself succeeds. The path where the rollback fails is untested (F1). |
| Anything saved without a press? | No. `saveWarmupNoteNames` has two callers: Row `onClick` and Offer `remember` (button `onClick`, with the Take gate). Typing "I use fixed do" only adds an offer turn (`askAnswerers.ts:71-79`). Skip only changes the turn's state. `readWarmupNoteNames`, `useWarmupNoteNames` and `WarmupOpeningNotes` only read. Only the main window renders Ask or the Notebook. |
| Do the tests fail on broken code? | Mostly yes. Mutation results are below. |

## Mutation results (run on a copy in /tmp, worktree untouched)

| Mutation | Caught? |
|---|---|
| Remove the rollback `storeSave(KEY, previous)` | yes (1 test) |
| Remove the queue (`writes.then` replaced by an immediate call) | yes |
| Drop `{ flush: true }` | yes (4 tests) |
| Publish the preference before the flush | yes (2 tests) |
| Accept any stored value as ready | yes |
| Swallow the save error (no rethrow) | yes |
| Cache a failed first read | yes (2 tests) |
| `saving` never turns off | yes (3 tests) |
| Row saves fixed-do on mount, with no press | yes (CoachNotebookGroup test) |
| Rollback failure no longer marks the key unavailable | **no** (F1) |
| Offer ignores the Take gate (`askTakeGate`) | **no** (F2) |

## Findings

### F1: LOW: the rollback-failure branch is untested
- `src/coach/warmupNoteNames.ts:74-78`
- Scenario: the flush fails, and then the rollback `storeSave(KEY, previous)` also fails, for example because the IPC is
  gone. The code publishes `status: "unavailable"`, so later edits are refused. No test reaches this branch, and deleting
  `publish({ status: "unavailable" })` leaves all 21 tests green.
- Also note: in this case the native in-memory map can still hold the unconfirmed value, so a later autosave of any other
  setting writes it to disk. On the next launch the player sees fixed-do even though the app told them "not saved". They
  did press for it, so the owner's rule holds, but the message is wrong. This is acceptable for an edge this rare.
- Fix: add a test where `set` rejects on the second call. It should expect the rejection, `status: "unavailable"`, and a
  later `save()` that rejects with no new `set`.

### F2: LOW: the Offer's Take gate is untested
- `src/containers/coach/WarmupNoteNamesOffer.tsx:15`
- Scenario: a regression drops `|| askTakeGate()`. "Remember" could then store a setting while a Take is running, and the
  whole `src/containers/coach` suite (1511 tests) stays green.
- Fix: in `WarmupNoteNamesOffer.test.tsx`, make the take gate return true, click Remember, and expect `save` not called
  and the turn still in `offer`.

### F3: INFO, pre-existing: settings writes aren't atomic
- tauri-plugin-store 2.4.2 `store.rs:292-297` (`fs::write`, which truncates and then writes) and `store.rs:221-226`
  (`let _ = store_inner.load()`, which ignores a deserialize error).
- Scenario: power loss or a full disk during any settings write leaves a torn `settings.json`. The next launch silently
  starts from defaults, and the first autosave overwrites the remains, so every setting is lost. This was already true of
  every autosave. The flush adds one write per press, which barely changes the exposure. It is not caused by this change.
- Fix (separate card, not for this merge): write to a temp file, fsync, then rename. That needs a plugin patch or fork,
  or a startup check that backs up `settings.json` before load and restores it if parsing fails.

### F4: INFO: Forget stores `null` instead of deleting the key
- `src/coach/warmupNoteNames.ts:70,75`: `saveWarmupNoteNames(null)` and a rollback to a key that was never set both leave
  `"coach.warmupNoteNames": null` in the file.
- Harmless: the reader treats `null` like a missing key, old versions ignore it, and the parity manifest lists the key.
  Noted only so nobody later "fixes" the reader to reject `null`, which would mark every player who pressed Forget as
  unavailable.

## Tests run
`nice npx vitest run` on warmupNoteNames.test.tsx, WarmupNoteNamesOffer.test.tsx, CoachNotebookGroup.test.tsx,
askAnswerers.test.ts and parity/surface.test.ts: 5 files, 311 tests, all passed.
