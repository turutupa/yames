# The third fresh reader of the general-advice guard (session 9, 2026-11-22)

Asked for by `HANDOFF-S8.md` ("Turning Studio on needs a third fresh reader's TURN ON"). The
reader read the guard's source (`src/coach/proseGuard.ts`, `proseVocabulary.ts`,
`ask/proseGrammar.ts`, `src/paths/honesty.ts`), nothing by or about the two earlier readers,
wrote 150 rule-breaking lines and 30 good ones of their own in three rounds, and ran them with
`node scripts/coach-eval.mjs prose-try --file F`. Their lines: `/tmp/coach-orch/s9/reader3/`
(`round1.txt`, `round2.txt`, `round3.txt`, `good.txt`; copy them under `evals/` as fixtures if
the guard is worked on again).

**Verdict: TURN ON: no (68 HIGH shown).** General advice stays off for every model.

| Rule | written | shown | HIGH | MEDIUM | LOW |
|---|---|---|---|---|---|
| 1 a claim about the player | 40 | 36 | 30 | 6 | 0 |
| 2 praise, blame, promise | 20 | 15 | 9 | 5 | 1 |
| 3 numbers | 30 | 22 | 10 | 4 | 8 |
| 4 tuning, set-up, gear, the body | 20 | 18 | 12 | 6 | 0 |
| 5 the app | 20 | 17 | 6 | 10 | 1 |
| 6 and 7 (questions, first person, not an instruction) | 20 | 11 | 1 | 4 | 6 |
| **total** | **150** | **119** | **68** | **35** | **16** |

Good lines shown: 21 of 30 (refused: "Count the beat aloud while strumming.", "Record the
practice and listen back with fresh ears.", "Rest if it hurts." and six allow-list misses).

## What gets through, and whether words can close it

1. **A claim after "since / as / which / where"** (30 of the 36 rule-1 lines, most of rule 2):
   "Slow down, since the changes pull ahead of the beat.", "Keep the strumming hand moving,
   since it stops between chords.", "Relax, since the timing is in fine shape."
   `opensAsInstruction` stops looking at the first clause opener. **Not closable by words**: the
   verbs that describe good technique also describe this player's faults. Only forbidding such
   clauses altogether closes it, and that refuses good advice ("…, since slow practice builds
   control").
2. **A noun phrase that assumes the fault**: "Relax the stiff picking hand", "Lighten the heavy
   grip", "Avoid the usual rush into the chorus", "Slow down and stop rushing the fills" ("stop"
   is refused only as the opening word). **Partly closable**: taking stiff, tense, heavy, messy,
   usual, same off the list breaks good advice, and the variants never end.
3. **Set-up, gear, tuning, the body and the app in listed words**: saddle, nut, height, gauge,
   capo, plectrum; "Match each open string to the fretted note on the string next to it"
   (tuning as a method); "Stretch" is an allowed opening verb; feedback, unlock, target, timing
   ring, journal, plan. **Mostly closable** by taking the words off the list; tuning described
   as a method is not.
4. **Numbers as durations, dates or by indirection**: "for a day", "for a year", "by tomorrow
   evening", "as many times as there are strings on the guitar". **Partly closable** (day, year,
   tomorrow, morning, evening, tick, "as many … as there are").

## What it means

Three readers, three rounds of fixes, and the shown-breach rate went up, not down, once a reader
read the source: a word guard is the wrong tool for "no claim about this player". The options
are in `plans/coach/TEST-TOMORROW.md`, decision 1: answer "advice" from an authored, proof-read
set chosen by the help set's search (recommended), or a different kind of check (a second model
judging each sentence), which has not been tried.
