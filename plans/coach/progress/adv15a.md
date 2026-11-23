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
| bar pop. 178: triage / caveat / nothing / **BARE** | 70 / 26 / 82 / **0** | 78 / 26 / 74 / **0** | 108 / 26 / 44 / **0** | 49 / 27 / 102 / **0** | 15 / 27 / 136 / **0** | 110 / 27 / 41 / **0** |
| nothing share (bar: at most 1 in 4, 44) | 46.1% | 41.6% | **24.7%** | 57.3% | 76.4% | **23.0%** |
| nothing: no entry / no to triage / no to caveat | 22 / 49 / 11 | 22 / 41 / 11 | 22 / 11 / 11 | 22 / 70 / 10 | 22 / 104 / 10 | 22 / 9 / 10 |
| all labelled symptom (209): t / c / n / BARE | 72 / 29 / 108 / 0 | 79 / 29 / 101 / 0 | 109 / 29 / 71 / 0 | 49 / 30 / 130 / 0 | 16 / 30 / 163 / 0 | 111 / 30 / 68 / 0 |
| right-first shown / lost by the check | 683 / 45 | 683 / 45 | 683 / 45 | 708 / 20 | 708 / 20 | 708 / 20 |
| technique questions shown the triage card | 6 | 8 | 5 | 6 | 3 | 5 |
| technique cards under the caveat | 139 of 723 (19.2%) | same | same | 150 of 751 (20.0%) | same | same |
| out of scope with a card (of them bare) | 4 (3) | 4 (3) | 4 (3) | 6 (5) | 6 (5) | 6 (5) |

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
card, counted as an out-of-scope card). Today's main prefix said yes to that same question on 8B and no on 4B, so
per model the count of tuning questions shown the triage card is 4B 0 -> 1, 8B 1 -> 0. Forced through, the real
never-topic yeses are few and named: "bass sounds flat on the 12th fret but fine open" (both), "chords sound sour
up the neck but fine in first position" and "my notes go sharp the harder i fret up the neck ..." (4B), "my open
chords sound off even though every string is in pitch" (8B), and the truss-rod / action / bowed-neck repair
questions ("neck feels bowed, should i adjust the truss rod", both). Everyday questions: 0 of 85 on both.

The questions TEST-TOMORROW names: "how do i memorise a speech", "my strat crackles when i turn the volume knob":
nothing under every candidate and both models. "bass e string rattles at the 5th fret even when i barely pluck it":
nothing today, the triage card under (ii) on both models. No tuning, electronics or repair-only question is shown
the triage card under (ii) (the one hit of the word filter, "playing acoustic chords with flat fingers and the g
string goes mute", is a hands question).

**Chosen: (ii).** The simplest candidate that meets the bar on both models: (i) fails it (8B gets worse, 76%).

## Latency

(cache rounds, filled in when `coach-adv15a-r2-*` ends)

## Gates

- vitest `coach-adv15a-vt3`: 13 files (relevance, relevanceTriage, askAdviceCheck, advice.caveat / data / locales /
  lookup / staging.a / staging.b / symptom, askModelTurn, askModelTurn.router, AskPanel.advice): 794 passed, 9 skipped.
- tsc `coach-adv15a-tsc1` 0; build + `check:dist-advice` `coach-adv15a-build1` 0 (the build runs tsc again on the
  final tests; check:dist-advice: the switch is on as shipped, nothing to check).
- layout `coach-adv15a-layout1`: ask-help 8 passed. (`ask` not run: the turn's code did not change.)

## Open points

- The 22 "no entry" questions are refused or dropped by the lookup (lookup.ts, adv15b's): a floor no check can lift.
- `scripts/check-dist-advice.mjs` checks the build without the switch for `RELEVANCE_PREFIX`'s task line, not for
  the triage prefix's; with `ADVICE_OFFERED` true (as shipped) it checks nothing. Not this leg's file.
