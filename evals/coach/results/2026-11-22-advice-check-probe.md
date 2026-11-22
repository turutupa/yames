# The click probe with the advice relevance check firing (leg advp, 2026-11-22, DGX Spark GB10)

The owner's condition for switching the advice card on: the click-jitter probe passes its hard gates
(missed beats 0, callback allocations and frees 0, dropped notifications 0) while the relevance check
fires against a loaded Standard 4B and Studio 8B. **Every row below passes all three hard gates.**
p99 is advisory (other legs' suites ran all afternoon); the load at the start and end of each row is
the 1-minute load average.

## What fired
`click-jitter-probe --advice-check <file>` (branch `coach-advp`): each check is `coach::ask`, the
function the `coach_ask` command calls for an Ask turn, one at a time on its own thread, through the
same single `LlmWorker` (below-normal priority) the app uses. The requests are the TypeScript's own:
`node scripts/advice-relevance-eval.mjs items --sets en-10,en-9` runs the lookup and
`relevanceRequest` at run time and writes `requests.jsonl` (47 requests, the questions the lookup
found an entry for; the switch forced on in the export only). Each line is read with the same serde
`Deserialize` as the IPC request: mode `choice`, the `RELEVANCE_PREFIX` (2,322 chars), `Entry: <heading>`,
the question, grammar `root ::= "yes" | "no"`, deadline 2,000 ms, no catalogue version.
Exported from 7ea2dafd's `relevance.ts`; the prefix, grammar, deadline and `relevanceRequest` are
unchanged on `coach-adv` up to ce1cc2cf (adv10 / adv11 changed comments, the record and the tier
list only; adv11's trial prefix was reverted, `/tmp/coach-orch/s12/adv11-check-changed.txt`).
"every 250 ms" = start to start (a check that overruns is followed at once); "burst" = back to back;
"+ Chat" = `Chat` generations back to back on the same worker as well, so each check queues behind
one. Check times are the `ask` call's wall time, queue included (what the frontend waits). A verdict
is an `answered` "yes" / "no" (as `readRelevance` reads it); the yes / no split is not an accuracy
measure here. "other" = any other outcome (no model, an error, a dead end): 0 in every row (sent =
yes + no + timed out). Since the review's finding 1, a row with no check in the window, or with every
check "other", exits 2 (setup error) instead of printing a gate result. The Chat generation counts
are for the whole run, not only the window.

## Build and backend
- **cuda** rows: `--features coach-llm-cuda-eval` (eval only, never shipped: this machine has CUDA and
  no Vulkan headers; the same GPU the check's latency was measured on in adv9b / adv9c),
  `YAMES_LLM_GPU_LAYERS=99`, the log says `offloaded 37/37 layers to GPU` (CUDA0, NVIDIA GB10). The
  probe's mode line prints `backend=cpu` because `coach::llm::BACKEND` reads cpu on this eval feature.
- **cpu** rows: `--features coach-llm` (rg1's DGX build). The app never sends a check on a CPU build
  (`relevanceMay`: backend cpu → no), so these are the worst case, not the product.
- Models (SHA-256 checked by rg1): `~/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`,
  `Qwen3-8B-Q4_K_M.gguf`. All runs 200 BPM sixteenths (jam rows 240), 60 s window, `--volume 0.01`.

## Table

| row | model, checks | load start → end | p50 / p99 / max ms | missed | allocs / frees | dropped | checks sent / yes / no / timed out / other | check median / p90 / max ms |
|---|---|---|---|---|---|---|---|---|
| baseline | none (`--no-llm`) | 3.90 → 2.77 | 0.133 / 0.823 / 1.270 | 0 | 0 / 0 | 0 | - | - |
| cuda-4b-250 | Standard 4B, every 250 ms | 4.01 → 13.67 | 0.203 / 2.955 / 11.161 | 0 | 0 / 0 | 0 | 240 / 149 / 91 / 0 / 0 | 44.4 / 46.4 / 52.4 |
| cuda-4b-250b (repeat) | Standard 4B, every 250 ms | 2.94 → 1.80 | 0.098 / 0.627 / 0.820 | 0 | 0 / 0 | 0 | 240 / 149 / 91 / 0 / 0 | 41.5 / 42.6 / 43.9 |
| cuda-8b-250 | Studio 8B, every 250 ms | 4.07 → 1.48 | 0.366 / 1.634 / 2.546 | 0 | 0 / 0 | 0 | 239 / 159 / 80 / 0 / 0 | 63.3 / 64.6 / 67.3 |
| cuda-4b-burst | Standard 4B, back to back | 4.05 → 3.52 | 0.127 / 1.052 / 10.932 | 0 | 0 / 0 | 0 | 1423 / 875 / 548 / 0 / 0 | 41.0 / 47.1 / 55.2 |
| cuda-8b-burst | Studio 8B, back to back | 5.83 → 3.82 | 0.156 / 0.808 / 1.340 | 0 | 0 / 0 | 0 | 936 / 616 / 320 / 0 / 0 | 63.0 / 71.0 / 85.5 |
| cuda-4b-chat | Standard 4B, every 250 ms + Chat (122 generations, whole run) | 2.79 → 2.05 | 0.141 / 0.619 / 1.006 | 0 | 0 / 0 | 0 | 118 / 75 / 43 / 0 / 0 | 507.2 / 511.1 / 519.3 |
| cuda-8b-chat | Studio 8B, every 250 ms + Chat (57 generations, whole run) | 2.51 → 2.40 | 0.103 / 0.563 / 1.037 | 0 | 0 / 0 | 0 | 55 / 38 / 17 / 0 / 0 | 1077.2 / 1086.9 / 1091.2 |
| cuda-4b-jam | Standard 4B, every 250 ms; `--jam-swap --jam-move --jam-take` (176 swaps, 31 jumps, 61.5 s take) | 5.70 → 2.34 | 0.322 / 1.479 / 2.374 | 0 | 0 / 0 | 0 | 240 / 148 / 92 / 0 / 0 | 40.8 / 89.3 / 118.0 |
| cuda-8b-jam | Studio 8B, every 250 ms; the same jam path | 5.87 → 2.64 | 0.106 / 0.685 / 1.127 | 0 | 0 / 0 | 0 | 240 / 160 / 80 / 0 / 0 | 63.7 / 65.3 / 70.2 |
| cpu-4b-250 | Standard 4B on the CPU, every 250 ms | 5.78 → 14.74 | 0.100 / 3.402 / 8.776 | 0 | 0 / 0 | 0 | 30 / 0 / 0 / 30 / 0 | 2011.5 / 2015.2 / 2018.9 |
| cpu-8b-250 | Studio 8B on the CPU, every 250 ms | 3.08 → 14.43 | 0.103 / 2.675 / 7.194 | 0 | 0 / 0 | 0 | 30 / 0 / 0 / 30 / 0 | 2012.2 / 2015.9 / 2018.6 |

## What this says
- **Hard gates: PASS for Standard 4B and Studio 8B**, on the GPU and on the CPU, every 250 ms, back to
  back, behind Chat generations, and under the busiest engine path (jam swap + move + take).
- **p99 (advisory)**: under 1 ms in six GPU rows; over it in four. The first 4B row (2.955) ran while
  the load rose from 4.0 to 13.7 (other jobs: the 8B row right after it ended at load 1.5), and its
  repeat at load 2.9 → 1.8 read 0.627. The 8B every-250 row read 1.634 at load 4.1 → 1.5 while the 8B
  back-to-back row, with four times the checks, read 0.808; the 4B burst 1.052 at load ~4. The p99
  does not grow with the check rate, and the other GPU rows ended at load 1.5 to 3.8; the misses
  track the machine more than the check. Not proven clean: no row was run twice under identical quiet conditions
  except the 4B pair.
- **On the GPU the check is fast and never timed out**: 4B median 41 to 44 ms, 8B 63 ms, alone;
  behind a Chat generation, 0.5 s (4B) and 1.1 s (8B), still inside the 2 s deadline (0 of 173
  timed out). The 8B behind Chat is above `RELEVANCE_MEDIAN_LIMIT_MS` (1,000 ms) at the median; in
  adv10's record (ce1cc2cf) `busy` excuses only timeouts and answered times always feed the median,
  so three checks in a row that each waited behind a Chat on Studio would switch the check off for
  10 minutes (a read for adv10, not a click finding).
- **On the CPU every check timed out** (30 of 30 for both models, each at the 2 s deadline; not
  investigated whether the 2,322-char prefix ever finishes decoding inside one) and the load rose to ~14.5 from the inference
  threads; the click's hard gates still held, p99 2.7 to 3.4 ms. The app does not send checks on a CPU
  build, and a GPU build that lands on the CPU stops after two timeouts in a row (the record).

## Commands
```sh
# export (light; from the TypeScript at run time)
bash plans/coach/tools/probe-advp.sh export                      # en-10,en-9 -> /tmp/coach-advp/checks/requests.jsonl
# builds (queue; the bin's unit tests, then the release binary)
job submit --name coach-advp-build-cuda2 --ram 12G --est 20m --cwd <wt> -- bash .../run.sh bash <wt>/plans/coach/tools/probe-advp.sh build cuda
job submit --name coach-advp-build-cpu2  --ram 12G --est 20m --cwd <wt> -- bash .../run.sh bash <wt>/plans/coach/tools/probe-advp.sh build cpu
# rows (queue, one at a time with --lock coach-advp-probe; the script takes /tmp/coach-heavy.lock alone and waits for load < 6)
M=~/scratch/yames-c3b-models; R=/tmp/coach-advp/checks/requests.jsonl
job submit --name coach-advp-p-baseline      --ram 2G            --lock coach-advp-probe ... probe-advp.sh run baseline      cuda --no-llm --volume 0.01
job submit --name coach-advp-p-cuda-4b-250   --ram 8G  --gpu 6G  --lock coach-advp-probe ... probe-advp.sh run cuda-4b-250   cuda --gguf $M/Qwen3-4B-Q4_K_M.gguf --advice-check $R --volume 0.01
job submit --name coach-advp-p-cuda-4b-250b  (the same, repeated)
job submit --name coach-advp-p-cuda-8b-250   --ram 10G --gpu 9G  ... run cuda-8b-250   cuda --gguf $M/Qwen3-8B-Q4_K_M.gguf --advice-check $R --volume 0.01
job submit --name coach-advp-p-cuda-4b-burst ... run cuda-4b-burst cuda --gguf $M/Qwen3-4B-Q4_K_M.gguf --advice-check $R --check-burst --volume 0.01
job submit --name coach-advp-p-cuda-8b-burst ... run cuda-8b-burst cuda --gguf $M/Qwen3-8B-Q4_K_M.gguf --advice-check $R --check-burst --volume 0.01
job submit --name coach-advp-p-cuda-4b-chat  ... run cuda-4b-chat  cuda --gguf $M/Qwen3-4B-Q4_K_M.gguf --advice-check $R --check-with-chat --volume 0.01
job submit --name coach-advp-p-cuda-8b-chat  ... run cuda-8b-chat  cuda --gguf $M/Qwen3-8B-Q4_K_M.gguf --advice-check $R --check-with-chat --volume 0.01
job submit --name coach-advp-p-cuda-4b-jam   ... run cuda-4b-jam   cuda --gguf $M/Qwen3-4B-Q4_K_M.gguf --advice-check $R --jam-swap --jam-move --jam-take --volume 0.01
job submit --name coach-advp-p-cuda-8b-jam   ... run cuda-8b-jam   cuda --gguf $M/Qwen3-8B-Q4_K_M.gguf --advice-check $R --jam-swap --jam-move --jam-take --volume 0.01
job submit --name coach-advp-p-cpu-4b-250    --ram 8G            ... run cpu-4b-250    cpu  --gguf $M/Qwen3-4B-Q4_K_M.gguf --advice-check $R --volume 0.01
job submit --name coach-advp-p-cpu-8b-250    --ram 10G           ... run cpu-8b-250    cpu  --gguf $M/Qwen3-8B-Q4_K_M.gguf --advice-check $R --volume 0.01
```
Logs: `/tmp/coach-advp/probe-<row>.log`; memory samples `/tmp/coach-advp/rss-<row>.csv`.

## Not covered
- The shipping backends (Vulkan on Windows / Linux, Metal on macOS): nothing runs on the RTX today.
  The Vulkan row is the same command with the `coach-llm-vulkan` binary on the RTX, after 20:00.
- The probe drives `coach::ask` directly, not through Tauri's `spawn_blocking` and the webview; the
  IPC hop is not on the audio path, and the worker, its priority and the queue are the app's.
