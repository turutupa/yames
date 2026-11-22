# c3d3b: what "offer the router" needs on the app side (Rust, ipc, the loader), dark

Branch `coach-c3d3b` from `coach` 5bf5ca00. `ROUTER_OFFERED` stays false; `ROUTER_LANGS` untouched (c3d3bu's).

## Done

1. **Contract** (85e9db66, `/tmp/coach-orch/s11/c3d3b-contract.md`): `ModelStatus.router: RouterStatus | null`
   (null = not offered), `ROUTER_TIER`, `ROUTER_UNLOAD_BUSY_MS`, `startRouterDownload` / `pauseRouterDownload` /
   `discardRouterDownload` / `removeRouter`, `DownloadComplete.component`.
2. **Download through the existing path**: `start_download` component "router" -> `fetch_router_in`
   (`models/router/`, URL-keyed part, free-space check, `curl_fetch`, then `finish_brain_part`: exact size,
   SHA-256, marker with the hash, rename). No voices after it. `pinned_download_when(offered, ..)` is the pure
   gate. `router_whole_in` (pinned size + marker recording the pinned hash and tier) is what may load:
   a part, a wrong size, a wrong hash, a hand-placed file never load. `ROUTER_SHA256_CHECKED_BEFORE_LOAD = true`.
   Discard (`discard_partial` "router") and Remove (`delete_models` tier "router": unloads only a resident
   router, then removes the folder).
3. **Pin**: `ROUTER_ARTIFACT` = 1,834,426,208 bytes, SHA-256 ae6c7980...703d, `catalogue_version`
   `cv1-f62e7d931c557043`: computed from the snapshot d01b3b8c's choice prefix and grammar and from this
   branch's, **equal** (`~/scratch/coach-c3d3b/cv.ts`, job `coach-c3d3b-cv2`). `routerPin.test.ts` pins it.
   URL = `ROUTER_URL_PLACEHOLDER` (`https://router-url-not-set.invalid/yames-router-1.7b-q8_0.gguf`);
   `router_offered()` is false while the URL is the placeholder, and a test holds it.
4. **Dark**: `router_offered()` false -> status null, download refused, `locate_router` reads nothing.
5. **Stored choice + warm-read F5** (e8675027, `/tmp/coach-orch/s11/c3d3b-loader.md`): the loader's
   `CoachChoice` includes "router"; residency named by Rust's `modelRole`; `snapshot.router` row state.
6. **L4 not done**: it lives in `load_model_as` (the warm-up path under review): left alone.

## Gates

- `coach-c3d3b-testrust1` (`npm run test:rust`): 1316 passed, 0 failed.
- `coach-c3d3b-rustllm1` (coach-llm `coach::` with the b2d GGUF as `YAMES_TEST_ROUTER_GGUF`): 65 passed.
- `coach-c3d3b-tsc1`, `coach-c3d3b-tsc2`: clean.
- `coach-c3d3b-vitest1` (routerPin, routerModel): 53 passed. `coach-c3d3b-vitest2` (coachLoader,
  useCoachDownload.brainTier, routerPin, containers/main-window, containers/settings): 62 files, 1030 passed.

## To turn `ROUTER_OFFERED` on (Rust side)

The real URL in `ROUTER_ARTIFACT` (the relay, after the owner's word and the upload), `ROUTER_OFFERED = true`,
the warm-up path's open findings (F1-F4, F6) fixed and the probe run with the router loaded.
