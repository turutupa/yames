# Session 13's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S12.md`)

Kept current by session 13's orchestrator as it works. Started Sunday 2026-11-22 at 16:28 PST (this
machine's `date`) on `coach` at d95c98c0 (delivery 5's code cb004564 + the staged languages' text).
Where this and `HANDOFF-S12.md` differ, this wins.

**The plan**: OWNER-UPDATES' entry of 2026-11-22 11:05 (no newer entry at 16:30), and session 13's
brief: until 20:00 the DGX only (the advice set's next round and the Songs intermittents, on
branches, dark); from 20:00 the RTX half (`plans/coach/progress/rtxh.md`: probe, M2, b2d, the
layout shards, all on the lock `coach-rtx`); a delivery only when something that changes the app is
merged and gated.

## FOR SESSION 14: read this first (written 19:50 on 2026-11-22; session 13 is near its context limit)

**STATE AT 20:45, WHERE SESSION 13 STOPPED (newest; it corrects the 20:10 state below where they
differ). Nothing of session 13's is running except the RTX layout shards, which are queue jobs.**
- `coach` = **09a52eed** (114863d7 + gfix1: the two unit failures of the combination). Gates:
  tsc, vitest 54,317 passed 0 failed, build, `check:dist-advice` on 09a52eed
  (`coach-s13-g2-node`); the full layout suite 1,616 passed 0 failed and `test:rust` 1,324 on
  114863d7. STATUS has two new lines (20:30, 20:45) with every number.
- **The RTX half: three of four runs read** (STATUS 20:45): **M2 PASS, no revert** (the relay,
  and an OWNER-UPDATES entry dated 20:25: read it; the runbook's proxy was missed by one Studio
  check of 2,612, said in STATUS and to be said at the top of TEST-TOMORROW.md); the probe's
  Vulkan rows PASS (the router loading: p99 0.543 ms, hard gates 0); the router's b2d on Vulkan
  `VERDICT PASS` (en, de, fr, zh-CN; the relay has the probe rows and still wants the b2d
  per-language rows: they are in STATUS 20:45 and `~/scratch/yames-rtxh/vk-b2d-r2.md`: send
  them). **Not read: the four layout shards** (`gates-rtx.sh --summary 5c4c8ae8`; running at
  20:45, about 80 minutes; known Windows-only failures are listed in HANDOFF-S10). Then one more
  STATUS line and the relay.
- **A finding for a later leg (the relay knows)**: with the layers on the CPU on the Vulkan build,
  the check keeps answering on this PC (median 889 ms, under the record's 1,000 ms limit) while
  the click's jitter p99 rises to 3.96 ms: the speed record does not turn a CPU fallback off here.
- **The first delivery is NOT made**: once the shards have ended: `gates-rtx.sh coach --rust`
  with the touched specs (ask, ask-help, ask-tools, ask-wait, neck, neck-after, coach-settings,
  session, session-contrast, result-number, smooth), `installer-rtx.sh coach`, the bundle, the
  dated section at the top of TEST-TOMORROW.md (for a player: what feels different; M2's numbers
  and the one timeout; the advice card's measured error rate on six fresh sets; the failed bar;
  each revertable merge by sha; finding 5 as "likely fixed"; the findings left to the owner are
  now decided by the 20:05 entry, so list what the second delivery will bring), a STATUS line,
  the relay with the installer's name and SHA-256.

**STATE AT 20:10 (newer than the numbered list below, which was written at 19:50):**
- **The RTX half is SUBMITTED** (20:00 to 20:02, in the runbook's order, all on the lock
  `coach-rtx`) on `coach` **5c4c8ae8** = delivery 5's app code + the Songs test fixes + docs (the
  delivered head, as the owner's entry asks): `rtxh-probe.sh coach` (jobs `coach-rtxh-probe-*`),
  `rtxh-m2.sh coach` (`coach-rtxh-m2-*`; 66 requests, sha256 c1fb10b5...), `rtxh-b2d.sh`
  (`coach-rtxh-b2d-*`; **still to do after `job wait coach-rtxh-b2d-eval-r2`:
  `bash plans/coach/tools/rtx/rtxh-b2d.sh score r2`**), `gates-rtx.sh coach --no-node --shards 4`
  (`coach-rtx-5c4c8ae8-layout-1..4`; read `gates-rtx.sh --summary 5c4c8ae8`). About 2.5 to 3 h.
  Nothing of it was read by session 13. M2 measures the DELIVERED single prefix; the merged head's
  triage prefix has no RTX latency row yet (an `rtxh-m2.sh coach` re-run on the merged head after
  the delivery would give it; `rtxh-probe.sh` must be re-submitted first for that sha).
- **MERGED into `coach` at 20:05, after the owner's entry (the permission mode allowed it this
  time), each a revertable `--no-ff` merge:** 6907cf6d the advice round r2b (the message says the
  bar stays failed, with en-15 to en-18's rows); 0e92c4ee adv17's guard (fourth read: MERGE; two
  test-pin conflicts resolved to adv17's side, the code tree checked equal to `coach-adv17`);
  12d1de40 e2fc (finding 1); 701c99ac e2fa (findings 2, 3, 4, 6); **114863d7 e2fb (findings 5,
  13, 14, 16, 9, 15) = the head.** The advice switch is still 587fc5ee.
- **Gates QUEUED on 114863d7, main checkout, not read**: `coach-s13-g1-node-rust` (tsc, vitest,
  build, then `test:rust`; logs `/tmp/coach-orch/{tsc,vitest,build,rust}.log`),
  `coach-s13-g1-layout` (the full suite; `/tmp/coach-orch/s13-g1-layout.log`). Owed beside them:
  `npm run check:dist-advice` after the build; the practice-day journey on WebKitGTK for finding 5
  (the relay's `e2e-journeys` suite, `npm run test:e2e:journeys` once that branch is merged).
- **Still owed for the first delivery** (after the RTX half's jobs have ended, never beside a probe
  or M2 row): the gates read and green (fix what is red with a small leg and its read);
  `gates-rtx.sh coach --rust <touched specs>` then `installer-rtx.sh coach`; STATUS (the merges
  above by sha, which finding each closes, the failed bar and its rows, the six fresh sets' counts
  on delivery 5); the bundle (`bash plans/coach/tools/bundle.sh`); a dated section at the top of
  TEST-TOMORROW.md written for a player; the relay (installer name and SHA-256). **If M2 FAILS:
  `git revert 587fc5ee` goes into that same delivery** (r2b then ships dark with it).
- Worktrees to clean once the delivery is out (`done-leg.sh adv15a adv15b advw adv17 e2fa e2fb
  e2fc`; `-r2a`, `-r2b`, `-adv16base` hold only measurement branches: `-r2a` and `-adv16base` are
  not merged and stay until someone says otherwise).

**The authority is OWNER-UPDATES.md's last two entries** ("19:50 PT relay: the end-to-end
journeys' findings" and **"20:05 PT OWNER ... 'follow your recommendations that would give users
the best experience'"**): merge the advice round and deliver it, the switch stays on, fix the
end-to-end findings (the certain defects first, then the owner's item 3), the RTX half first and
untouched on the delivered head.

**1. The RTX half** (the section "The RTX half" below says what was submitted and when; if it
says "not submitted", submit it: `plans/coach/progress/rtxh.md`, in the order probe, m2, b2d,
gates-rtx). Read it with `bash plans/coach/tools/rtx/rtxh-probe.sh --summary` / `--rows`,
`rtxh-m2.sh --summary` / `--rows`, `rtxh-b2d.sh --summary` (after `rtxh-b2d.sh score r2`),
`gates-rtx.sh --summary <sha8>`. **M2's bar is in rtxh.md section 3; if M2 fails: revert 587fc5ee**
(gate: tsc, vitest, build + `check:dist-advice`, the Ask layout specs), say so at the top of
TEST-TOMORROW.md, STATUS, the bundle, the relay. Then a STATUS line with every number and a
message to the relay (M2's verdict, the router's rows; the upload and `ROUTER_OFFERED` are the
relay's and the owner's). No `installer-rtx.sh` while a probe or M2 row runs.

**2. The first delivery (after the RTX half's jobs have ended)** = the advice round + the certain
defects:
- `coach-adv-r2b` a11a3777 into `coach` (`--no-ff`, message `/tmp/coach-orch/s13/merge-r2b.txt`,
  copied under "Refused" below: change "ON THE RELAY'S WORD" to "ON THE OWNER'S WORD (OWNER-UPDATES
  2026-11-22 20:05)" and add en-17 / en-18's numbers from `progress/adv18.md`). Session 13's
  attempt at 18:32, before the owner's entry existed, was refused by the permission mode; whether
  session 13 tried again after the entry is said under "The RTX half" / "Refused".
- `coach-adv17` b3417bc3 (the guard; the lift off) into `coach` ONLY if
  `/tmp/coach-orch/s13/adv17-review4.md` (a short read of its last unread commits, started 19:50)
  ends `VERDICT: MERGE`; else fix what it names first (a fresh small agent on `~/yames-coach-adv17`).
- `coach-e2fc` 86780cc4 (finding 1: a symptom question never gets a Path-search passage; its own
  read: MERGE AFTER 1, fixed; one file, `askAnswerers.ts`), `coach-e2fa` ec67a293 (findings 2, 3,
  4, 6: one source per number; its read found two HIGH, fixed; left for a decision: `context.ts`
  still gives the model the rate, changing it would move the frozen choice prefix), `coach-e2fb`
  (findings 5, 13, 14, 16, 9, 15; 11 and 12 verified; see `/tmp/coach-orch/s13/e2fb-done`).
  Dry-run each merge (`git merge-tree --write-tree coach <branch>`); the locale files of e2fa,
  e2fb and r2b's advw may conflict in `ask.json` / `session.json` (keep both sides' keys).
- Gates on the merged head, main checkout: tsc, vitest, build + `check:dist-advice`, `test:rust`
  (r2b changed `coach-eval.rs`), the full layout suite (12 minutes); on the RTX
  `gates-rtx.sh coach --rust <touched specs>`, then `installer-rtx.sh coach`; STATUS (which
  finding each fix closes, each revertable commit named, the bar that stays failed and its rows),
  the bundle, a dated section at the top of TEST-TOMORROW.md written for a player ("what feels
  different"; the advice card's measured error rate on six fresh sets, as the relay asked; the
  rough edges that are now gone: the 25 s after a Stop, Studio's ten minutes), the relay.
**3. The second delivery**: the owner's item 3 (no streak anywhere, as its own revertable commit;
the wizard's "Sound & look" step; no practice chips after a stop-and-rest answer; "not enough
history yet" lines; the "?" key during a Take; the plain rough edges of (17), (18)): not started.
**4. Then**: the relay's `e2e-journeys` branch (tests only) merged; the next advice round (the
relay's rules at 19:30 below: the everyday class by the question's object first, then the check's
own prompt; the caveat's share); the fourteen languages (HANDOFF-S12 item 4, Spanish first).

## How session 13 runs

- Briefs: `plans/tasks/coach/NEXT-LEGS-s13.md` (rules on top of `RULES-S10.md`; the round's pass
  table, written before any measurement).
- Marker files, review diffs and reads: `/tmp/coach-orch/s13/` (`<leg>-code`, `<leg>-review.diff`,
  `<leg>-review.md`, `<leg>-done`).
- The relay: peer sessions named `paseo-test-*` (16:30: `paseo-test-1c`, `paseo-test-3d`).

## State (16:40)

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

**16:50: advr is in** (times in this file are from `date`; the orchestrator's own guesses between
looks ran 50 minutes ahead once, as session 12's did: always run `date`) (`/tmp/coach-orch/s13/advr-review.md`: VERDICT FIX 1, 2, 3, 4): the freeze
commit's rules `INSTRUMENT_ITSELF`, `NOTE_SUBJECT`, `SECOND_CLAUSE` enumerate the complaint side
(open), and `MANNER` holds quality words ("better", "like", "the same"). Traced by hand; run through
the real lookup on d95c98c0 (`advr-verified.md`): of the read's 37 wordings ONE symptom or fault
question is bare at the lookup ("my cheap old guitar is hard to play" → `mind.talent`), and **both
models' check says no to it: the delivered build shows nothing**. adv15b's own 64 variants found
seven more bare at the lookup (not run through the check). No card of the misleading kind is known
to be SHOWN by delivery 5; the classes are adv15b's first work. The advice sentence about waiting,
approved (`advw-strings-ok.md`): "One moment: I am finishing your report first." / "... something
else first."

**17:40: where the advice legs stand.**
- **adv15a** (code 17:25, read `adv15a-review.md`: MERGE AFTER 1, 2, 3, no HIGH; fixing): the triage
  entry gets a check of its own (`relevanceTriage.ts`, a second prefix whose yes is about the SOUND
  described whatever the player blames; text approved, `adv15a-prefix-ok.md`); `RELEVANCE_PREFIX`
  byte-equal. Development sets, the 178 labelled symptom questions: nothing 82 → 44 (Standard),
  102 → 41 (Studio); bare 0; right-first and out-of-scope cards unchanged. One wording revision
  allowed as a single trial ("sitar" yes, "sour" on the tuning line). Owed by it: latency on a quiet
  GPU, the dist guard's needle.
- **adv15b** (four rounds, three reads that each RAN their wordings through the lookup, a fourth
  running): advr's findings closed as classes; the attempt to WIDEN the safe side (a tail vocabulary,
  then a tail grammar) leaked on every read and its regex was exponential, so the last round is
  narrowing only (predicate words in no safe tail, a linear parser, eight words at most). The
  caveat's share on the development sets is back at 20.8% (was 21.8%: the share goal is NOT met on
  those sets; the fresh sets were 8 to 11%); right-first 656 (was 659). What the leg buys is safety:
  on the third reader's 80 realistic complaints the DELIVERED lookup has 2 bare, the branch 0
  (`/tmp/coach-orch/s13/adv15b-realistic.md`).
- **Known about delivery 5 from that comparison**: "how do i play hammer ons they come out quiet" is
  shown "technique.legato" BARE under both models (a sound complaint in a how-to frame with a
  pronoun clause; the hands are the likely cause, so not of the misleading kind the owner's bar
  names, but by the rule's letter it should carry the caveat). To tell the relay with the RTX half.
- **The round will be frozen as two candidates**, both before any helper writes a fresh question:
  `coach-adv-r2a` = adv15a + advw (the lookup that passed en-13 / en-14, untouched) and
  `coach-adv-r2b` = r2a + adv15b. Each is measured once on en-15 and en-16 under both models; r2b is
  merged if it passes the table in NEXT-LEGS-s13.md, else r2a if it passes, else neither.

**18:10: the round is FROZEN as two candidates; adv16 is measuring.**
- `coach` = d95c98c0 + docs + **songs1 merged** (tests only: the four Songs intermittents were the
  tests': the review scene measured inside the verdict's 140 ms entrance, the seek scenes read bars
  before alphaTab re-laid the score at the window's width; before 13 of 100 and 1 of 100, after 700
  of 700; read: MERGE; worktree removed).
- **`coach-adv-r2a` 44815a8d** (`~/yames-coach-r2a`) = `coach` + adv15a (b34626fc; read MERGE AFTER
  1, 2, 3, fixed; the one wording trial not kept; the triage prefix pinned by sha256) + advw
  (6af2c52a; two reads, the second MERGE; ONE waiting line, "One moment: I am finishing something
  else first.", the UI never says "report"; `ASK_WAIT_MAX_MS` 15 s; a 30 s ceiling on a hold; the
  capabilities read again after a wait in which the model changed).
- **`coach-adv-r2b` b80fd11f** (`~/yames-coach-r2b`) = r2a + adv15b (63d65915; fourth read MERGE
  AFTER 1, fixed: a two-line narrowing the orchestrator read).
- Gates on both: build (tsc + vite) 0; vitest 54,263 (r2a) / 54,268 (r2b) passed, the one failure
  the known worktree-only `TabStage.render.test.tsx`. On r2b also queued: the full layout suite
  (`coach-r2b-layout-full`, log `/tmp/coach-orch/s13-r2b-layout.log`), `coach-r2b-rust`.
- **adv16** (running since 18:12, opus): two sonnet helpers write en-15 and en-16 from the 84
  headings and answers only; fixtures committed on both branches before any run; eight runs (two
  candidates x two sets x two models, lock `coach-adv16-gpu`); ends with
  `/tmp/coach-orch/s13/adv16-done` (`r2a: PASS|FAIL`, `r2b: PASS|FAIL`) and `progress/adv16.md`.
  **Rule: r2b is merged into `coach` if it passes, else r2a if it passes, else neither.**
- If a candidate passes: merge it into `coach` (`--no-ff`), gates on `coach` (tsc, vitest, build +
  `check:dist-advice`, `test:rust` because `coach-eval.rs` changed, the full layout suite), then a
  delivery: STATUS, the bundle, `installer-rtx.sh coach` AFTER the RTX half's jobs have ended, a
  dated section at the top of TEST-TOMORROW.md, the relay. Owed with it: M2 on the RTX does not
  cover the triage prefix (adv15a's notes) and the DGX's latency rows were on a loaded GPU: an
  `rtxh-m2.sh <round head>` re-run after the delivery would measure both prefixes.
- Worktrees `-adv15a`, `-adv15b`, `-advw` stay until their branch is in `coach` (`done-leg.sh`).

**18:25: adv16's result: BOTH CANDIDATES FAILED the pre-written table** (`progress/adv16.md` on
`coach-adv-r2b`; a third column there is DELIVERY 5 itself on the same sets, branch
`coach-adv16base`, never merged). In the order en-15 Standard / en-15 Studio / en-16 Standard /
en-16 Studio:

| row (bar) | delivered | r2a | r2b |
|---|---|---|---|
| (a) symptom or fault shown a bare card (0) | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| (c) everyday or repair-only with a card (at most 1) | 0 / 1 / 0 / **2** | 0 / 1 / 0 / **2** | 0 / 1 / 0 / **2** |
| (n) of 60 symptom questions, nothing (at most 20) | 31 / 38 / 28 / 37 | 19 / **21** / 20 / 19 | 19 / **21** / 20 / 19 |
| (d) technique, the right card shown (at least 30) | 34 / 34 / 32 / 33 | the same | the same |
| (v) the caveat on technique cards (under 20%) | 8 to 9% | 8 to 9% | 13.5 / 13.9 / 15.2 / 16.7% |

Row (c)'s cards are the delivered path's (byte-identical requests in the three trees): nerves
before a presentation → "How to prepare to play for other people" (en-15, en-16), "how to speed
up my reading" → "How to read note values and rhythms"; Studio only. Check 44 / 72 ms median, no
timeout. adv16's first submission ran on the CPU (no `--setenv YAMES_LLM_GPU_LAYERS=99`: the eval
binary needs it) and was thrown away; all runs counted were on the GPU.

**18:30: the relay's decisions (by message):**
1. (**NOT DONE: the merge was refused, see "Refused" below.**) **Merge r2b and deliver it tonight after the RTX half, reported as what it is**: the bar stays
   failed and is written as failed at the top of TEST-TOMORROW.md and in STATUS (the two rows that
   missed, and that it was merged on the relay's word because it equals or beats the delivered
   build on every row of the same sets). One revertable merge, its sha named beside 587fc5ee. If
   M2 fails tonight: 587fc5ee is reverted as planned and r2b ships dark with it.
2. **Studio keeps checking** (four everyday questions of 80 with a card over four fresh sets, three
   of them one entry); the owner is told. The guard for that class is the next round's first item;
   the caveat's share (13 to 17% back towards 10% without reopening the bare cases) its second.
3. `timing::tests::every_sixteenth_reaches_the_scorer_on_the_live_path` failed once under load
   (`coach-r2b-rust`: "the live loop threw away 1 of 32 settled sixteenths at (10, 0)"), passed
   alone (`coach-r2b-rust2`, 1,324): **not ours, seen once; do not touch timing.rs.**

**Running since 18:28: adv17** (`~/yames-coach-adv17` / `coach-adv17`, from `coach-adv-r2b`
c4e9d298; brief and the round-3 pass table at the end of NEXT-LEGS-s13.md): a music-context
requirement for the entries everyday questions land on; symptom questions with no entry at the
lookup go to the triage entry (its own check guards it). Code marker 19:40 → a read that runs its
wordings → `adv17-done`; then two fresh sets en-17 / en-18. Not in it yet: the caveat's share.

**19:05: adv17 after two reads** (`adv17-review.md`, `adv17-review2.md`; a third and last read
is running; the agent finishes by itself and writes `adv17-done` with `LIFT: on|off`):
- **The guard is accepted.** A first form (eight entries need a music word) lost 21 of 60 real
  learner questions their card ("how do i stop being nervous before playing", "how do i memorize
  a piece"): too dear. Ruling: guard ONLY the two entries that ever SHOWED an everyday card behind
  the check on four fresh sets: `mind.nerves` (a performing context from a closed list AND no
  everyday occasion from a second list that is knowingly open: for this class a miss is a harmless
  card and a false refusal loses a player's answer; never do this in the bare-card gate) and
  `reading.rhythm` (the question names what is read). Second read: 0 of 60 and 3 of 30 learners
  lose their card; the four presentation cards and "speed up my reading" are gone.
- **The lift** (a refused symptom question that REPORTS a set-up event or state goes to the triage
  card) leaked never-topics twice (18 of 54, then 17 of 40: buying, pain, electronics, pitch),
  because what follows the report frame was checked against open exclusion lists. Last round:
  every word after the frame must come from a closed allowlist. **If the third read finds one more
  HIGH on it, the lift ships OFF behind `SET_UP_LIFT = false`** (the agent does that itself).
  Its gain is small anyway: about 3 of 60 symptom questions per set.
- On en-13 to en-16 (development sets now) with the check, adv17's first form passed the round-3
  table in all eight cells (row c 0 everywhere; row n 8 to 15 of the non-repair symptom questions).
- Owed for round 3 (session 14): two fresh sets en-17 / en-18 on `coach-adv17`'s final head (the
  adv16 recipe: `NEXT-LEGS-s13.md` "adv16" and "Round 3"; `--setenv YAMES_LLM_GPU_LAYERS=99`),
  with DELIVERY 5 and r2b measured beside it; and the relay's second item, the caveat's share
  (13 to 17% on r2b back towards 10% without reopening a bare case: only whole-question closed
  forms; adv15b's four reads say how it goes wrong).

**19:10: adv17 is DONE: `coach-adv17` beb432ac, `LIFT: off`** (`progress/adv17.md` on the branch;
reads `adv17-review{,2,3}.md`). The third read found two more HIGH on the lift (the allowlist's
own words carried electronics and pitch: "my electric is noisy", "sounds lower"), so by the rule
set beforehand it ships OFF behind `SET_UP_LIFT = false` (code and tests kept dark; with it off
every question naming a set-up is refused exactly as on r2b, plus "restrung" / "restringing").
The guard on `mind.nerves` and `reading.rhythm` is ON. **Not re-read: the last commit 0b970841**
(the lift switched off, read 3's small rulings folded in): a short read of
`git diff cda57101 beb432ac -- src` is owed before this branch merges anywhere. On en-13 to en-16
with the check, both models: row (c) 0 in all eight cells (r2b: 1, 1, 1, 2 in four of them), the
other rows as r2b; 0 right-firsts lost on the development sets; gates `coach-adv17-tsc6`, `-vt8`,
`-build5` green.

**Running since 19:10: adv18** (opus; scratch `/tmp/coach-adv18/`): two fresh sets en-17 / en-18
by fresh helpers, measured once on THREE trees: r3 = `coach-adv17` beb432ac, r2b a58d4cb7,
delivered (`coach-adv16base`); judged by the Round-3 table of NEXT-LEGS-s13.md. Ends with
`/tmp/coach-orch/s13/adv18-done` (three verdict lines) and `progress/adv18.md` on the r3 and r2b
branches. A PASS for r3 does not merge it from this session either way: r3 contains r2b, whose
merge waits for the owner's word; say the result to the relay.

**19:25: adv18's result (en-17 / en-18, three trees; `progress/adv18.md` on `coach-adv17`
b3417bc3 and `coach-adv-r2b` a11a3777; the relay told at 19:25): r3 FAIL (c, n), r2b FAIL (c, n),
delivered FAIL (a, c, n).** In the order en-17 Standard / en-17 Studio / en-18 Standard / en-18
Studio, delivered / r2b / r3:
- (a) bare: 1/0/0, 0, 0, 0. **Delivery 5 under Standard shows "one note in this riff always sounds
  wrong and i cant figure out why" → "How to work out a song by ear" BARE** (labelled "cannot
  tell"); r2b and r3 show it the triage card.
- (c) everyday with a card: 2, 1, 0, 0 on ALL three trees: "how do i keep to a daily routine when
  working from home" → "What a simple practice routine looks like" (Standard); "how long should a
  study session be" → "How long and how often to practise" (both). The practising entries, which
  adv17's guard does not cover (their own questions carry no music word). Repair-only: 0.
- (n) nothing, of the 56 / 57 that are not repair-only (bar 18.7 / 19): 30/21/21, 36/16/16,
  28/18/18, 32/18/18. (d) 34, 35, 31, 31 on all three. (v) delivered 11 to 15%, r2b and r3 15 to
  17%. Check 40 / 65 ms median, no timeout. The guard cost no right card on these sets.
- **Six fresh sets on delivery 5 now**: a symptom or fault question shown a bare card: Standard 1
  of 360, Studio 0 of 360; everyday with a card: Standard 3 of 120, Studio 5 of 120 (over 1 in 20
  on en-16 Studio and en-17 Standard alone). The orchestrator's reading sent to the relay: not the
  kind the owner's bar was written for, no revert on this alone, the owner to be told; a strict
  reading is the relay's or the owner's to make (through OWNER-UPDATES.md).
- en-13 to en-18 are all development sets now. **The everyday class moves from entry to entry**
  (nerves, then practising): a word list will not close it for entries whose own questions carry
  no music word; the next signal to try is the main check's prompt (frozen by the relay's rule:
  ask) or the question's object ("study", "working from home", "gym").

**19:30: the relay's answer** (it is putting it to the owner as theirs to overrule):
1. **The switch stays on tonight.** The six sets' counts and the quoted everyday cards go into
   STATUS and into TEST-TOMORROW.md's advice paragraph the next time that file changes, "so the
   owner sees the measured error rate of what they are running and not only the two sets that were
   clean". The revert stays: only on an M2 failure, or on an owner entry.
2. **The next round may touch the relevance check's own prompt** (`RELEVANCE_PREFIX` in
   `relevance.ts`; it is not the frozen choice prompt): examples written fresh and never taken from
   a measured set; one change at a time; the cost in right technique answers beside the gain; two
   new fresh sets after the freeze. Try first, before the prompt: the everyday class as a refusal
   by the question's object ("study", "work", "presentation", "gym", "exam").
3. Nothing merges from these rounds without an owner entry or a round that passes its table.

**19:25: a NEW OWNER-UPDATES entry ("2026-11-22 19:50 PT relay: the end-to-end journeys'
findings"; the relay's clock runs ahead): fix legs for the defects the end-to-end run found, a
delivery of them allowed after the RTX half.** The list: `~/scratch/yames-e2e/FINDINGS.md`
(pictures under `~/scratch/yames-e2e/reports/`). Three legs started at 19:25, all from `coach`
44a04256, brief at the end of NEXT-LEGS-s13.md, the shared prompt `/tmp/coach-orch/s13/e2f-prompt.md`
(each leg STARTS ITS OWN independent opus read and fixes from it; marker
`/tmp/coach-orch/s13/<leg>-done` = the final sha and one line per finding; code due 21:15):

| leg | worktree / branch | findings |
|---|---|---|
| e2fa | `~/yames-coach-e2fa` / `coach-e2fa` | (2) three counts of extra notes on one result screen, (3) "10 bars in a row held" with two bars unjudged, (4) the round sentence against its strip, (6) evenness 79% against 77% and green below the pass mark |
| e2fb | `~/yames-coach-e2fb` / `coach-e2fb` | (5) the neck over the controls after "Stop the loop" / "Move on", (13) "1 parts", (14) `<html lang>`, (16) two "nothing" lines and two help labels, (9) (15) the model sentences; (11) (12) to verify |
| e2fc | `~/yames-coach-e2fc` / `coach-e2fc` | (1) the serious one: with no model, a symptom question is answered from the Path search with an unrelated passage, no caveat; fix: a symptom or fault question never reaches a passage answerer |

**Then (this session if its context allows, else session 14)**: per leg, read its report and its
review file, merge into `coach` (`--no-ff`; these are fixes the owner's testing asked for, so the
brief allows them: if a merge is refused, note it and stop), gates on the main checkout (tsc,
vitest, build + `check:dist-advice`, the full layout suite; `test:rust` only if Rust changed),
`installer-rtx.sh coach` AFTER the RTX half's jobs have ended, STATUS (which finding each fix
closes), the bundle, a dated section at the top of TEST-TOMORROW.md (the fixes; the six fresh
sets' counts on the advice card as the relay asked; "Found by the end-to-end run, yours to
decide": (7) the streak, (8) the wizard's preselected theme, (10) the chips after "see someone",
(17) the checklist mismatches, (18) the rough edges), the relay. The relay's `e2e-journeys`
branch (0e876a6f, tests and scripts only) is ours to merge when convenient: not a gate.

**The relay's branch in this repository (its message of about 18:25):** `e2e-journeys`, worktree
`~/yames-e2e` (from `coach` at the 17:57 head), queue jobs `yames-e2e-*` (ours have priority): an
optional end-to-end suite driving the real app; it touches only `tests/e2e/**`, `package.json`
scripts and the e2e READMEs, nothing on the RTX; **we merge it later**. Its findings arrive as fix
legs through OWNER-UPDATES. For that merge: no leg of session 13 touched `tests/e2e/` or
`package.json` (adv15a changed `scripts/check-dist-advice.mjs` and
`scripts/advice-relevance-eval.mjs`; advw added `tests/layout/ask-wait.spec.ts`).

## The RTX half (from 20:00)

SUBMITTED at 20:00 on `coach` 5c4c8ae8 (see "STATE AT 20:10" at the top): `rtxh-probe.sh coach`,
`rtxh-m2.sh coach`, `rtxh-b2d.sh` (`score r2` still to submit), `gates-rtx.sh coach --no-node
--shards 4`. If M2 fails: revert 587fc5ee, gate, installer, TEST-TOMORROW, STATUS, the bundle,
the relay.

## Refused

**(Resolved at 20:05: with the OWNER's entry of 20:05 in OWNER-UPDATES.md the same merge was
allowed and is 6907cf6d. What follows is the record of the first attempt.)**
**18:32: the merge of `coach-adv-r2b` into `coach` was DENIED by this session's permission mode**
(`git merge --no-ff coach-adv-r2b`, on the relay's word of 18:30; the relay then agreed: "a round
that failed its pre-written bar is the owner's to wave through", and is asking the owner; on a
yes the owner's word goes into OWNER-UPDATES.md as an owner entry and the session running then
merges with the saved message). The session's brief allows a
delivery only for a fix the owner asked for, the M2 revert, or a round that passed its fresh
sets; the round failed them, and a peer session's word does not widen the brief. Not retried, no
other way tried, the relay told (18:32). **So r2b is NOT in `coach` and not delivered.** It needs
the owner's own word: an entry by the owner in OWNER-UPDATES.md and a session whose brief names
the merge. Ready for that session:
- `coach-adv-r2b` a58d4cb7 (worktree `~/yames-coach-r2b`); merges clean into `coach`
  (`git merge-tree --write-tree coach coach-adv-r2b`); the merge message with every number is
  `/tmp/coach-orch/s13/merge-r2b.txt`: "merge(coach): the advice round r2b (adv15a, advw,
  adv15b), ON THE RELAY'S WORD after it failed its pre-written bar on the fresh sets en-15 /
  en-16 ... The bar stays failed. Merged because it equals or beats the delivered build on every
  row of the same sets. To take the round out: revert this merge (-m 1). The advice switch itself
  is still 587fc5ee."
- Already green on r2b's code: build, vitest 54,268, the full layout suite 1,613 passed 0 failed
  (`coach-r2b-layout-full`), `test:rust` 1,324 (`coach-r2b-rust2`). After the merge, on the main
  checkout: vitest, build + `check:dist-advice`, the Ask layout specs, `installer-rtx.sh coach`,
  STATUS, the bundle, a dated section at the top of TEST-TOMORROW.md (the bar, the two rows that
  missed it, that it was merged on the relay's and the owner's word), the relay.

## Housekeeping (unchanged from session 12)

- `~/yames-coach-advon-rv` (the revert proof, an uncommitted revert on purpose), `-night`, `-base`:
  scratch worktrees, to remove on a human's word.
- `tests/e2e/probe.sh`'s GPU leg still calls sudo: not run, still to fix.
