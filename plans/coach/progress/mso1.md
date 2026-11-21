# mso1: a milestone is said once, ever

Branch `coach-mso1` (from `coach`). Logs `/tmp/coach-mso1/`, jobs `coach-mso1-*`.
Source: OWNER-UPDATES 2026-11-21 ~10:40 (relay): "A milestone repeating across launches: that's a
bug. Store each announced milestone so it is said once, ever." It overrules c4a1b / c4b3b L1's "a
card was shown stays in memory only" for milestones alone (the weekly look-back and the plateau
question keep the memory-only rule).

## What was built

- **`coach.milestones`** (settings store, `src/coach/store.ts`): a map, milestone id → when its card
  was put on screen (ms). Reader `readSaidMilestones`; writer `saveMilestoneSaid(id, now)`; query
  `milestoneSaid`; bound `saidMilestonesForDisk`. Key state `coachKeyStates().milestones`. No Rust
  side (no Rust code reads the coach's keys). Parity manifest regenerated (`UPDATE_PARITY_MANIFEST=1`).
- **The id** (`milestoneSaidId`, `milestones.ts`): the kind plus what it is about, the existing
  offer key: `stepDone:<path>/<step>`, `levelDone:<path>/<level>`, `pathDone:<path>`,
  `benchmark:<path>/<exercise>/<day>`; and `firstPassed` alone (there is one first pass, whatever
  the Exercise). "Step 3 finished" and "Step 4 finished" are two.
- **The filter** (`companionFor`, `companion.ts`): the newest milestone of the last Session is
  offered only when `coach.milestones` is read and its id is not in it. An older milestone of the
  same Session does not step up in its place (unchanged from c4b3: "the others are not queued").
  `keep`: the milestone card this run already shows stays on screen after it is recorded (else the
  write would take it away under the player's eyes).
- **The record** (`CompanionCard.tsx`): an effect after the milestone's card rendered, under the same
  condition as its branch (`card.kind === "milestone"`, the computed milestone's key equals the
  granted card's, not hidden). Nowhere else writes.
- No new string.

## The store reviewer's questions, answered (with the test that shows each)

1. **Recorded only when the card was really put on screen?** Yes: the effect in `CompanionCard`
   runs after the card's render; computed-but-not-shown writes nothing. Tests: `CompanionCard.test`
   "computed during a Session (blocked) is not recorded", "a milestone hidden within seven days
   leaves the slot to the look-back, and is not recorded as said" (milestone computed, budget gave
   the slot elsewhere: `saves` empty), "recorded once when its card is on screen…".
2. **Anything written before the store was read?** No: `saveMilestoneSaid` returns `"notRead"`
   before the load (nothing in memory, nothing written), and `companionFor` offers no milestone
   until `coachKeyStates().milestones === "read"`. The load itself writes nothing. Tests:
   `store.test` "nothing is written before the store was read, and the load writes nothing";
   `milestones.test` "nothing is offered while the store has not loaded…"; `CompanionCard.test`
   "nothing is announced or written while the store has not loaded".
3. **Stored value unreadable?** Nothing announced, nothing overwritten. A failed read or a value
   that is not a map makes the key `"unreadable"`: no milestone offered, `saveMilestoneSaid` →
   `"notRead"`. An entry inside the map this build cannot read is held as said (fails closed) and
   kept on disk as it was. A value that turned unreadable on disk after the load (hand edit) is not
   overwritten (the writer re-reads the key just before saving). Tests: `store.test` "an unreadable
   value … is not overwritten…", "a value that turned unreadable on disk since the load…",
   "reads a map of id → time…", "keeps … an entry this build cannot read"; `CompanionCard.test`
   "an unreadable list announces nothing and overwrites nothing"; `milestones.test` (42 on disk).
4. **Two windows or a fast double render?** A double render / StrictMode's double effect / a second
   mount: the id is in memory at the first call, the second returns `"unchanged"` (store.test
   "records once…"; CompanionCard.test re-render). Two windows: only `main` mounts `CompanionCard`
   (the `floating` window has no Progress), so two announcements in one run cannot happen. Two
   instances of the app at once (not expected; would also double every other card): each may show
   the card once, and neither loses the other's entry, because the writer re-reads the key and adds
   to what is there (store.test "keeps what another instance wrote since the load…").
5. **Bounded?** Yes (`saidMilestonesForDisk`): a `benchmark:` id (it names its day, offered only
   within 7 days) is dropped at the next write once it is over 8 days old; the others are bounded by
   the curriculum (Steps, Levels, Paths, one first pass); past 500 entries the oldest timed ones go.
   An entry this build cannot read is never dropped. Test: store.test "is bounded…".
6. **A milestone said before this change (memory only)?** Said **once more** after the update if it
   is still on offer (its Take in the last Session, under seven days old), then never again: the
   list starts empty, nothing could tell which cards a memory-only build showed. Shown by
   CompanionCard.test "recorded once when its card is on screen … next launch does not say it
   again" (empty disk = the state right after the update).
7. **An older build reading the new key?** It never reads or writes `coach.milestones`: the store
   is a JSON map and the older build loads its own keys by name, so the extra key is ignored and
   kept (`tauri-plugin-store` writes back the whole map it holds). After a downgrade a milestone may
   repeat as before (memory only); after the upgrade again the list is still there. Test: store.test
   "an older build never reads or writes the key; … other keys load as before beside it" (this
   build's other keys and their presses do not touch it).

Also asked by the brief:
- **A Take later marked not fair** does not un-say (the list never loses an entry for it) nor
  re-say: the same Step re-finished later has the same id; another Exercise becoming "first" is not
  said (`firstPassed` has one id). Test: milestones.test "a Take later marked not fair neither
  un-says nor re-says…".
- **`my-exercises`** still earns none (`milestonesNow` unchanged; existing tests).

## Gates (on 72c355b9, `coach` merged in)

- tsc: pass (job `coach-mso1-tsc-2`, `/home/dgx-delgado/scratch/jobq/1497-coach-mso1-tsc-2.log`).
- vitest, full: 52,099 passed, 10 skipped, 2 failed + 1 file not loaded
  (`/home/dgx-delgado/scratch/jobq/1498-coach-mso1-test.log`): `TabStage.render.test.tsx` (the
  known symlink one); `ToolCoach.test.tsx` "hides the note when the next run starts" and "after
  Listen goes off…": not this leg's (ToolCoach is untouched), and both pass alone, 26/26, on this
  branch (`1548-coach-mso1-toolcoach-mine.log`) and on `coach` untouched
  (`1547-coach-mso1-toolcoach-coach.log`): a failure under the full run's load only.
- vitest, the leg's files (store, milestones, CompanionCard, cardBudget, parity surface): 381 pass
  after the one expectation fixed (`1491-coach-mso1-vt.log` is the run before that fix).
- build: pass (`1499-coach-mso1-build.log`).
- layout `companion short-window`: 108 passed (`1500-coach-mso1-layout.log`). The Progress scenes
  that show milestones are in `companion.spec.ts` (first Exercise passed in two themes, a Level
  finished, the phone's milestone card); none reloads the page, so none needed a change.

## Open points

- The weekly look-back's "+20 BPM" lines (`companion.weekly.milestone`, inside the look-back card)
  are not milestone cards and are not stored: they repeat with the look-back, which keeps its own
  memory-only rule (a week's card returns on each launch until hidden). If the owner's "said once"
  covers them too, that is a separate decision.
- A milestone shown before this update (memory only) is said once more after it, then never.
