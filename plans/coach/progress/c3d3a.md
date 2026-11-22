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

## Progress

- [ ] plan committed
