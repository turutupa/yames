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

## DELIVERED at 13:10: delivery 4 (code 374afee2). Newer than everything below.

- Installer `Yames_1.3.0-local.2611221258_arm64-setup_374afee2.exe`, SHA-256
  `EA41A52FDECDA9B203B39F9F83362A5084EF420174302A81C5334D533E36FB2C`, in the drop folder;
  TEST-TOMORROW.md opens with "Since the 07:15 build"; STATUS's last line has every number; the
  bundle is rewritten; the relay (`paseo-test-1c`) was told.
- In it: plat1; the router branch (c3d3j, c3d3i), dark; the advice set (adv10, adv11), dark; s12fix
  (two test failures the combination showed: adv10's "every worker call is marked" test read a doc
  comment of the router branch as a call; plat1's counted `session.why.parked` lacked the plural
  forms `i18n.songs-wave.test.ts` wants: plat1 had run the other i18n tests, not that one. **A leg
  that adds a counted string runs `src/test/i18n.songs-wave.test.ts` too.**)
- **The advice switch stays off**: `en-11` failed (one misleading card), adv11 closed that class,
  `en-12` failed (two under Standard, one under Studio: "sustain is short on the g string", "buzzing
  sound on the first few frets"). Both sets are development sets now. The relay's rule from here:
  **on only after TWO consecutive clean fresh sets** written by helpers who saw no earlier set,
  each with 60 or more symptom or fault questions, 0 misleading cards, at most 1 in 20 out-of-scope
  with a card; the check's prompt stays as it is.
- Gates on 374afee2: DGX tsc, vitest 54,104, build + `check:dist-advice`, `test:rust` 1,324, the
  full layout suite 1,611 passed (11.5 minutes on the DGX); RTX tsc, vitest 54,104, build, the ten
  touched specs 193 passed, rust-lib 1,322 at 43433822 (the same Rust).

**Open after the delivery, in this order:**
1. **`coach-advp` (ccad0bce)**: the probe's `--advice-check` mode, `probe-advp.sh`, the results
   (`evals/coach/results/2026-11-22-advice-check-probe.md`): hard gates 0 in all 12 rows. Not in
   delivery 4. A light read of `advp-review.diff` (the probe binary only), then merge, `test:rust`.
2. **The triage entry, on a branch, dark** (the relay's call of 12:50, the owner is being told; if
   they object the branch is dropped): one authored entry for symptom questions ("a buzz, a dead
   note, short sustain, a note that chokes or will not ring: the hands or the instrument?"), every
   symptom question routed to it by construction and never to a pressing or placement card. It may
   name set-up as a possibility in conditional form ("if it stays at one fret or one string however
   you press, it is the instrument: a set-up or repair job; if it changes with how you press, try
   …"); it never says what the instrument's fault IS, never names a part to adjust, a tool or a
   measurement, never "check your tuning". English first with a proof-reader who plays; then two
   fresh sets.
3. For that round, from today's reads: under `"required"` no advice for about 25 s after every
   Stop (the question should wait for the worker instead of giving up after 2 s); Studio's check
   behind a Chat generation answers in 1.08 s at the median, over `RELEVANCE_MEDIAN_LIMIT_MS`, and
   answered times feed the median even when the worker was busy, so a run of checks behind a
   report would turn the check off for 10 minutes on Studio (advp's finding); three prompt examples
   are near copies of `en-11` / `en-12` questions (pinned; replacing them cost Standard three right
   answers); adv11's post-read fixes were not re-read (no guard order changed); the read's finding
   6 costs ("the high e doesnt ring when i strum", "i get dead notes on the 5th fret when i slide"
   are refused); `check:dist-advice` is not in the build or CI.
4. **The RTX half after 20:00** (below).
5. The fourteen languages' share of the advice set: only after English passes (the relay, 12:50).
6. Left on the router branch for the round that offers it: the startup language race (a chosen
   router can load under "en" before the stored language is read, and then stays resident); a stale
   router event between a Download press and Rust's reply after a webview reload; the one LOW on
   the warm-up path (a holder stuck on `warming` for more than 5 s); c3d3h 3 left on purpose; the
   three tests that assert the placeholder turn round when the URL is real.

## State (12:40)

`coach` is at **43433822**: merged, in this order, plat1 (40d36350), c3d3j (c42a9aa3, on the router
branch), `coach-adv` at e7e11ec7 (adv10; DARK), `coach-c3d3b` at 7a6bccbd (c3d3i). Every leg was read
independently (reports in `/tmp/coach-orch/s12/*-review*.md`):

- **plat1**: MERGE twice. The rule changed after the first read: the leg's first rule (the first local
  midnight 48 h or later) made the owner's own example "Tuesday"; the rule is now **back at the
  start of the second local day after the last Take's local day** (Saturday's Take → Monday; a rest
  is 24 to 48 h, not exactly 48). One count, `restDaysLeft`, for the plan and the recap.
- **c3d3j** (UI): MERGE, three LOW fixed. **c3d3i** (Rust): SOUND AFTER 2 → fixed → re-read: SOUND,
  MERGE DARK yes; one LOW residual that matters only once the router is offered (a holder stuck on
  `warming` for more than 5 s leaves the router cold until the next lowered hold).
- **adv10**: MERGE AFTER 1 → fixed → frozen (54ffe43f) → **the fresh set `en-11` FAILED the owner's
  bar**: cards behind the check for out-of-scope questions 3 of 80 (Standard) and 4 of 80 (Studio),
  inside the bar, but **one misleading card under both models** ("squeezing harder makes no
  difference, dead note on the 7th fret of the a string" → "How hard to press a note"). The relay
  was told (12:00) and answered: flip tonight only if the next fresh set `en-12` is clean AND the
  probe with checks passes, as its own commit, **worded as a preview** in TEST-TOMORROW and STATUS
  ("on as a preview: en-11 failed on one misleading card, en-12 passed; it stays on only if the
  next fresh set, en-13, written by someone who has seen none of the earlier sets and weighted
  toward 'the remedy did not help' and set-up or repair faults, is also clean; otherwise commit
  <sha> is reverted"); en-13 after the delivery; the 25 s without advice after every Stop under
  `"required"` stays tonight, one line in TEST-TOMORROW, a later leg lets the question wait.

Running at 12:40:

| what | where | ends with |
|---|---|---|
| **adv11** (the dead-note / "the remedy made no difference" classes in the lookup; prompt examples tried and reverted: they cost Standard right answers; then the freeze and `en-12`: 60 misleading-kind, 20 everyday, 40 technique, measured once) | `~/yames-coach-adv` / `coach-adv` | `adv11-code` (in, being read) → `adv11-done` with PASS / FAIL (14:15) |
| **advp** (the probe with checks firing) | `~/yames-coach-advp` / `coach-advp` | `advp-done` (14:15) |
| DGX gates on 43433822 | `coach-s12-g1-node` (tsc, vitest, build; main checkout), `coach-s12-g1-rust`, `coach-s12-g1-layout` (the full suite; both in the gate worktree `~/yames-coach-gate`, detached) | logs `/tmp/coach-orch/{tsc,vitest,build,s12-g1-layout}.log` |
| RTX gates on 43433822 | `gates-rtx.sh --summary 43433822` (tsc, vitest, build, rust-lib, layout of the ten touched specs) | |

Next: merge adv11 and advp when done; **advon** only if en-12 and the probe pass; gates on the
final head (the full layout suite again if the first run's length allows; otherwise the Ask specs);
the RTX gates for what changed since 43433822; `installer-rtx.sh coach`; bundle; STATUS;
TEST-TOMORROW's "Since the 07:15 build"; the relay (`paseo-test-1c` is the relay).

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
