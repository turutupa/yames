# Session 14's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S13.md`)

Kept current by session 14's orchestrator. Started Sunday 2026-11-22 at 20:38 PST (this machine's
`date`) on `coach` 7a6e49c3 (09a52eed's code + docs). Where this and `HANDOFF-S13.md` differ, this
wins. The authority: OWNER-UPDATES.md's entries of 2026-11-22 19:45 OWNER (the newest in order of
decision) and 20:25 (M2 is a PASS).

## State (20:50; the times in this file are from `date`: the orchestrator's guesses ran 40 minutes ahead in its first half hour)

- **The RTX half on 5c4c8ae8, read at 20:45 and sent to the relay (`paseo-test-1c`)**: M2 PASS (no
  revert of 587fc5ee; the proxy missed by one Studio check of 2,612); the router b2d on Vulkan
  `VERDICT PASS` (en, de, fr, zh-CN; rows in STATUS 20:45); the probe's Vulkan rows PASS (router
  loading p99 0.543 ms, hard gates 0). **The four layout shards** (`coach-rtx-5c4c8ae8-layout-1..4`)
  are running (shard 1 since 20:36, about 20 minutes each): read `gates-rtx.sh --summary 5c4c8ae8`,
  then a STATUS line and the relay.
- **The first delivery** (the code of 09a52eed): waits for the shards. Then `gates-rtx.sh coach
  --rust ask ask-help ask-tools ask-wait neck neck-after coach-settings session session-contrast
  result-number smooth`, `installer-rtx.sh coach`, STATUS, the bundle, TEST-TOMORROW's dated
  section, the relay.
- **The second delivery (the owner's item 3)**: four legs from 7a6e49c3, briefs in
  `plans/tasks/coach/NEXT-LEGS-s14.md`, markers in `/tmp/coach-orch/s14/` (`<leg>-review.md`,
  `<leg>-done`), each leg starts its own independent read:

| leg | worktree / branch | what |
|---|---|---|
| nostreak | `~/yames-coach-nostreak` / `coach-nostreak` | finding 7: no day streak anywhere (its merge is the one revert) |
| wizlook | `~/yames-coach-wizlook` / `coach-wizlook` | finding 8: the wizard's "Sound & look" step |
| askrest | `~/yames-coach-askrest` / `coach-askrest` | findings 10, 11, 12 |
| edges | `~/yames-coach-edges` / `coach-edges` | findings 17, 18: the plain rough edges, the checklist |

## LAST STATE (01:00 on 2026-11-23, by `date`): DELIVERY 7 IS OUT; session 14 stops here

- **Delivery 7** = `Yames_1.3.0-local.2611230053_arm64-setup_710f94d3.exe` (SHA-256
  `B2682FDA…E81972`, 93,943,608 bytes), cut from `coach-build7` = 710f94d3 after the relay's line
  "safe to cut the installer". STATUS's 01:00 line has every merge, gate and what is known;
  TEST-TOMORROW.md's FIRST section names it as the build to test. The relay builds the APK
  (beta.20): **add its name and SHA-256 to that first section's Android bullet when it sends
  them** (the only thing delivery 7 still owes).
- **The open question in the section below is CLOSED**: the relay measured the input chip on the
  real app (width steady at 101.9 px while the level moves, no "No signal" flash at a Session's
  start); the RTX ran `grading.spec` clean; the DGX's one 97 / 98 px failure was load.
- No agent of session 14 is running. Worktrees left: `~/yames-coach-g30`, `~/yames-coach-adv19`
  (both dark, session 15's), and the scratch ones named under "Housekeeping owed" below.
- **Session 15 owns from here**: g30 (the three owed items and the owner's answer on the off-beat
  trade; OWNER-UPDATES' entry of 00:40), adv19 / adv20, and items b to g of the 23:35 and 23:45
  entries. New readings for the next wave, by the relay's numbers: 33, 34, 35 (in TEST-TOMORROW's
  first section).

## (00:20 on 2026-11-23): the second build's head is 710f94d3, NOT yet a build; one open question

- **`coach-build7` = 710f94d3** = delivery 6 (5cdfc246) + e2fh (28) + e2fi (29) + e2fg (18's
  pill, 26, 27; three reads, the last MERGE) + the journeys' tests + j30 + docs. No Rust changed
  since 5cdfc246 (`git diff --stat 5cdfc246 710f94d3 -- src-tauri` is empty).
- **Gates on 710f94d3 (DGX)**: tsc, vitest 54,607 / 0, build (`coach-s14-g5-node`). **The full
  layout suite: 1,644 passed, 2 FAILED** (`coach-s14-g5-layout`): `jam-camera.spec.ts:59` (ivory,
  1100 px: the fake camera's video not ready) and **`grading.spec.ts:238` "the live level moves
  inside a chip that does not": the input chip's width took 97 and 98 px**. Both specs alone on
  the same head, ten times each: 430 passed, 0 failed (`coach-s14-g5-two`). The suite was 1,646 /
  0 on the head before e2fg; this run was slower (session 15's legs were running).
- **OPEN, not settled by session 14: is `grading.spec.ts:238` a load flake or e2fg's doing?** It
  is the chip e2fg changed, e2fg's own gates never ran that spec, and it failed in the first full
  run after the merge. Ten clean repeats make a steady regression unlikely, not a timing-dependent
  one (the reading to check: `useInputQuiet` now keys on the device being present in
  `evaluation.devices`; if that list arrives after the chip mounts, the chip may read "No signal"
  for a moment at a Session's start, then change). Nobody has read the code for this. Evidence
  still to come: the relay was asked (00:15) to look at the chip on practice-day's first ready
  screen; the RTX gates of 710f94d3 include `grading` (`gates-rtx.sh --summary 710f94d3`).
  **If the chip is seen to flash or resize: 710f94d3 is not the build**; e2fg's pill goes to a
  fix leg with a read, and 28 + 29 can ship without it (revert e2fg's merge, `git revert -m 1`
  on the merge whose subject starts "merge(coach): e2fg", or build from the commit before it).
- **The installer is NOT cut.** It waits for the relay's verdict on 710f94d3 (its own rule since
  finding 19). Then `installer-rtx.sh coach-build7`, `--summary 710f94d3`; TEST-TOMORROW's top
  section (first line: the second build is the one to test; "Known in this build" loses 28, 29,
  18, 26, 27, keeps 30 in plain words and 24, 25); STATUS (each merge and its revert; that e2fg's
  unplug tests were shown to fail on the old code by tracing, not by a run); the bundle; the relay.
- **g30 is DONE and NOT MERGEABLE YET** (`coach-g30` 3da74a7a, gated at 2e8953b2; marker
  `/tmp/coach-orch/s14/g30-done`; `plans/coach/progress/g30.md` on the branch). Against the 23:25
  OWNER entry's five conditions: (1) the read of its last fixes said NOT READY on wording and the
  reworded commit 3da74a7a was never read: owed, one short read of `2e8953b2..3da74a7a`; (2)
  `test:rust` 1,333, dsp, tsc, build green on 2e8953b2; (3) `detect:check` 0 / 0 / 0, but
  `detect:parity` prints threshold flips 2/0/1 and was never run on `coach` untouched, so
  "unmoved" is NOT shown: owed, parity on b3d0dd06 to compare; (4) existing subdivision tests
  lock as before, BUT offbeat-only playing (eighths on the "and", "e"/"a" sixteenths) no longer
  locks a finer grid: a scoring change the owner was not shown; (5) the relay's tools journey
  three times: owed. Commit (b) also changes the end card's and saved Tool runs' hits, misses,
  accuracy and streak, and drops playing after the last close. **The relay has all of this
  (00:45) and puts it to the owner. Do not merge on the 23:25 entry alone: it was given for "one
  note a beat", on conditions that are not met.**
- **adv19 is FROZEN at `coach-adv19` 6a9f8a79 and stays dark** (`/tmp/coach-orch/s14/adv19-done`,
  `plans/coach/progress/adv19.md` on the branch; four reads, the last MERGE). On the twelve
  development cells (en-13 to en-18, both models): row (c) everyday cards 0 in all twelve (r3: 2
  and 1 on en-17); row (a) 0; rows (d) and (v) unchanged; no right card lost. **Row (n) still
  FAILS one development cell: en-17 Standard, 20 of 56 against 18.7** (r3: 21). So it does not
  pass its own table even before fresh sets. Step 1 = a refusal by the question's object
  (`EVERYDAY_REFUSAL`, lookup only, can only withhold); step 3 = one change to the triage prefix
  (pin moved to 2816 / c60af2ec); step 2 not needed. **adv20 (two fresh sets, measured once, the
  brief's last section) is NOT started**: session 15's, as item f. Report every set; nothing
  merges without a pass of the whole table or the owner's word. Tell the relay the numbers above.
- e2fg's left items, for a later leg: a device pulled while sounding and plugged back in reads
  "Listening" over a dead stream (needs `audio_input.rs`: Rust, with the audio reviewer); the
  system default device is never seen as gone; `session.result.judgedExtras` is unused.

## NEWER THAN THE SECTION BELOW (23:45): two OWNER entries, and what session 14 will not reach

**OWNER-UPDATES.md has two entries headed OWNER after the 23:05 one. Read both whole.**
- **23:25 OWNER: finding 30's fix (`coach-g30`) may merge and be delivered, ON CONDITIONS.** It
  lifts the 19:45 line "nothing touches detection, grading thresholds…" for these two commits
  ONLY. Session 14's own brief also forbade legs that change detection or grading, so this merge
  rests on that entry and on nothing else: a relay message is not enough, and neither is this
  file. **Do not merge unless ALL of these are shown, each by its own evidence**: (1) each commit
  ((a) the grid inference, (b) the note and the end counting the same beats) has an independent
  read ending MERGE-READY (`/tmp/coach-orch/s14/g30a-review.md`, `g30b-review.md`); (2)
  `test:rust`, `test:dsp` and the tools' suites green; (3) `test:detect` and `detect:parity`
  re-run with the baselines UNMOVED (if a row moves: no merge, the rows go to the relay); (4)
  every existing subdivision test locks as before (the leg lists each, before and after); (5) the
  relay's tools journey three times in a row with no "Tracking sextuplets" for the one-note-a-beat
  player (the relay runs it: send it the branch). Then two revertable `--no-ff` merges, one per
  commit, each named in STATUS with its `git revert -m 1` line and "merged on the OWNER entry of
  2026-11-22 23:25"; `gates-rust.sh` on the main checkout; RTX `gates-rtx.sh coach --rust`. The
  0.2 report floor, the detection folders, the baselines, the switches, the planner stay untouched.
  It goes into the second build only if all of that is met before that installer is cut and
  without holding 28, 29, 18, 26, 27 for more than about an hour; otherwise the build after.
- **23:35 OWNER: English first; tonight closes the wave.** (1) The model-backed coach is English
  only; the router, when uploaded, is offered for `en` only; the fourteen languages' share of the
  advice set is off the list. (2) The fifteen locales stay, but **no read-back legs any more**: a
  new sentence gets careful English and an English read, a plain translation in the same commit
  so parity holds, and its keys are listed in `plans/coach/LOCALES-UNREAD.md` (key, commit: the
  file does not exist yet); a defect that exists only in another language goes into that file,
  not into a leg. (3) The starting look stays Mono. (4) The night's list, in order: a. the second
  build; b. readings 25 (Progress says in the line itself what a clean tempo needs and how far
  the player is) and 24 (the bar strip marks the measured stretch; no "Passed with room to spare"
  when bars outside it slipped; the scorer's rule unchanged); c. no advice check on a CPU
  fallback; d. `smooth.spec.ts:405` on the PC; e. the flaky Rust timing test (50 runs) and
  `probe.sh`'s sudo leg; f. the advice round 4 only on a pass. The wave's last delivery when a to
  c are in.
- **The router file: no longer owed as an upload** (the relay's message of 23:46, not checked by
  session 14, which does not reach GitHub): the owner had it uploaded; the relay names its public
  URL, 1,834,426,208 bytes, SHA-256 `ae6c7980…972b703d` against the pin. **Session 14 flipped
  nothing**: `ROUTER_OFFERED` is false and `ROUTER_ARTIFACT`'s URL is still the placeholder.
  Offering it (the URL, `ROUTER_OFFERED` true for `en` only) is session 15's item g, under the
  conditions of OWNER-UPDATES.md's entry of 23:45: read that entry, not this line.
- **Session 15 is already running beside session 14** (job `coach-orchestrator-15`, brief
  `~/yames-coach-design-out/ORCHESTRATOR-15.md`): its legs for b, c, d, e are in their own
  worktrees; it does not touch the main checkout, STATUS, TEST-TOMORROW or the handoffs until the
  relay tells it session 14 has stopped.
- **Session 14 reaches (a) at most.** b to f are NOT started by it: no leg, no brief. (b) changes the
  result screen again; that screen took four independent reads tonight and each found something,
  so brief it with the walk of Takes in `e2fd-review2.md` and do not skip the re-read.
- Gates on `coach` with 28 and 29 merged (before e2fg): tsc, vitest 54,593 / 0, build
  (`coach-s14-g4-node`), the full layout suite exit 0 (`coach-s14-g4-layout`).
- e2fg's fix agent (started 23:35 from 6596f21e, jobs `coach-e2fg3-*`) was briefed before the
  23:35 entry and runs one read-back for the recap line's fourteen translations: left to finish.

## FOR SESSION 15: read this first (written 23:40 on 2026-11-22; session 14 is past 300k tokens)

**Where things stand.** Delivery 6 is out and closed on the relay's side (installer of 5cdfc246,
APK beta.19, `revamp` = coach 9bbaf14a). OWNER-UPDATES.md's newest entries: 20:45 (the journeys'
re-run), 23:05 (finding 30's fix is built DARK). A SECOND BUILD is half merged:

- **Merged for the second build** (on `coach`, after 9bbaf14a, each a revertable `--no-ff` merge):
  e2fh = finding 28 (the extras headline is the measured window's count; read MERGE AFTER 1,
  fixed), e2fi = finding 29 (the Songs verdict: BPM not "100%", "the rest holds up" only when
  true, the part menu closes; two reads, MERGE), tr30's notes (docs). `coach` = b3d0dd06 + docs.
- **Still to merge for the second build: `coach-e2fg`** (`~/yames-coach-e2fg`, from 507f580b): 18's
  pill (committed bee25959: once the input has heard the player in a Session, silence reads
  "Listening"), 26 (the recap's line: "81%: the last Take, measured on bars 1 to 4") and 27 (the
  hear-back label: "Hear bar 1 of the tune, round 3: yours, then the demo") were UNCOMMITTED at
  23:30 with seven locale files unconfirmed; the agent was resumed by message at 23:32 with the
  order: check the locales, commit, read-back, gates, its own opus read, merge `coach` into its
  branch, marker `/tmp/coach-orch/s14/e2fg-done` by 00:30. If the marker never comes: a fresh
  small agent on that worktree (rules: `/tmp/coach-orch/s14/wave3-rules.md`, LEG = e2fg).
- **Then the second build**: merge e2fg (and `coach-j30`, tests only, when its marker exists);
  `gates.sh` and `gates-layout.sh s14-g4-layout` on the main checkout (job commands as
  `coach-s14-g3-*`); send the relay the head (it runs looks-languages and songs-jam; its
  journeys' checks were extended by e2fh and e2fi); RTX `gates-rtx.sh coach session result-number
  session-contrast coach-session ask-cards songs songs-review songs-coach tool-coach
  coach-hear-back edges smooth`; after the relay's verdict a branch at the gated code head
  (`git branch coach-build7 <sha>`) and `installer-rtx.sh coach-build7` (the script takes a branch
  name; `--summary <sha8>` prints the file, bytes and SHA-256); TEST-TOMORROW.md: the first line
  of its top section says the second build is the one to test, its "Known in this build" list
  loses 28, 29, 18, 26, 27 and keeps 30 in plain words ("playing one note a beat can now and then
  be read as sextuplets; that run then shows no summary and is not saved"), 24, 25; STATUS; the
  bundle (`bash plans/coach/tools/bundle.sh`); the relay (name, SHA-256, head). The RTX: freely
  before 08:00; from 08:00 only what a delivery needs.
- **Dark, nothing merges without the owner's word:**
  - `coach-g30` (`~/yames-coach-g30`): finding 30's fix in `src-tauri/src/timing.rs` (the grid
    inference never locks a finer subdivision without notes on its positions) and, in its own
    commit, the run's note and the session's end counting the same beats; each with its own read
    (`g30a-review.md`, `g30b-review.md`), `test:rust`, `test:dsp`, `test:detect` + `detect:parity`
    to show the baselines unmoved; marker `/tmp/coach-orch/s14/g30-done` by 02:00. Tell the relay
    its result (it asks the owner in the morning report; it runs the tools journey three times on
    the branch). `timing.rs` is outside the detection folders; the gate's 0.2 threshold stays.
  - `coach-adv19` (`~/yames-coach-adv19`): the advice set's round 4 (brief in NEXT-LEGS-s14.md);
    `adv19-done` (the frozen sha) by 01:30; then start **adv20** (the brief's last section: two
    fresh sets en-19 / en-20 by fresh helpers, one run per set and model on `coach-adv19` and on
    `coach` 5cdfc246; `--setenv YAMES_LLM_GPU_LAYERS=99`, lock `coach-adv16-gpu`); report every
    set; merge only on a pass of the whole table or the owner's word; tell the relay.
- **Housekeeping owed**: two scratch worktrees the legs left, each with a `node_modules` link:
  `/tmp/coach-e2fh/base`, `/tmp/coach-e2fi/base` (detached at 8cb44b90): `unlink
  <path>/node_modules`, then `git worktree remove <path>`. Session 13's scratch worktrees
  (`-advon-rv`, `-night`, `-base`, `-r2a`, `-r2b`, `-adv16base`) stay until a human says.
  The branch `coach-build6` marks delivery 6's code (5cdfc246): keep it.
- **For the owner's list / later legs** (all in STATUS's 22:30 and 23:05 lines): findings 24 and
  25 (the owner's); tr22's MEDIUM (Listen on in a tool, then a Session); the wizard's default look
  (Mono, since wizlook); a pain question with the selector on Off; `smooth.spec.ts:405` timing
  out in `page.goto` on the RTX only (delivery 5's code too); the check on a CPU fallback (M2's
  finding); e2fh's item 3 (on Exercises judged on 8 or 16 bars the chip says "per four bars");
  e2fi's left items (a tempo change inside a passage; "Bars 5–5").

## State (23:05): DELIVERY 6 IS OUT; a second build is in work

- **Delivered**: `Yames_1.3.0-local.2611222253_arm64-setup_5cdfc246b.exe` (SHA-256 `55AB32F3...BFBA06`),
  built from the branch `coach-build6` = 5cdfc246; STATUS's 22:30 and 23:05 lines; TEST-TOMORROW's
  top section; the bundle. The relay's journeys on 5cdfc246: "safe to ship". The relay builds the
  APK (beta.19) and sends its name and hash: add them to TEST-TOMORROW's top section (the Android
  bullet) when they come.
- **The second build** (the relay's messages of 22:42 and 22:50; its numbering): legs from `coach`
  8cb44b90 (= 5cdfc246 + the journeys' newer tests + docs), rules in
  `/tmp/coach-orch/s14/wave3-rules.md`, each with its own read and a `<leg>-done` marker in
  `/tmp/coach-orch/s14/`:

| leg | worktree / branch | what | marker due |
|---|---|---|---|
| e2fh | `~/yames-coach-e2fh` / `coach-e2fh` | 28: the extras headline is the measured window's count; `oneTakeAgrees` extended to extras | 00:30 |
| e2fi | `~/yames-coach-e2fi` / `coach-e2fi` | 29: the Songs verdict ("100%" beside "7 of 30", "The rest holds up", "Go again", the part menu) | 00:30 |
| tr30 | `~/yames-coach-tr30` / `coach-tr30` | 30: no summary after Listen off, once: verify (first suspect: tr22's `!quiet` and `quietRef`) | 00:15 |
| e2fg | `~/yames-coach-e2fg` / `coach-e2fg` (from 507f580b) | 18's pill (once heard in a Session, silence reads "Listening"), 26 (the recap's line names its Take), 27 (the hear-back label counts one way) | 00:15 |

  **e2fg handed back early at 22:50 with items 2 and 3 uncommitted and two translators still
  running; the harness resumed it**: wait for its second report; if it stops again without the
  marker, start a fresh small agent on that worktree with its report as the work list (check and
  parse the seven unconfirmed locale files first: ja, ko, zh-CN, zh-TW, nl, pl, pt-BR).
- **Then**: per leg read the report and the review file, dry-run, merge `--no-ff`, `done-leg.sh`;
  gates on the main checkout (`gates.sh`, `gates-layout.sh <name>` for the full suite: job
  commands as `coach-s14-g3-*`); tell the relay the head (it re-runs looks-languages and
  songs-jam); RTX: `gates-rtx.sh coach session result-number coach-session ask-cards songs
  songs-review songs-coach tool-coach coach-hear-back edges` then, after the relay's verdict,
  a branch at the gated code head and `installer-rtx.sh <that branch>` (the RTX: before 08:00
  freely; after 08:00 only what a delivery needs); TEST-TOMORROW's first line says the second
  build is the one to test; STATUS; the bundle; the relay.
- **To look at on the RTX** (not started): `smooth.spec.ts:405` "a tool never loads the 3D engine"
  times out in `page.goto` (30 s) on the PC, on delivery 5's code and on tonight's alike; passes
  on the DGX.

## State (22:30): EVERYTHING IS MERGED; `coach` = 5cdfc246, gated; the installer waits for the relay's journeys

- **5cdfc246** = 93f58ce7 (e2fd merged after four reads) + lfix1 (119e8bba, layout test races) +
  strfix (strings: Tool runs in Ask's help, Italian masculine Take). STATUS's 22:30 line has every
  merge by sha, the gates and what was left. No leg worktree is left except `~/yames-coach-adv19`.
- **Gates on 5cdfc246**: DGX tsc, vitest 54,562 / 0, build, the full layout suite 1,646 / 0. RTX:
  93f58ce7's tsc / vitest / build PASS, rust-lib 1,322 on 66a62dd6 (same Rust); running or queued:
  `coach-rtx-93f58ce7-layout` (23 specs), `coach-rtx-5cdfc246-{sync,tsc,vitest,build,layout}`
  (read `gates-rtx.sh --summary 93f58ce7` and `--summary 5cdfc246`).
- **The relay has the head since 22:17 and runs its journeys on it.** Its verdict per finding comes
  by message (and OWNER-UPDATES). **Build the installer (`installer-rtx.sh coach`) after that
  verdict, or at 23:32 without one** (then STATUS says the journeys' verdict is pending). A finding
  it still sees gets a fix leg first (and the head moves: gates again, tell the relay).
- **TEST-TOMORROW.md's new top section is written but NOT committed**: it holds two placeholders,
  `INSTALLER-LINES` and `GATES-LINES`, to fill when the installer exists (its name, SHA-256, bytes;
  the gates in a player's words), then commit, then `bash plans/coach/tools/bundle.sh`, a STATUS
  line, the relay (the installer's name and SHA-256).
- **Running, dark: adv19** (`~/yames-coach-adv19` / `coach-adv19`, from 5cdfc246; brief: "The
  advice set's round 4" in NEXT-LEGS-s14.md): the everyday class refused by the question's object;
  no model run before 23:30; its marker `/tmp/coach-orch/s14/adv19-done` (the frozen sha) by 01:30.
  Then start **adv20** (the brief's last section: two fresh sets en-19 / en-20 by fresh helpers,
  measured once on `coach-adv19` and `coach` 5cdfc246). Nothing of it merges unless it passes its
  table on both sets under both models, or the owner says so.

## State (21:55): seven legs merged (head efd9c9ac); e2fd in a second fix round

- efd9c9ac = songlisten (21; second read on its fix: MERGE); 9aa1f467 = askrest (10, 11, 23).
- **e2fd is NOT merged**: its second read (`/tmp/coach-orch/s14/e2fd-review2.md`) said MERGE AFTER
  1 (the right-notes fact still mixes the window's percentage with whole-Take counts) and named a
  MEDIUM 2 the orchestrator ruled into the fix (the ready line, the recap's number and Ask's
  pass-mark and changed cards print the window's number unnamed; card BODY text is not frozen, the
  `short` lines and the prefix are). A fix agent works on `~/yames-coach-e2fd` (jobs
  `coach-e2fd2-*`), with a third read (`e2fd-review3.md`); marker `/tmp/coach-orch/s14/e2fd2-done`,
  due 23:15. Then: dry-run, merge, gates (`gates.sh`; the layout specs session result-number
  session-contrast coach-session ask-cards ask), tell the relay the head.
- Running: `coach-s14-g1-layout` (the full DGX layout suite on efd9c9ac;
  `/tmp/coach-orch/s14-g1-layout.log`). RTX shards 1-3 of 5c4c8ae8 PASS (404, 403, 405), 4 running.
- The relay was asked (21:50) whether the installer waits for its journeys' verdict on 19; without
  an answer: build when the RTX gates pass, and say in STATUS the journeys' verdict is pending.

## State (21:35): all eight legs have reported; six are merged; two wait for a re-read

`coach` first-parent, newest first (each a revertable `--no-ff` merge, `git revert -m 1 <sha>`):
askrest (findings 10, 11, 23; 12 verified) · 95ad5208 edges (17, 18) · 8a030ce7 tr22 (22: it WAS a
defect: a Session saved a Tool run; `usePracticeHistory.endSessionNow` no longer saves a quiet
session) · 80f89ca7 e2fe (9, 15) · ab1b1cb7 wizlook (8) · **813b061d nostreak (7): the streak's one
revert** · 1e2cde2e e2e-journeys.

- Gates on 95ad5208 (DGX, `coach-s14-g1-node`): tsc, vitest **54,392 passed, 0 failed**, build.
- **Waiting for a short independent re-read, then merge** (both merge clean, no Rust):
  - `coach-e2fd` f10199b3 (19, 4, 20): `/tmp/coach-orch/s14/e2fd-review2.md` (reads the fixes made
    after its first read; the leg that this corrects introduced 19, so it gets a second read).
  - `coach-songlisten` 716561aa (21): `/tmp/coach-orch/s14/songlisten-review2.md` (the first read's
    MEDIUM, a Session started from Songs running with the microphone on, was fixed but not re-read).
- **So the first and the second delivery become ONE build tonight**: everything of the owner's
  item 3 and of the relay's 20:45 entry was done before the build the first delivery was held for.
- **The RTX**: the stale tsc / vitest / build / layout gates of 66a62dd6 are cancelled (`job
  cancel` works for one's own queued jobs now); `coach-rtx-66a62dd6-sync` and `-rust-lib` stay (no
  Rust changed since: its result holds for the final head). After the last merge:
  `gates-rtx.sh coach <specs>` WITHOUT `--rust` (specs: ask ask-help ask-tools ask-wait ask-cards
  neck neck-after coach-settings coach-model settings session session-contrast result-number
  coach-session firstrun tour swap edges tool-coach songs listen smooth), then `installer-rtx.sh
  coach`.
- Left by the legs, for the owner's list or a later leg: tr22's MEDIUM (Listen on in a tool, then a
  Session: that Tool run holds the Session's playing); askrest: with the model Off a pain question
  gets no rest answer (an earlier review's decision); e2fd: the right-notes fact mixes a four-bar
  percentage with a whole-Take count, and Ask's "how far from the pass mark" card prints the
  placement Take's numbers unnamed (`cards.ts` 1068-1075, may touch frozen lines); e2fe: during a
  tier switch the status line can show the file's own name for a moment; songlisten: arriving from
  a tool whose Listen is still ending, the Songs switch can read on for a moment; `help.json`
  still says Tool runs keeps stretches "in the tools and in Sessions" (untrue since tr22).

## State (21:10): two legs merged

- **813b061d = nostreak (finding 7): THE ONE REVERT for the streak** (`git revert -m 1 813b061d`).
  Read MERGE AFTER 1-5, fixed. The recap: "PLAYED 3 min · TAKES 3"; Progress's third card: TAKES.
  Its read's finding 7, outside the leg, for a card of its own: Italian still has a feminine Take
  in `it/help.json` `sessionResult`, `it/session.json` `sparkLabel`, `ask.graded`, `resultOff`;
  German "Messlatte" / "Latte" is the old "the bar".
- **ab1b1cb7 = wizlook (finding 8).** Read MERGE. To tell the owner: a first run now stays in Mono
  (the look the app starts in) unless the player presses a theme; before, arriving on the step
  applied and saved Obsidian. Left, there before: a hover preview goes through `set_theme` until
  rolled back; the soft click sets volume and tempo when the wizard is entered without the welcome
  screen.
- Both are item 3 (the second delivery's), merged because they were ready; the first delivery is
  built from whatever is merged and gated when e2fd is in, and STATUS says which.
- Not yet gated on the merged head (the DGX is short of memory at 21:05: jobs wait for it; the
  combined gates run once e2fd is merged). `done-leg.sh nostreak wizlook` is owed.

## State (21:00): the first delivery is HELD for finding 19; four more legs

**OWNER-UPDATES has a new entry, "2026-11-22 20:45 PT relay: the journeys were re-run on the fixed
head"** (read it): findings 1, 2, 3, 5 (the neck, on WebKitGTK), 6, 13, 14, 16 are closed on the
real app; **NEW 19** (made by e2fa's fix: a placement result's headline against its fact line) and
4 (not right yet) go into the FIRST delivery, which waits for them; 9, 15, 20, 23 with it if ready,
else the second; 21 and 22 in the second.

- `e2e-journeys` (b50705cf) is MERGED into `coach` (tests and one `package.json` script; `coach` =
  5c3b9fb7 with the second wave's briefs).
- The RTX gates of 66a62dd6 (`coach-rtx-66a62dd6-*`: tsc, vitest, build, rust-lib, eleven layout
  specs) are queued behind the shards: the code of 09a52eed. After e2fd (and e2fe) merge, the new
  head needs `gates-rtx.sh coach <touched specs>` again (no `--rust` unless Rust changed), then the
  installer.
- The second wave, from 5c3b9fb7 (briefs: "The second wave" in NEXT-LEGS-s14.md):

| leg | worktree / branch | what | delivery |
|---|---|---|---|
| e2fd | `~/yames-coach-e2fd` / `coach-e2fd` | 19, 4, 20 (the numbers) | first: it waits for this; done marker due 23:45 |
| e2fe | `~/yames-coach-e2fe` / `coach-e2fe` | 9, 15 (the models' sentences and names) | first if done by 23:45 |
| songlisten | `~/yames-coach-songlisten` / `coach-songlisten` | 21: the tools' Listen switch on Songs | second |
| tr22 | `~/yames-coach-tr22` / `coach-tr22` | 22: can a Session save a Tool run (verify) | second |

- askrest also has finding 23 (sent by message at 20:58; its deadlines moved 30 minutes).
- When a leg's `<leg>-done` marker exists: read its report and `<leg>-review.md`, dry-run the merge
  (`git merge-tree --write-tree coach coach-<leg>`), merge `--no-ff` with a message that names the
  findings and "To take it out: revert this merge (-m 1)", gates on the main checkout, then
  `done-leg.sh`. After the first delivery's merges: tell the relay the head (it re-runs the
  journeys).

## Refused

Nothing so far.
