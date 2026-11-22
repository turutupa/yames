# Session 12's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S11.md`)

Kept current by session 12's orchestrator as it works. Started Sunday 2026-11-22 at 11:05 PST (this
machine's `date`) on `coach` at d21edb9a (delivery 3, code 45f23f0d). Where this and `HANDOFF-S11.md`
differ, this wins.

**The plan** is the newest entry of `~/yames-coach-design-out/OWNER-UPDATES.md` (2026-11-22 11:05: the
owner's answers to every pending decision): the advice set merged and switched on in English behind a
loaded model's yes (`ADVICE_CHECK = "required"`) if its conditions are met; the router branch merged,
not offered; a plateau rest that ends on a day; **a delivery by 18:30 PT**; the RTX half after 20:00.

## How session 12 runs

- Rules for every agent: `plans/tasks/coach/RULES-S10.md` with session 12's changes at the top of
  `plans/tasks/coach/NEXT-LEGS-s12.md` (the briefs).
- Marker files, review diffs and reads: `/tmp/coach-orch/s12/` (`<leg>-code`, `<leg>-review.diff`,
  `<leg>-review.md`, `<leg>-done`).
- The relay: two peer sessions are named `paseo-test-*` today (`paseo-test-1c`, `paseo-test-c0`);
  messages go to both.
- Before 20:00 the RTX runs only `gates-rtx.sh coach --rust <touched specs>` and
  `installer-rtx.sh coach`.

## State (11:30)

Running, all launched at 11:25 (opus, medium):

| leg | worktree / branch | what | ends with |
|---|---|---|---|
| adv10 | `~/yames-coach-adv` / `coach-adv` (from 7ea2dafd) | the switch-on conditions: the "too slow" record (a busy worker is not a slow one; reset on a model change; expiry), the contrast after the cue, findings 3, 4, 7 of `adv9c-review.md`, the tiers that may check as one constant; a read; the freeze; a fresh set `en-11` (80 out-of-scope, 40 technique) measured once behind both models with `"required"` | `adv10-code` (12:40) → read → `adv10-done` (14:30) |
| advp | `~/yames-coach-advp` / `coach-advp` (from `coach-adv` 7ea2dafd) | the click probe with checks firing: a probe mode that sends the real check; rows for Standard and Studio on the DGX | `advp-done` (14:15), `evals/coach/results/2026-11-22-advice-check-probe.md` |
| c3d3i | `~/yames-coach-c3d3b` / `coach-c3d3b` (from ba844500) | Rust: `c3d3h-review.md` 1 to 3, `c3d3f` 4, `c3d3g` L2 | `c3d3i-code` (13:00) → the end-to-end read of the warm-up path → `c3d3i-done` |
| c3d3j | `~/yames-coach-c3d3j` / `coach-c3d3j` (from `coach-c3d3b` ba844500) | UI: `c3d3g-review.md` M1 (the wizard's download dropped), L3 (three Settings lines), L4, L1 | `c3d3j-code` (13:15) → read → `c3d3j-done`; then merged into `coach-c3d3b` |
| plat1 | `~/yames-coach-plat1` / `coach-plat1` (from `coach`) | a plateau rest ends on a day | `plat1-code` (12:45) → read → `plat1-done` |

Then, in this order: merge `coach-adv` (off) and `coach-advp`; merge `coach-c3d3j` into
`coach-c3d3b`, then that into `coach`; merge `coach-plat1`; **advon** (the switch as one commit,
only if adv10's fresh-set number and advp's hard gates pass); the DGX gates on the combined head
(tsc, vitest, build with `check:dist-advice`, `gates-rust.sh`, the full layout suite); the RTX
(`gates-rtx.sh coach --rust` with the touched specs, `installer-rtx.sh coach`); the bundle, a STATUS
line, "Since the 07:15 build" at the top of `TEST-TOMORROW.md`, a message to the relay.

**The switch's conditions (the owner's entry, item 1) and where each stands:**
1. the "too slow" record: adv10, phase 1;
2. the buzz contrast after the cue: adv10, phase 1;
3. a new fresh set measured once after the freeze: adv10, phase 2. The bar: more than 4 of 80
   out-of-scope questions with a card behind the check, or any card of the misleading kind → off;
4. the click probe on the DGX with checks firing: advp (hard gates: missed beats, callback
   allocations and frees, dropped notifications, all 0);
5. M2 (the check's latency on Vulkan): after 20:00 on the RTX; does not hold the switch; if it
   fails, the switch goes off again in the next build.

## After 20:00 (the RTX half)

The router's b2d on Vulkan and the probe's Vulkan row with `--router … --llm-load` (commands:
`progress/rt2.md`, `progress/rg1.md`); the advice check's latency "M2" (`progress/adv9c-check.md`
has the steps and the bar); the full RTX layout suite on the delivered head (`gates-rtx.sh coach
--shards 4`); then a STATUS line with the numbers and a message to the relay. The upload of the
router file and `ROUTER_OFFERED` are the relay's and the owner's, not this build's.

## Refused

Nothing so far.

## Housekeeping

- Worktrees from before that can go once someone has time: `-adv1` to `-adv4` (merged into
  `coach-adv`), `-night`, `-base` (scratch).
- `tests/e2e/probe.sh`'s GPU leg still calls sudo: not run, still to fix in the script.
