# Session 9's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S8.md`)

Kept current by session 9's orchestrator as it works. Started 2026-11-21 20:35 by this machine's
clock, on `coach` at 31bd6a34 (delivery 2f's docs). Where this and `HANDOFF-S8.md` differ, this wins.

**The goal of this session:** the owner tests at 07:00 on Sunday 2026-11-22, **from a Windows
ARM64 installer** in `C:\Users\delgado\Desktop\yames-test\` (OWNER-UPDATES 2026-11-21 ~20:55; the
Android APK is the relay's). Land what is finished, build the relay's three answers, gate the
combined head (tsc, vitest, build, `test:rust`, the FULL layout suite), bundle, build the
installer from the gated head, and finish `plans/coach/TEST-TOMORROW.md`. Nobody merges `coach`
into `revamp` but the relay, after our delivery.

## How session 9 runs

- Briefs: `plans/tasks/coach/NEXT-LEGS-s9.md`. Rules for every agent: `/tmp/coach-orch/s9/RULES-S9.md`
  (session 8's list plus: the RTX is the orchestrator's tonight, legs gate named files on the DGX's
  queue; **the choice prompt is frozen** for the router's training).
- Marker files under `/tmp/coach-orch/s9/`: `<leg>-code` (the sha a store reader starts from),
  `<leg>-done` (the gated head), `<leg>-review.md` (ends in a `VERDICT:` line), `rt1-b1c.md` /
  `rt1-b1d.md` (the router's tables), `win1-done` (the installer's command), `tester-notes.md`.
- A reviewer is resumed with `SendMessage` for the re-read of its own findings' fix (two minutes
  instead of a fresh agent's ten).
- **The DGX queue runs six jobs at a time across all accounts**: with two trainings, a stock
  measurement and this session's own job in it, two slots were left for gates all evening.
  Submit gates early.
- **The RTX: one gate clone, about 13 GB.** An installer build (10G) and a gate cannot run
  together; the queue serialises them. **Nothing but a gate's own sync may move
  `C:\yt-coach\repo`**: the installer leg's first design synced its branch into that clone and
  five gates of the combined head failed ("HEAD is not … and it cannot be checked out here").

## FOR SESSION 10: where session 9 stopped (02:00 on 2026-11-22). Read this section first.

**What the owner tests** (TEST-TOMORROW.md's first section, at `coach` c40a9248): the relay's
newest pair, built from `revamp` at 0a831f20 = `coach` at 9203c39b + the relay's two ML branches
with every model switch off (installer `…2611220139…0a831f20.exe`, APK beta.15); **our delivery
2h** (installer `…2611220039…4aaf846b.exe`, APK beta.14) is the fallback and is what the full
layout suite, the click probe and every checked line of the checklist ran on. The relay gated
0a831f20 on the RTX with our scripts (tsc, vitest 53,283, build, rust-lib 1,307: read from the
queue). `relay-revamp` in this repository is now that head (force-updated by the relay).
**`coach` does not contain the ML branches**: when the owner's test is over, ask the relay
whether `coach` should take `relay-revamp` in (a clean merge is likely: it only adds to
`src-tauri/src/detect/`, `score/verify.rs`, six lines of `src/ipc.ts`, tools and plans) before
the next leg branches from it.

**Open, in order:**
1. **The owner's answers** to TEST-TOMORROW.md's decisions (general advice: an authored set is
   recommended; the note model's default is the relay's question) and whatever the test turns up.
2. **The router** (updated 04:10; `coach-rt1` is merged; STATUS's last line has every number).
   b1c (old prompt): chain 80.8% / 2.2%, de and zh-CN at the gate. **b1d (the fixed prompt):
   chain 83.5% / 3.0%, en and zh-CN at the gate; it beats stock on the same prompt (4B 73.9% /
   12.1%, 8B 84.5% / 20.6%, no language) and misses the gate overall.** Weakest in the chain:
   vi and ko 72%, pl 76%. **Still training: `coach-pg1-b2d-17b-lora`** (1.7B LoRA, the same
   snapshot; ends about 07:00 to 08:00): score it with the six commands in
   `plans/coach/progress/rt1.md` section D (a copy of its held-out outcomes, a re-score job, the
   tabulation: the model does not run again), then a STATUS line. For the owner, later: offer
   the router in the languages that pass, or wait. Before anything is offered: the Vulkan run
   on the RTX (`rtx-eval.sh`), the cost of loading it beside Standard and Studio (the relay's
   answer 4), `coach-c3d3c` merged, c3d3b with its conditions. No upload before the relay asks
   the owner. pg1's review LOW 3 (`evalWorld.ts:284`) and the audit rows pg1 listed and did not
   fix (rungs in a Session the likeliest) are the next prompt changes, with a retrain.
3. **`coach-c3d3c`** (worktree `-c3d3c`): merge at the start of c3d3b after its LOW A and C.
4. **Windows-only layout failures** (five, older than this session; list below) and
   `rtx-gate.ps1`'s self-checkout bug (`progress/win1.md`): one small leg.
5. The reviews' LOW notes listed under "What the reviews left open".

## DELIVERED AGAIN at 00:50: delivery 2h (this section wins over everything below it)

**2h = 2g + str1** (three sentences made true, fifteen locales). `coach` at acc62dbd (code =
4aaf846b), the bundle rewritten, **the installer the owner should run:
`Yames_1.3.0-local.2611220039_arm64-setup_4aaf846b.exe`** (SHA-256 EE699E66…F2A9F5B0), the
relay's APK `Yames_1.3.0-beta.13_arm64_539a640b8c.apk` (from 2g) beside it; TEST-TOMORROW.md's
first section names both. RTX at 4aaf846b: tsc, vitest 53,283, build, layout 135 (seven specs).
The relay merged 2g into `revamp` (539a640b8c) and was told about 2h; it could not push
(`git push` refused by its permission mode: the owner pushes). If the relay rebuilds the APK
it sends the file's name: replace the Android paragraph at the top of TEST-TOMORROW.md.

- **reader3 is in**: `plans/coach/progress/c3ce-reader3.md`: TURN ON: no (68 HIGH of 150
  shown). Decision 1 in TEST-TOMORROW.md carries it, with the recommendation (an authored set).
- **c3d3c is done and read** (MERGE, four LOW in `/tmp/coach-orch/s9/c3d3c-review.md`) and
  **stays on `coach-c3d3c`** (aeff9ae0; worktree `-c3d3c`): merge it at the start of c3d3b,
  after fixing its LOW A (check the role inside the lock before cloning the worker in
  `warm_if_owed`: that window exists in the delivered build too) and C (assert `caught`).
  Owed before c3d3b: the click-jitter probe with `--router … --llm-load` (commands in
  `progress/c3d3c.md`).
- **The relay's ML merge** (`relay-ml-merge`, in the other repository) touches
  `src-tauri/src/detect/`, `src-tauri/src/score/verify.rs`, `score.rs`, `src/ipc.ts` (optional
  fields), the detect bench, `package.json` scripts. Of ours only `coach-c3d3c` touches
  `src/ipc.ts` (comments).
- **Still running: rt1** (below). Nothing else.

## DELIVERED at 00:15 on 2026-11-22 (delivery 2g; superseded by the section above where they differ)

**Delivery 2g is out**: `coach` at 2d53dd9c (code = fb12b568, gated at eff48d39), the bundle at
`/tmp/yames-coach-out.bundle`, **the installer
`C:\Users\delgado\Desktop\yames-test\Yames_1.3.0-local.2611220009_arm64-setup_fb12b568.exe`**
(SHA-256 CC080BB8…EFA9D7), `plans/coach/TEST-TOMORROW.md` with its top filled in, STATUS's last
line with every gate. The relay was told (a cross-session message). Merged worktrees are removed;
`coach-win1` and `coach-lt1` are merged.

**The gates as they came out**: RTX at eff48d39: tsc, vitest 53,283, build, rust-lib 1,287; the
full layout suite 1,583 passed, 9 failed, none tonight's: `today-mine` ×2 (stale since 2e, fixed
by lt1, 12 passed on the RTX at fb12b568), `smooth` ×2 (not gateable there; 18 passed alone on
the DGX on this head), and **five that fail on the RTX only, at delivery 2f's head as well**
(details: `job logs coach-s9-rtx-readlog2 -n 130`): `grading.spec.ts:190` (ru at 360: "small"
where Linux stacks), `session-contrast.spec.ts:68` (an sr-only line measured against #725207 in
ivory), `songs-seek.spec.ts:372` and `stage.spec.ts:150` (frames), `theme-faces.spec.ts:110`
(the wizard's Skip in ivory: 4.44 against 4.5). A later leg: make those five true on Windows
(the last one is a real, tiny contrast miss). The e2e click probe passed on a quiet DGX
(`/tmp/coach-orch/s9/probe1.md`; it installed `tauri-driver` with cargo, and the probe's GPU
leg uses passwordless sudo inside `tests/e2e/probe.sh`: both are in STATUS for the relay).

**Running after the delivery** (none of it is in the delivered build):

| Leg | What | If it finishes |
|---|---|---|
| str1 (`-str1`) | the sentences on screen that are no longer true (the wizard's coach step and Ask's help: who writes the note after a Take; Settings' "chat"), fifteen locales | merge only if green by about 02:00: then tsc + vitest + build on the RTX (`gates-rtx.sh coach firstrun coach-settings settings ask-help`), a new installer (`installer-rtx.sh coach`, 3 minutes), the new file's name in TEST-TOMORROW.md, a STATUS line, the bundle. Otherwise it stays on `coach-str1`. |
| c3d3c (`-c3d3c`) | the five router-only Rust findings of `c3d3ad-review.md` | **stays on its branch** (session 10 merges it with c3d3b); when `/tmp/coach-orch/s9/c3d3c-code` exists, send its diff to a fresh Rust reader |
| reader3 | a third fresh reader of the general-advice guard (150 lines of their own) | `/tmp/coach-orch/s9/reader3/report.md` ends in `TURN ON: …`; put the count under decision 1 in TEST-TOMORROW.md; **nothing is switched on either way** |
| rt1 (`-rt1`) | the router's scores | b1c is scored (in STATUS). b1d (`coach-pg1-b1d-06b-full`) ends about 02:00 to 03:00, then `/tmp/coach-orch/s9/rt1-b1d.md`; the 1.7B LoRA (`coach-pg1-b2d-17b-lora`) was submitted at 22:15 (7 h). Merge `coach-rt1` (results files only) and add the numbers to STATUS. If b1d reaches the gate (90% right tool, under 2% wrong action, per language, in the chain): the Vulkan run on the RTX (`rtx-eval.sh`), then brief c3d3b with session 8's conditions; no upload before the relay asks the owner. |

## State (22:25; superseded by the section above where they differ)

**Merged into `coach` tonight, in this order** (each line's review or gates in its merge message):
inst3 (the instrument question's three answers), relay-revamp (revamp's six Rust commits),
wiz1 (the wizard's first step with nothing checked), c6b (docs), int3 (= pol3b + c3d3a + pg1,
gated at 5a7068ab), fin1 ("Remove from today", two reads), tt1 (the checklist's draft), pol4 (the
tester's polish, two reads). **Nothing finished is left on a branch.**

| What | State |
|---|---|
| The final head's gates | `coach` at eff48d39. RTX: `gates-rtx.sh --summary eff48d39` (sync, tsc, vitest, build, rust-lib, the whole layout suite in 4 shards), queued behind the same set for 53aa0574 (the head before pol4: tsc, vitest 53,269, build PASS at 22:05; rust-lib and the shards were running). DGX: `coach-s9-smooth-final` (`smooth.spec.ts` alone; it passed 18 at e3776508). `npm run test:rust` on the DGX passed 1,288 at 5a7068ab and no Rust changed since (`git diff 5a7068ab coach -- src-tauri` is empty). |
| win1 (the installer) | The rehearsal PASSED at 21:45: `Yames_1.3.0-local.2611212139_arm64-setup_d050bd9f.exe` (93.6 MB, 6 minutes warm) from `coach` at 689d58ce + its scripts. The leg is reworking its flow so it never touches the gate clone; then `/tmp/coach-orch/s9/win1-done` holds the one command for the final build. Its branch `coach-win1` (scripts under `plans/coach/tools/rtx/`, `progress/win1.md`) is NOT merged yet: merge it (docs and scripts only) before the final build. |
| rt1 (the router's scores) | running until about 06:00: stock 4B done, stock 8B running at 22:00 on the fixed prompt; b1c (`coach-c3d2b-b1c-06b-full`) was still running at 9 h; b1d ends about 02:00. Tables arrive in `/tmp/coach-orch/s9/rt1-b1c.md`, `rt1-b1d.md`; results files on `coach-rt1` (merge it: `evals/coach/results/` and its progress file only). |
| TEST-TOMORROW.md | on `coach`; a fresh reader checked 41 lines (6 wrong, corrected). Placeholders left: `<INSTALLER FILE>`, `<SHA>`, the two lines under it, `<ROUTER NUMBERS>` (twice), "Left on a branch". The four lines added after the check (the review that made room, Start waiting, the Step row's amber edge, the finisher offer's button) are from pol4's report: have the reader check them (`SendMessage` to the checker, or a fresh one with `/tmp/coach-orch/s9/tt1-check.md` as the example). |
| The e2e probe | not run: load 8 to 10 all evening (two trainings). Try after b1d ends if the load is under 6. |

## Next steps if this session ends here

1. `gates-rtx.sh --summary eff48d39` all PASS and `job logs coach-s9-smooth-final -n 6` "18
   passed" → a STATUS line "delivery 2g" (what merged tonight, the gates, what to see) and
   `bash plans/coach/tools/bundle.sh`. A layout failure: run that spec alone on the DGX's queue
   (`run.sh npx playwright test --trace off tests/layout/<spec>.spec.ts`, `--lock coach-layout`);
   if it is real, a small fix leg on a worktree, or revert the merge that caused it and say so.
2. Merge `coach-win1` (scripts, docs), then the final installer: the command in
   `/tmp/coach-orch/s9/win1-done` (expected `bash plans/coach/tools/rtx/installer-rtx.sh coach`),
   about 6 minutes once the RTX is free. Its last line names the file and its SHA-256.
3. Fill TEST-TOMORROW.md's placeholders (the installer's name; older files in the drop folder to
   ignore: `Yames_1.3.0-local.2611200616_arm64-setup_9970a23e.exe`, the rehearsal
   `…2611212139…d050bd9f.exe`, and the old APK unless the relay replaced it; the router's numbers
   from rt1), commit, bundle again.
4. Clean up merged worktrees: `bash plans/coach/tools/done-leg.sh int3 inst3 wiz1 fin1 pol4 tt1
   c6b pol3b c3d3a pg1` (only merged and clean ones go; `-rt1` and `-win1` stay while they run).

## What the reviews left open (none blocks the owner's test)

- **Before `ROUTER_OFFERED` turns true** (c3d3b): `/tmp/coach-orch/s9/c3d3ad-review.md`'s five
  router-only findings (1 MEDIUM: Off does not stop a running warm-up, so Off then a load can fail
  with `BackendAlreadyInitialized`; four LOW on the hold's page number, a stale "worker gone", the
  warm slot, a load cancelling its own warm-up), plus session 8's conditions (a fresh end-to-end
  read, the probe with `--router … --llm-load` while the click plays).
- pg1's review: LOW 2 (`Jam loaded:` names a jam with unsaved edits, which the runner refuses),
  LOW 3 (`evalWorld.ts:284` makes every eval Session run "ungraded" to the cards: pre-existing,
  the same for stock and trained; fix with the next retrain, and correct `progress/pg1.md` row
  12), LOW 5 (`titleIndexes` keyed by the list only).
- pol3b's late hunks: four LOW (`pol3b2-review.md`). inst3: LOW-3 (answer the question, then pick
  the same instrument in Settings → Devices: the question's Undo stays live). fin1b: L-a (a store
  call that never answers holds Today's Start until restart). pol4: no test for the 7 s expiry;
  A4 (a) and (b) left (`progress/pol4.md`); pol3b's L1 (the double-press blip when Play arms a
  count-in) needs `ipc.ts`.
- **Strings that are no longer true** (found by the checklist's reader; fifteen locales each, so
  not done tonight): the wizard's coach step (`onboarding.json` ~73) and Ask's help
  (`help.json` ~22) say the model writes "the note after a Take" (in a Path Session the rules
  write it); Settings says "Tips, reports and chat all use the AI" though Ask has no chat.
- With a model loaded, Ask adds almost nothing today (general advice off, the model's tool
  choice off in every language): that is decision 1 and 2 in TEST-TOMORROW.md.

## Refused (things the permission mode or the policy declined)

(none)

## Questions for the owner (in TEST-TOMORROW.md's "Decisions for you")

1. General advice from a model: accept the implied-claim residue for Studio after a third
   reader, or answer "advice" from entries we write ourselves?
2. The router beside a stock model: numbers when rt1 reports.
