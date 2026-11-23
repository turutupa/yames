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

(filled in as the gates run)

## LOCALES-UNREAD

None: no new or changed key.
