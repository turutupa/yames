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

## B. b1c (`coach-c3d2b-b1c-06b-full`, job 1837, prompt BEFORE pg1)

Pending. Steps: `progress/c3d2bt.md` section 5 (frozen code `~/scratch/yames-c3d/code/26f74242/`).

## C. b1d (`coach-pg1-b1d-06b-full`, job 2120, prompt WITH pg1's fix)

Pending. Run `~/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/`.

## D. b2d (1.7B LoRA)

Only if b1c misses on right tool.
