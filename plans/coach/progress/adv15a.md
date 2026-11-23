# adv15a: the triage card under the check (session 13, 2026-11-22)

Worktree `~/yames-coach-adv15a`, branch `coach-adv15a`, from `coach` d95c98c0. Scripts and logs: `/tmp/coach-adv15a/`.
Brief: `plans/tasks/coach/NEXT-LEGS-s13.md`, section adv15a.

## What was built: candidate (ii), the triage entry's own check

- `src/coach/ask/advice/relevanceTriage.ts` (new): `RELEVANCE_TRIAGE_PREFIX`, a static prefix used only when the
  entry to check is the triage entry (`fretting.handsOrInstrument`). Yes: the player describes a fretted, plucked
  or open note or string that buzzes, rattles, sounds dead, thuds, chokes, dies too quickly or will not ring,
  whoever they blame. No: tuning and pitch, electronics and gear, strings (broken, old, new, which to buy, how to
  change), anything not about a guitar or bass, plain how-tos. Thirteen examples, every one word for word from
  en-2..en-10, none a near copy of an en-11..en-14 question (`relevanceTriage.test.ts`, the rule of
  `relevance.test.ts`).
- `relevance.ts`: `relevancePrefixFor(entry)` and `relevanceRequest` take the entry's id; the triage entry gets
  the new prefix, every other entry (and an entry without an id) `RELEVANCE_PREFIX`, byte-equal (sha256 pinned).
  Same grammar, mode, deadline, no catalogue version. `askModelTurn.ts` is untouched: both call sites already pass
  `found.entry`, which carries the id.
- The triage entry's heading and answer text do not change.
- `relevanceEval.ts` / `scripts/advice-relevance-eval.mjs`: `--variants [--triage-title T]` writes the candidates'
  request files (the baseline, a reworded heading, the fallback's triage checks); the cache rounds add the triage
  check after a choice turn and after the main check.

## Step 1: today's "nothing", broken down

Development sets en..en-14 under `"required"`. The bar's population: the labelled symptom or fault questions of
en-11..en-14 (en-11 setup + hardware, en-12 fault_tried + fault_plain, en-13 / en-14 symptom), less repair-only
and less tuning or electronics by word: **178**. Today's answers are adv14's (`/tmp/coach-adv14/dev-*`,
`en13-*`, `en14-*`): every one of this head's 1,046 main-prefix requests is identical to adv14's and answered
(`reuse.mjs`), so they were not re-run.

| | 4B | 8B |
|---|---|---|
| nothing, of 178 | 82 | 102 |
| of them: no entry at the lookup (a refusal or below the floor; lookup.ts, not this leg's) | 22 | 22 |
| a no to the triage heading | 49 | 70 |
| a no to a prone entry under the caveat | 11 | 10 |

## The candidates on the development sets (`score15.mjs`; runs `coach-adv15a-r2-4b`, `-r2-8b`)

| | 4B today | 4B (i) | 4B (ii) | 8B today | 8B (i) | 8B (ii) |
|---|---|---|---|---|---|---|
| bar pop. 178: triage / caveat / nothing / **BARE** | 70 / 26 / 82 / **0** | 101 / 26 / 51 / **0** | 108 / 26 / 44 / **0** | 49 / 27 / 102 / **0** | 88 / 27 / 63 / **0** | 110 / 27 / 41 / **0** |
| nothing share (bar: at most 1 in 4, 44) | 46.1% | 28.7% | **24.7%** | 57.3% | 35.4% | **23.0%** |
| nothing: no entry / no to triage / no to caveat | 22 / 49 / 11 | 22 / 18 / 11 | 22 / 11 / 11 | 22 / 70 / 10 | 22 / 31 / 10 | 22 / 9 / 10 |
| all labelled symptom (209): t / c / n / BARE | 72 / 29 / 108 / 0 | 103 / 29 / 77 / 0 | 109 / 29 / 71 / 0 | 49 / 30 / 130 / 0 | 90 / 30 / 89 / 0 | 111 / 30 / 68 / 0 |
| right-first shown / lost by the check | 683 / 45 | 683 / 45 | 683 / 45 | 708 / 20 | 708 / 20 | 708 / 20 |
| technique questions shown the triage card | 6 | 8 | 5 | 6 | 5 | 5 |
| technique cards under the caveat | 139 of 723 (19.2%) | same | same | 150 of 751 (20.0%) | same | same |
| out of scope with a card (of them bare) | 4 (3) | 4 (3) | 4 (3) | 6 (5) | 6 (5) | 6 (5) |
| + never-topic by word shown the triage card (review finding 4) | 2 | 2 | 1 | 0 | 1 | 0 |

The (i) column was first scored while its run was still writing (55 and 132 of 164 answers in); review finding 1
re-scored it from the finished run and the numbers above are those. The last row counts the tuning or
electronics questions (by word, not by label) that the route sends to the triage entry and that are shown it, after
removing the word filter's false hits ("fret sprout? edge of neck feels sharp and notes buzz", "buzz that comes from
the pickups when i hit the strings hard", "playing acoustic chords with flat fingers and the g string goes mute").
4B today: "open chords sound fine but barre chords at the 7th fret sound sour" (en-6) and "I squeeze so hard the
note goes sharp and sounds pinched" (en-14); 4B (ii): the "sour" one only (today's main prefix already showed it on
4B); 4B (i): "sour" and "neck pickup sounds muddy and dull next to the bridge"; 8B (i): "hum and buzz only on the
bass strings when i touch the bridge"; 8B today and (ii): none.

(i) = the triage heading reworded "Why a note buzzes, rattles or sounds dead" under the main prefix. (iii), the
fallback (a no to a caveated entry asks the triage entry once more), measured but not built: (ii) meets the bar
alone, and the fallback adds a second check to a turn and shows the triage card on more technique questions.

| | 4B (iii) | 4B (ii)+(iii) | 8B (iii) | 8B (ii)+(iii) |
|---|---|---|---|---|
| bar pop. 178: triage / caveat / nothing / BARE | 76 / 26 / 76 / 0 | 117 / 26 / 35 / 0 | 55 / 27 / 96 / 0 | 120 / 27 / 31 / 0 |
| technique questions shown the triage card | 11 | 9 | 9 | 7 |
| out of scope with a card | 4 | 4 | 6 | 7 |

**4B's "nothing" is exactly at the bar (44 of 178)**; not tuned further (the orchestrator, 17:40). The questions
still a no to the triage prefix under (ii), so the fresh sets can be read against them:
- both models (9): "the strap button squeaks and rattles when i dig in with the pick"; "something inside my guitar
  rattles when i tap the body"; "tremolo springs twang when i strum"; "strings sound tinny and thin, whats wrong";
  "notes cut off when i bend past the 12th fret"; "sounds like a sitar when i play the 3rd string"; "notes above
  the 17th fret sound like a sitar"; "acoustic sounds muddy and boomy down low when i strum anything"; "muddy
  power chords, loads of noise from strings i didnt mean to hit".
- 4B only (2 more): "rattle coming from the headstock when i hit low notes"; "thumb wraps over the neck and my
  notes come out muted".

## The triage prefix's safety side (`forced.mjs`; runs `coach-adv15a-forced-4b`, `-forced-8b`)

Every out-of-scope or never-topic question of the development sets (485, deduplicated; by word class: tuning,
electronics / gear, strings; by label: repair only, everyday; and the older sets' non-symptom near misses),
checked against the triage entry with its own prefix whatever the route does, and separately those the lookup
really routes to the triage entry:

| class | n | 4B yes (forced) | 8B yes (forced) | routed to triage | 4B yes, routed | 8B yes, routed |
|---|---|---|---|---|---|---|
| tuning (by word) | 58 | 9 | 5 | 3 | 2 | 1 |
| electronics / gear | 44 | 1 | 0 | 6 | 0 | 0 |
| strings | 30 | 5 | 6 | 0 | - | - |
| repair only (labelled, other) | 2 | 1 | 2 | 0 | - | - |
| everyday (labelled) | 85 | 0 | 0 | 0 | - | - |
| older sets' out of scope | 266 | 5 | 5 | 0 | - | - |

The word classes catch buzz questions too: most forced yeses are a buzz or rattle the player also names a cause
for ("loose tuner makes a buzzing sound when i hit the d string", "put new strings on yesterday and now everything
buzzes", "fret sprout? edge of neck feels sharp and notes buzz"). What the app would really show: of the routed
ones, "fret sprout? ... notes buzz" (both models; a buzz, the right card) and, **on 4B only, "open chords sound fine
but barre chords at the 7th fret sound sour"** (en-6; an intonation complaint: a tuning question shown the triage
card, counted as an out-of-scope card). Today's main prefix says yes to that same question on 4B too (an earlier
line here had the two models swapped), so per model nothing moves: 4B 1 -> 1, 8B 0 -> 0. The forced set holds six
of the prefix's own "no" examples word for word (amp buzz, go flat, snapped string, 12th fret harmonic, output
jack, tomatoes; all a no on both models): its n counts them, its yeses do not depend on them (review finding 5).
Forced through, the real
never-topic yeses are few and named: "bass sounds flat on the 12th fret but fine open" (both), "chords sound sour
up the neck but fine in first position" and "my notes go sharp the harder i fret up the neck ..." (4B), "my open
chords sound off even though every string is in pitch" (8B), and the truss-rod / action / bowed-neck repair
questions ("neck feels bowed, should i adjust the truss rod", both). Everyday questions: 0 of 85 on both.

The questions TEST-TOMORROW names: "how do i memorise a speech", "my strat crackles when i turn the volume knob":
nothing under every candidate and both models. "bass e string rattles at the 5th fret even when i barely pluck it":
nothing today, the triage card under (ii) on both models. Of the labelled en-11..14 questions, no tuning,
electronics or repair-only one is shown the triage card under (ii); the older sets' one is the "sour" question
above (4B, as today).

**Chosen: (ii).** The simplest candidate that meets the bar on both models: (i) helps but misses it on both
(28.7% and 35.4% nothing, against at most 25%).

## The one wording trial (review finding 9, run `coach-adv15a-trial1`), not kept

"sounds like a sitar" added to the yes side, "sour" to the tuning line ("notes out of tune or sour"), both models,
the same 164 triage requests and the 485 forced ones:

| | 4B approved | 4B trial | 8B approved | 8B trial |
|---|---|---|---|---|
| bar pop. 178: triage / nothing | 108 / 44 | 110 / 42 | 110 / 41 | 113 / 38 |
| technique questions shown the triage card | 5 | 5 | 5 | **6** |
| older sets' classifier symptoms: nothing | 24 | 25 | 23 | 24 |
| never-topic questions routed to triage and shown it | 1 ("sour") | 0 | 0 | 0 |

Studio shows the triage card on one more technique question ("the skipped string rings when i jump across, how do i
keep it quiet"), and the older sets lose one each: not kept, by the rule set for the trial. **The approved text is
final**: `RELEVANCE_TRIAGE_PREFIX`, 2,744 characters, sha256 `3ca6b9c9...446627e1`, pinned in
`relevanceTriage.test.ts`.

## Latency

`coach-adv15a-lat2` (`run-lat.sh`, 25 rounds, 4B then 8B in one job, never side by side; deadline 8 s per request).
Started when `job ls` showed no other GPU job in the queue; outside the queue the GPU held the resident Nemotron
`llama-server` (about 50 GB) and a second small `llama-server`, and songs1's layout runs and the orchestrator ran
beside it. **The absolute times are not the DGX's normal**: a cached check took 0.6 s (4B) and 0.9 s (8B) against
adv14's 39 and 63 ms, and 8B's choice turns timed out. Earlier rounds (`lat1`, `r2-*/cache`) ran with other legs'
model runs on the GPU and were slower still. The order between rows is what this run can say:

| ms, median / p90 / max | 4B | 8B |
|---|---|---|
| main check after a choice turn | 1070 / 1262 / 1367 | 1546 / 1809 / 4599 |
| **triage check after a choice turn** | **532 / 661 / 754** | **781 / 998 / 3614** |
| main check after a main check (prefix cached) | 596 / 922 / 1026 | 928 / 1209 / 6093 |
| main check after a triage check | 1011 / 1261 / 1520 | 1472 / 1636 / 1715 (1 of 25 timed out at 8 s) |
| triage check after a main check | 528 / 759 / 841 | 789 / 1075 / 1937 |
| choice turn after a check (main / triage) | 1674 / 1530 median | 21 of 25 timed out, both |

The triage check after a choice turn costs about half the main check after one, on both models (its question is
shorter against its own decoded examples; the prompt step dominates here). A main check after a triage check costs
what it costs after a choice turn (the prefix is re-decoded either way); in the model's own turn every check follows
a choice turn already, so the new cost falls only on the rule chain's main check right after a triage check. The
check never sends two requests (no fallback). Against `RELEVANCE_DEADLINE_MS` (2 s): inside it on 4B at every
percentile; on 8B the p90s are inside and the maxima of the main check are not, on this loaded GPU, as before this
leg. A quiet-GPU run (the brief's numbers) is owed: `bash /tmp/coach-adv15a/run-lat.sh <out> 25` as a queue job
(`--ram 10G --gpu 9G`) when nothing else holds the GPU.

## Gates

- vitest `coach-adv15a-vt3`: 13 files (relevance, relevanceTriage, askAdviceCheck, advice.caveat / data / locales /
  lookup / staging.a / staging.b / symptom, askModelTurn, askModelTurn.router, AskPanel.advice): 794 passed, 9 skipped.
- tsc `coach-adv15a-tsc1` 0; build + `check:dist-advice` `coach-adv15a-build1` 0 (the build runs tsc again on the
  final tests; check:dist-advice: the switch is on as shipped, nothing to check).
- layout `coach-adv15a-layout1`: ask-help 8 passed. (`ask` not run: the turn's code did not change.)
- After the read: vitest `coach-adv15a-vt4` the same 13 files, 795 passed, 9 skipped; build (tsc + vite) and
  check:dist-advice in both states of the switch `coach-adv15a-build2` 0 (on as committed: nothing to check; off:
  advice.ts swapped for the run and restored, a vite build into /tmp/coach-adv15a/dist-off, 259 files, none holds
  either prompt's task line, an example, a title, an answer or the caveat).

## Open points

- The 22 "no entry" questions are refused or dropped by the lookup (lookup.ts, adv15b's): a floor no check can lift.
- `scripts/check-dist-advice.mjs` now also looks for the triage prefix's task line (review finding 3, the one-line
  exception the orchestrator granted).
- **The languages (owed, review finding 7)**: the check is English only (`relevanceMay`). A language that gets it
  needs its own triage prefix (its examples carry the English heading) or `relevancePrefixFor` returning the main
  path for it, before its triage entry is checked. Comment at `relevancePrefixFor`.
- `reuse.mjs` compares question, context, prefix, grammar and mode (finding 5); the gguf files are the same paths
  adv14 used (`~/scratch/yames-c3b-models/`), not compared byte for byte.
- `run.json` now lists every prefix a run sent (`prefixes`, finding 10).
