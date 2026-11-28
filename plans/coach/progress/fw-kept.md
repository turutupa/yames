# fw-kept: Astra's changes the validator judged good (fix wave, 2026-11-27)

Branch `fw-kept` (from `fixwave` = ee3b999c). Worktree `/home/dgx-personal/projects/yames-fw-kept`. Not pushed, not merged.

## Verdicts

| Commit(s) | Verdict | Proof (fails without it) |
|---|---|---|
| `c3a28c88`, `ec50868a` play-along + Path preview | KEPT | New `useSessionRun.listen.test.tsx` case: a play-along that runs to its end (jam-ended) saves nothing (`save_attempt`, `save_path_take`, path state unchanged), asks for no input, stays on the ready screen; only `actions.go()` starts a Take, with its schedule loaded before `set_playing`. Fails if the play-along stops listening for its end. Astra's own 4 cases cover full-Take range/pitches, no schedule while it plays, beginner-only, failed gate falls back. `ec50868a`: `tests/layout/listen.spec.ts` "a beginner who chose Just play…" fails with the label reverted (checked in job 4640). All 15 locales: `playAlongPlain` has no grading words. |
| `726ddba9`, `870ac2a7`, `78a4c352`, `588dd57e` fixed-do names | KEPT, settings store: needs an independent review | New: the v1.2.2 settings fixture loads as letter names with no write, and save, reopen and Forget change only `coach.warmupNoteNames` (`warmupNoteNames.test.tsx`). New `warmupNoteNames.locales.test.ts`: every locale's example names `fixedDoNoteName`'s Do, Re, Mi in order, and C, D, E (fails on `78a4c352^` for fr, ja, ko, pt-BR, ru, vi). Removing the `flush` save in `storeSave` fails 4 tests. Removing the manifest entry (`870ac2a7`) fails the parity test "has added a key only on purpose". |
| `9b1553a0` Ask click counts | FIXED | Reverting `router.ts` or `en.json` fails its 3 cases. Defect: "one click per beat" and "one click a beat" did nothing while "1 click per beat" worked (only the plural phrases were listed). Fixed in `4a3af0be`, with 3 test rows. 2 of them fail without the fix. |
| `021b9858` tab note lights | KEPT (+ test infra fix) | `TabStage.render.test.tsx` now loads in a worktree: `vitest.config.ts` allows the real `node_modules` folder (the cause was Vite refusing a `?url` import through the symlink, not the code). The suite had no test of the lights, so it passed with the fix reverted. New case: light a whole pass, zoom, stop. With `021b9858`'s TabStage change reverted it fails ("a group was lit between two reads"). |
| `95a587d1` 30 fps at draw time | KEPT | Reverting `scheduler.ts` fails 4 of its new unit tests. `stage.spec.ts` (both 30 fps specs) passes. |
| `e7f45a0c` rapid replay | KEPT | Reverting `useListenDemo.ts` + `useWatch.ts` fails 4 tests (replay during a stop; Start Take gets the input at once when stopping or stopped; useWatch forwards the key). |

## Gates (all through the queue, low priority)

- Job 4638: `tsc --noEmit` OK. Full vitest: 572 files (571 passed, 1 skipped), 54,786 tests passed, 20 skipped, 0 failed. TabStage.render now runs.
- Job 4640: Playwright layout specs listen, stage, notebook, coach-settings, songs-stage, songs-seek, songs-room, session, paths-prereq: 206 passed. Then the `ec50868a` revert check: 1 failed as expected, file restored.
- No Rust, audio callback or engine line was touched on this branch.

## Settings-store lines for independent review

- `src/ipc.ts` 19-23: `storeSave(key, value, options?: { flush })`, where `flush` calls `store.save()` (store opened with `autoSave: true`).
- `src/coach/warmupNoteNames.ts` (whole file, 90 lines): key `coach.warmupNoteNames`. Accepts only `"fixed-do"` or null/absent. Any other value is "unavailable" and never overwritten. Saves are serialized. After a failed flush, the previous value is written back with no flush.
- `src/test/parity/manifest.json` 1766-1770: the key in the settings contract (read and written, settings.json).
- Callers: `WarmupNoteNamesRow.tsx` (Notebook, Settings → Coach: Use fixed-do / Forget), `WarmupNoteNamesOffer.tsx` (Ask: Remember).

## Left for the owner

- Nothing blocking. Translations of the play-along and warm-up lines are machine-written (see `plans/coach/LOCALES-UNREAD.md`).
