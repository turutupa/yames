# Session 9's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S8.md`)

Kept current by session 9's orchestrator as it works. Started 2026-11-21 20:35 by this machine's
clock, on `coach` at 31bd6a34 (delivery 2f's docs). Where this and `HANDOFF-S8.md` differ, this wins.

**The goal of this session:** the owner tests `coach` from the bundle at 07:00 on Sunday
2026-11-22. Land what is finished, build the relay's three answers, gate the combined head (tsc,
vitest, build, `test:rust`, the FULL layout suite), bundle, and write
`plans/coach/TEST-TOMORROW.md`. Anything not green by about 05:00 stays on its branch and gets a
line in that file. Nobody merges `coach` into `revamp` for now.

## How session 9 runs

- Briefs: `plans/tasks/coach/NEXT-LEGS-s9.md`. Rules for every agent: `/tmp/coach-orch/s9/RULES-S9.md`
  (session 8's list plus: the RTX is the orchestrator's tonight, legs gate named files on the DGX's
  queue; **the choice prompt is frozen** for the router's training).
- Marker files under `/tmp/coach-orch/s9/`: `<leg>-code` (the sha a store reader starts from),
  `<leg>-done` (the gated head), `<x>-go` (the orchestrator tells int3 which sha to merge),
  `<leg>-review.md` (ends in a `VERDICT:` line), `rt1-b1c.md` / `rt1-b1d.md` (the router's tables).
- Commits by the orchestrator: identity and trailer as in the brief.

## State (update at every merge)

**OWNER-UPDATES 2026-11-21 ~20:55 changed the plan**: (1) `relay-revamp` (six commits of `revamp`,
Rust: Windows MMCSS, a detection fix, the bench) is merged into `coach` (done, 21:10); the final
gates must cover it (`test:rust` on the DGX, `--rust` on the RTX). (2) The owner tests from a
**Windows ARM64 installer** in `C:\Users\delgado\Desktop\yames-test\`, REQUIRED by 07:00, built by
us on the RTX through the queue (leg win1: scripts under `plans/coach/tools/rtx/`, a rehearsal
tonight, the real one from the final gated head; its file name and sha go at the top of
TEST-TOMORROW.md). The Android APK is the relay's.

| Leg | Worktree / branch | What | State (21:30) |
|---|---|---|---|
| inst3 | `coach-inst3` | "What do you play?" on Today / Settings offers Electric, Acoustic, Bass | **merged** (store read: MERGE, three LOW in `/tmp/coach-orch/s9/tester-notes.md`) |
| wiz1 | `coach-wiz1` | the wizard's first step starts with nothing checked; no focus ring on a card after a mouse click | **merged** (no store change) |
| relay-revamp | branch | revamp's six commits | **merged**, gates with the combined head |
| int3 | `-int3` / `coach-int3` | pol3b, c3d3a (go: 5051a40f), pg1 (go: 47e5a6e5, with the reviewed `namedHead` bound) on one branch, then `git merge coach`, RTX gates with `--rust`, DGX: `smooth.spec.ts`, `test:rust`, the `coach-llm` suite | running |
| fin1 | `-fin1` (from `coach-pol3b`) | "Remove from today" on the finisher's row | done at c890ef15, gated on the DGX; store read running → `/tmp/coach-orch/s9/fin1-review.md`; merge AFTER int3 (it holds pol3b) |
| win1 | `-win1` | the installer scripts and tonight's rehearsal | running → `/tmp/coach-orch/s9/win1-done` |
| rt1 | `-rt1` | scores b1c, b1d, stock on the fixed prompt; results under `evals/coach/results/` | running (until about 06:00) → `rt1-b1c.md`, `rt1-b1d.md` |
| tt1 | `-tt1` | drafts `plans/coach/TEST-TOMORROW.md` (placeholders for the installer, the router's numbers, the branches) | running → `tt1-done`, `tt1-evidence.md` |
| c6b | `-c6b` | docs | running → `c6b-done` |
| pol4 | not created | tester-visible leftovers (brief in NEXT-LEGS-s9; notes in `tester-notes.md`) | after int3 and fin1 merge |

The three owed reads: pol3b's late hunks MERGE (four LOW, `pol3b2-review.md`); c3d3a's last fix
MERGE for stock users, **five router-only findings to fix before `ROUTER_OFFERED` turns true**
(`c3d3ad-review.md`: 1 MEDIUM: Off does not stop a running warm-up); pg1 MERGE AFTER FIXES (1),
fixed and read (`pg1-review.md`; its LOW 3: `evalWorld.ts:284` builds every eval Session run as
ungraded to the cards: pre-existing, affects stock and trained alike, fix with the next retrain).

Delivery 2f's combined head (e3b2e40b) is GREEN on the RTX (STATUS, 20:50); the bundle was
rewritten at 58fb5f1a.

## Next steps if this session ends here

1. When `/tmp/coach-orch/s9/int3-done` exists and its gates are green:
   `git merge --no-ff coach-int3` on `coach`.
2. fin1: when `fin1-review.md` says MERGE (or its fixes are in), `git merge coach` in its
   worktree, then merge it into `coach`.
3. pol4 and c6b if they are green by about 05:00; otherwise they stay on their branches.
4. The combined head: `gates-rtx.sh coach --rust --shards 4` (the whole layout suite when no spec
   is named) plus DGX jobs for `smooth.spec.ts`, `npm run test:rust` and the e2e probe if the
   load is under 6; STATUS line; `bash plans/coach/tools/bundle.sh`.
5. The installer from the final head: the command in `/tmp/coach-orch/s9/win1-done` /
   `progress/win1.md`; its file name and sha at the top of TEST-TOMORROW.md.
6. TEST-TOMORROW.md: merge tt1's draft, fill the placeholders, have a fresh reader check ten
   lines against `tt1-evidence.md` and the code, commit, bundle again.

## Refused (things the permission mode or the policy declined)

(none yet)

## Questions for the owner (collected for TEST-TOMORROW.md's "Decisions for you")

1. General advice from a model: accept the implied-claim residue after a third reader, or answer
   "advice" from entries we write ourselves? (three example lines to be added)
2. The router beside a stock model (router chooses, Studio writes): numbers owed if a router
   passes the gate.
