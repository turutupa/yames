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

## FOR SESSION 13: where session 12 stopped (16:35 on 2026-11-22, at its context limit). Read this first.

**Nothing is running.** `coach` is delivery 5's code (cb004564: the advice card on in English)
plus, merged after it and NOT in any installer: the fourteen languages' staged advice text
(0154f609; tsc, vitest 54,227 passed in 552 files, build: `coach-s12-g6-node`). The owner has
delivery 5's installer and APK (both named at the top of TEST-TOMORROW.md). The relay is the peer
session `paseo-test-1c`; it merges `coach` into `revamp` and builds the APK.

**Session 13, in order:**
1. **The owner's feedback** on delivery 5 (OWNER-UPDATES below the 11:05 entry; the relay's
   messages), as `HANDOFF-S10.md` "FOR SESSION 11" item 1 says. **To switch the advice card off:
   `git revert 587fc5ee`**, then tsc, vitest, build + `check:dist-advice`, the Ask layout specs,
   `installer-rtx.sh coach`, a note at the top of TEST-TOMORROW.md, STATUS, the bundle, the relay.
2. **The RTX half, after 20:00 PT (not started: session 12 stopped at 16:35).** The runbook is
   `plans/coach/progress/rtxh.md`; the four start commands and their PASS lines are in the 13:30
   section below. **M2 first is the relay's wish**, but `rtxh-m2.sh` needs `rtxh-probe.sh`'s
   Vulkan binary: so submit `rtxh-probe.sh coach`, then `rtxh-m2.sh coach`, then `rtxh-b2d.sh`
   (+ `score r2`), then `gates-rtx.sh coach --no-node --shards 4`; all take the lock `coach-rtx`
   and run in submission order; no `installer-rtx.sh` meanwhile. Then a STATUS line with the
   numbers (the router on Vulkan per language, the probe's rows, M2's rows against its bar, the
   layout shards) and a message to the relay. **If M2 fails: revert 587fc5ee in the next build**
   (item 1's steps). The upload of the router file and `ROUTER_OFFERED` are the relay's and the
   owner's.
3. **The advice set's next round** (the list under "delivery 5" below: the triage heading under
   the check, the 25 s after a Stop, Studio's median behind a generation, the caveat's share,
   one more read of the freeze's last fixes).
4. **The languages**: the text is staged (`src/coach/ask/advice/text/staging/<lng>.json`, tests
   `advice.staging.a.test.ts` / `.b.test.ts`; notes `progress/advl-a.md`, `advl-b.md`): every
   heading as a question, the eight entries each locale lacked, the triage entry, the caveat;
   each language had a translator and a teacher-reader (real errors caught: pt-BR's caveat
   contradicted itself; de's "weite Griffe"; left for a native's ear: nl's passive headings,
   it's "suonare attorno al beat"). Each language still owes, before it can be switched on: asks
   for the eight new entries; the staged text moved into place with its lookup refit on its own
   fixtures; its own guards and method frames (the symptom route and the caveat gate are
   grammar: they do not translate); the check's prompt in that language with its own
   measurement; two consecutive clean fresh sets. One language at a time.
5. **`songs-review.spec.ts:191`** ("the verdict does not start where the tab did", 2.05 px against
   2): an intermittent older than today (3 of 36 on 374afee2); and the two `songs-seek` ones of
   `HANDOFF-S10.md`. Songs code, a small leg.
6. Housekeeping: `~/yames-coach-advon-rv` is a scratch worktree (the revert proof: detached at
   587fc5ee with the revert applied, not committed): unlink its `node_modules`, then
   `git worktree remove --force` it on a human's word (it holds an uncommitted revert on
   purpose); `-night` and `-base` are older scratch worktrees. `tests/e2e/probe.sh`'s GPU leg
   still calls sudo: not run, still to fix.

**What session 12 learned, for whoever briefs the next legs:**
- A list of complaint words is an open class: three fresh sets and four reads each found a new
  wording. What held was to enumerate the SAFE side (the forms of a plain how-to) and to gate by
  the DESTINATION (the entries a faulty instrument can be mistaken for), with an honest answer
  (the caveat, the triage card) as the default for everything else.
- A fix that cuts noise by adding a word condition to a safety gate re-opens the gate
  (`CAVEAT_NEEDS_SOUND`): ask of every such fix "which side is now the enumerated one?".
- A leg that adds a counted string runs `src/test/i18n.songs-wave.test.ts`; a leg that adds a
  suite-wide scan test (adv10's `workerActivity.test.ts`) meets the other branches' comments at
  the merge: the combined vitest run before a delivery is not optional.
- The DGX's full layout suite takes 11 to 12 minutes: run it on every merged head.
- An agent that reports while its helpers still run sends their reports to the orchestrator
  (advl-a): say in every prompt "do not report while a helper runs".
- The time written in earlier notes of this session before 13:00 ran ahead; `date` is right.

## DELIVERED at 15:45: delivery 5 (code cb004564): THE ADVICE CARD IS ON

- **The switch is one commit: `git revert 587fc5ee`** (on `coach`, merged by cb004564; 68b6fb08
  beside it only makes the screenshot harness draw the card). English only,
  `ADVICE_CHECK = "required"`. On the relay's word of 15:10 ((A), flip tonight) under the owner's
  entry of 11:05, after `en-13` and `en-14` came out clean under both models
  (`progress/adv14.md`; STATUS's last line has the design and every number).
- Installer `Yames_1.3.0-local.2611221536_arm64-setup_cb004564.exe`, SHA-256
  `4378F0085D22E9F0D38843B9900DB2B6C8980F63251BC5CB86D357F3DAAF8F27`; TEST-TOMORROW.md opens with
  "Since the 13:00 build"; the bundle is rewritten; the relay was told and builds the APK.
- Gates on cb004564: all green but two layout scenes, neither from the change:
  `ask.spec.ts` "the drawer over a Session at 1024 x 768" (the known flake: 6 of 6 alone) and
  **`songs-review.spec.ts:191` "the verdict does not start where the tab did" (2.05 px against a
  2 px allowance): a new-to-us intermittent, 1 of 18 alone, 3 of 36 on delivery 4's code**
  (`/tmp/coach-orch/s12-review-base.log`). Open: a small leg (Songs, not coach code).
- **If tonight's M2 fails** (the check on Vulkan: `rtxh-m2.sh`): revert 587fc5ee, gate (tsc,
  vitest, build + `check:dist-advice`, the Ask layout specs), a new installer, tell the relay.
- **The advice set's next round** (`coach-adv` 9be0a743 = merged): (1) the triage heading under
  the check: the models say no to it for about half the symptom questions (25 to 34 of 60 get
  nothing): a fallback or a better heading; (2) the 25 s after a Stop: let the question wait for
  the worker; (3) Studio's median behind a generation turns the check off for 10 minutes: busy
  answers must not feed the median; (4) the caveat on 21.8 % of technique cards on the development
  sets (fragments and statements that are how-tos: "hammer ons and pull offs how"); (5) the last
  read's fixes were not re-read (`adv14-review.md`: its findings 1 to 4 were fixed in the freeze
  commit); (6) the fourteen languages: each owes the triage entry, the caveat (one fixed sentence,
  measured at 360 px in the longest language), its own frames and guards, and its own two clean
  fresh sets; (7) `en-13` and `en-14` are spent: development sets from now on.

## DELIVERED at 13:10: delivery 4 (code 374afee2)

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

**13:30, after the delivery:** the relay merged delivery 4 into `revamp` (555e5dfee9) and built the
APK `Yames_1.3.0-beta.17_arm64_555e5dfee9.apk` (named in TEST-TOMORROW.md at `coach` 822264ab).
`coach-advp` (42a6a650) is merged into `coach`: the probe's `--advice-check` mode (read: MERGE,
numbers trustworthy; its finding 1 fixed: a row that measured nothing exits 2), the DGX rows, and
**tonight's RTX scripts and runbook: `plans/coach/progress/rtxh.md`** (start commands in order,
all on the lock `coach-rtx`; about 2.5 to 3 h in all; do not run `installer-rtx.sh` beside a probe
row):
1. `bash plans/coach/tools/rtx/rtxh-b2d.sh`, then after `job wait coach-rtxh-b2d-eval-r2`:
   `bash plans/coach/tools/rtx/rtxh-b2d.sh score r2` (PASS: `VERDICT PASS vk-b2d-r2: en, de, fr,
   zh-CN at the gate in the chain on Vulkan`);
2. `bash plans/coach/tools/rtx/rtxh-probe.sh coach` (rows baseline, `router-load`, `router`,
   `std-load`; read with `--summary` and `--rows`);
3. `bash plans/coach/tools/rtx/rtxh-m2.sh coach` (needs run 2's binary; M2 fails on any timeout or
   a max of 2 s or more in the 250 ms or burst rows, or a cold second check of 1 s or more);
4. `bash plans/coach/tools/rtx/gates-rtx.sh coach --no-node --shards 4` (about 80 minutes).
Not verified before a real run: the new `rtxh-probe.ps1`, the Vulkan build at the head (ninja),
whether the 8B is on the PC, the pulls' times.

**Running at 13:30: adv12** (`~/yames-coach-adv`, `coach-adv` from ce1cc2cf): the triage entry
(`fretting.handsOrInstrument`, "Whether a buzz or dead note is the hands or instrument"; its text
read and approved by the orchestrator: `/tmp/coach-orch/s12/adv12-entry.md`), the symptom route
(`isSymptomQuestion` → triage; `SYMPTOM_ROUTE` "triage" / "off"), read once
(`adv12-review.md`: MERGE AFTER 1 to 4: the sound vocabulary is a closed list and about 30 of 40
rewordings still reached the ranking). **The orchestrator's addition after that read: a gate on
the DESTINATION**: entries tagged `symptomProne` (those a faulty instrument can be mistaken for)
are shown only for a close restatement of their own asks; anything else that lands on one gets
the triage card. Then a second read (`adv12-code2` → `adv12-review2.md`), the freeze, and two
fresh sets `en-13`, `en-14` (60 symptom or fault questions each, 20 everyday, 40 technique),
each measured once; `adv12-done` says CLEAN / NOT CLEAN per set and model. The specificity cost
of the word route alone on the development sets: 26 right-firsts go to the triage card (mostly
"Why a string in a chord does not ring" and "How to make a barre chord sound clean"). A variant
to put to the relay with numbers once the sets are in: the triage lines first, then the specific
entry under them (wins the 26 back, and no card is shown without the conditional).

**16:10: the advice round after adv12** (all on `coach-adv`, dark, not merged into `coach` since
ce1cc2cf; notes `progress/adv12.md`, `adv13.md`, `adv13-HANDOFF.md`; reads
`/tmp/coach-orch/s12/adv12-review.md`, `adv13-review.md`, `adv13-review2.md`):
- adv12's destination gate as a REPLACEMENT (a prone entry only for a near-verbatim how-to, else
  the triage card) leaked nothing but replaced 206 of 660 right-first answers on the development
  sets, and the models say yes to the triage heading about one time in three: stopped before its
  freeze, no fresh set spent.
- **adv13 (b78612a3, not frozen): the gate keeps the specific entry and shows ONE fixed caveat
  sentence above it** ("If it stays at one fret or on one string however it is fretted, or only a
  very hard press clears it, it is the instrument: a repair shop or a teacher should hear it.";
  the relay agreed at 14:10: "never to a pressing card" meant "never without the conditional").
  The decision, as it stands: a symptom question (by sound words) → triage when no entry or a
  non-prone entry ranks, a prone entry under the caveat when one ranks; any question landing on a
  prone entry (23 entries whose subject is how a note sounds) is BARE only as a plain how-to
  (a METHOD frame: the player is the subject of an action verb; no fix-verb; no instrument noun
  as a verb's subject; **no single fret or string named**), else under the caveat; a complaint
  form landing on a non-prone entry → triage. The rule that made this work: **enumerate the safe
  side (ways of asking a plain how-to: closed), never the complaint side (open)**. A first
  noise fix that showed the caveat only when the question named a listed sound re-opened the
  leak and was taken out.
- Development sets (route off / replace / caveat): right-first 660 / 453 / 658; symptom or fault
  questions shown a bare card 0 (counted against the sets' labels, not the classifier); the 55
  reviewer rewordings 26 triage / 23 caveat / 6 nothing / 0 bare; the caveat is on 21% of
  technique cards (the relay wants it rare; about one in five).
- **Running: adv14** (fresh agent, same worktree): the re-read of adv13's last delta
  (`adv13-review2.md`), fixes, the freeze, then `en-13` and `en-14` (60 symptom or fault questions
  labelled by their authors, 20 everyday, 40 technique; one run per model, `"required"`, no
  refit); "misleading" = a labelled symptom or fault question shown a BARE card. Ends with
  `/tmp/coach-orch/s12/adv14-done` (per model, per set: CLEAN / NOT CLEAN) and
  `progress/adv14.md`. **The switch rule (the relay's): two consecutive clean fresh sets.** If
  both are clean under both models: tell the relay; the switch is the owner's and the relay's
  word, as its own commit (`ADVICE_OFFERED` true for English, `ADVICE_CHECK = "required"`), after
  `coach-adv` is merged and gated (tsc, vitest, build + `check:dist-advice`, the three Ask layout
  specs, `i18n.songs-wave`), and M2 from tonight's RTX runs.

**Open after the delivery, in this order:**
1. (done at 13:25) `coach-advp` merged; `coach-s12-g3-rust` is the Rust suite on that head.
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
