# Session 8's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S7.md`)

Kept current by session 8's orchestrator as it works. Started 2026-11-21 15:40 by this machine's
clock, on `coach` at delivery 2d. Where this and `HANDOFF-S7.md` differ, this wins.

## How session 8 runs (what changed in the method)

- Briefs: `plans/tasks/coach/NEXT-LEGS-s8.md` (one section per leg; its header says how a leg gates
  on the RTX). A prompt is: read `/tmp/coach-orch/s8/RULES-S8.md` (the rules block, one file; if
  `/tmp` was cleared, `RULES-FOR-PROMPTS.md` is the same list), `code-leg-prompt.md`, the leg's
  section, "beside you", the report's first lines. Reviewers get a diff under `/tmp/coach-orch/`,
  the full worktree to read, numbered questions, "how failures rank", and write
  `/tmp/coach-orch/<leg>-review.md` ending in a `VERDICT:` line (wait on it with
  `wait-until --timeout 9m file <review> --grep VERDICT`).
- **Marker files instead of waiting for reports**: a fix leg writes its head sha to
  `/tmp/coach-orch/s8/<leg>-done`, the orchestrator writes `coach`'s sha to
  `/tmp/coach-orch/s8/int2-merged`; a leg that depends on another waits on the file with
  `wait-until`. It let the integration leg, two fix legs and three dependants overlap.
- **An integration branch for a queue of finished branches** (int2: six branches, one `--no-ff`
  merge each, tsc after each, the full gates once on the RTX), with the two owed re-reads and their
  fix legs running beside it on the original worktrees and merged into it a second time.
- **A finished agent is resumed with `SendMessage`** for its review's fixes or its merge of
  `coach`: it keeps its context (lb2's two fixes took fifteen minutes; c3cd's vocabulary growth
  ten).
- One call each: `bash plans/coach/tools/bundle.sh` (the delivery's bundle);
  `bash /tmp/coach-orch/s8/mt.sh coach <branch>…` (dry-run merges: clean, or the files in conflict).
- The RTX has ONE lock: five legs' gates queued 20 to 40 minutes behind each other this session.
  Fix legs gate named vitest files and two or three layout specs on the DGX's queue instead.
- **Merged on tsc + vitest + build, before the layout shards** (int2, once): the head differed from
  the gated branch by docs only and the retrain's leg was waiting on it. The delivery waited for
  the layout shards. Do it only when every merged branch had its own layout specs green.

## STATE (update at every merge)

See the table at the end of this file.
