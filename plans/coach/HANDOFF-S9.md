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

| Leg | Worktree / branch | What | State |
|---|---|---|---|
| int3 | `-int3` / `coach-int3` | pol3b, then c3d3a, then pg1 on one branch; RTX gates with `--rust`, `smooth.spec.ts` and the `coach-llm` suite on the DGX | running (20:50) |
| inst3 | `-inst3` | "What do you play?" on Today / Settings offers Electric, Acoustic, Bass | running |
| wiz1 | `-wiz1` | the wizard's first step starts with nothing checked | running |
| fin1 | `-fin1` (from `coach-pol3b`) | "Remove" for today's finisher on Today | running |
| rt1 | `-rt1` | scores b1c, b1d, stock on the fixed prompt; results under `evals/coach/results/` | running (until about 06:00) |
| pg1 read | reviewer | `resolve.ts` refactor, `choiceFactsFrom` | running → `/tmp/coach-orch/s9/pg1-review.md` |
| c3d3a read | reviewer | the third fix (adc82b48), stock tiers unchanged | running → `c3d3ad-review.md` |
| pol3b read | reviewer | the three hunks after 682975aa (store cap, finisher holds, `hearEpoch`) | running → `pol3b2-review.md` |
| pol4 | not created | tester-visible leftovers (brief in NEXT-LEGS-s9) | after int3 merges |
| c6b | not created | docs | after the three small legs report |

Delivery 2f's combined head (e3b2e40b) was in the RTX's queue at 20:40
(`gates-rtx.sh --summary e3b2e40b`); its result goes into STATUS as one line.

## Next steps if this session ends here

1. Read the three review files; write `/tmp/coach-orch/s9/c3d3a-go` and `pg1-go` (the sha to
   merge) when the verdict is MERGE, or send the findings to a small fix agent on that worktree
   first. int3 waits forty minutes for them, then reports with what it has.
2. When `/tmp/coach-orch/s9/int3-done` exists and its gates are green:
   `git merge --no-ff coach-int3` on `coach`, STATUS line, `bash plans/coach/tools/bundle.sh`.
3. inst3, wiz1, fin1: store read where the brief says R, then merge each (`git merge coach` in
   the worktree first; the locale files and the parity manifests are the shared ground).
4. The combined head: `gates-rtx.sh coach --rust --shards 4` (the whole layout suite when no spec
   is named) plus DGX jobs for `smooth.spec.ts` and the rest; then TEST-TOMORROW.md.

## Refused (things the permission mode or the policy declined)

(none yet)

## Questions for the owner (collected for TEST-TOMORROW.md's "Decisions for you")

1. General advice from a model: accept the implied-claim residue after a third reader, or answer
   "advice" from entries we write ourselves? (three example lines to be added)
2. The router beside a stock model (router chooses, Studio writes): numbers owed if a router
   passes the gate.
