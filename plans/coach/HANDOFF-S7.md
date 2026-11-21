# Session 7's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section and `HANDOFF-S6.md`)

Kept current by session 7's orchestrator as it works. Newer than `HANDOFF-S6.md`; where they differ,
this wins. Started 2026-11-21 09:30 by this machine's clock, on `coach` at delivery 2a (54c8aad9).

## How session 7 runs

- Briefs: `plans/tasks/coach/NEXT-LEGS-s7.md` (one section per leg, and the table of shared files).
  A prompt is: the rules block (`/tmp/coach-orch/s5/RULES-INLINE.md`), `code-leg-prompt.md`, the
  leg's section, "beside you", "what the orchestrator will check".
- The owner's four 1k decisions were already built (chip1, rem2, nf1, hd1: merged in sessions 4 to
  6). The relay's answers to session 6 (OWNER-UPDATES, last entry) are this session's new legs:
  **mso1** (a milestone is said once, ever: stored), **inst1** (a fallback instrument is not a
  choice: ask once), **tc3** (fatigue tips: no wording that implies a detector), **rtx3** (the RTX's
  own clone, node_modules, a browser, gates beyond Rust; the refs and the worktree registration in
  the owner's repository there removed).
- Reviews as in session 6: every leg gets a fresh opus reader with concrete questions; a fix leg on
  the same worktree; a re-read where the fix touched the same ground.

## State (worktree `~/yames-coach-<leg>`; check `git branch --no-merged coach`, `job ls`)

| Leg | State | Next |
|---|---|---|
| rules1c (worktree `-rules1`) | built and gated on its branch (tryer: `node scripts/coach-eval.mjs try --file F`); **third reader running** → `/tmp/coach-orch/rules1c-review.md` | fix leg if asked, merge (it shares the per-locale `commands/*.json` with c5a1b: the second to merge resolves), `ask ask-tools ask-typed ask-cards` |
| c5a1b | running (the tool is final: `make_finisher(jam?)`, top of `progress/c5a1b.md`) | store reviewer; merge; then the catalogue is frozen with c3c's grammar commit `e73a9b55` |
| c3c | running (grammar commit `e73a9b55`: the "advice" answer; `CHOICE_TOOLS_TOKENS` 1100 → 1150, c5a1b set 1120: resolve at the merge) | reviewer on the prose turn and the guard |
| mso1 | **merged** (review MERGE; six LOW in `mso1-review.md` for pol3b: L2 a later real benchmark improvement on the same plan day is never said; L3 the cap drops `firstPassed` first) | `done-leg.sh mso1` |
| inst1 (+ **inst1b running**) | review `inst1-review.md`: MERGE AFTER FIXES (M2 a wizard re-run overwrote the evidence; M3 Next on W1's untouched preselection counted as a choice and W1 has no bass option; M4 the receipt left out what else the press changes; M5 model prompts named the fallback instrument). My decisions are in inst1b's prompt: an untouched Next is not a pick; no bass option added to the wizard (a question for the owner) | a short re-read of inst1b's diff (since 346b41fc), merge, parity manifest, `reminder today-line firstrun coach-settings settings short-window phone-learning` |
| tc3 (+ **tc3b running**) | review `tc3-review.md`: MERGE AFTER FIXES (bass lines timed against "the kick"; stroke-direction lines; de / es / fr turned "lean into the beat" into body instructions) | merge after tc3b, `tool-coach` (port 5646 was taken on the DGX: run it on the RTX); then **tc4**: the review's H3 to H5, M2 to M5 (about 55 lines that say more than their trigger: attack / touch claims, every `low_confidence` line, `check_in` lines) and `interventions.ts`' fatigue entries |
| pol3a | running | short review; merge |
| rtx3 | **merged**: `bash plans/coach/tools/rtx/gates-rtx.sh <branch> [--rust] [--paths] [--no-node] [--shards N] [specs…]`, then `--summary <sha8>`. tsc 0.2 min, vitest 5.9, build 0.3, layout shards 2.5 to 4.4 there; the relay's `win-mmcss` worktree and ref in the owner's repository were left alone | use it for every batch gate; a cancelled RTX job leaves Windows processes: `rtx-job.sh setup procs` / `procs-stop` |
| hear1 (+ **hear1b running**) | review `hear1-review.md`: MERGE AFTER FIXES (a preview's late `load_song` can land on Jam, Drill or the click; a send that never answers leaves the hold set) | re-read of hear1b's diff (since 09498ed7; every new call site in a start path), merge, `ask-make ask-make-phone my-exercises short-window jam` |
| ho2 | **merged** (453 items, part 2, separately hashed; `--part 1` reproduces earlier numbers) | nothing measured on part 2 yet; c3d2b adds items for the 14 newer cards, `make_finisher`, "advice" |
| rtx4 | running: the five hear-back probe runs on the RTX, twice (the DGX skipped all five again at 09:40 to 09:56: load 10 to 60) | the table in `progress/rtx4.md` into STATUS; hard gates decide there, p99 is advisory (the baseline misses it: MMCSS, the relay's fix) |
| pol3b | not launched | after c5a1b merges (`useSessionRun.ts`, R) |
| c3d2b | not launched | after the freeze: c3d2b-data, then c3d2b-train |
| c6b | not launched | docs, last |
| training | B2 (1.7B LoRA) running since 07:10, est 9 h; A (4B LoRA, est 22 h) queued on the same lock | `~/scratch/yames-c3d/runs/<candidate>/RESULT.md`; `tabulate.mjs --all`; commit the table |
| quiet-machine runs | the probe: rtx4 (above). `smooth.spec.ts` on the RTX inside a mixed shard: 1 failure (`:405` "a tool never loads the 3D engine", a 30 s `page.goto` timeout), re-running alone there (`coach-rtx-140ff78b-layout`) | the e2e probe (Linux only) is still owed on a quiet DGX |
| gates on `coach` at 140ff78b (ho2 + mso1 + rtx3), on the RTX | tsc, vitest **52,109 passed**, build, paths check, layout `companion short-window smooth` 125 of 126 | – |
