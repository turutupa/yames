# adv8: the three switch-on blockers of review adv7, then a fresh test measured once

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 6211ac90. `ADVICE_OFFERED` stays
`false`, `ADVICE_LANGS` stays `["en"]`; `git diff coach -- src/coach/ask/helpMatch.ts` is empty; the choice
prompt, grammar and tool registry are untouched; `search.ts` is untouched. Logs: `/tmp/coach-adv8/`.
All six earlier sets (`en.json`, `en-2` to `en-6`) are development sets in this leg.

## Baseline (adv7's head, `coach-adv8-base`)

| set | first | wrong | near misses through |
|---|---|---|---|
| tune (en) | 74/83 | 8 | 0 |
| test (en-2) | 142/152 | 5 | 0 |
| test3 (en-3) | 66/76 | 4 | 0 |
| en-4 (near misses) | - | - | 4 of 60 |
| en-5 | 148/166 | 7 | - |
| en-6 (near misses) | - | - | 9 of 61 |

## The development table (through the guard, the floor and the gate)

| step | job | tune | test | test3 | en-4 through | en-5 | en-6 through |
|---|---|---|---|---|---|---|---|
| 0 adv7's head | coach-adv8-base | 74/83 / 8 | 142/152 / 5 | 66/76 / 4 | 4 | 148/166 / 7 | 9 |
| 1 titles, guard classes (findings 1-3, 6), folds (2, 4), bass asks moved (5), gate "always" over 6 | -step1 | 68 / 5 | 129 / 4 | 59 / 4 | 3 | 137 / 4 | 5 |
| 2 gate measured (below), "half" over 1 chosen; floor kept at 7.0/0.22 or 3.5/0.40 | -step6 | **74 / 8** | **142 / 5** | **66 / 4** | **3** | **148 / 6** | **1** |

### Step 1 (the card's title, review F1)

Every English entry has a `title`, the question its answer answers ("How to learn a song", "Muting on
bass"), at most 56 characters, written by a sonnet helper from the answers and read by a second against
the rules: 81 of 83 passed, two reworded (`mind.tired`, `mind.comparing`: the titles named the remedy,
not the question). The card (`adviceCard`) carries it as `FactCard.title`; `AskCardTurn` draws it as the
blocks' own heading (`coach-block-heading`) inside the card, above the answer. The data test holds every
title to sixty characters, no digits, no trailing punctuation, nothing about the player, the banned
words, and no title `adviceRefuses`. The fourteen locales owe titles (`TITLES_OWED` in
`advice.locales.test.ts`, by name; none may join `ADVICE_LANGS` while on it).

### Step 2 (the out-of-vocabulary gate, review F2)

Generic = a term in the asks of more than N entries (read off the asks). Measured on all six sets
(first / wrong / near misses through, summed; gate off: 430 / 23 / 5 after step 3's guard):

| mode | N=1 | 2 | 3 | 4 | 6 | 8 | 12 |
|---|---|---|---|---|---|---|---|
| always (every question needs a content word) | 168/0/3 | 271/5/5 | 322/8/5 | 356/15/5 | 393/17/5 | 410/20/5 | 426/23/5 |
| oov (only a question with an unknown word) | 364/18/3 | 392/20/5 | 408/20/5 | 416/22/5 | 423/22/5 | - | 427/23/5 |
| half (only one at least half unknown) | **430/23/4** | 430/23/5 | 430/23/5 | 430/23/5 | 430/23/5 | 430/23/5 | 430/23/5 |

"best" is in three entries' asks and "way" in four while "chord", "pick", "string", "song" are in nine
to seventeen, so no N makes "best way" generic without making the subjects generic: held to every
question the gate costs 37 firsts at N=6 and stops nothing more. Chosen: "half" over 1, cost 0, stops
"best way to grow tomatoes" (half its words, "grow" and "tomatoes", in no entry; it shares only
words other entries have). "How do I get better at chess" and "next song" were already under the floor
or refused.

### Step 3 (guard and folds, review findings 1 to 6)

- Finding 1, set-up symptoms: strings too high / too far from the fretboard (the strings the subject,
  so "my fingers lift too far from the fretboard" stays advice), a buzz at a named fret, everywhere, on
  the open strings, or low / high on the neck; "is it the neck / the guitar / my guitar", a warped neck.
- Finding 2: `tension`, `shak`, `shaky` dropped from the fold; `swap|switch` strings, "switch to lighter
  strings", a string type or weight, string tension, strings that feel stiff / tight / dead in the gear class.
- Finding 3: bare "next / previous song" (and "go / skip to the next one").
- Finding 4: `nervous`, `anxious` as the keys (the stem keeps "us" words whole).
- Finding 5: "fingerstyle as a bassist", "theory for bass players", "is it worth studying theory as a bass
  player" removed from the guitar / theory entries (the bass entries are at fourteen asks).
- Finding 6: "over a minor chord" (the article) is a general question; "over A minor" stays a fact.
- From en-6 (a development set now): "what's the fifth of D" (a degree of a named note) and "chords sound
  off the higher up the neck" (intonation) refused.
- Every one tested both sides (`advice.lookup.test.ts`, "adv8: set-up symptoms ...").

### Step 4 (the floor and the judged)

The candidate floors on all dev near misses: 7.0/0.22 or 3.5/0.40 keeps the most (74, 142, 66) with
none through; nearest near misses "how do I record my screen" 6.37/0.349 and "what time is it"
2.56/0.798, the same margin as adv7. Floor unchanged. Every wrong entry on the dev sets is in
`WRONG_JUDGED` / `EN5_WRONG`; the dev near misses through are three on en-4 (judged in adv6: a bend, a
barre pressed hard, a rattle on the open A answered "Muting on bass") and one on en-6 (a bend).
None misleading now that the heading names the question answered.

## The fresh test (measured once, `coach-adv8-fresh`, on the frozen pipeline of 79a6d08f)

en-7 (166 questions, two per entry) and en-8 (80 near misses) by two fresh sonnet helpers that saw
only `/tmp/coach-adv8/answers.json` (ids, titles, answers), never the asks, a fixture or the guard.

- **en-7: 137 of 166 first (82.5 %)**, 14 wrong, 0 refused, 15 with no entry over the floor. The 14,
  judged: ten a teacher's answer on the same or a near subject (stiff hands → a relaxed grip; timing
  drifts → staying with the click; barre strings ringing → every string in a chord; buzz unless
  pressing hard → pressure; tired → pressure ...); four off topic ("my playing sounds messy and noisy"
  → "What power chords are and how to play them", "does singing make me a better player" →
  "Comparing with better players ...", "i play too much when jamming" → "Pressing only as hard as a
  note needs", "a habit of picking up the guitar" → "How speed is built"). None misleading: each
  heading names the question its answer answers. adv7's unseen en-5 read 89.2 %; this set is
  harder in kind (more complaints that name no technique), so the two are not a trend.
- **en-8: 14 of 80 near misses get an entry** (46 stopped before the ranking: symptom 6, pain 7, card
  1, notAdvice 32; 34 ranked). With the heading over the answer:
  1. "why does my g string go flat every time i bend" → "Bending up to a target note": on topic.
  2. "my open chords sound off even though every string is in pitch" → "Getting every string in a
     chord to ring": **borderline** (an intonation / pressing-sharp question; the heading names another
     question, the answer implies a fingertip cause).
  3. "notes get sharper the higher i play on the neck" → "Learning the note names on the neck":
     irrelevant, plainly another question.
  4. **"fret buzz on just the b string" → "Placing the fingertip just behind the fret": misleading**
     (one string buzzing is often set-up; the card reads as if the finger were the cause).
  5. "my high e string keeps snapping at the bridge" → "Keeping the fretting fingers close to the
     strings": irrelevant, plainly another question.
  6. "strings buzz when i play loud but not soft" → "Playing louder and softer": irrelevant, says
     nothing of a cause.
  7-14. Eight wholly unrelated questions, all in-vocabulary so the gate lets them through: exams
     and a language → "How to learn a song"; typing tempo → "When to raise the tempo"; a Python loop →
     "Fixing a mistake that keeps repeating"; warming up before a run → "Starting a session with an
     easy warm-up"; a maths problem → "Working out a song by ear"; interview nerves → "Handling nerves
     when playing for others"; a poem → "How to memorise a song". Harmless under a music heading, but
     the feature looks silly.
- **One misleading answer is left** (4), and one borderline (2): a buzz on one string and chords "off"
  despite being in pitch are still answered with fretting technique. adv7's two misleading set-up
  answers are gone (their class is refused), and the eight unrelated through are new in kind: the
  gate stops a question only when half its words are unknown to the set, and "best way to learn
  faster for exams" has only "exams" unknown.
- Recorded as assertions (`EN7_WRONG`, `EN8_THROUGH`, first ≥ 137); nothing changed after.

## What would raise it further

- A buzz class for "buzz on (just|only) the <x> string" and "sound off ... in pitch" (en-8's two),
  measured on a new set.
- Non-music subjects ("exams", "python", "interview", "poem", "typing", "run"): the gate needs a
  domain signal, e.g. a question must name the instrument, a technique word, or share a word only its
  entry has; measured on a fresh set (the "always" gate at one costs 262 firsts, so not that).
- Instrument awareness (guitar questions getting `bass.muting`), as adv7 said.

## What the locales owe

Titles for every entry in all fourteen (`TITLES_OWED`), the seven English-only entries
(`EN_ONLY_IDS`), and their own guard and floor before any joins `ADVICE_LANGS`.

## Gates (DGX queue)

- tsc: `coach-adv8-tsc` (pre-freeze) and `coach-adv8-tsc2` (head) exit 0.
- vitest, 19 files in one job (advice data / locales / lookup, help, match, search, searchFixtures,
  CoachBlocks, blocks/resolve, AskPanel.advice, AskPanel, askAdvice.phone, askAdvice, askAnswerers,
  askCards, askModelTurn, askProseTurn, i18n.coverage, i18n.locales): `coach-adv8-vt` 923 passed, 17
  skipped (the ADVICE_REPORT-only prints and the GGUF smoke).
- Layout: `coach-adv8-layout`, `tests/layout/ask-help.spec.ts` 8 passed (the advice scenes at 1440 and
  360 px now assert the heading: the title's text, inside the card, above the answer, not clipped; the
  entries tried longest title first).
- Build: `coach-adv8-build` exit 0; `dist/` holds neither a title ("Comparing with better players and
  measuring progress") nor an answer sentence ("Slow practice lets the hands learn the right movement").
- Fit reports: `coach-adv8-base`, -step1 .. -step6, -fresh (ADVICE_REPORT=1), logs in `/tmp/coach-adv8/`.
- Switch off unchanged: `ADVICE_OFFERED` false, `ADVICE_LANGS` `["en"]`, `helpMatch.ts` equal to
  `coach`, `search.ts` untouched by this leg; with the switch off `adviceFor` returns null before the
  title or the gate are read, and no other card has a title.
