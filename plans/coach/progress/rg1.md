# rg1 (session 10): the router's groundwork on the DGX (measurements only)

Branch `coach-rg1` from `coach` at 27f67647. No app code changed; nothing switched on
(`ROUTER_OFFERED` false, `ROUTER_LANGS` empty). Logs in `/tmp/coach-rg1/`.

## How it runs
- Script: `/tmp/coach-rg1/rg1.sh` (copy in `plans/coach/tools/probe-rg1.sh`).
  `build` (through `run.sh`): release `click-jitter-probe`, `--features coach-llm` (CPU only),
  copied to `/tmp/coach-rg1/click-jitter-probe`. `run <label> <flags>` (not through `run.sh`):
  takes `/tmp/coach-heavy.lock` alone (`flock -x`), then waits until the 1-minute load is under 6
  (up to 30 min, else `SKIPPED`, exit 3), prints the load before and after, runs the probe 60 s at
  `--volume 0.01`, and samples the probe's `/proc/<pid>/status` (VmRSS, RssAnon, RssFile, VmHWM)
  once a second into `rss-<label>.csv`.
- Models, SHA-256 checked against the pins (job `coach-rg1-sha`, all three match):
  - Standard: `~/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf` 7485fe6f... (= `models.rs`)
  - Studio: `~/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf` d98cdcbd... (= `models.rs`)
  - Router b2d: `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf` ae6c7980... (= rt2)

## What "the router beside a stock model" means in the code today
`coach.rs`: one `CoachEngine`, one `LlmWorker`, one model. `load_router` goes through the same
`load_model_as` as a stock model ("alone in memory"); loading the router while Standard is resident
swaps the weights on the worker's thread (the old model answers until the new one is in), and
`LlamaBackend::init()` is a process-wide one-shot, so a second worker for a second model cannot be
spawned. "Beside" therefore is a swap: unload one, load the other (plus the router's warm-up).
The probe likewise holds one engine; `--router --llm-load` loads, warms, asks and unloads the
router in a loop. A run with the router resident while Standard loads cannot be expressed without a
probe change (out of scope: no code change), so the stock models' own `--llm-load` runs stand
beside it.

## Jobs (all done)
- `coach-rg1-build` (2563): built 27f67647, exit 0. `coach-rg1-sha` (2564): the three SHA-256 match.
- Probe runs, one at a time (`--lock coach-rg1-probe`), each exclusive and under load 6 at its start:
  `coach-rg1-p-baseline` (2565), `-p-router` (2566), `-p-router-load` (2567), `-p-router-cancel` (2568),
  `-p-std` (2569), `-p-std-load` (2570), `-p-studio` (2571), `-p-studio-load` (2572), `-p-baseline2` (2587).
- Logs: `/tmp/coach-rg1/probe-<label>.log`, memory samples `/tmp/coach-rg1/rss-<label>.csv`.

## Results
`evals/coach/results/2026-11-22-router-groundwork.md` (tables A and B, "what this says", "still owed").
In short: every hard gate passed in all nine runs (0 missed beats, 0 callback allocations / frees, 0 dropped
notifications); p99 above 1 ms in all but the Standard run, the two baselines included (1.49, 1.25 ms), so the
advisory number is at the box's floor today. Router alone 2.38 GB RSS, loads in 1.0 s with its warm-up; Standard
3.13 GB / 0.3 s; Studio 5.56 GB / 0.4 s; a switch is a swap (both resident for a moment), and its real cost on
CPU is the cold first answer after it (router about 10 s, Standard about 19 s).

## Still owed
The Vulkan row on the Windows PC (commands and the script change in the results file), not before 20:00.
