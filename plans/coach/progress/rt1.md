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

Pending. Run `~/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/`. The pipeline's held-out stage runs
parts 1+2 only (900 items, `heldout/alone/outcomes.jsonl`); part 3 is joined, as for b1c. Next commands:

1. `tail -n 3 ~/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/STATUS` ends `pipeline ... finished`;
   `cat .../SELECTED` gives `<snapshot> <gguf>`.
2. `job submit --name coach-rt1-b1d-p3 --ram 6G --gpu 4G --est 15m --lock coach-rt1-measure --cwd /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh env MODEL_PART=3 PREV_OUTCOMES=/home/dgx-delgado/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/heldout/alone/outcomes.jsonl bash /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/measure-parts.sh b1d-06b-full <gguf from SELECTED> /home/dgx-delgado/scratch/yames-rt1/runs`
   then `job wait coach-rt1-b1d-p3 --timeout 9m`; add a line (Edit) to the candidate's `heldout/COUNT`.
3. `node /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/tabulate-parts.mjs /home/dgx-delgado/yames-coach-rt1/evals/coach/results/2026-11-22-pg1-b1d.md /home/dgx-delgado/scratch/yames-rt1/runs stock-4b stock-8b b1d-06b-full`,
   add a header + "What it says" (Edit), commit, summary to `/tmp/coach-orch/s9/rt1-b1d.md`.
4. Not-blind part-3 items for this data: check pg1's leak-guard output if it names any (b1c's were
   de-p3-009, de-p3-010, zh-CN-p3-021).

## D. b2d (1.7B LoRA)

Submitted (b1c missed): `coach-pg1-b2d-17b-lora` (2392), run `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c`.
Score it as C with label `b2d-17b-lora`, PREV_OUTCOMES from its `heldout/alone/outcomes.jsonl`, job name
`coach-rt1-b2d-p3` (LoRA GGUF may need more memory: `--ram 8G --gpu 6G`), results
`evals/coach/results/2026-11-22-pg1-b2d.md` (tabulate `stock-4b stock-8b b1d-06b-full b2d-17b-lora`),
summary `/tmp/coach-orch/s9/rt1-b2d.md`.
