# rtxh (session 12): tonight's Vulkan runs on the RTX, prepared (nothing was run there)

Branch `coach-advp`. Scripts in `plans/coach/tools/rtx/rtxh-*`. Prepared 13:10-14:00 PT on the DGX; the
RTX was not reached (no job with `--machine rtx`, no ssh). Start after 20:00, from the checkout that has
these files (the main checkout once `coach-advp` is merged into `coach`; `T=<that checkout>/plans/coach/tools/rtx`).

## The probe fix first (the orchestrator's addition)

`5cc55807 fix(coach-advp)`: `click-jitter-probe --advice-check` now exits **2** with `RESULT SETUP ERROR: <why>`
when no check started inside the window or every check came back "other" (the read's finding 1); the Chat
generations line says "whole run" (finding 2); the unit test covers the guard; the results table has the
`other` column (0 in all twelve rows). Verified: `coach-rtxh-probefix-build` (2888, `coach-llm`: 5 tests pass,
release build), `coach-rtxh-probefix-row` (2889, 4B on the CPU every 250 ms: 30 sent, 30 timed out, 0 other,
hard gates PASS, exit 1 on the advisory p99 alone, as the CPU rows did before). Tonight's scripts treat a
row's exit 2 as **NOMEASURE**: the row measured nothing; it is not a gate result.

## Order (all four start at once; they run in this order)

Every RTX job here takes the lock `coach-rtx`, and so do the layout shards: the queue runs them one at a
time in submission order, so a probe or M2 row never runs beside a shard, an eval or a build. Each probe
row also waits for the PC's CPU to average under 25 % (else SKIP, exit 3). Submit in this order, one after
the other; the results STATUS needs come first and the longest, least urgent run last:

| # | command (from the DGX, after 20:00) | expected | first jobs to watch |
|---|---|---|---|
| 1 | `bash $T/rtxh-b2d.sh` | 10-15 min | `coach-rtxh-b2d-eval-r2` |
| 2 | `bash $T/rtxh-probe.sh coach` | 25-60 min (the build: 5-15 min if rtx2's llama.cpp Vulkan objects are reused, 25-40 cold) | `coach-rtxh-probe-build`, `coach-rtxh-probe-std-load` |
| 3 | `bash $T/rtxh-m2.sh coach` | 25-35 min | `coach-rtxh-m2-4b-gpu0` |
| 4 | `bash $T/gates-rtx.sh coach --no-node --shards 4` | ~80 min | `coach-rtx-<sha8>-layout-4` |

Total about 2.5-3 h. 3 needs 2 submitted first (it uses 2's binary and refuses otherwise). 4 syncs the same
sha again (harmless). **Do not run `installer-rtx.sh` meanwhile**: its jobs take only `coach-rtx-build`, so a
build would run beside a probe row and spoil it. If the probe build fails, 3's rows end NOMEASURE ("no binary")
in seconds and 4 still runs.

Every script has `--dry-run` (prints the submit lines, does the DGX half) and `--summary`.

## 1. The router b2d on Vulkan (`rtxh-b2d.sh`)

- **What**: rt2's b1d run, model swapped (progress/rt2.md). The DGX checks the GGUF (1,834,426,208 B,
  SHA-256 `ae6c7980...b972b703d`) and the requests (b2d's held-out `heldout/alone/requests.jsonl`, 1,245 items,
  SHA-256 `0216ecc9...` = **the same file b1d's Vulkan run used**, already at `C:\yt-coach\evals\requests.jsonl`).
  Jobs: `coach-rtxh-b2d-tools` (rtxh-rtx.sh, rtx-eval.sh/.ps1 -> `C:\yt-coach\tools`), `-b2d-model` (the GGUF to
  `C:\yt-coach\models\b2d-final-q8_0.gguf`: kept if its SHA matches, copied from `C:\yt06models` if one there
  matches, else **pulled by the RTX job with the Windows side's own `scp.exe -B` from host `dgx`**, the way rt2
  moved b1d; SHA-256 checked there, a mismatch is moved to `.bad` and fails), `-b2d-file-req`, `-b2d-eval-r1`,
  `-b2d-eval-r2` (`rtx-eval.sh eval`, rtx2's binary `coach-eval-vk.exe` at b5170fca, the one b1d's Vulkan run
  used: rt2 checked nothing it compiles changed up to d01b3b8c, which is what b2d was trained and held out at).
  r1 compiles the 1.7B's shaders on a cold cache (README: 5-8 s first turn); read r2.
- **Wait**: `job wait coach-rtxh-b2d-eval-r2 --timeout 9m` (124 = still running or queued; repeat).
- **Score** (DGX): `bash $T/rtxh-b2d.sh score r2` -> submits `coach-rtxh-b2d-score-r2` (rt2's vk-score steps:
  the d01b3b8c harness `score --part all`, measure-parts.sh without the model, tabulate-parts beside b2d's CUDA
  run, per-language latency and tok/s); `job wait coach-rtxh-b2d-score-r2 --timeout 9m`;
  read `bash $T/rtxh-b2d.sh --summary` (or `job logs coach-rtxh-b2d-score-r2 -n 80`).
- **PASS looks like**: the last line `VERDICT PASS vk-b2d-r2: en, de, fr, zh-CN at the gate in the chain on
  Vulkan`. The gate (tabulate-parts, the one rt2 read): per language on parts 1+2, right tool >= 90 % of calls
  and wrong action < 2 % of items; b2d on CUDA has all four at it in the chain (rules first). Above it: the four
  per-language rows (CUDA alone | CUDA chain | Vulkan alone | Vulkan chain), the pooled parts 1+2 rows
  (CUDA: alone 344/375, 16 wrong; chain 329/375, 16 wrong), and the latency table per language (n, median,
  p95 ms, tok/s = answer tokens by b2d's tokenizer / (totalMs - promptMs)). Dry check here: the scorer fed
  b2d's CUDA outcomes as if Vulkan (`coach-rtxh-dry-score`, 2894) reproduced rt2's numbers exactly and printed
  VERDICT PASS; CUDA en / de / fr / zh-CN median 101 / 110 / 109 / 110 ms, p95 203 / 238 / 214 / 232 ms,
  ~77 tok/s. For scale, b1d on Vulkan: median 61 ms, p95 121 ms over all 1,245 (rt2).
- **STATUS line**: per language (en, de, fr, zh-CN): right tool / wrong action (chain) and the gate, median /
  p95 ms, tok/s; pooled parts 1+2; the VERDICT; `C:\yt-coach\evals\vk-b2d-r2\nvidia-smi.csv` peak is in the
  eval job's log (`peak nvidia-smi memory.used`). Tables: `~/scratch/yames-rtxh/vk-b2d-r2.md`, `-lat.md`,
  `-diff.txt` (items whose answer differs from CUDA).

## 2. The probe's Vulkan rows with the router loading (`rtxh-probe.sh [branch]`, default `coach`)

- **Jobs**: `coach-rtxh-probe-sync` (bundle of the branch into the coach's clone, rtx-job.sh sync;
  `--no-sync` skips it), `-probe-tools` (rtxh-rtx.sh, rtxh-probe.ps1), `-probe-build` (rtxh-probe.ps1: rtx4's
  second checkout `C:\yt-coach\probe-wt`, rtx2's Vulkan toolchain, `cargo build --release --features
  coach-llm-vulkan --bin click-jitter-probe --bin coach-eval` -> `C:\yt-coach\bin\click-jitter-probe-vk-<sha8>.exe`
  and `coach-eval-vk-<sha8>.exe`; the `--no-llm` gate binary `click-jitter-probe-<sha8>.exe` and rtx2's
  `coach-eval-vk.exe` are never written), `-probe-model-b2d`, `-probe-model-std` (as in 1), then the rows, 60 s
  each at `--volume 0`, Normal priority: `-probe-baseline` (`--no-llm`), `-probe-router-load` (`--gguf <b2d>
  --router --llm-load`: the row the owner's entry names), `-probe-router` (`--gguf <b2d> --router`: the router
  answering choices back to back, nothing else generating), `-probe-std-load` (`--gguf <4B> --llm-load`, rg1's
  comparison).
- **Wait**: `job wait coach-rtxh-probe-build --timeout 9m` (repeat), then `job wait coach-rtxh-probe-std-load --timeout 9m`.
- **Read**: `bash $T/rtxh-probe.sh --summary` (state + `PASS|FAIL|NOMEASURE|SKIP|TIMEOUT <row> ... (probe exit N;
  priority Normal; CPU before X %, after Y %; GPU mem MiB,util % before ..., after ...)`), `bash $T/rtxh-probe.sh
  --rows` (per row: mode, p50 / p99 / max, missed beats, allocations, frees, dropped beats, model loads, RESULT,
  and the stderr line that says the layers went to Vulkan).
- **PASS looks like**: every row `missed beats 0`, `allocations 0`, `frees 0`, `dropped beats 0`. p99 < 1 ms is
  advisory: a row with exit 1 whose four hard gates pass is a p99 miss, say so (rtx4's quiet baseline on this
  PC is the reference). The router-load row: `model loads N started inside the window ...` with N > 0.
- **STATUS line**: per row: hard gates, p99 / max ms, CPU before / after, loads (count, seconds each), the GPU
  memory before / after.

## 3. M2: the advice check's latency on Vulkan (`rtxh-m2.sh [branch]`, default `coach`)

- **The request file**: exported on the DGX by the script itself, from the main checkout's TypeScript (it
  refuses unless that checkout is at the branch's sha): `node scripts/advice-relevance-eval.mjs items --sets
  en-10,en-9` -> `~/scratch/yt-coach/rtxh/checks/requests.jsonl` (47 requests in the dry run, `deadlineMs`
  2000), SHA-256 printed; the RTX job `-m2-file-checks` pulls it into `C:\yt-coach\evals\checks\requests.jsonl`
  and checks the SHA.
- **Models**: `-m2-model-std`, `-m2-model-studio` (Qwen3-4B / 8B Q4_K_M, models.rs's SHA-256 pins; copied from
  `C:\yt06models` when a matching file is there, which rg1's notes say holds the stock pair; else pulled).
- **Rows** (Standard 4B and Studio 8B each):
  - `-m2-cold-4b-r1/-r2`, `-m2-cold-8b-r1/-r2`: coach-eval-vk-<sha8> loads the model and runs the 47 checks back
    to back: `first check after the load (cold prefix): ... totalMs N` (r1 may include the shader compile; r2 is
    the cold-prefix number), then `the rest (46, warm, back to back): median / p90 / p99 / max`, `timed out: k of 47`.
    The probe cannot give the cold first check: it starts its checks before the window opens and counts only
    those inside it, so the first is never in its numbers (by design; no probe change for it).
  - `-m2-4b-250`, `-m2-8b-250` (a check every 250 ms, the prefix cached), `-m2-4b-burst`, `-m2-8b-burst` (back to
    back), `-m2-4b-chat`, `-m2-8b-chat` (`--check-with-chat`: Chat generations on the same worker; the stand-in for
    "queued behind a report or a tip rephrase"), `-m2-4b-gpu0` (`YAMES_LLM_GPU_LAYERS=0` on the Vulkan build:
    layers on the CPU, the Vulkan backend and its compute buffer still there, AGENTS.md; the checks should
    time out at 2 s, as the DGX's CPU rows did, 30 of 30).
- **Wait**: `job wait coach-rtxh-m2-4b-gpu0 --timeout 9m` (repeat). **Read**: `bash $T/rtxh-m2.sh --summary`,
  `bash $T/rtxh-m2.sh --rows` (`advice checks N started inside the window: y yes, n no, t timed out, o other`,
  `check ms median / p90 / max`, the four gates; then the cold numbers).
- **The bar (adv9c-check.md, "What is owed")**: "The gate for switch-on: p99 including a cold prefix well under
  2 s on the GPUs, and the timeout rate behind a report or a tip known and accepted by the owner."
  **M2 fails on Vulkan** if: any check in the 250 ms or burst rows timed out, or their max (the probe prints
  no p99; the max bounds it) reaches 2,000 ms, or the cold r2 first check is not well under 2 s (1 s or more:
  call it out), or coach-eval's warm p99 reaches 2 s. The chat rows are not pass / fail: they give the timeout
  rate behind a generation for the owner (and the median: adv10's record turns the check off when the median
  passes `RELEVANCE_MEDIAN_LIMIT_MS` 1,000 ms; on the DGX the 8B behind Chat read 1.08 s). The gpu0 row passes
  when the checks time out (that is what M1's record needs to see to turn the check off); checks answering fast
  there would mean the layers did not move. Any row: hard gates 0 as in 2; exit 2 = NOMEASURE, re-run it.
- **STATUS line**: per model: cold first check (r2) ms; every-250 median / p90 / max and timeouts; burst the
  same; behind Chat median and timeouts of sent; gpu0 timeouts of sent; hard gates per row; M2 PASS / FAIL.

## 4. The full RTX layout suite on the delivered head

`bash $T/gates-rtx.sh coach --no-node --shards 4` (README: `--shards N` with no spec = `--shard i/N` of the
whole suite; `--no-node` skips tsc / vitest / build). Jobs `coach-rtx-<sha8>-sync`, `-layout-1..4`, ~20 min
each (est in the script; about 80 min in all, as the session-10 shards ran). Wait `job wait
coach-rtx-<sha8>-layout-4 --timeout 9m` (repeat); read `bash $T/gates-rtx.sh --summary <sha8>` (one line per
job, `PASS|FAIL layout ... (N min)`). PASS = four PASS lines. No new script.

## If it fails (known traps from rt2 / rg1 / rtx4 / win1 / AGENTS.md)

- **Ninja missing -> stale CMake cache**: rtxh-probe.ps1 refuses to build without `ninja.exe` (it adds VS's
  `Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja` when it is there), so no `CMAKE_MAKE_PROGRAM-NOTFOUND`
  gets cached. If a build log shows `build tool execution failed` anyway, the job prints the fix: delete
  `C:\yt-coach\target\release\build\llama-cpp-sys-2-*\` (a `procs`-style RTX job; nothing on the DGX), build again.
- **The binary name**: the Vulkan probe is `click-jitter-probe-vk-<sha8>.exe`, the eval `coach-eval-vk-<sha8>.exe`;
  rows and cold jobs ask for the sha the probe script was submitted with (`~/scratch/yt-coach/rtxh/probe-sha.txt`).
  A NOMEASURE "no ... build first" means the build failed or was for another sha.
- **The model path**: everything reads `C:\yt-coach\models\<name>`; `C:\yt06models` is only read.
- **`the clone has no <sha>`**: the sync did not run or failed; run 2 without `--no-sync`.
- **A busy PC**: SKIP (exit 3) after six CPU looks; re-submit that row by hand (the `DRY` line from `--dry-run`
  with a new name, e.g. `-r2`).
- **`job cancel` of a running RTX job ends only its WSL side** (README): after a cancel, `rtx-job.sh setup procs`
  / `procs-stop` before the next run.
- **The first Vulkan turn after a load** is 5-8 s on a cold shader cache (README): r1 of the eval and the cold
  check carry it; read r2.
- **The eval's 8 s deadline** timed out a first turn once (rtx2); the warm r2 is the number.

## What could not be checked from here

- Nothing ran on the RTX: the PowerShell (read twice; only constructs the existing `.ps1` files use), the
  Vulkan build of the probe and of coach-eval at the delivered head (whether rtx2's llama.cpp objects are
  reused, so the build time), ninja's presence, the WSL-side `cp` from `C:\yt06models` and the `scp.exe` pull of
  the 8B (5 GB) and b2d (1.8 GB) files, whether `C:\yt06models` holds the 8B, the GPU memory on the PC with the
  8B loaded beside the probe, the probe's `--router --llm-load` on Vulkan, and whether llama.cpp's stderr
  names the Vulkan device in the probe's `.err` (rtx-eval's did).
- The b2d eval uses rtx2's old binary on purpose (comparability with b1d); whether the delivered head's
  coach-eval answers the same is not measured (it could be: run `rtx-eval.ps1`-style with `coach-eval-vk-<sha8>.exe`).
- Dry checks done here: `bash -n` on every script; `--dry-run` of rtxh-b2d.sh (GGUF size and SHA-256 OK,
  requests SHA = b1d's), rtxh-probe.sh coach-advp (bundle built, 5,272,414 B from e9f63895), rtxh-m2.sh
  coach-advp `--from` this worktree (export OK, 47 requests, SHA-256 `ac2a0025...`); the scorer end to end
  (`coach-rtxh-dry-score`, 2894: VERDICT PASS on b2d's CUDA outcomes, rt2's numbers reproduced).

## Refused

Nothing was refused. The one change under `src-tauri/` (5cc55807) is the orchestrator's named exception.
