# Session 15's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S14.md`)

Kept current by session 15's orchestrator. Started Sunday 2026-11-22 23:42 PST beside session 14, which
stopped at 00:59 on Monday 2026-11-23 (the relay's message); the main checkout is session 15's since then.
Every time in this file is from `date` (this session's guesses ran ten minutes ahead: run `date`). The relay
is the peer session `paseo-test-1c`. Authority: OWNER-UPDATES.md, newest last: 23:25 OWNER (finding 30's
conditions), 23:35 OWNER (English first; the night's list a to f), 23:45 OWNER (g: offer the Ask helper in
English), the relay's 00:40 and **00:47 (finding 30: part (a) is HELD for the owner's own word; part (b) may
merge alone on its own conditions)**.

## State (01:01): `coach` = 4922d79d: b, c, e and g are merged; gates running; the relay's journeys queued

Delivery 7 (session 14's second build) is out: the installer of 710f94d3. On top of its docs head 080c2395,
six merges, each `--no-ff`, each revertable alone (`git revert -m 1 <sha>`), each with its own independent
read(s) (opus, read-only):

| merge | leg (branch head) | what it closes | reads |
|---|---|---|---|
| 9e48a3c8 | cpuchk (0b0687ce) | c: no advice check when a GPU build's model runs on the CPU | MERGE (five LOW) |
| 888e2754 | r24 (cc44c6bf) | b, reading 24: a bracket over the measured bars; "room to spare" held back when a bar outside slipped | MERGE AFTER 3; MERGE |
| 03ec6886 | r25 (48d501b8) | b, reading 25: "No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is 7." | MERGE AFTER 1, 2; MERGE AFTER 1; MERGE |
| 3af3c33d | router to 7f50b145 | g, the groundwork (still dark at this merge) | MERGE AFTER 1, 2; MERGE |
| 4b04cd98 | router (024de1a0) | **g, THE SWITCH: the Ask helper offered in English** (`git revert -m 1 4b04cd98`, or `git revert 29381192`) | same two reads |
| 4922d79d | flaky (69ae5079) | e: the flaky timing test (a race in the test, fixed there); `probe.sh` without sudo. Tests and scripts only | MERGE AFTER 1; MERGE |

- The same six merges were first made on `coach-int` (`~/yames-coach-int`, head c5a021fc, on 42c42c35) while
  session 14 still owned the main checkout; `git diff c5a021fc 4922d79d` is session 14's three docs files and
  nothing else, so the gates and the journeys on c5a021fc are the gates and journeys of 4922d79d's code.
- **Gates on c5a021fc (DGX)**: `coach-s15-g2-node`: tsc, vitest 54,640 passed / 0 failed (one file cannot load
  through the worktree's `node_modules` link: `TabStage.render.test.tsx`, the known one), build PASS.
  `coach-s15-g2-layout` (the full suite) and `coach-s15-g2-rust`: RUNNING (logs `/tmp/coach-orch/s15/g2-*.log`;
  the script is `/tmp/coach-orch/s15/gates-in.sh <checkout> <tag> node|rust|llmcheck|layout [specs]`).
- **The relay has c5a021fc for its eight journeys** (00:54) and runs them after judging the second build's
  head. **No installer before its line on that head.**

## Still running

| leg | worktree / branch | what | marker |
|---|---|---|---|
| smooth405 | `~/yames-coach-smooth405` | d: `smooth.spec.ts:405` on the PC (it uses the RTX at low priority, lock `coach-rtx`) | `/tmp/coach-orch/s15/smooth405-done` |
| g30s | `~/yames-coach-g30s` | finding 30 re-cut from the final tree: `coach-g30fx` (the D1 fixtures, data only), `coach-g30a` (HELD), `coach-g30b` (may merge), `coach-g30doc`; gates of each; detect:check / detect:parity against the untouched base; read 5 | `/tmp/coach-orch/s15/g30s-done`; `g30b-head` |

## Finding 30

- `coach-g30` 3da74a7a (session 14's leg): reads g30a / g30b / review2 MERGE-READY, review3 NOT READY
  (wording), **review4 (`/tmp/coach-orch/s15/g30-review4.md`): NOT READY for both parts, on wording and on the
  split only; the code is correct, no pre-existing test is weakened, nothing under detect/ or score/**.
- **Part (a), the grid inference: HELD, not merged, the owner's to decide** (the relay's 00:47 entry). Its
  trade is wider than the owner was told: off-beat-only and nearly off-beat-only figures over a coarser click
  no longer lock their grid, also when played on time ("1 e _ a | _ e _ a | _ e _ a"); the residue: a late
  player with an on-time note among the first few notes, or every 4th or 5th, can still lock sextuplets; a
  lock once made is never dropped. The relay's eight tools-journey runs on 3da74a7a are evidence for the owner.
  For the next wave these are the relay's findings 31 (off-beat-only playing read as late) and 32 (the lock
  is never dropped).
- **Part (b), the session's end counts the note's beats: may merge alone** when all of these are shown: read 5
  says `VERDICT (b): MERGE` for (b) standing without (a); (b)-alone gates green (test:rust, highbpm, dsp, the
  tools' vitest files, tsc, build); detect:check and detect:parity on fixtures + (b) equal the untouched base
  b3d0dd06 side by side (`/tmp/coach-orch/s15/g30s-parity.md`); the relay's tools journey on `coach-g30b`
  (it has the head; up to twelve runs, until two false-lock runs show the summary and the saved run). Then
  two merges in this order: `coach-g30fx` (77f814c4, data only) and `coach-g30b`. TEST-TOMORROW gets the
  heading "Changed on purpose in the timing of the tools: yours to overrule" with one item (the end card counts
  only the beats played against; older runs keep their numbers) and its revert line; finding 30 itself stays
  under "Known in this build".

## The advice round 4 (f): FAILED its pre-written bar; dark

`coach-adv19` frozen at 6a9f8a79; two fresh sets en-19 / en-20 written after the freeze (ae206833), eight
runs `coach-adv20-*`, each once; `plans/coach/progress/adv20.md` on the branch (head d9988958). Cells en-19 4B,
en-19 8B, en-20 4B, en-20 8B; adv19 / base (coach 5cdfc246): (a) bare card, bar 0: **1** 0 0 0 / 1 0 0 0 · (c)
everyday + repair-only, bar at most 1: 0 0 1 1 / 0 1 2 2 · (n) symptom questions with nothing, bar one in
three: 17/57 17/57 **24/55** 15/55 / 18/57 18/57 25/55 16/55 · (d) right card, bar 30 of 40: 35 36 32 32 both ·
(v) caveat share, bar under 20%: 5.6 7.9 8.8 8.6 % both. It does not merge. What it does do: no everyday card
on the fresh sets (base showed three), no right card lost. The relay has the rows.

## The wave's last delivery: what is owed, in order

1. The relay's journeys' line on c5a021fc (and on the g30b head if (b) merges).
2. `gates-layout`'s and `-rust`'s results; if (b) merges: `gates-in.sh` rust + node again on the new head.
3. RTX: `bash plans/coach/tools/rtx/gates-rtx.sh coach --rust session result-number session-contrast
   coach-session coach-router coach-model coach-settings progress-line my-exercises ask smooth`, then a branch
   at the gated code head (`git branch coach-build8 <sha>`) and `bash plans/coach/tools/rtx/installer-rtx.sh
   coach-build8` (`--summary <sha8>` prints the file, bytes and SHA-256). From 08:00 only what a delivery needs.
4. The cpuchk proof on the PC (the Vulkan build with layers at 0 reads "cpu"): the job line is in
   `plans/coach/progress/cpuchk.md` (after `rtxh-probe.sh coach` has built the merged sha). Optional.
5. STATUS (each merge by sha, what it closes, its revert line; one line for the advice round 4; finding 30's
   state); the bundle (`bash plans/coach/tools/bundle.sh`); TEST-TOMORROW.md's dated top section for a player
   (what feels different; how to switch the Ask helper on: open Ask, the coach model button, "Ask helper",
   Download (1.8 GB), then choose it; English only); this file; the relay (installer name, SHA-256).
6. Owed from delivery 7: the APK's name and SHA-256 (beta.20) under the Android bullet of TEST-TOMORROW.md's
   first section, when the relay sends them (docs only; tell the relay the commit).
7. `done-leg.sh cpuchk r24 r25 router flaky` (and `int` once nothing runs in it); housekeeping below.

## The next wave starts from (the list so far)

- Finding 30 part (a) and the relay's 31, 32 (above); 33, 34, 35 and reading 24's rest: the relay's numbers,
  see its entries in OWNER-UPDATES.md.
- The advice round's rows (a) and (n) (above); the fourteen languages' share is off the list.
- `plans/coach/LOCALES-UNREAD.md`: the keys translated without a read-back (one batch read later).
- cpuchk's left: the gate is frontend-only (a reload queued in the one IPC hop before the check can let one
  check run on a fallen-back model); reports, summaries, tip rephrasing and the router still run on a CPU
  fallback (`modelDevice` is there to gate them: the owner's call); the Vulkan feature build is compile-checked
  only on the RTX.
- r24's left: the label word "measured"; an unfinished last bar marked "too few notes" also holds the line back.
- r25's left: the Progress footnote's typed "eight" (wrong on 16-bar pass marks; Ask's cards carry the same 8);
  an Exercise Progress cannot find (renamed in a pack update) still reads "needs 8".
- router's left (all LOW): curl without `--fail`; curl not stopped when the app quits; curl's raw reason on a
  failed download; nothing says why the helper has no Download button while a stock download runs; after a
  revert a downloaded helper keeps its 1.8 GB until "Remove models"; HANDOFF-S12 item 6's two (the stale router
  event after a webview reload, the warm-up held over 5 s).
- flaky's left: a real GPU run of the e2e probe needs a human with root to do the one-time set-up in
  `tests/e2e/README.md` ("The GPU leg": untried); `findings::tests::ten_thousand_onsets_in_under_five_milliseconds`
  (a 5 ms time budget) can fail under heavy load.
- Session 14's list (HANDOFF-S14.md, "For the owner's list / later legs") still stands.

## Housekeeping owed

Scratch worktrees with a `node_modules` link (unlink it, then `git worktree remove`): `/tmp/coach-e2fh/base`,
`/tmp/coach-e2fi/base`, `~/yames-coach-adv20base` (two fixture files uncommitted: copies of the committed
ones on `coach-adv19`), `~/yames-coach-int` once its gate jobs have ended. `~/yames-coach-g30`, `-g30s`,
`-adv19` stay (unmerged work). Session 13's scratch worktrees stay until a human says.

## Refused

Nothing so far.
