# c5a1bb: the review's fixes for c5a1b ("Make this my finisher")

Work list: `/tmp/coach-orch/c5a1b-review.md` (MERGE AFTER FIXES). Unchanged, as asked: the tool's name, its
argument, its `when(ctx)` screens, its line in the choice prompt.

| Finding | Fix | Test (fails without the fix) |
|---|---|---|
| H1 Jam row never goes away | `finisherPress.finisherRow`: the row is derived at every render from the record, the key for today (by the plan's clock) and the time: receipt with Undo for `UNDO_MS` (a press's only while the key still holds its jam; a refusal or an Undo's line for its time, `said` now has `until`), then the tag while the key holds this jam for today, else the button. `ToolCoach` drops the record when the band starts (the row is unmounted then, so its own effect never ran) | `containers/coach/JamFinisher.test.tsx`: press-play-stop gives the tag; changed from Ask, across midnight, undone from Ask give the button; the receipt's time up gives the tag; the rule table |
| M1 proposal promises "the last part" under 20 | `finisher.ts` `slotToday` read in `propose` too: `propose.makeFinisherShort(Replaces)` under 20 | `finisher.test.ts` "a plan too short ... in the proposal too" |
| M2 the jam replaced a due review / the edge block | `planner.ts` `withFinisher` after `withChosen`: the jam takes only the planner's own band block at the end (`finisherSlotOf`: the finisher over the band, or the plain band), same minutes; otherwise the plan is unchanged and `plan.finisherLeftOut = { jam, why: "minutes" or "noSlot" }`. `withChosen`'s reserve for the jam removed. Today: `today-finisher-left-out` footnote. Tool: `noSlot` proposal and receipt | `planner.finisher.test.ts`: due review last, edge block last, chosen exercises, after a break, "5 more minutes", the band's finisher; `finisher.test.ts` review-last plan |
| M3 unsaved edits stored the saved version | `CoachContext.jam.unsaved` (from `jamSession.dirty` through `useAskHost`); `make_finisher` refuses "Save your changes to this jam first." in `propose` (button and by name) and in `commit`. The Jam button's press answers with the sentence (its receipt row), as its other refusals do | `finisher.test.ts` "the jam on screen with edits not saved" |
| L1 draft said "open one on Jam" | `why.finisher.draft` "Save this jam first." | `finisher.test.ts` "a draft never saved" |
| L2 Date.now vs planClock | host `finisherToday` reads by `session().planClock`; the Jam row reads through the host | (covered by the row tests through the host) |
| L3 Ask's Undo offered after another press | not fixed: the press answers truthfully ("has changed since"); needs a liveness read in `run.ts`'s generic Undo path, shared by every tool | - |
| L4 no way to clear today's finisher after 10 s | not fixed: a new control is a design decision (Today row control or a `clear_finisher`); listed | - |
| L5 deleted jam: "instead of <deleted>" | the proposal names only a finisher whose jam is in the library. The plan's silent drop is left (the runner filters before the planner) | `finisher.test.ts` "today's finisher deleted from the library" |
| L6 two jams with one name loop on "Which one?" | not fixed: shared with `load_jam` (`resolve.ts`); listed | - |
| L7 "just now" on a permanent fault | `why.finisher.unreadable` and `.undo.unreadable` without "just now" | strings only |
| L8 Rust precheck owed | `npm run test:rust -- the_generated_choice_grammar_passes_the_precheck` | job `coach-c5a1bb-precheck` |

## Decision beyond the orchestrator's words

- M2 says "ONLY the block the planner itself would have made a finisher (finisherPick's Exercise over a band)". The
  planner's plain band block at the end of twenty minutes (four graded already, or after a break) is also replaced:
  it is the planner's own ungraded band block in the same slot, nothing graded is lost, and without it a player
  coming back from a break could never have a finisher. Said here and in the report.
- With exercises added to today, `withChosen` drops the band block first, so no finisher plays; Today says so
  (`noSlot`).
