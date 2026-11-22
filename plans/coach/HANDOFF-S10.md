# Session 10's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S9.md`)

Kept current by session 10's orchestrator as it works. Started 2026-11-22 04:00 (this machine's clock,
PST) on `coach` at 1d2fdfb6. Where this and `HANDOFF-S9.md` differ, this wins.

**The day:** the owner tests the morning build (installer and APK from `revamp` at 0a831f20). Feedback
arrives in `~/yames-coach-design-out/OWNER-UPDATES.md` (below the 2026-11-22 04:00 entry) and by
message; it outranks everything but a running gate. **A second delivery is due by 17:00 PT**: gated
head (full layout suite included), bundle, STATUS line, the installer (`installer-rtx.sh coach`), a
dated "Since this morning's build" section at the top of `TEST-TOMORROW.md`, a message to the relay
(the peer session whose name starts with `paseo-test`) with the installer's name and SHA-256. If
nothing that changes the app landed: say so, no rebuild.

## How session 10 runs

- Rules for every agent: `plans/tasks/coach/RULES-S10.md`. Briefs: `plans/tasks/coach/NEXT-LEGS-s10.md`.
- Marker files: `/tmp/coach-orch/s10/` (`<leg>-code`, `<leg>-done`, `<leg>-review.md`).
- **The RTX between 08:00 and 20:00: only what a delivery needs** (the owner is using that PC). Legs
  gate on the DGX. `gates-rtx.sh` and `installer-rtx.sh` are the orchestrator's.
- Nothing of ours changes `src-tauri/src/detect/`, `src-tauri/src/score/`, the detect bench, the
  detection baselines, the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` /
  `YAMES_VERIFY_SOFT_RISE`, `engine.rs`'s stream setup or `callback_priority.rs`.
- `tests/e2e/probe.sh`'s GPU leg uses passwordless sudo: **not to be run again**; a thing to fix in
  the script (make the GPU leg refuse instead of calling sudo).

## FOR SESSION 11: where session 10 stopped (09:10 on 2026-11-22, at its context limit). Read this first.

**Nothing is running.** `coach` (docs on top of code 45f23f0d) is delivered as **delivery 3** and
merged into `revamp` by the relay (ddfd4cdc5d); installer `…2611220704…45f23f0d.exe`, APK
`…beta.16…ddfd4cdc5d.apk`; both named at the top of TEST-TOMORROW.md. **Delivery 3 is also the
"by 17:00" delivery unless the owner's feedback changes the app**: session 10 stopped before 17:00
with no feedback received (OWNER-UPDATES has no entry after 2026-11-22 04:00; the relay was told).

**Session 11, in order:**
1. **The owner's feedback** (OWNER-UPDATES below the 04:00 entry; the relay's messages): each defect
   gets a small fix leg, its review where the rules ask, DGX gates, then
   `bash plans/coach/tools/rtx/installer-rtx.sh coach` (3 minutes; allowed in the day as a delivery's
   need), a new dated entry under "Since this morning's build", a STATUS line, `bundle.sh`, a
   message to the relay (`paseo-test-bb`) with the file's name and SHA-256. Before a delivery that
   changed the app: `gates-rtx.sh coach --rust <specs of touched screens>`; the full RTX layout
   suite (four shards, 80 minutes) only outside 08:00 to 20:00.
2. **The owner's answers** (decisions 1, 2, 4 in TEST-TOMORROW.md; the relay takes them to the owner):
   - yes to the advice set → read `/tmp/coach-orch/s10/adv8-review.md` (the independent read of
     adv8's diff, launched at 09:05; if `/tmp` was cleared, have `git diff 6211ac90 a5350381 -- src
     tests` read afresh), fix what it asks, `git merge --no-ff coach-adv`, gates (tsc, vitest, build,
     `ask-help` `ask` `ask-tools` layout, i18n tests). It stays OFF. Switching on needs: the owner's
     word on HOW (as it is / only behind a model's relevance check / not yet); the one misleading
     case (a one-string buzz) closed; for any other language: titles, the seven new entries, its own
     guards, fixtures, a refit (`progress/adv4.md`, `adv7.md`, `adv8.md` "what the locales owe").
   - yes to the router → c3d3b with session 8's conditions, after item 3 below.
   - a rest ends on a day → a planner change with its review (`progress/pol5.md`, A4 (a)).
3. **The router's RTX half** (after 20:00, or on the owner's word): b2d on Vulkan, the probe's Vulkan
   row with `--router` (commands: `progress/rt2.md`, `progress/rg1.md`).
4. The rest of "Open, in this order" below (items 4 to 6).

**adv8's independent read is in** (`/tmp/coach-orch/s10/adv8-review.md`, 09:15): VERDICT: MERGE for
the dark branch; **switch-on blockers:** (1) a one-string buzz answered as fingertip placement, and
headings phrased as remedies; (2) 8 of 80 non-music questions get an entry; (3) the "half" gate
stopped none of the fresh near misses the floor would not have stopped and cost one right answer:
replace it (a domain signal, or a loaded model's relevance check) before any switch-on. MEDIUM 4:
`shake → vibrato` is still folded ("my hands shake"). LOW: some new refusals are over-broad (safe
direction); the heading "Practising with less effort when the hands tire" names a body state; a
stale comment at `lookup.ts:274`; the layout scene should log which heading it measured. None of it
is fixed: one small leg on `coach-adv` before a merge.

**The advice branch in numbers** (STATUS's last line has all of it): `coach-adv` a5350381; 83 English
entries with headings; fresh-set recall 82.5% and 89.2% first; of 80 fresh near misses 14 get a card
(8 unrelated questions made of the entries' own words, 1 misleading). The honest reading: recall is
over the design's line; a word matcher cannot keep unrelated questions out; the recommended next
step is a model's yes / no relevance check when a model is loaded (a new small prompt, never the
frozen choice prompt), and a decision for model-free use (phones).

## DELIVERED at 07:15: delivery 3 (the state at delivery; the section above wins where they differ)

**`coach` at the commit that adds STATUS's "delivery 3" line; the code is 45f23f0d's.** Installer
`Yames_1.3.0-local.2611220704_arm64-setup_45f23f0d.exe` (SHA-256 1F0D5038…47B9364E) is in the drop
folder; TEST-TOMORROW.md opens with "Since this morning's build"; the bundle is rewritten; the relay
(`paseo-test-bb`) was told. Every gate and number is in STATUS's last line. Merged today, in order:
relay-revamp, c3d3c (+ c3d3d), pol5 (+ pol5b), win2, rt2 (results), rg1 (results), seek1 (tests; it
carries win2's second round).

**07:40:** the relay merged delivery 3 into `revamp` (ddfd4cdc5d, tree = `coach` 27d3cd66) and built
the APK `Yames_1.3.0-beta.16_arm64_ddfd4cdc5d.apk` (named in TEST-TOMORROW.md at `coach` 4b7c8e28).
The relay confirmed the reading of item 4 and takes decisions 1, 2, 4 to the owner; until an answer:
`coach-adv` stays on its branch, the router dark, the plateau wording as it is. **Running: adv7** (on
`-adv`, asked for by the relay): one more recall leg with a clean protocol (the four existing sets
become development sets; new entries for uncovered topics, more asks, light stemming / synonyms
inside the advice lookup only; then ONE measurement on fresh sets `en-5.json` / `en-6.json`); it
ends with `/tmp/coach-orch/s10/adv7-done`, `adv7-review.diff`, `adv7-new-entries.md`. Then: read
the new entries, a fresh reviewer on the diff, a STATUS line with the fresh-set number, tell the relay.

**08:20: adv7 is done** (`coach-adv` 6211ac90; `progress/adv7.md`; review `/tmp/coach-orch/s10/adv7-review.md`:
MERGE for the dark branch, three switch-on blockers). Seven new English entries (83 now; the locales
owe them: `EN_ONLY_IDS`), 12 to 14 asks per entry, a synonym fold inside the advice lookup only.
**Fresh sets, measured once: en-5 148 of 166 first (89.2%: over the 80% line), 7 wrong entries (4
harmless, 2 guitar questions answered from the bass entry, 1 off topic); en-6: 9 of 61 near misses
get an entry, 2 misleading** (a buzz at a fret / strings too far from the fretboard answered as a
fretting-hand habit), plus "next song" and "best way to grow tomatoes". **Running: adv8** (same
worktree): the card gets the entry's own question as its heading (so an off-topic match is visibly an
answer to another question), a content-word gate, the set-up guard class, the polysemous synonyms
dropped; then ONE measurement on fresh `en-7.json` / `en-8.json` (80 near misses, 20 of them wholly
unrelated). It ends with `/tmp/coach-orch/s10/adv8-done`, `adv8.md`, `adv8-review.diff`. **Its diff
will not have had an independent read** unless this session still has room: session 11 does that
before any merge. Then a STATUS line with the fresh numbers and a message to the relay.

**Until 17:00:** the owner's feedback (OWNER-UPDATES below the 04:00 entry, or a message) → a small
fix leg with its review → gates on the DGX → **a new installer only if the app changed**
(`bash plans/coach/tools/rtx/installer-rtx.sh coach`, 3 minutes; that and the RTX gates of the changed
files are "what a delivery needs"), a new "Since this morning's build" entry, a STATUS line, the
bundle, a message to the relay. If nothing lands: tell the relay at 17:00 that delivery 3 stands.

**Open, in this order:**
1. The owner's feedback and answers (three questions in STATUS's last line; decisions 1, 2, 5 in
   TEST-TOMORROW.md).
2. **`coach-adv`** (worktree `-adv`, 977484ae): dark advice set, complete and read four times; waits
   for the owner's yes to merge (`git merge --no-ff coach-adv`, then tsc, vitest, build, the Ask
   layout specs, `i18n` tests; expect a clean merge: it holds `coach` up to f88c2351). LOW notes left:
   `/tmp/coach-orch/s10/adv6-review.md` ("is my e string sharp" passes the symptom check; one-word
   "setup" also refuses "my practice setup"). To raise recall past 80%: asks written from real
   players' questions, or a loaded model choosing among the top candidates (a new, separate prompt:
   NOT the frozen choice prompt). Other languages: each needs its guard, fixtures, refit.
3. **The router after 20:00 on the RTX** (or on the owner's word): b2d on Vulkan (`progress/rt2.md`:
   the pull / eval / score commands that worked for b1d; GGUF and SHA in `/tmp/coach-orch/s10/rt2-b2d.md`
   and STATUS), the probe's Vulkan row with `--router` (`progress/rg1.md`: `rtx-probe.ps1` builds
   with no feature and needs a `coach-llm-vulkan` build into its own binary name). Then, only on the
   owner's yes: c3d3b (offering it in en, de, fr, zh-CN) with session 8's conditions.
4. `songs-seek.spec.ts`'s two remaining intermittents, older than today: "keeps your place in the
   music when the zoom changes" (2 of 100), "lands on the bar it was given at zoom 1" (1 of 260);
   `progress/seek1.md` has the samples. And: a click mid-song costs one 200 to 460 ms frame on the
   DGX's Chromium (not a walk-back; worth a look on real hardware).
5. `tests/e2e/probe.sh`'s GPU leg calls sudo: make it refuse instead (not run today).
6. Worktrees: merged ones removed with `done-leg.sh`; `-adv` stays (unmerged); `-adv1..4` are merged
   into `coach-adv` and can go (`unlink <wt>/node_modules`, `git worktree remove <wt>`).

## State (05:55)

**`coach`** = 27f67647 (e510a24e + c3d3c + pol5 + win2's first round) + the merge of `coach-rt2`
(results files only) + docs. **27f67647 is the delivery candidate** (app changes since the morning
build: Ivory's tonal-button ink, pol5's fixes, the load-after-Off window).

| Gate on 27f67647 | Result |
|---|---|
| DGX tsc, vitest, build | PASS, vitest 53,304 passed / 10 skipped (`coach-s10-gates-27f6`) |
| DGX test:rust | 1,309 at 5e3184b5; no Rust changed since |
| DGX test:detect | PASS at e510a24e; nothing under detect / score / the bench changed since |
| DGX full layout suite | 1,592 passed, **1 failed: `songs-seek.spec.ts` "never walks back to where the song was"** ("the line was above the clicked bar on 1 of 144 frames"). **Older than today and intermittent**: with `--repeat-each 6` it fails 2 of 78 here, 3 of 78 on `coach-win2`'s second round, **4 of 78 at delivery 2f's head e3b2e40b** (`coach-s10-seek-27f6`, `-seek-win2r2`, `-seek-base`; logs in `/tmp/coach-orch/s10/seek-*.log`). Either the load or a real one-frame walk-back in Songs' seek (not coach code): a leg for it is open, see below |
| RTX full layout suite | running: `coach-rtx-27f67647-layout-1..4` (`gates-rtx.sh --summary 27f67647`), done about 07:00 |
| RTX tsc, vitest, build, rust-lib | not run on this head (the relay ran them on a3fb8f9b). **Run them with the delivery** (`gates-rtx.sh coach --rust`, no layout names) |

**win2, second round** (`coach-win2` 32662902, test-only): the Windows `songs-seek:372` failure was
the test clicking a bar inside a repeat (printed bars 44 to 47 repeat; Windows' row reaches bar 47):
the clicked bar is now never a repeat close or the bar before one. RTX run queued behind the shards:
`coach-rtx-32662902-layout`. PASS → `git merge --no-ff coach-win2`.

**The router** (STATUS's last line has every number): b2d (1.7B LoRA) alone 91.7% / 1.8% (the gate,
ten languages); in the chain 87.7% / 1.8% (en, de, fr, zh-CN). b1d on Vulkan: 61 ms a turn.
**rg1** (`-rg1`, running): the DGX CPU probe with `--router`, `--router --llm-load`,
`--router --llm-cancel`, and memory / load time beside Standard and Studio →
`evals/coach/results/2026-11-22-router-groundwork.md`, `/tmp/coach-orch/s10/rg1.md`; merge it
(results only). Owed after 20:00 on the RTX: b2d on Vulkan (`rtx-eval.sh`; `progress/rt2.md` has the
commands that worked for b1d), the probe's Vulkan row with the router (`progress/rg1.md`).

**Advice: `coach-adv` at ab26300f, NOT merged** (the owner's yes). adv6 fixed the re-read's switch-on
blockers: tuning symptoms without the word "tune" now get the fixed tuning sentence (this one changes
`asksAboutTuning` in `helpMatch.ts`, so it changes Ask with the switch off too, on that branch only);
the fit test measures the real pipeline; a fresh near-miss set (`en-4.json`, 60): 8 got an entry when
measured once (13%), three classes fixed, 4 left and judged (a buzz, a rattle, two that name a
technique). Real numbers: en-2 120/152 first (78.9%), en-3 50/76 (65.8%), 0 near misses through on
the three fitted sets. `progress/adv6.md` lists what is left before switching on. Its last diff
(`/tmp/coach-orch/s10/adv6-review.diff`) has had no independent read yet.

**Open legs to start when the queue allows:** (1) `songs-seek`'s intermittent one-frame walk-back:
find whether the app draws the old position for a frame after a click during play (then a small fix
with the reviewer) or the test samples a frame from before the seek (then the test); (2) a read of
adv6's diff; (3) per-locale advice calibration (each language's `notAdvice`, fixtures, refit) is NOT
started: it is large and useless until the owner says yes.

## State (05:00)

**`coach` = f88c2351** = e510a24e + session 10's docs + two merges:
- **`coach-c3d3c`** (the router's worker findings, dark; c3d3d's LOW A, B, C and the re-read's notes;
  two reads: MERGE, MERGE). Gated at 5e3184b5 on the DGX: tsc, vitest 53,283, build, test:rust 1,309
  (`coach-s10-gates-5e31`).
- **`coach-pol5`** (the reviews' LOW notes; three reads, the second found a MEDIUM in the "Jam loaded:"
  line, fixed by pol5b and re-read: MERGE; the rendered train and validation sets `cmp`-equal to the
  router's snapshot d01b3b8c). Gates on f88c2351 queued: `coach-s10-gates-pol5` (tsc, vitest, build,
  layout companion reminder today-line today-mine paths-prereq ask ask-tools coach-session smooth).
  **Left by pol5, for the owner:** pol4 A4 (a): a plateau card says "Rest it till Monday 4:49 AM"
  because the planner's rest ends 48 h after the last Take; saying only the day needs the planner to
  round the rest. Left as known: pol3b2 F1, pg1 LOW 3 (retrain).
- **RTX on e510a24e:** shards 1 to 3: 398 passed + 1 failed each, the failures being three of the five
  known Windows-only ones (`grading:190`, `session-contrast:68`, `songs-seek:372`); shard 4 running.
- **win2** still waits for its RTX verification (queue order behind shard 4: rt2's Vulkan jobs, the
  tools copy, the five specs at 1d14d097, the self-checkout gate). Merge after PASS.
- **Advice (stays unmerged):** `coach-adv4` 82351277 = adv1 + adv2 + adv4. adv2's review: MERGE for the
  dark branch (`/tmp/coach-orch/s10/adv2-review.md`); its two MEDIUM are fixed by adv4 (a guard before
  ranking for questions about the player's own numbers, set-up, the body, gear, commands, theory; both
  ways through the floor need strength; every wrong-entry case named in the test, no `mind.*` entry for
  a playing question). **Recall, honestly measured:** on an independent test set written from the
  answers only, the right entry comes first for 120 of 152 questions (78.9%), 4 show another teacher's
  answer on the same subject, 0 of 40 near misses get an entry; on a third set 50 of 76 (66%). Under
  the design's 80% line, so the switch would stay off on that alone; the rest get the honest "nothing
  for that" line. Left from the review: LOW 4 (the first question after the panel opens can race the
  lazy load), LOW 5 (tests). **adv3** (fourteen locales, 6 to 10 asks per entry for the locales not yet
  started when told) is running. Then: one branch `coach-adv` = `coach-adv4` + `coach-adv3`, LOW 4 and
  5, the branch's gates. Every non-English language also needs its own `notAdvice` guard and a refit
  before it joins `ADVICE_LANGS` (`progress/adv4.md` "for the locales").

## State (04:30)

**Gates on e510a24e so far:** DGX tsc, vitest 53,283 passed / 10 skipped, build: PASS
(`coach-s10-gates-e510`); `smooth.spec.ts` 18 passed (`coach-s10-smooth-e510`); `test:detect`
PASS (`coach-s10-detect-e510`: test:rust 1,308; rust:detect 1,312; bench 15; grading 29; pitch 8;
dsp 1; highbpm 3; detect:check 1,653 gated metrics, 0 worse, 0 better, 0 missing); RTX shard 1: 398 passed, 1 failed = `grading.spec.ts:190`, one of
the five known Windows-only ones; shards 2 to 4 queued (about 20 minutes each).

**Nothing is merged yet beyond relay-revamp** (no merge into the main checkout while
`coach-s10-detect-e510` runs there). Ready or nearly:

| Leg | Branch / head | State | Next |
|---|---|---|---|
| win2 | `coach-win2` 1d14d097 (code 8a29789d) | done; DGX: tsc, 181 layout tests of the five specs, 80 of the other contrast specs. Ivory's `--accent-ink-on-tint` #624706 → #5e4405 (the one app change); four specs made true for both machines; `rtx-gate.ps1` resolves a sha with `& git.exe` | RTX jobs queued behind the shards: `coach-s10-rtx-tools` (the fixed scripts copied), `coach-rtx-1d14d097-sync` + `-layout` (the five specs), `coach-s10-rtx-selfco` (a gate at e510a24e while HEAD is elsewhere: the self-checkout). All PASS → merge. `progress/win2.md` |
| c3d3d | `coach-c3d3c` 88d88b07 | LOW A, B, C fixed in `coach.rs`; test:rust 1,309, coach-llm 65; **review: MERGE** (`/tmp/coach-orch/s10/c3d3d-review.md`), three LOW test notes and a NIT sent back to the same agent | `c3d3d-code2` + `c3d3d-review2.diff` → a short re-read (resume the reviewer) → merge (dark: `ROUTER_OFFERED` false) → `gates-rust.sh` |
| pol5 | `coach-pol5` | items 1 to 3 at 30f9e1a5: **review: MERGE**, four LOW sent to the leg (`pol5-review.md`); items 4 to 6 in progress | `pol5-code2` + `pol5-review2.diff` → reviewer → merge → gates with its layout specs |
| adv1 | `coach-adv1` 3f2f920a | **done**: 76 English entries in `src/coach/ask/advice/` (`ADVICE_OFFERED = false`), two sonnet reads (adversary: 9 found, 8 fixed; teacher: 17 found, 30 reworded), a fact-check of the seven sentences naming app features (all true: `/tmp/coach-orch/s10/adv1-facts.md`); the orchestrator read all 76 | stays on its branch |
| adv2 | `coach-adv2` (from adv1) | running: the lookup (the search's BM25, a floor fitted on `fixtures/en.json`), the Ask wiring, the card's true source line (new string, fifteen locales), layout scenes | `adv2-code` → reviewer on `adv2-review.diff` → `adv2-done`; stays on its branch |
| adv3 | `coach-adv3` (from adv1) | running: fourteen locale files + a second reader each + held-out fixtures per locale | `adv3-done`; then one branch `coach-adv` = adv2 + adv3 merged, gated, **not merged into `coach`** until the owner says yes |
| rt2 | `coach-rt2` | waits for the LoRA (07:00 to 08:00); b1d's Vulkan eval queued on the RTX behind the shards (`coach-rt2-*`), must be done before 07:00 | `/tmp/coach-orch/s10/rt2-b2d.md`, `rt2-vulkan.md` → merge (results files) → STATUS line |

**Reading of OWNER-UPDATES item 4 (told to the relay at 04:15, no answer needed):** b1d already
passes the gate in en and zh-CN in the chain, so the router's groundwork is on: c3d3c merged dark,
then (after the LoRA is scored, for the better of the two) the probe with `--router … --llm-load` on
a quiet DGX (`progress/c3d3d.md` has the commands), the Vulkan numbers, and the cost of loading it
beside Standard and Studio. RTX-side groundwork that is not a delivery's waits until after 20:00.

**The relay** is the peer session `paseo-test-bb` (the newer of the two `paseo-test-*`).

## State (04:20)

- **`coach` = e510a24e**: `relay-revamp` (a3fb8f9b) merged `--no-ff`; the tree is identical to
  a3fb8f9b (`git diff e510a24e relay-revamp` is empty), which the relay gated (RTX tsc, vitest
  53,283, build, rust-lib 1,307; DGX detect:check 0 worse / 0 better, test:rust 1,308).
- **Gates submitted on e510a24e:**
  - RTX: `coach-rtx-e510a24e-sync`, `-layout-1..4` (the full layout suite in four shards;
    `bash plans/coach/tools/rtx/gates-rtx.sh --summary e510a24e`).
  - DGX: `coach-s10-gates-e510` (tsc, vitest, build; log lines `PASS …`), `coach-s10-detect-e510`
    (`npm run test:detect`, which starts with `test:rust`), `coach-s10-smooth-e510` (`smooth.spec.ts`
    alone).
- **Legs** (worktree `~/yames-coach-<leg>`, branch `coach-<leg>`):

| Leg | What | State |
|---|---|---|
| adv1 | the authored general-advice set: design + English entries + two reads | launching |
| adv2 | its lookup, the Ask wiring, tests, layout scenes | waits for `/tmp/coach-orch/s10/adv1-format` |
| adv3 | its fourteen locales | waits for `adv1-done` |
| win2 | the five Windows-only layout failures, `rtx-gate.ps1` | launching |
| pol5 | the reviews' LOW notes a tester could meet | launching |

  The advice branches **stay unmerged** (dark, switch off) until the owner says yes.
- **The router:** `coach-pg1-b2d-17b-lora` trains until about 07:00 to 08:00; score it with
  `plans/coach/progress/rt1.md` section D, then a STATUS line. Nothing offered, nothing uploaded.
  Groundwork (merge `coach-c3d3c` after its LOW A and C, the Vulkan run, the cost beside Standard and
  Studio, the probe with `--router … --llm-load`) only if a model reaches the gate in at least two
  languages. b1d already passes in en and zh-CN in the chain: see "Open questions" before starting.

## Refused (things the permission mode or the policy declined)

(none)

## Questions for the owner

(none yet beyond TEST-TOMORROW.md's "Decisions for you")
