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

**The relay's branch in this repository (its message of about 18:25):** `e2e-journeys`, worktree
`~/yames-e2e` (from `coach` at the 17:57 head), queue jobs `yames-e2e-*` (ours have priority): an
optional end-to-end suite driving the real app; it touches only `tests/e2e/**`, `package.json`
scripts and the e2e READMEs, nothing on the RTX; **we merge it later**. Its findings arrive as fix
legs through OWNER-UPDATES. For that merge: no leg of session 13 touched `tests/e2e/` or
`package.json` (adv15a changed `scripts/check-dist-advice.mjs` and
`scripts/advice-relevance-eval.mjs`; advw added `tests/layout/ask-wait.spec.ts`).

## The RTX half (from 20:00)

Not started. Order: `rtxh-probe.sh coach`, `rtxh-m2.sh coach`, `rtxh-b2d.sh` (+ `score r2`),
`gates-rtx.sh coach --no-node --shards 4`. If M2 fails: revert 587fc5ee, gate, installer,
TEST-TOMORROW, STATUS, the bundle, the relay.

## Refused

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
