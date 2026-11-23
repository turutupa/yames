# Session 13's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S12.md`)

Kept current by session 13's orchestrator as it works. Started Sunday 2026-11-22 at 16:28 PST (this
machine's `date`) on `coach` at d95c98c0 (delivery 5's code cb004564 + the staged languages' text).
Where this and `HANDOFF-S12.md` differ, this wins.

**The plan**: OWNER-UPDATES' entry of 2026-11-22 11:05 (no newer entry at 16:30), and session 13's
brief: until 20:00 the DGX only (the advice set's next round and the Songs intermittents, on
branches, dark); from 20:00 the RTX half (`plans/coach/progress/rtxh.md`: probe, M2, b2d, the
layout shards, all on the lock `coach-rtx`); a delivery only when something that changes the app is
merged and gated.

## How session 13 runs

- Briefs: `plans/tasks/coach/NEXT-LEGS-s13.md` (rules on top of `RULES-S10.md`; the round's pass
  table, written before any measurement).
- Marker files, review diffs and reads: `/tmp/coach-orch/s13/` (`<leg>-code`, `<leg>-review.diff`,
  `<leg>-review.md`, `<leg>-done`).
- The relay: peer sessions named `paseo-test-*` (16:30: `paseo-test-1c`, `paseo-test-3d`).

## State (16:50)

Running (opus, medium; all from d95c98c0):

| leg | worktree / branch | what | ends with |
|---|---|---|---|
| advr | none (read-only) | the independent read of the freeze commit's last fixes (679de11b against 66c7ae89, `lookup.ts`) | `/tmp/coach-orch/s13/advr-review.md` (VERDICT); its findings are adv15b's work list |
| adv15a | `~/yames-coach-adv15a` / `coach-adv15a` | the triage card under the check: the heading, or a check of its own for the triage entry, or a fallback; measured on the development sets | `adv15a-code` (18:30) → read → `adv15a-done` |
| adv15b | `~/yames-coach-adv15b` / `coach-adv15b` | `lookup.ts`: advr's findings; the caveat's share of technique cards under 18% at the lookup with 0 bare | `adv15b-code` (18:30) → read → `adv15b-done` |
| advw | `~/yames-coach-advw` / `coach-advw` | a model turn waits for a busy worker (a visible line, its own deadline, ended by a Take); busy answers do not feed the check's median | `advw-code` (18:45) → read → `advw-done` |
| songs1 | `~/yames-coach-songs1` / `coach-songs1` | `songs-review.spec.ts:191`, three `songs-seek` scenes: app or test, with repeat runs | `songs1-code` (18:45) → read → `songs1-done` |

Then: the three advice branches merged into a round branch `coach-adv-r2` (from `coach`), one read
of the combination if the merge touched shared lines, the freeze, **adv16**: two fresh sets `en-15`
and `en-16` (helpers who saw no earlier set), one run per model, judged by the table in
NEXT-LEGS-s13.md. Only a round that passes both sets under both models is merged into `coach`.

## The RTX half (from 20:00)

Not started. Order: `rtxh-probe.sh coach`, `rtxh-m2.sh coach`, `rtxh-b2d.sh` (+ `score r2`),
`gates-rtx.sh coach --no-node --shards 4`. If M2 fails: revert 587fc5ee, gate, installer,
TEST-TOMORROW, STATUS, the bundle, the relay.

## Refused

Nothing so far.

## Housekeeping (unchanged from session 12)

- `~/yames-coach-advon-rv` (the revert proof, an uncommitted revert on purpose), `-night`, `-base`:
  scratch worktrees, to remove on a human's word.
- `tests/e2e/probe.sh`'s GPU leg still calls sudo: not run, still to fix.
