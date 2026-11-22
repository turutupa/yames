# c5a1bc: the re-read's fixes for c5a1bb ("Make this my finisher")

Work list: `/tmp/coach-orch/c5a1bb-review.md` (MERGE AFTER FIXES), with the orchestrator's decision per finding.

| Finding | What it became | Test |
|---|---|---|
| H1 "choose 20 minutes to play it" unchecked | `planner.ts` `finisherPlaceOf(plan, atTwenty)`: `slot` (the plan ends with the band), `minutes` (under twenty AND the plan at twenty has the slot), `noSlot` (neither; an empty plan too). Pure: the plan at twenty is the caller's. Callers: `withFinisher` (the planner's `finisherLeftOut`, which is Today's footnote: `atTwenty` = `planSession({ ...input, minutes: 20, finisher: null })`) and `make_finisher`'s `slotToday` (proposal and receipt: `atTwenty` = `host.previewPlan({ minutes: 20 })`). A host that cannot draw the plan never says "choose 20" (under twenty it says the no-place lines, true for any plan under twenty) | `planner.finisher.test.ts` "under twenty: the plan at twenty decides": the review's scene first (one exercise added, fifteen), the review-last returning player, the honest case; `finisher.test.ts` the same three through the real planner, and Today's `finisherLeftOut` agreeing in each; layout `today-finisher-short` (now a first Session, whose twenty has the band) and the new `today-finisher-short-noslot` (returning at fifteen: no "20" in the note) |
| L-b empty plan answered "slot" | `finisherPlaceOf` answers `noSlot` for an empty plan; the tool's proposal and receipt use the no-place lines. The planner still returns an empty plan unchanged (Today shows nothing for it) | `finisher.test.ts` "an empty plan" (15 and 20) |
| L-a `withFinisher` kept `skipped` | when the replaced band block carried a `pathId` that no other step has, `skipped` is recomputed (`skippedOf` on the gradable Paths, as `withChosen` does). Five lines | `planner.finisher.test.ts` "a Path whose only block was the band's finisher" (four Paths, ALT in each position; asserts at least one order makes it the only block) |
| L-c unsaved refusal on Jam only | not built (accepted): a press from another screen stores the saved jam, and the receipt names it | - |

No sentence changed: the existing no-place lines (`coachTools.receipt.makeFinisherNoSlot`, `propose.makeFinisherNoSlot(Replaces)`,
`session.today.finisherNoSlot`) are true in the new states (under twenty no plan ends with the band; an empty plan
does not either). So no translation.

`finisherPress.ts` and `TodayView.tsx`: no hunk. The Jam row's lines come from the tool's proposal and receipt; Today's
footnote reads `plan.finisherLeftOut.why`, which the planner now decides with `finisherPlaceOf`.

## Gates (DGX queue)

- tsc `coach-c5a1bc-tsc`: pass.
- Named vitest `coach-c5a1bc-vnamed` (planner.finisher, tools/finisher, JamFinisher): 65 passed.
- Planner and neighbours `coach-c5a1bc-vplan` (planner, planner.chosen, plannerQuotes, finisherToday, swap, shots): 256 passed.
- Layout `coach-c5a1bc-layout` (jam-finisher, today-line, `--lock coach-layout`): 30 passed, including the new
  "Today at fifteen minutes, twenty without the band's slot, promises nothing" (en, de).

## Open

- L3: Ask's Undo stays offered after a later press; pressing it writes nothing and says truthfully "Today's finisher
  has changed since, so it was left as it is." Harmless but a dead control (needs a liveness read in `run.ts`'s
  generic Undo path, shared by every tool).
- L4: after 10 s nothing clears today's finisher. Not harmful (another jam, under twenty, or the day lapses); the
  block is ungraded and passes nothing. What the player cannot do is get back the planner's own band finisher.
  Worth an Ideas card, not a fix here.
- L-c (known limit, accepted): the unsaved-jam refusal applies on the Jam screen only. A proposal minted on Jam while
  clean, then the jam edited, then Today, then the press; or "make slow blues my finisher" typed on Today while Jam's
  working copy has unsaved edits: both store the saved version, and the receipt names it.
- Design note from the review (unchanged): `withChosen` drops the band first, so any exercise added to today removes
  the finisher; Today says so truthfully.
