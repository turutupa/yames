# c3d3a: the app can load the trained router (Rust and the logic; nothing visible)

Branch `coach-c3d3a` from `coach` (`bde3c306`). Logs `/tmp/coach-c3d3a/`. Brief: `NEXT-LEGS-s8.md` "c3d3a".
**R**: every Rust line goes to the independent reviewer. Nothing here touches the audio callback, the
engine or the queue between them (`engine.rs`, `BeatQueue`, `song.rs` are not opened).

## The load path today (as found)

1. TS: `coachLoader.ts` (`reconcile()`) calls `loadCoachModel(tier)` once the startup gate passed, never
   while `isPlaying`, never while `coachLoadGate` (a Path Session) holds; a load in flight runs on.
2. `commands::load_coach_model(tier)` → `models::locate_brain(tier)` (models/brain/<tier>/model.bin + its
   marker) → `spawn_blocking` → `models::load_and_record(dir, ..)` (residency lock) →
   `coach::load_model(handle, path, family, fallback_name)`.
3. `coach::load_model`: family must be `qwen3`; fingerprint (path, len, mtime) equal → `Ok(true)`; one
   loader at a time (`status.loading` CAS); a resident worker is sent `Job::Reload` (new `LlamaModel` on
   the same thread, the context rebuilt, swapped in only on success); else `LlmWorker::spawn`. Then
   `engine.llm`, `fingerprint`, `publish(name)`.
4. The worker (`coach::llm::run`): one thread, demoted once, owns backend, model, context (2 sequences,
   unified KV), `resident` (seq 0 token LCP), `AskPrefix` (seq 1) and `GrammarCache`. All four are
   declared inside the per-model loop, so a `Reload` drops them with the context.

## The callers that ask "is a model ready" (every one)

Rust: `coach::generate` (every `coach_generate` kind: tip, greeting, report, summary, chat, drill),
`coach::ask` (choice and prose), `coach::tips_use_model` (Settings' copy, via capabilities).
TS: `asksUseModel` and `proseUsesModel` (`src/coach/ask/model.ts`, from `askModelTurn.ts`);
`modelMaySpeak` (`usePracticeHistory.ts`: tips and drill lines in `useToolCoach.ts`); the ungated
`coachGenerate("report")` in `useSegmentCoach.ts` and `HearItWorkStep.tsx`, `coachGenerate("summary")` in
`usePracticeHistory.ts` (they rely on Rust's template fallback); `coachStatus.ts` (Settings' line).

## Decisions as built (the orchestrator's five, with my readings)

1. **Role of the resident model.** `coach::ModelRole { Stock, Router { catalogue } }`, held on
   `CoachEngine` beside the fingerprint and mirrored lock-free in `CoachStatus`. The router is loaded by
   the same `load_model` path (`load_model_as(.., role)`), alone (one worker, one model). Same file with
   another role is a reload (so the prefix cache and the warm state follow the role too).
   *Router beside a stock model (not this leg), for the owner:* `LlmWorker` would hold two `LlamaModel`s
   on its one thread (one backend: `LlamaBackend::init()` is a one-shot), each with its own context
   (KV, about 450 MB for the 0.6B at 4096 cells, 2 sequences) and its own `AskPrefix`/`GrammarCache`;
   `Job::Ask` would name the model; memory is the sum (4B 2.5 GB + 0.6 GB + both KV); a Take's cancel and
   the single-thread queue already serialise them, so the click sees no new concurrency; loads become
   two independent fingerprints, and Off unloads both.
2. **What it may be asked: one function each side.**
   - Rust (the guarantee): `coach::model_may(role, Use) -> bool`, `Use = Generate(GenKind) | AskChoice |
     AskProse`. Router: only `AskChoice`, and only when the request's `catalogueVersion` equals the
     version the router learnt. `generate` with the router resident takes the template without touching
     the worker; `ask` prose → `noModel`; a choice with a missing or other version → `noModel`.
     Table test over every `GenKind`, both Ask modes and every role (none, stock, router).
   - TS (so the paths behave exactly as Off, not "asked and refused"): `modelMay(use, caps, lang)` in a
     new `src/coach/ask/router.ts`; `asksUseModel`, `proseUsesModel` and `modelMaySpeak` read it. Caps gain
     `modelRole: "stock" | "router" | null` and `routerCatalogue: string | null`. The language switch for
     the router is `ROUTER_LANGS` (empty) beside `MODEL_LANGS`; `asksUseModel` reads `ROUTER_LANGS` when the
     role is router (no `BrainTier` value is added: the selector's row and the stored choice are c3d3b's).
     Table test over every kind × off / standard / full / router.
3. **The artifact.** `models::ROUTER_OFFERED = false`; `models::ROUTER_ARTIFACT: RouterArtifact {
   artifact: BrainArtifact { tier: "router", url, bytes, sha256 }, catalogue_version }`, **beside**
   `BRAIN_ARTIFACTS`, not inside the array: every iterator over that array classifies stock weights by
   size, adopts legacy brains and pins the stock downloads (ms2's store), and a 610 MiB entry in it would
   change those answers. URL of the Release asset's shape
   (`https://github.com/turutupa/yames/releases/download/router-<catalogue>/yames-router-0.6b-q8_0.gguf`),
   `sha256: None`, `bytes: 0`, `catalogue_version: ""` until there is a file: a test holds that
   `ROUTER_OFFERED` cannot be true with any of those empty. `pinned_download` still refuses "router".
   Nothing lists (`check_model_status` unchanged), downloads or loads it. Its folder will be
   `models/router/` (outside `models/brain/`, so the brain store's adoption and Remove never touch it).
   **The catalogue version** is computed in TS, `routerCatalogueVersion()` in `router.ts`: a 64-bit FNV-1a
   of `choicePrefix(toolCatalogue(COACH_TOOLS), EVAL_CARDS)` + `\u0000` + the full (un-narrowed)
   `choiceGrammar(...)`, as `cv1-<16 hex>`: exactly what `coach-eval.mjs prompt` writes for training, so
   pg1's prompt or grammar change moves it by itself. Sent on every choice request (`catalogueVersion`);
   `asksUseModel` also refuses a router whose `routerCatalogue` differs. `TOOL_CATALOGUE_VERSION` (the
   hand-bumped 1) is left as it is.
   **Development override: debug builds only** (`cfg!(debug_assertions)`, so `npm run tauri dev` and the
   test binaries, never a release build): `YAMES_DEV_ROUTER_GGUF=<path>` (and optionally
   `YAMES_DEV_ROUTER_CATALOGUE=<version>`; unset, the version is `"dev"`, which no app request carries, so
   the app loads it but Ask never asks it: the honest default for a file whose catalogue nobody stated) makes `load_coach_model("router")` load that file. The probe (a release binary) takes
   its own flag `--router` with `--gguf`, and the tests their own `YAMES_TEST_ROUTER_GGUF`.
4. **Warm once after the load.** `Job::Warm` on the worker: one throwaway Ask-shaped decode (a short
   fixed head and tail, a multi-token prompt batch then single-token steps, under a small fixed GBNF, the
   choice path's greedy sampler), the prefix cache forgotten after, before `load_model_as` publishes the
   role and returns. Cancel: a warm-up epoch (`coach::cancel_warm_up()`, also reached by
   `cancel_generation(WARM_UP_GENERATION_ID)` so no new command); any cancel after the load began stops it
   between chunks / tokens; a cancelled warm-up still leaves the router loaded (the first turn pays the
   cold start, inside its own 8 s or it times out to the rule-made answer). TS: `coachLoader` calls it
   when a Take starts or a Path Session's gate closes while a load is in flight. No new load starts in
   either (the loader's existing rules, reused).
5. **The prefix cache keyed on the model.** Already structural (the cache lives with the context and
   dies with it on a reload); made explicit: the worker numbers each model it loads, `AskPrefix` keeps
   the number its tokens were decoded under and `holds()` compares both. Test: same file as stock then
   as router → the first router turn's `prefixCached` is false.

## Hunks (Rust)

- `coach.rs`: `ModelRole`, `ModelUse`, `model_may`; `CoachStatus.role` (+ getters); `CoachEngine.role`;
  `load_model` → wrapper of `load_model_as` (role compare in the fast path; router skips the qwen3 family
  check; warm-up before publish); `unload_model` clears the role; `generate` (role gate before the
  worker); `tips_use_model` (false with the router); `ask` (role gate; `AskRequest.catalogue_version`);
  warm-up epoch + `cancel_warm_up`, `cancel_generation` routing the reserved id; `llm`: `Job::Warm`,
  `LlmWorker::warm`, `run` (model serial), `AskPrefix.model`, `infer_ask` (serial in holds).
- `models.rs`: `ROUTER_OFFERED`, `ROUTER_TIER`, `RouterArtifact`, `ROUTER_ARTIFACT`, `locate_router`.
- `commands.rs`: `load_coach_model` "router" branch; `CoachCapabilities.model_role`, `router_catalogue`.
- `lib.rs` `probe`: re-export `load_router`, `ModelRole`. `click-jitter-probe.rs`: `--router`.

## TS

`src/coach/ask/router.ts` (new), `model.ts` (gates read `modelMay`, `catalogueVersion` on the request),
`usePracticeHistory.ts` (`modelMaySpeak` reads the role), `coachLoader.ts` (warm-up cancel),
`src/ipc.ts` model section only (caps fields, request field, `WARM_UP_GENERATION_ID` cancel helper),
`mockIpc.ts` (caps fields). No string, no selector row, no layout.

## Gates (planned)

RTX: tsc, vitest, build, `--rust`. DGX queue: `npm run test:rust` with `coach-llm` +
`YAMES_TEST_ROUTER_GGUF` / `YAMES_TEST_GGUF` on the router's q8_0. Probe commands written below for
the quiet-machine run (not run here).

## As built (differences from the plan above)

- The TS file is `src/coach/ask/routerModel.ts` (`router.ts` is the typed-command router).
- `RoleCaps` / `GateCaps` take `modelRole` and `routerCatalogue` as optional: an older Rust side (or a
  test's mocked capabilities) reads as a stock model.
- The tips, drill lines and the load-grace wait read `coachMayReword()` (coachLoader) instead of
  `coachResident()`. The ungated `coachGenerate("report" | "summary")` callers need no change: with the
  router resident Rust's `generate` takes the same template branch it takes with nothing resident.
- `locate_router`'s offered path (unreachable while `ROUTER_OFFERED` is false) loads only a file of the
  pinned size from `models/router/model.bin`; the download into it is c3d3b's (or later).
- `cancel_generation(2^53-1)` reports whether a warm-up was running; the reserved id is refused by
  `coach_ask` and never reaches the cancel board.
- Training needs to record the version: `routerCatalogueVersion()` is pure and can be exported from
  `evalEntry.ts` for `coach-eval.mjs` (pg1's area; not done here). Open: the hash covers the choice
  prefix and grammar, not Rust's `ASK_SYSTEM_PROMPT` (also in every training prompt): a change there
  would not move the version.

## Review fixes (`/tmp/coach-orch/c3d3a-review.md`, MERGE AFTER FIXES)

- **M1, the warm-up's cancel could be lost.** (a) `load_coach_model` reads `warm::epoch()` before
  `spawn_blocking` and the residency lock and passes it to `load_router(.., warm_since)`. (b) A sticky
  hold: new command `set_coach_hold(held)` (`coach::warm::hold`), kept equal to the loader's `holding()`
  (a Take's click or a Path Session) by `coachLoader.syncHold()` from the startup gate on. While held,
  `warm::begin` raises the stop flag at once and `warm::run` sends no job at all; raising the hold stops
  a running warm-up; the worker also checks the flag before the first decode. So a warm-up never STARTS
  while the click plays. The old edge cancel (`cancel_generation(2^53-1)`) is kept in Rust (tests, probe)
  but the frontend no longer sends it.
- **L3, a skipped warm-up is owed.** `CoachStatus.router_cold`: set when the warm-up was held, cancelled,
  failed or timed out. A cold router is resident but answers nothing (`ask` → `noModel`; TS `modelMay`
  false via `routerCold`). It is warmed by `warm_if_owed` when the hold is lowered (`set_coach_hold(false)`,
  on a blocking thread, still `loading` meanwhile) or when a router load finds it already resident.
  **UI state meanwhile** (c3d3b's row): capabilities say `modelResident: true, modelRole: "router",
  routerCold: true` and, during the warm-up itself, `loading: true`: the row must read "warming up" /
  not ready, never "ready", until `routerCold` is false.
- **L2, guard.** `models::ROUTER_SHA256_CHECKED_BEFORE_LOAD = false`; `the_router_is_offered_only_with_a_complete_pin`
  fails the suite if `ROUTER_OFFERED` is true with the placeholder pin or with that const false.
- Dead code: `model_may`, `ModelUse`, `AskRequest::model_use` and `set_router_cold` carry
  `cfg_attr(not(feature = "coach-llm"), allow(dead_code))`, as the file's other inference-only items do:
  a build without the LLM feature has no worker, so nothing calls them there.

## Second re-read (`/tmp/coach-orch/c3d3ab-review.md`)

- **M1**: the owed warm-up has its own flag, `CoachStatus.warming` (`WarmingGuard`), never `loading`
  (`loading()` reads either, so the router never reads ready while it warms). `load_model_as` cancels
  a running warm-up before its compare-exchange. **What a stock-only load passes through that it did
  not on `coach`**: one atomic read of `warm::epoch()` (in `load_model`), one of `status.warming`
  (false: no cancel), a role equality in the fast path and in the family check, and at publish one
  atomic store of `router_cold = false` plus the role's `RwLock` write. No warm-up, no job, no cancel,
  no epoch change. Test `a_stock_only_load_is_as_before` (and `a_stock_load_during_an_owed_warm_up_loads`).
  Rust emits no events on this path; the status fields after a load and an unload are the test's.
- **L1**: a router load that ends cold with the hold down runs `warm_if_owed` before it returns (test:
  `a_cancelled_warm_up_still_leaves_the_router_loaded` now ends warm).
- **L2**: `set_coach_hold(held, seq)`: Rust applies only a newer number (`warm::hold_at`, under the
  warm-up's lock); the loader numbers from the clock (`newHoldSeq`, across reloads) and resends a failed
  message once with a new number. Tests: the warm-up epoch test (order), `coachLoader.test.ts` (resend).
- **Known limit, L3**: a warm-up already inside its first decode runs to the end of that decode after
  the hold is raised (the flag is read between steps; one prompt chunk is not interruptible). Measure
  it with the click playing: `click-jitter-probe --gguf <router.gguf> --router --llm-load` (each load's
  warm-up overlaps the click), on the RTX with `--features coach-llm-vulkan` for the cold-shader case.

## Third read (`/tmp/coach-orch/c3d3ac-review.md`)

- **M1b**: set first, then check, SeqCst, on both sides: `warm_if_owed` CASes `warming`, then returns
  if `loading`; `load_model_as` CASes `loading`, then cancels if `warming`. The worker refuses a `Warm`
  job when its model is not the router (`AskError::Refused`; test in `a_stock_only_load_is_as_before`).
- **L2b**: `set_coach_hold(held, seq, page)`: a random page id per webview load; Rust applies a new
  page's first message whatever its number (test: the warm-up epoch test; the loader's one page id).

## For c3d3b

**Before `ROUTER_OFFERED` turns true, the whole warm-up / hold path is read once more end to end by a
fresh reviewer and measured with the probe while the click plays** (three reads each found an ordering
defect in it).

## c3d3b's first item

**The router's download with its checksum check, through the existing download path** (`pinned_download`
with the router's pin, the SHA-256 check ms2 built, into `models/router/`), then
`ROUTER_SHA256_CHECKED_BEFORE_LOAD = true`. Only then the pin, `ROUTER_OFFERED`, the selector row (whose
state reads `routerCold` / `loading` as above) and the strings.

## Known limits (not fixed; the reviewer's reasoning)

- **L1: two models in memory during a switch.** `Job::Reload` loads the new model while the old one and its
  context are resident (the stock tiers' existing "swap in only if it succeeds" design). Stock → router peaks
  at 2.5 / 5 GB + 610 MiB; router → Studio at 610 MiB + 5 GB. "One model at a time" holds in steady state
  only. A strict reading would unload first for a role change (as the WorkerGone arm does), at the cost of
  no model if the new load fails.
- **L4: the capabilities say "stock" during a switch to the router.** Between `reload` returning and
  `publish` (the load and up to 30 s of warm-up) `engine.role` / `status.role` keep the old Stock role while
  the worker holds the router. Safe (the worker refuses every disallowed job: template / `noModel`), but
  `modelRole`, `tipsUseModel` and `asksUseModel` read "stock" for that window, so rewording and prose
  requests are sent and refused. A fix: clear the role (publish not-resident) before a `Reload` that
  changes the role.

## The probe with the router loaded (for the quiet-machine run; not run by this leg)

```sh
R=/home/dgx-delgado/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf   # or the retrained one
cargo build --release --manifest-path src-tauri/Cargo.toml --features coach-llm --bin click-jitter-probe
P=$CARGO_TARGET_DIR/release/click-jitter-probe
$P --no-llm                                   # baseline
$P --gguf $R --router                         # continuous: choice turns back to back (prefix cached)
$P --gguf $R --router --llm-load             # load + warm-up while the click runs, one choice, unload, again
$P --gguf $R --router --llm-cancel           # choice turns cancelled at random points
# RTX (Vulkan): the same three with --features coach-llm-vulkan; the warm-up is what rtx2's 5-10 s cold
# first turn becomes, so --llm-load there is the run that matters.
```

## Progress

- [x] plan committed (`7a2fffec`)
- [x] Rust committed (`151c85ed`, sha in `/tmp/coach-orch/s8/c3d3a-rust-committed`); TS (`710420aa`)
- [ ] gates
