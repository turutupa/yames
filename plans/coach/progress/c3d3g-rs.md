# c3d3g-rs: the router's download path, the review's findings 1-4 and 6 (dark)

Branch `coach-c3d3b` from df7d2a66. Work list: `/tmp/coach-orch/s11/c3d3b-review.md`. `ROUTER_OFFERED` stays
false; with it false every stock behaviour is as before (the existing tests pass unchanged).

## Done (one commit per finding)

1. **F1 (MEDIUM), bb9407fe**: the router's row never sticks at "running".
   - Rust: `DownloadEvents` carries the thread's `component` and adds it to every payload that has none (the two
     early failures, every completion: "brain", "router", "voice" for a repair; a progress event's own component
     is kept). `download_event_current`: a router transfer's events are sent until a newer ROUTER download starts
     (`ROUTER_GENERATION`, set in `DownloadControl::new`), so a router displaced by a stock start still sends its
     pause. Stock and voice events: unchanged (dropped once any newer download starts).
   - Frontend: `useCoachDownload` files router events before the stock generation floor; `handleStartDownload`
     refuses a stock download while the router's runs (`coachRouterDownloadRunning()`, new in `coachLoader.ts`):
     REFUSE, as the stock tiers refuse each other today (their buttons are disabled while one runs). The hook
     returns `routerDownloading`; `MainWindow.tsx:3108` passes `modelDownloading={coach.modelDownloading ||
     coach.routerDownloading}` to Settings, so its stock buttons (tiers, Update brain, Download voices, Remove
     models) are disabled while the router downloads. The wizard is not touched: the hook refuses for it.
   - Tests: `every_download_event_names_its_component`, `which_download_events_are_current` (Rust);
     `src/hooks/useCoachDownload.router.test.tsx` (refusal; displaced pause reads "paused" with its bytes and the
     stock rows keep their Download; the early failure lands on the router's row).
2. **F2 (LOW-MEDIUM), c8719a0f**: `useVoicePrompt` ignores a success with `component` or `tier` "router". Test in
   `useVoicePrompt.test.ts`.
3. **F3 (LOW), 44dbfd41**: `delete_models` tier "router" and `discard_partial` "router" answer Err ("the router is
   not offered by this build"), touching nothing, while not offered, as the stock path errs on an unknown tier;
   `delete_models` checks before it stops or unloads anything. No-tier "Remove models" unchanged. Test through
   `delete_router_when` / `discard_router_when` with `offered` a parameter.
4. **F4 (LOW), 2903b432**: `settle_router_marker` (the stock `settle_verified_marker` body, now
   `settle_verified_marker_for`) under the adoption lock at the next status read (offered only) and download start.
   No re-hash needed: the record beside the part is written only after the SHA-256 matched and is believed only for
   weights of the size it records; `router_whole_in` still checks size, tier and hash. Test
   `a_stop_between_the_two_renames_is_settled_not_fetched_again`.
5. **F6 (LOW), 55d54773**: `clear_non_file` removes a folder or link at `models/router/model.bin` (the link, never
   its target) in `fetch_router_in`. Test `a_folder_at_model_bin_is_cleared_and_the_download_finishes`.

## ipc.ts

No shape change: `DownloadComplete.component` already existed; its doc now says it is on every completion
("brain", "router", "voice"). No new wrapper.

## Open

- **F5** (left, as asked): `delete_models("router")` cancels a running router download without waiting for it
  (Windows: curl's open part can make `remove_dir_all` fail part-way). The stock path does the same and the UI
  refuses Remove while it downloads. Fix when wanted: `wait_for_transfers_of("router", url)` before deleting.
- Switch-on blockers left from the review: the real URL, the tripwire tests, Settings showing "Off" while the router
  is chosen (UI, c3d3g-ui's).

## Gates

All at 55d54773 (the code head; this note only after it):
- `coach-c3d3grs-testrust1` (`npm run test:rust`): 1323 passed, 0 failed, 4 ignored; the five new tests ran.
- `coach-c3d3grs-tsc1`: clean.
- `coach-c3d3grs-vitest2` (`src/hooks/`, routerPin, `src/containers/main-window/`, `src/containers/settings/`,
  useVoicePrompt, parity surface): 88 files, 2435 passed. (`coach-c3d3grs-vitest1`, at bb9407fe: 66 passed.)
- Existing tests: none edited except `tag_download_event`'s one call site (a third argument, "brain").
