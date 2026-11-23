# Leg cpuchk (session 15, 2026-11-22/23): no advice check on a CPU fallback

The owner's word (OWNER-UPDATES 2026-11-22 23:35, item 3c): "the advice check must not run on a CPU
fallback (the PC finding: median 889 ms, 3.96 ms of click jitter): no check, the honest nothing line".

## The cause

`relevanceMay` (`src/coach/ask/advice/relevance.ts`) is the one gate for the advice card's relevance
check. It refused a CPU **build** (`backend === "cpu"`) but `backend` is the compile-time backend: a
`coach-llm-vulkan` / `-metal` build whose model in fact runs on the CPU (llama.cpp lists no GPU, or
`YAMES_LLM_GPU_LAYERS=0`) still says "vulkan". The two runtime stand-ins did not catch it on the PC:
`tipsUseModel` (the measured tip median) and the check's own speed record (off at a median over
1,000 ms): the CPU fallback answered at a median of 889 ms while the click's p99 jitter rose to
3.96 ms (rtxh, session 13, row `-m2-4b-gpu0`).

## The fix

- Rust (`src-tauri/src/coach.rs`, `src-tauri/src/commands.rs`): a new fact, `ModelDevice`
  (`gpu` | `mixed` | `cpu`), worked out at each load on the `LlmWorker` thread by
  `load_with_fallback`: the layer count the successful load asked for (0 after a GPU load failed and
  was retried on the CPU), the model's `n_layer()`, and the number of `GPU` / `IGPU` devices in
  `llama_cpp_2::list_llama_ggml_backend_devices()`. llama.cpp's own rule (`llama-model.cpp`,
  `i_gpu_start`): every layer is on a GPU only when `n_gpu_layers > n_layer` and a GPU device is
  listed. The thread stores it in an `AtomicU8` the worker shares, before it reports the load (the
  first `ready`, or a `Reload`'s reply); `CoachEngine::publish` copies it into `CoachStatus` with the
  residency; `clear_residency` clears it. `get_coach_capabilities` reports it as `modelDevice`
  (`"gpu"` | `"mixed"` | `"cpu"` | null with nothing resident). The worker also logs
  `[coach] model layers: <gpu|mixed|cpu> (n_gpu_layers=…, n_layer=…, gpu devices=…)`.
- The gap, named: llama-cpp-2 0.1.146 exposes no count of the layers actually offloaded
  (`supports_gpu_offload` and the device list only). The fact is derived from what is known for
  certain at the load; a device that took the layers and then failed is not seen. Nothing is
  parsed from logs.
- TypeScript: `relevanceMay` answers no when `modelDevice` is `"cpu"` or `"mixed"`, before the
  speed record (which stays as it is). No check is started, no inference for it; under
  `ADVICE_CHECK = "required"` the player gets the same honest line as with every other "no model
  may check" case (`nothingLine`). An older Rust side (`modelDevice` absent) behaves as before.
- Settings' running line ("Coach model running — {{model}} on {{backend}}", and the Ask helper's)
  now names where the model runs: "CPU" when `modelDevice` is "cpu", "Vulkan + CPU" for "mixed",
  else the backend as before (`runsOnLabel`, `src/containers/settings/coachStatus.ts`). No new
  sentence, no locale change.

## What a player reads

On a Vulkan build whose model went to the CPU, a question that would get a general advice card
gets: "Nothing in your Takes, your Paths or the app's help answers that." (`ask.model.plain`, the
line every other no-check case gives while a model is ready), no "Looking for more…" line, no
card. Settings → Coach reads "Coach model running — Standard · Qwen3 4B on CPU".

## Tests

- New, and seen failing on bac25048's gate (job `coach-cpuchk-vt-old`: the gate line and
  `runsOnLabel` put back as they were, 4 failed / 114 passed, then restored; the tree matched the
  commit again): `askAdviceCheck.test.ts` "a GPU build whose model's layers went to the CPU, all or
  some: no check, nothing sent, the honest line" (asserts no `coach_ask` call at all, the turns
  `user, app`, the text `nothingLine("en")`) and "leg cpuchk, required: … no check is sent, no card"
  (the model's own turn); `relevance.test.ts` "leg cpuchk: …" (cpu, mixed, Metal + cpu, a fast answer
  and tip median do not lift it; gpu / null / absent as before); `coachStatus.test.ts` "says CPU when
  a Vulkan build's model went to the CPU …". The GPU case ("every layer on the GPU: the check runs as
  before, a yes shows the card") passes on both, as it should.
- Rust: `model_device_follows_llama_cpp_offload_rule`, `status_device_round_trips_and_clears_with_residency`,
  `publish_with_nothing_resident_reports_no_device` (no model needed; in `npm run test:rust`).
- Gates, job `coach-cpuchk-gates1` (one job): `cargo check --features coach-llm --lib` exit 0; tsc 0;
  vitest (askAdviceCheck, relevance, coachStatus, askAdvice, askAdvice.phone,
  CoachSettingsSection.router, routerModel, askModelTurn) 8 files, 232 passed; build 0;
  `npm run test:rust` 1327 passed, 0 failed, 4 ignored (the three new tests among them).
- Vulkan feature check: not possible on the DGX without installs (no Vulkan headers; probe-advp.sh
  says so). The Vulkan path differs only in the device list llama.cpp returns, which this code reads
  the same way on every backend.

## A real load on the DGX (job `coach-cpuchk-real`)

The 4B (`Qwen3-4B-Q4_K_M.gguf`) through `LlmWorker::spawn` (the `loads_gguf_and_generates_tokens`
smoke test, `--features coach-llm-cuda-eval`, release; the DGX has CUDA, not Vulkan):
`YAMES_LLM_GPU_LAYERS=99` -> `[coach] model layers: gpu (n_gpu_layers=99, n_layer=36, gpu devices=1)`;
`=0` -> `[coach] model layers: cpu (n_gpu_layers=0, n_layer=36, gpu devices=1)`. Both passed.

## Independent read

`/tmp/coach-orch/s15/cpuchk-review.md`: VERDICT: MERGE, five LOW. Fixed: 1 (a test comment had the
equal-counts case backwards; comment only). Left: 2 (the gate is in the frontend only: a reload
queued between the gate's yes and the check can let one check run on a model that fell back; the
window is one IPC hop, roles have the same race; a Rust guard needs a relevance marker on
`AskRequest`), 3 (`GGML_VK_VISIBLE_DEVICES` pointed at a software Vulkan device reads "gpu"; an
explicit override only), 4 (outside item c: prose, the choice turn and tip rephrasing still go by the
compile-time backend and would run on a CPU fallback: `src/coach/ask/model.ts:278`, `415-422`,
`coach.rs` `should_use_model`; `modelDevice` could gate them: the owner's call), 5 (wording: at 0
layers Vulkan may still take some large-batch work; "on CPU" is true of the layers).

## What else still runs on a CPU fallback (from the code, unchanged by this leg)

- Reports and summaries (`GenKind` report / summary / chat / drill): `should_use_model` returns true
  for every non-rephrase kind, so they run on the CPU (the worker thread is below normal, ggml's
  threads are not: AGENTS.md).
- Tip and drill rephrasing: the first goes to the model (seeded from the compile-time backend), then
  the measured median decides (CPU 7-11 s -> templates).
- Ask's choice turn (`asksUseModel`) and prose (`proseUsesModel`): gated by `backend === "cpu"` and
  their medians only; the choice is dark in English as shipped (`MODEL_LANGS` empty), prose is off.
- The router (Ask helper), if resident on a CPU fallback: its choice turns run there.

## The proof on the owner's PC (the orchestrator's, after the merge)

The probe calls `coach::ask` directly, below the app's gate, so a probe row on a CPU fallback still
sends its checks: it cannot show "zero checks". What it shows on the PC is the fact the gate reads.
After `bash plans/coach/tools/rtx/rtxh-probe.sh coach` has built the merged head (`<sha8>`), the CPU
row of `rtxh-m2.sh`, with its own name:

    /home/dgx-delgado/.local/bin/job submit --name coach-rtxh-cpuchk-gpu0 --machine rtx --env any --ram 8G --est 5m --lock coach-rtx --priority low -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh run <sha8> m2-cpuchk-gpu0 0 --gguf 'C:\yt-coach\models\Qwen3-4B-Q4_K_M.gguf' --advice-check 'C:\yt-coach\evals\checks\requests.jsonl' --check-every-ms 250

Read in its log: `[coach] model layers: cpu (n_gpu_layers=0, n_layer=36, gpu devices=1)` (the PC's
RTX 3080 listed, the layers asked for 0). The same row without the `0` (the `-m2-4b-250` row) must
read `[coach] model layers: gpu (n_gpu_layers=4294967295, …)`. With that fact, the app's gate
(`relevanceMay`, the vitest cases above) sends no check. "Zero checks fired" in the app itself needs
the app on the PC: Ask a question that gets an advice card on the GPU ("how should I practise chord changes") with Standard loaded
and `YAMES_LLM_GPU_LAYERS=0` set for the app: the answer is the honest line, no "Looking for more…",
and Settings → Coach reads "… on CPU".

## LOCALES-UNREAD

None: no new or changed key.
