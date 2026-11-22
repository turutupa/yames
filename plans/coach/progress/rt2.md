# Leg rt2: the trained router's numbers (session 10)

No app code. Branch `coach-rt2`, log folder `/tmp/coach-rt2/`. Scratch `~/scratch/yames-rt2/`.

## Job 2: b1d on Vulkan on the RTX (window: submit by 05:40, done by 07:00 PST)

The old binary `C:\yt-coach\bin\coach-eval-vk.exe` (rtx2, built at b5170fca) is usable for d01b3b8c's
requests: `git diff b5170fca d01b3b8c` touches nothing in `src-tauri/src/bin/coach-eval.rs`,
`src-tauri/src/coach/`, `Cargo.toml` or `Cargo.lock` (only `commands.rs`, `db.rs`, `lib.rs`); the requests
are rendered on the DGX. No rebuild, the gate clone not touched.

- b1d GGUF: `~/scratch/yames-c3d/runs/b1d-06b-full-d01b3b8c/gguf/final-q8_0.gguf`, SHA-256
  `e579ca499dc25288b9b85554bdb01ed7bcc8ab3c34f905b029c004f42ce483fc` -> RTX `C:\yt-coach\models\b1d-final-q8_0.gguf`
  (a new name: `final-q8_0.gguf` there is b1's).
- Requests: b1d's `heldout/alone/requests.jsonl` (1,245 items, all three parts; byte-equal to stock-4b's per
  rt1), SHA-256 `0216ecc9be259cabb444fb7877f89ffa8c8c779ff8463044a47991a9c0f3ae09` -> `C:\yt-coach\evals\requests.jsonl`.
- Submitted 04:15 PST, all `--lock coach-rtx --priority low`, behind the four layout shards:
  `coach-rt2-pull-b1d` (2472), `coach-rt2-pull-req` (2473), `coach-rt2-eval-b1d-r1` (2474), `coach-rt2-eval-b1d-r2` (2475).
- DONE: pulls and r1 ran 05:30 to 05:32 PT (PASS; 1,245 outcomes, 103 s). r2 cancelled while queued (layout
  shards ahead would have run it past 07:00); r1 was already warm (first turn 234 ms). Scored by
  `coach-rt2-vk-score` (2580); results `evals/coach/results/2026-11-22-b1d-vulkan.md`, summary
  `/tmp/coach-orch/s10/rt2-vulkan.md`. Same accuracy (1,239/1,245 identical), median 61 ms, p95 121 ms.
  A repeat (r2), if ever wanted, after 20:00: the eval line above with label `vk-b1d-q8-r2`, then the steps below.
- The steps used (each a plain command):
  1. `job logs coach-rt2-eval-b1d-r2 -n 3000 > ~/scratch/yames-rt2/vk/r2-joblog.txt` (same for r1)
  2. `bash <worktree>/plans/coach/tools/rtx/rtx2-outcomes.sh ~/scratch/yames-rt2/vk/r2-joblog.txt vk-b1d-q8-r2 > ~/scratch/yames-rt2/vk/r2-outcomes.jsonl`
  3. `job submit --name coach-rt2-vk-score --ram 4G --est 5m -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash ~/scratch/yames-rt2/vk-score.sh vk-b1d-r2 ~/scratch/yames-rt2/vk/r2-outcomes.jsonl <b1d requests> ~/scratch/yames-rt2/runs`
     (`vk-score.sh`: `score --part all` with the d01b3b8c harness, then measure-parts.sh, which skips the model)
  4. `cp -r ~/scratch/yames-rt1/runs/b1d-06b-full ~/scratch/yames-rt2/runs/`, then tabulate-parts.mjs into
     `evals/coach/results/2026-11-22-b1d-vulkan.md` with labels `b1d-06b-full vk-b1d-r2`; `node rtx2-diff.mjs` CUDA vs Vulkan.

## Job 1: the 1.7B LoRA (b2d)

DONE. `coach-pg1-b2d-17b-lora` (2392) finished 05:19 PT (2,494 steps; selected `final-q8_0.gguf`, val 95.0%,
SHA-256 `ae6c7980...b972b703d`, 1,834,426,208 B; held-out 1,245 items). rt1.md section D's steps: copy to
`~/scratch/yames-rt1/runs/b2d-17b-lora/alone-all` (`cmp` clean), `coach-rt2-b2d-score` (2550, no model run),
tabulate-parts into `evals/coach/results/2026-11-22-pg1-b2d.md`, summary `/tmp/coach-orch/s10/rt2-b2d.md`.
Chain parts 1+2: 329/375 (87.7%), wrong 16/900 (1.8%), 4 languages at the gate (en, de, fr, zh-CN); alone
344/375 (91.7%), 16/900 (1.8%), at the gate overall, 10 languages.
