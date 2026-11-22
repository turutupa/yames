# The router's groundwork on the DGX (leg rg1, 2026-11-22): the click and the memory, CPU build

Measurements only: no app code changed, nothing switched on (`ROUTER_OFFERED` false, `ROUTER_LANGS` empty).
Branch `coach-rg1` at `coach` 27f67647. Binary: release `click-jitter-probe`, `--features coach-llm` (CPU only;
llama.cpp on 18 threads), built by job `coach-rg1-build`. Script `plans/coach/tools/probe-rg1.sh`; logs and the
per-second memory samples in `/tmp/coach-rg1/` (`probe-<label>.log`, `rss-<label>.csv`).

Models (SHA-256 checked by job `coach-rg1-sha`; all three match their pins):
- router b2d (Qwen3 1.7B LoRA, Q8_0): `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf`,
  1,834,426,208 B, `ae6c7980...` (= rt2)
- Standard: `~/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`, `7485fe6f...` (= `models.rs`)
- Studio: `~/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf`, `d98cdcbd...` (= `models.rs`)

How each run was made: one job at a time (`--lock coach-rg1-probe`), each taking `/tmp/coach-heavy.lock`
alone (`flock -x`, so no other leg's `run.sh` command ran beside it), then waiting until the 1-minute load was
under 6 (none had to give up), 60 s at 200 BPM sixteenths, `--volume 0.01`, the default PipeWire device
(44.1 kHz, 1,882 frames = 42.7 ms a callback). The "end" load includes the model's own 18 threads: the
baselines end at 2.2 and 0.9.

## A. The click-jitter probe (CPU row)

| run | job | load start / end (1 min) | p50 ms | p99 ms | max ms | missed beats | cb allocs / frees | dropped notif. | LLM work in the window |
|---|---|---|---|---|---|---|---|---|---|
| baseline `--no-llm` | `coach-rg1-p-baseline` | 5.61 / 2.18 (5-min 25.3) | 0.318 | 1.491 | 2.164 | 0 | 0 / 0 | 0 | none |
| baseline again, quiet | `coach-rg1-p-baseline2` | 1.04 / 0.85 | 0.109 | 1.245 | 2.248 | 0 | 0 / 0 | 0 | none |
| `--router` | `coach-rg1-p-router` | 3.33 / 9.19 | 0.099 | 1.445 | 2.983 | 0 | 0 / 0 | 0 | 78 router answers, 0 failed (load 1.0 s before the window) |
| `--router --llm-load` | `coach-rg1-p-router-load` | 5.56 / 12.32 | 0.095 | 1.454 | 2.890 | 0 | 0 / 0 | 0 | 6 loads + warm-ups (1.04 s each), 6 answers, 6 unloads |
| `--router --llm-cancel` | `coach-rg1-p-router-cancel` | 2.24 / 12.09 | 0.092 | 1.906 | 4.990 | 0 | 0 / 0 | 0 | 84 asks cancelled, 0 finished first, 0 failed |
| Standard (continuous Chat) | `coach-rg1-p-std` | 4.31 / 13.02 | 0.095 | 0.764 | 2.942 | 0 | 0 / 0 | 0 | 41 generations |
| Standard `--llm-load` | `coach-rg1-p-std-load` | 5.43 / 14.44 | 0.092 | 1.309 | 3.541 | 0 | 0 / 0 | 0 | 3 loads (0.31 s each), 3 answers, 3 unloads |
| Studio (continuous Chat) | `coach-rg1-p-studio` | 2.99 / 10.44 | 0.097 | 1.031 | 3.797 | 0 | 0 / 0 | 0 | 16 generations |
| Studio `--llm-load` | `coach-rg1-p-studio-load` | 5.90 / 14.94 | 0.096 | 1.294 | 3.906 | 0 | 0 / 0 | 0 | 2 loads (0.40 s each), 2 answers, 2 unloads |

Every hard gate passed in every run (missed beats 0, callback allocations and frees 0, dropped notifications 0),
so nothing was re-run for a failure. The advisory p99 < 1 ms failed in every run but one, **the baseline
included** (1.49 ms, and 1.25 ms again at load 1.0 with nothing else running): on this box today the click
alone does not make 1 ms, so the router runs' 1.44-1.91 ms are not separable from the floor. The cancel run is the
one that stands a little out (p99 1.91, max 4.99 ms); it is one run.

What `--router --llm-load` is: the probe's one engine loads the router (load + its warm-up), asks one choice,
unloads, again. It is not "the router resident while Standard loads": the probe holds one engine with one model
(as the app does, below), so that run cannot be made without a probe change (out of this leg). The stock
models' own `--llm-load` runs stand beside it.

Noticed, not chased: in `--llm-cancel` none of the 84 router asks finished before its cancel (the cancel lands
0 to 1.5 s in; with the prefix cached an answer takes about 0.77 s, 78 in 60 s). Either every turn there met a
cold prefix (the probe changes the prefix every fourth turn, and a cancel may drop the cached one) or a finished
ask is reported as cancelled. Worth a look by whoever owns the router's cancel path.

## B. Memory and load time (CPU build, warm file cache)

Resident memory of the probe process (VmRSS, peak of the 1 s samples; on a CPU build the weights are
mmapped, so most of it is file-backed pages the kernel can drop and re-read):

| what is resident | peak RSS | anon / file-backed | load time (warm cache) | first answer after a load (inferred) |
|---|---|---|---|---|
| nothing (the click only) | 75 MiB | 46 / 30 | - | - |
| (3) router alone | 2,381 MiB | 605 / 1,775 | 1.0-1.1 s, warm-up included (1.04 s mean of 6) | about 10 s |
| (1) Standard alone | 3,127 MiB | 720 / 2,408 | 0.3 s (0.31 s mean of 3) | about 19 s |
| (2) Studio alone | 5,557 MiB | 736 / 4,821 | 0.4 s (0.40 s mean of 2) | about 29 s |
| (4) router + Standard | not possible today (see below); a swap holds both for a moment: about 5.3 GiB | | switch: about 1.0 s to the router, 0.3 s back, plus the cold prefix | |
| (5) router + Studio | as above: about 7.7 GiB for a moment | | about 1.0 s / 0.4 s, plus the cold prefix | |

"First answer after a load" is inferred from the `--llm-load` cycles (load, one choice ask on a cold prefix,
unload): the router's memory samples dip every 11 s, Standard did 3 cycles and Studio 2 in the 60 s window. It is
the CPU's cold prefix decode, and it is the real price of a switch on this machine, not the load.
The stock load times are small because a stock load on CPU only maps the file (the first decode pays); the
router's includes its warm-up decode.

**What "beside" means in the code today** (`coach.rs`): one `CoachEngine`, one `LlmWorker`, one model.
`load_router` goes through the same `load_model_as` as a stock model; `LlamaBackend::init()` is a process-wide
one-shot, so no second worker can hold a second model. Loading the router while Standard is resident is a
`Job::Reload` on the same worker: the new weights load first, the old model keeps answering until they are in,
then the old model, its context and its cached prefixes are dropped. So "router beside Standard" today is a swap:
for that moment both are resident (about the sum of the two rows), afterwards only the new one, and every
switch back to Standard costs its load plus its cold prefix again. Keeping both resident would need a second
model on the same worker; its cost would be about the sum of the rows (router about 2.3 GiB over the base).

These are CPU numbers on the DGX (aarch64, 20 cores). The Windows GPU build will differ: weights in VRAM,
the 630 MiB Vulkan compute buffer per context, and the RTX's 5-10 s cold first turn.

## What this says

The router does not touch the click on this machine: with the router answering back to back, loading and
unloading every 11 s, or being cancelled 84 times a minute, there was not one missed beat, not one allocation or
free inside the audio callback and not one dropped notification, the same as Standard and Studio. The sub-
millisecond target was not met, but it was not met with nothing running either, so this box today cannot tell
the router apart from the floor. In memory the router costs about 2.3 GB, less than Standard (3.1 GB) or Studio
(5.4 GB), and it loads in about a second. The app cannot hold it beside a stock model today: it swaps, and the
cost of a swap is not the load but the first answer after it (about 10 s for the router, about 20 s for
Standard on this CPU), so a design that switches between router and stock model per question would pay that
every switch. The Windows GPU numbers are still owed and are the ones that decide.

## Still owed

1. **The Vulkan row on the Windows PC** (not before 20:00, the owner's go-ahead). The RTX probe scripts
   (`plans/coach/tools/rtx/README.md`, "The click-jitter probe's quiet-machine runs") build with no feature, so
   they need: (a) `rtx-probe.ps1` line 113 to build `--features coach-llm-vulkan` (with `VULKAN_SDK` and its
   `Bin` on PATH, `CMAKE_GENERATOR=Ninja` and VS's `ninja.exe` on PATH; `C:\yt-coach\target` is short enough),
   into a separately named binary so the no-LLM runs keep theirs; (b) the three GGUFs on the PC (the stock pair
   are in `C:\yt06models`; copy the b2d file there and check its SHA-256 `ae6c7980...`); (c) nothing else:
   `run` passes `-ProbeArgs` through and appends `--seconds 60 --volume 0`. Then, from the DGX:

   ```sh
   bash plans/coach/tools/rtx/probe-rtx.sh build <sha8>
   R='C:\yt06models\b2d-final-q8_0.gguf'; S='C:\yt06models\Qwen3-4B-Q4_K_M.gguf'; U='C:\yt06models\Qwen3-8B-Q4_K_M.gguf'
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 baseline --no-llm
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 router --gguf $R --router
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 router-load --gguf $R --router --llm-load
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 router-cancel --gguf $R --router --llm-cancel
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 std-load --gguf $S --llm-load
   bash plans/coach/tools/rtx/probe-rtx.sh one <sha8> r1 studio-load --gguf $U --llm-load
   ```
   The memory there: process working set and the GPU's dedicated memory per process (Task Manager's numbers,
   or `Get-Counter '\GPU Process Memory(*)\Dedicated Usage'`) sampled during the `router`, `std` and `studio` runs.
2. **"Router resident while Standard loads"** as one run needs the probe to hold two engines or two models,
   which the app cannot do today either; only worth building if the design keeps both resident.
3. The cancel run's "0 finished first" (above).
