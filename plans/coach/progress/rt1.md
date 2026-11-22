# Leg rt1: scoring the two router trainings (session 9)

No app code. Runs folder: `~/scratch/yames-rt1/runs` (stock on the fixed prompt, b1d, b2d).
Log folder `/tmp/coach-rt1/`. Gate: in the chain (rules first), right tool >= 90% and wrong action
< 2%, per language, against stock on held-out data.

## A. Stock on the fixed prompt (snapshot d01b3b8c's code)

Submitted 2026-11-21 ~21:45 PT, lock `coach-rt1-measure` (one after the other; two trainings share
the GPU: latency NOT comparable):

- `coach-rt1-stock-4b` (2278): `measure-parts.sh stock-4b .../Qwen3-4B-Q4_K_M.gguf ~/scratch/yames-rt1/runs`
- `coach-rt1-stock-8b` (2279): same with `Qwen3-8B-Q4_K_M.gguf`, label `stock-8b`

Command shape (cwd `/home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c`):
`bash .../plans/coach/tools/run.sh bash ~/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/measure-parts.sh <label> <gguf> ~/scratch/yames-rt1/runs`
(skips what exists: re-submit under a new name to continue).

DONE (stock-4b 21:17, stock-8b 22:03). Chain, parts 1+2 / part 3 (cards, advice, calls, wrong action):
4B 277/375 (73.9%), wrong 109/900 (12.1%) / 73/227, 33/45, 40/45, 33; 8B 317/375 (84.5%), wrong
185/900 (20.6%) / 37/227, 17/45, 42/45, 140. No language at the gate. Preview table
`/tmp/coach-rt1/stock-fixed.md`; the committed table comes with b1d's results file.

## B. b1c (`coach-c3d2b-b1c-06b-full`, job 1837, prompt BEFORE pg1)

DONE. Results `evals/coach/results/2026-11-21-c3d2b-b1c.md` (summary `/tmp/coach-orch/s9/rt1-b1c.md`).
Part 3 by `coach-rt1-b1c-p3` into `~/scratch/yames-rt1/runs-b1c/` (c3d2bt's old-prompt stock runs copied
there, so nothing was written into c3d2bt's folder). Chain parts 1+2: right tool 80.8%, wrong action
2.2%, 2 of 15 languages at the gate (de, zh-CN). **Missed on right tool: the 1.7B LoRA was submitted**
(pg1.md section 5's lines: mkdir, cp of the two rendered files, then `coach-pg1-b2d-17b-lora`, job 2392,
run `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c`, est 7 h, submitted ~22:20 PT).

A (stock on the fixed prompt) also finished: `stock-4b` 21:17, `stock-8b` 22:03 (both `measure ... finished`).

## C. b1d (`coach-pg1-b1d-06b-full`, job 2120, prompt WITH pg1's fix)

Pending. Run `~/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/`.

## D. b2d (1.7B LoRA)

Only if b1c misses on right tool.
