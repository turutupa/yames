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

DONE 03:55 PT. Results `evals/coach/results/2026-11-22-pg1-b1d.md` (summary `/tmp/coach-orch/s9/rt1-b1d.md`).
**The snapshot d01b3b8c's held-out stage ran all 1,245 items (parts 1, 2 and 3) in one go**, so nothing
was re-run: `heldout/alone` copied to `~/scratch/yames-rt1/runs/b1d-06b-full/alone-all` (requests `cmp`
equal to stock's), then `coach-rt1-b1d-score` (measure-parts.sh, which skips the model when
`alone-all/results.json` exists) re-scored per part, then tabulate-parts.mjs. Chain, parts 1+2: right tool
313/375 (83.5%), wrong action 27/900 (3.0%), **2 of 15 at the gate (en, zh-CN)**; alone 4 (en, it, ru,
zh-CN). Stock on the same prompt: 0 languages; wrong action 12.1% (4B) / 20.6% (8B) in the chain.

## D. b2d (1.7B LoRA)

Submitted (b1c missed): `coach-pg1-b2d-17b-lora` (2392), run `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c`.
Still training at 03:56 (step 1,740, 0.19 steps/s; if ~3,740 steps like b1c: training ~07:00, held-out
~08:00). NOT scored by this session (stop at 06:00). To score it, as C, each a plain command:

1. `tail -n 1 ~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/STATUS` says `pipeline b2d-17b-lora-d01b3b8c finished`;
   `cat ~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/SELECTED` gives the GGUF; check its held-out line
   says 1245 items (`grep "Tool eval" .../STATUS | tail -n 1`).
2. `mkdir -p /home/dgx-delgado/scratch/yames-rt1/runs/b2d-17b-lora`
3. `cp -r /home/dgx-delgado/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/heldout/alone /home/dgx-delgado/scratch/yames-rt1/runs/b2d-17b-lora/alone-all`
4. `cmp /home/dgx-delgado/scratch/yames-rt1/runs/b2d-17b-lora/alone-all/requests.jsonl /home/dgx-delgado/scratch/yames-rt1/runs/stock-4b/alone-all/requests.jsonl` (must be silent)
5. `job submit --name coach-rt1-b2d-score --ram 4G --est 5m --lock coach-rt1-measure --cwd /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/measure-parts.sh b2d-17b-lora <gguf from SELECTED> /home/dgx-delgado/scratch/yames-rt1/runs`
   then `job wait coach-rt1-b2d-score --timeout 9m`.
6. `node /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/tabulate-parts.mjs <worktree>/evals/coach/results/2026-11-22-pg1-b2d.md /home/dgx-delgado/scratch/yames-rt1/runs stock-4b stock-8b b1d-06b-full b2d-17b-lora`,
   a header + "What it says" (Edit; shape as the b1d file), commit, summary `/tmp/coach-orch/s9/rt1-b2d.md`.
