# adv4: the advice lookup's recall, measured on an independent set

Branch `coach-adv4`, worktree `/home/dgx-delgado/yames-coach-adv4`, from `coach-adv2` at 7daed9bc.

## The test set (step 1)

`src/coach/ask/advice/fixtures/en-2.json`: written by a fresh helper that saw only the entries' ids
and answers (`/tmp/coach-adv4/answers.json`), never the asks or `fixtures/en.json`. 152 questions
(two per entry) and 40 near misses (34 reach the ranking; 6 are tuning or pain, stopped before it).
`fixtures/en.json` is now the tuning set; `en-2.json` is the number that counts. The ask writers of
step 2 never saw either fixtures file.

## The table

"tune" = `fixtures/en.json` (76 questions, 37 near misses reaching the ranking); "test" = `en-2.json`
(152, 34). first / wrong entry shown / near misses through.

| step | ranking, floor | tune | test |
|---|---|---|---|
| 0 baseline (adv2's lookup and floor 5.6/0 or 4.5/0.345) | pooled, asks ×1 | 43 / 8 / 0 | 98 / 21 / **7** |
| 0 refit, zero through on both sets | pooled ×1, 9.12/0 or 6.05/0.300 | 25 / 3 / 0 | 67 / 1 / 0 |
| 0 no floor at all | pooled ×1 | 52 first | 110 first |

The baseline's floor lets 7 of en-2's near misses through ("turn the metronome click off" →
metronome.why, "am i improving at my chord changes" → chords.changes, "what was my timing score on
the metronome", "start today's session", "record me playing this", a tuning question the tuning guard
does not catch, a neck-relief repair question): the tuning set's floor was too low for unseen near misses.
