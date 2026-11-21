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
| rules1c (worktree `-rules1`) | launched 09:45 | a third reader runs their own lines through its tryer, both directions; merge; `ask ask-tools ask-typed` |
| c5a1b | launched 09:45 | store reviewer; merge; then the catalogue is frozen with c3c's grammar commit |
| c3c | launched 09:45 | merge its grammar commit early (named at the top of `progress/c3c.md`); reviewer on the rest |
| mso1 | launched 09:45 | store reviewer; merge; parity manifest |
| inst1 | launched 09:45 | store reviewer; merge; parity manifest |
| tc3 | launched 09:45 | a fresh reader on `tc3.keys.txt` and three languages; merge; `tool-coach` |
| pol3a | launched 09:45 | short review; merge |
| rtx3 | launched 09:45 | read its scripts; then `gates-rtx.sh` splits the orchestrator's gates across both machines |
| hear1 | launched 09:45 | plan first; reviewer (`ipc.ts`, playback hooks; audio reviewer if Rust) |
| ho2 | launched 09:45 | ten items per language read by a fresh reader; merge |
| pol3b | not launched | after c5a1b merges (`useSessionRun.ts`, R) |
| c3d2b | not launched | after the freeze: c3d2b-data, then c3d2b-train |
| c6b | not launched | docs, last |
| training | B2 (1.7B LoRA) running since 07:10, est 9 h; A (4B LoRA, est 22 h) queued on the same lock | `~/scratch/yames-c3d/runs/<candidate>/RESULT.md`; `tabulate.mjs --all`; commit the table |
| quiet-machine runs | job `coach-s7-probe-quiet` submitted 09:40 (the five hear-back probe runs, each waits 5 min for a load under 6) | `smooth.spec.ts` alone and the e2e probe still owed |
