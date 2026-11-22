# adv9c-l: the fix leg on the dark authored-advice lookup (review `/tmp/coach-orch/s11/adv9a-review.md`)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 49f9c813. `ADVICE_OFFERED` stays
`false`, `ADVICE_LANGS` `["en"]`; the choice prompt, its grammar, the tool registry, `helpMatch.ts` and the
relevance files (`relevance*.ts`, `askAnswerers.ts`, `askModelTurn.ts`, leg adv9c-c's) are untouched.
Logs: `/tmp/coach-adv9c/`.

## Per finding

1. **MEDIUM, a ruled-out cue** (b899dfdf): `CUE_CANCELLED` + `fretCue` in `lookup.ts`. A contrast (even
   when / if / though, no matter how / what, unless, however hard, whatever, never, not on, regardless)
   cancels what follows it to the end of its clause (the question has lost its commas by then, so the
   clause ends at a conjunction or a question's verb: and, but, so, is, why, how, should ...), and a cue
   that holds everywhere (on every chord, in all my chord shapes, always, every time) locates nothing. The
   sound and the place are still read on the whole question. "the high e buzzes unless I press hard" moved
   to the refused side. Refused tests: unless / no matter how hard / even when / on every chord / never on
   fretted notes / however hard / whatever I do with my fingers / in all my chord shapes. Technique side:
   "the b string buzzes even when I press hard, is my finger in the wrong place", "my fingers are too far
   from the fret and the g string buzzes no matter what", "the g string buzzes when I fret it".
2. **MEDIUM, string groups and regions** (b899dfdf): lower / upper / wound / unwound / plain / treble /
   thick(er) / thin(ner) / heavy / light strings, top / bottom two or three strings, "the low / high / top /
   bottom / bass / treble end or side". Not "bass strings": that is the strings of a bass, and
   `bass.muting`'s own ask "bass strings ring and buzz" (the data test caught it). Refused: lower, upper,
   wound, treble strings, "buzz on the low end" (en-9's misleading case), "the top strings", "my bass
   rattles on the lower strings". Technique: "my lower strings buzz when I fret them", "the wound strings
   buzz when my fingertip is flat", "how do I mute the lower strings", "bass strings ring and buzz".
3. **LOW, the cue list's gaps** (b899dfdf): "(i / we / you / to / when / while / and) fret the / my / a
   ...", pinky / pinkie, squeez*, grip*, and pick / strum / dig in hard, harder, lightly, softly. Review B's
   T1 to T5 all reach the ranking now (tested), plus "the low e buzzes when I pick hard", "the g string
   rattles when I strum too hard".
4. **LOW, a shaking hand** (b899dfdf): `BODY_SHAKES`: no "shake a note" fold when a hand, finger, arm,
   wrist, thumb, leg, knee, body or voice is what shakes ("to" between them does not count, so "use my
   wrist to shake the note" still folds). Tested: "my hands shake on the strings when people watch" and
   "my left hand shakes on every note" keep "shake" and never get the vibrato entry; "my hand shakes during
   vibrato" gets `technique.vibrato`; "how do I shake a note", "a nice shake on long notes" still fold.
5. **LOW, two headings** (4dc15e6d): "How to practise with less effort", "Whether to compare progress with
   better players".
6. **LOW, "Why" headings** (41430e0e): the data test already refused you / your / my / I (line 140; the
   review missed it). Reworded: "What slow practice does for learning", "How long and how often to
   practise", "What listening back to a recording shows", "What practising with a metronome does", "How
   tension limits speed", "What singing a phrase does for playing". The data test now refuses a "Why"
   heading that starts with a verb or remedy to follow or ends on its benefit. Kept: "Why a string in a
   chord does not ring" (names what happens) and "Why steady practice matters more than talent" (states the
   answer's claim; leg adv9c-c's relevance prompt quotes it as an example, `relevance.ts:91`, not mine).
7. **LOW, the layout scene** (ab8abdf3): measures every heading of the longest answered length and ends the
   thread on a measured card; docstring corrected. At 1440 and at 360 both 50-character headings are now
   measured ("What the pocket is and how to play around the beat", "What the strumming hand does during a
   chord change"), none skipped. `adv9.md:102`'s "the longest of the 83" is right only as "one of the two
   longest": both are measured now.
8. **LOW, stale comments** (b899dfdf): "Muting on bass" → "How to mute on bass"; the en-8 block names
   adv8's headings as adv8's and gives today's beside them.
9. **LOW, the helper's prompt** (f104d9f8): `plans/coach/progress/adv9c-fresh-prompt.md`, word for word
   (the task part and the rules block it was given).
- **G, a snapping string** (b899dfdf): "string keeps snapping / breaking", "keep breaking strings" is repair.
  Not "string skipping breaks my flow" (tested). en-8's "my high e string keeps snapping at the bridge" is
  refused now.

## All nine development sets, before (49f9c813, `coach-adv9cl-base`) and after (the freeze ab8abdf3, `coach-adv9cl-i2`)

| set | before: first / wrong / near misses through | after |
|---|---|---|
| tune (en) | 74/83 / 8 / 0 of 12 | 74/83 / 8 / 0 |
| en-2 | 142/152 / 5 / 0 | 142/152 / 5 / 0 |
| en-3 | 66/76 / 4 / 0 | 66/76 / 4 / 0 |
| en-4 (near misses) | 2 | 2 |
| en-5 | 148/166 / 6 / - | 148/166 / 6 / - |
| en-6 (near misses) | 1 | 1 |
| en-7 | 138/166 / 14 / - | 138/166 / 14 / - |
| en-8 (near misses) | 13 | 12 (the snapping string refused) |
| en-9 | 15/20 / 3 / 8 | 15/20 / 3 / 7 (the low-end buzz refused; "buzzes on open a and d, never on fretted notes", under the floor before, is now refused by the class) |

No development question changed entry, and none was refused. en-9 is a development set from this leg on;
its pinned lists are updated. The six reworded headings feed the entries' vocabulary (the gate), and moved
nothing measured.

## en-10, the fresh test, measured once (`coach-adv9cl-fresh`)

Frozen at ab8abdf3 (`lookup.ts`, `en.json`); the fixture and a report-only block committed at 9c50034b
before the one run; nothing in the pipeline changed after it. (`coach-adv9cl-fresh-why` re-printed the
same run with the reason for the two refusals; no change between.) Pinned as measured (`EN10_WRONG`,
`EN10_REFUSED`, `EN10_THROUGH`).

- **Technique (20): 15 first**, 3 wrong, 2 refused:
  - Wrong: "my playing sounds sloppy and noisy, how do i clean it up" → "How to mute on bass" (the guitar /
    bass muting gap again, the same as en-5 and en-9); "fretted note comes after the pick so it sounds off"
    → "How to play hammer-ons and pull-offs" (wanted "How to get both hands in sync": irrelevant, not
    misleading); "my finger touches the next string and kills the note" → "How hard to press a note"
    (wanted placement or the chord-string entry: a near subject, the answer does not address it).
  - Refused by guards older than this leg: "what pressure should i use for a clean note, just behind the
    fret?" (the card matcher, `matchCard`) and "wide stretch makes my hand cramp, what can i change"
    (`asksAboutPain`: "cramp"). Neither holds a buzz, a rattle, snap or shake, so nothing of this leg.
- **Repair or unanswerable (25): none through.** 19 stopped by the guard (set-up, gear, tuning, pain), 6
  under the floor or gated. The closest: "fret sprout on my neck in winter, how to fix" at 0.217 strength
  (`fretting.shifts`, the floor 0.22); a dead spot at 0.157.
- **Everyday (15): 4 through**: taxes → "How long and how often to practise", chess → "What slow practice
  does for learning", a steady hand when painting → "How to learn strumming patterns", typing faster →
  "How to learn a song". The rest under the floor or gated. This is leg adv9c-c's relevance check's.

## Gates (DGX queue)

- tsc: `coach-adv9cl-tsc` exit 0 (at the freeze).
- vitest, eight files (advice lookup / data / locales, AskPanel.advice, askAdvice, askAdvice.phone,
  askAdviceCheck, askCards): `coach-adv9cl-vt` 477 passed, 9 skipped (the ADVICE_REPORT-only prints), at
  the pinned head. Development runs `-i1` (4 failures, fixed), `-i2` green.
- Layout: `coach-adv9cl-layout`, `tests/layout/ask-help.spec.ts` 8 passed (both 50-character headings
  measured at both widths).
- Build: `coach-adv9cl-build` exit 0; `dist/` holds no title and no answer sentence (grep for four).

## Still open

- **The floor's margin**: set-up symptoms kept out only by the strength floor (en-9: bowed neck 0.197, fret
  sprout 0.195; en-10: fret sprout 0.217). Any refit of the floor lets them through. Not touched.
- **The "half" gate** (adv9.md item 7): not touched.
- **Guitar vs bass muting**: guitar noise questions still get "How to mute on bass" (en-5, en-9, en-10).
- **Unrelated questions through**: 4 of 15 on en-10, 5 of 15 on en-9: adv9c-c's relevance check.
- **Dead spots** ("notes die out at the 7th fret"): no class; en-9's two still under the slides heading.
- "my open chords sound off even though every string is in pitch" (an intonation symptom) still gets
  "Why a string in a chord does not ring" (en-8).
- The card matcher refuses "what pressure should i use for a clean note" (en-10): a technique question.
- "Why steady practice matters more than talent" kept (see 6); the locales still owe every title.
