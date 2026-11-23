# Session 15's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S14.md`)

Written by session 15's orchestrator, Sunday 2026-11-22 23:42 PST to Monday 2026-11-23 about 02:45 (every
time here is from `date`: run it before you write one). Session 14 stopped at 00:59; the main checkout was
session 15's from then. The relay is the peer session `paseo-test-1c`. Authority: OWNER-UPDATES.md, newest
last: 23:25 OWNER (finding 30's conditions), 23:35 OWNER (English first; the night's list a to f), 23:45 OWNER
(g: offer the Ask helper in English), the relay's 00:40 and 00:47 (finding 30: part (a) HELD for the owner).

## LAST STATE (02:40): DELIVERY 8, THE WAVE'S LAST, IS OUT

- **The installer**: `Yames_1.3.0-local.2611230233_arm64-setup_cff8393fb.exe`, SHA-256
  `06A044B555547B631E6D7E9CE0B904097BE10F4E29757DAE77FC8B353FC00E42`, 93,920,509 bytes, in the owner's folder,
  built from the branch `coach-build8` = **cff8393f** (keep the branch: it marks the delivery's code).
- `coach` = cff8393f + 29309f41 (the relay's journey tests, tests only, merged after the cut) + docs. STATUS's
  02:38 line has every merge by sha, what it closes and its revert line; TEST-TOMORROW.md opens with "THE
  BUILD TO TEST: the wave's last build". The bundle: `bash plans/coach/tools/bundle.sh`.
- The APK (the relay's, beta.21: `Yames_1.3.0-beta.21_arm64_5249abb0db.apk`) is in the owner's folder and
  named in TEST-TOMORROW.md's first section (53418583). Delivery 8 is complete; session 15 stopped here.
- Nothing is running. No leg, no job of this session. **Session 16 starts when the owner's test feedback or
  answers arrive**: a reported defect gets a small fix leg with its read; the list below is what waits.

## What the wave's last delivery holds (all on `coach`, first-parent, each `git revert -m 1 <sha>`)

| merge | leg | the owner's item | reads |
|---|---|---|---|
| 9e48a3c8 | cpuchk | c: no advice check when a GPU build's model runs on the CPU | MERGE |
| 888e2754 | r24 | b, reading 24: the bracket over the measured bars; "room to spare" held back | MERGE AFTER 3; MERGE |
| 03ec6886 | r25 | b, reading 25: "No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is 7." | three, last MERGE |
| 3af3c33d | router (to 7f50b145) | g, the groundwork, dark at that merge | MERGE AFTER 1, 2; MERGE |
| 4b04cd98 | router | **g, THE SWITCH** (`git revert -m 1 4b04cd98` or `git revert 29381192`) | the same two |
| 4922d79d | flaky | e: the flaky timing test (a race in the test); `probe.sh` without sudo | MERGE AFTER 1; MERGE |
| c93af79e | g30fx | finding 30's three D1 logs, data only (stays when (b) is reverted) | - |
| f56cb9b0 | g30b | **finding 30, part (b) alone**: the end counts the note's beats | six reads, the last `VERDICT (b): MERGE` |
| ea76499d | smooth405 | d: `smooth.spec.ts:405` on the PC: the cause is the TEST; it moved to `neck.spec.ts` | MERGE |
| cff8393f | f38 | end-to-end finding 38: the stage shows its scrollbar while the tool coach's cards show | three, last MERGE |
| 29309f41 | e2e-journeys 5cef8114 | the relay's journey tests (after the cut) | - |

Gates and the journeys' verdict: STATUS's 02:38 line. The one open gate question is the PC's long-task
check, below.

## The next wave starts from

**The owner's to decide (asked through the relay's morning report):**
1. **Finding 30, part (a), the grid inference**: branch `coach-g30a` 6be66621 (= `coach-g30fx` + (a); gated
   alone: test:rust 1,330, highbpm 4, dsp 1, detect:check 0 / 0 / 0), the corrected notes on `coach-g30doc`
   bd440532 (`plans/coach/progress/g30.md`), worktree `~/yames-coach-g30s`; the original leg's branch is
   `coach-g30` 3da74a7a (`~/yames-coach-g30`). Reads: `/tmp/coach-orch/s15/g30-review4.md`, `-review5.md`,
   `-review6.md` ("(a): NOT READY: held by the owner; nothing else stands, the code and docs are true by
   hand"). **Its trade**: a pattern played only (or nearly only) off the beat over a coarser click no longer
   locks its grid, also when played on time ("1 e _ a | _ e _ a | _ e _ a"); an upbeat-only player over a
   quarter click then gets no note score, no summary and nothing saved (today about half, saved). **Its
   residue**: late with an on-time note among the first few notes, or every 4th or 5th, still locks 6; a lock
   once made is never dropped. **The relay's evidence** (`/home/dgx-delgado/scratch/yames-e2e/reports-g30/`):
   with (a) + (b), eight runs: no sextuplet or 16ths lock, "Tracking triplets" twice (divisor 3, both at
   machine load 31 and 57); without (a) the false lock shows as sextuplets AND as "Tracking 16ths" (under
   load 56 to 60 on 710f94d3; again at load 46 on c5a021fc): it goes with machine load in every run seen. If
   the owner says yes: merge `coach-g30a` (the fixtures' merge is already in), `gates-in.sh rustall`, the RTX
   `--rust` gate, the detection baselines again (they did not move on (a) alone or on (a) + (b):
   `/tmp/coach-orch/s15/g30s-parity.md`), and TEST-TOMORROW's "Changed on purpose" heading gains the
   off-beat item with its revert line.
2. **The relay's findings 31** (off-beat-only playing over a coarser click cannot be told from one note a
   beat played late) **and 32** (a lock is never dropped): the next wave's first detection items; nothing of
   them is built.
3. **The advice set's round 4: FAILED its pre-written bar** on two fresh sets and stays dark: `coach-adv19`
   6a9f8a79 (+ fixtures and `plans/coach/progress/adv20.md`, head d9988958), worktree `~/yames-coach-adv19`.
   Cells en-19 4B, en-19 8B, en-20 4B, en-20 8B; adv19 / base (5cdfc246): (a) bar 0: **1** 0 0 0 / 1 0 0 0
   ("my fingers keep killing the next string over in g chord" got the bare card "How to make chord changes
   smaller" under Standard on both trees) · (c) bar at most 1: 0 0 1 1 / 0 1 2 2 · (n) bar one in three:
   17/57 17/57 **24/55** 15/55 / 18/57 18/57 25/55 16/55 · (d) bar 30: 35 36 32 32 both · (v) bar under 20%:
   5.6 7.9 8.8 8.6 % both. en-19 / en-20 are development sets now. The fourteen languages' share is off the
   list (the owner, 23:35).

**Defects and readings found tonight, not built:**
- **The PC's long task during a playing Take** (`tests/layout/smooth.spec.ts:74`, scenes `session-playing`
  and `session-playing-tab`, a task of 86 to 105 ms; never on the DGX). Runs tonight: this build's code 3
  failures in 7; d9fd03bc (bac25048's app code, the same test file) 2 in 7; alternately 1 of 4 against 1 of 4;
  delivery 7's code with the OLD test file 0 of 3 (there the `:405` timeout restarted the browser first).
  Scripts: `/tmp/coach-orch/s15/rtx-smooth-ab2.sh <shaA> <shaB> <pairs> <tag>`, `ab-summary.sh <tag> <pairs>`.
  smooth405's left belongs here too: under that spec's `--use-angle=swiftshader` arguments every test after
  a Play pays about 33 s on the PC (also likely `runway.spec`, `stage.spec`); changing the arguments on
  Windows wants an A/B (`plans/coach/progress/smooth405.md`, "What is left").
- 36: the tool note's and the end card's two measures read as one ("Beats covered 96%" beside "100%
  accuracy"; "Really locked in" beside "Locked to the click 33%"; "Notes on a beat 20%" over "Locked in — 91%
  accuracy"). With (b) in, this is the remaining visible difference between note and end.
- 37: "centered timing" on the end card while the log has the notes 55 to 76 ms late: verify first (it may
  be the harness's latency against the app's compensation).
- 38's rest: the tool coach's cards take their height from the stage; f38 only made the stage's scrollbar
  visible. Room of their own for the cards is a design decision. f38's left: Drill and Jam are not in
  `stage-cards.spec.ts`; a focus ring's edge is cut at the coach's edge; two scrollers at 620 x 780.
- 39: r24's bracket is a thin, quiet line, easy to miss without the words beside it; the label word
  "measured"; an unfinished last bar marked "too few notes" also holds the "room to spare" line back.
- 33, 34, 35 (session 14's list in TEST-TOMORROW's second section); the ask-off journey's two checklist-only
  items (Ask's foot shows "Off"; typed "slower" offers "Tempo 120 → 115 BPM": correct the checklist).
- r25: the journeys never saw the line (every run reached a clean tempo); the Progress footnote's typed
  "eight" (wrong on 16-bar pass marks; Ask's cards carry the same 8); an Exercise Progress cannot find still
  reads "needs 8".
- cpuchk: the gate is frontend-only (a reload queued in the one IPC hop before the check can let one check
  run on a fallen-back model); reports, summaries, tip rephrasing and the helper still run on a CPU fallback
  (`modelDevice` can gate them: the owner's call). **The proof on the PC is owed** (the Vulkan build with the
  layers at 0 reads "cpu"): the job line is at the end of `plans/coach/progress/cpuchk.md`.
- The Ask helper (all LOW): the downloader's curl runs without `--fail` and is not stopped when the app
  quits; curl's raw reason on a failed download; no line says why the helper has no Download button while
  a stock download runs; a reverted switch leaves a downloaded helper's 1.8 GB until "Remove models";
  HANDOFF-S12 item 6's two (the stale router event after a webview reload, the warm-up held over 5 s). The
  helper loads ALONE, in place of Standard or Studio: while it is chosen there is no advice card.
- flaky: a real GPU run of the e2e probe needs a human with root once (`tests/e2e/README.md`, "The GPU leg",
  untried); `findings::tests::ten_thousand_onsets_in_under_five_milliseconds` (a 5 ms budget) can fail under
  heavy load.
- `plans/coach/LOCALES-UNREAD.md`: four keys translated without a read-back, for one batch read later.
- Session 14's list (HANDOFF-S14.md, "For the owner's list / later legs") still stands.

## How this session worked (what held)

- While another session owned the main checkout: legs on their own branches, the merges first on an
  integration branch in its own worktree, gated there, then repeated on `coach` and shown equal with
  `git diff`. `/tmp/coach-orch/s15/gates-in.sh <checkout> <tag> node|rust|rustall|llmcheck|layout [specs]`
  runs the gates on any checkout (`gates.sh` is tied to the main one). Rules for a leg:
  `/tmp/coach-orch/s15/rules.md` (copy it into `plans/tasks/coach/` if `/tmp` is cleared: it is not in the repo).
- Every read found something again: r25 took three, f38 three, finding 30 six. A leg that reports "fix not
  re-read" gets a short fresh read before it merges.
- A change that must be revertable alone is cut that way BEFORE its gates: the switch as the last commit
  (router), fixtures as their own commit (finding 30).
- A PC-only failure is compared on the PC against the right baseline (the same test file), alternating.

## Housekeeping owed

Scratch worktrees with a `node_modules` link (unlink it, then `git worktree remove <path>`):
`~/yames-coach-int` (c5a021fc), `~/yames-coach-int30` (cd1764a6), `~/yames-coach-f38` (merged: `done-leg.sh
f38`), `/tmp/coach-e2fh/base`, `/tmp/coach-e2fi/base`, `~/yames-coach-adv20base` (two fixture files
uncommitted: copies of the committed ones on `coach-adv19`). `~/yames-coach-base` is detached at b3d0dd06
(the scratch tree for "did this fail before"). Stay: `~/yames-coach-g30`, `~/yames-coach-g30s`,
`~/yames-coach-adv19` (unmerged work); session 13's scratch worktrees until a human says. Branches are never
deleted.

## Refused

Nothing. No call was refused in this session; no sudo, ssh, push or upload was attempted.
