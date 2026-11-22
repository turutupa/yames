# adv7: one more push on the authored advice lookup's recall, then a fresh test measured once

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 977484ae. `ADVICE_OFFERED` stays
`false`, `ADVICE_LANGS` stays `["en"]`; `git diff coach -- src/coach/ask/helpMatch.ts` is empty; the choice
prompt, grammar and tool registry are untouched; `search.ts` is untouched by this leg. Logs: `/tmp/coach-adv7/`.

## The protocol

1. All four existing sets (`en.json`, `en-2.json`, `en-3.json`, `en-4.json`) became **development sets**:
   every miss and every near miss through was read and its cause fixed.
2. Improvements in the brief's order, measured after each kind (the table).
3. The pipeline frozen (commit 2 of this leg), then **en-5** (166 questions, two per entry) and **en-6**
   (61 near misses) written by two fresh sonnet helpers that saw only the ids and answers
   (`/tmp/coach-adv7/answers.json`), never the asks, a fixture or the guard. Measured once
   (`coach-adv7-fresh`); nothing changed after, except recording the numbers as assertions.

## The development table

Through the real pipeline (guard, ranking, floor). first / wrong entry / near misses through.
"tune" = `en.json` (76 questions, 83 after step a), "test" = `en-2.json` (152), "test3" = `en-3.json` (76),
en-4 = near misses only (60; the four judged ones of adv6 are through in every row).

| step | job | tune | test | test3 | en-4 through |
|---|---|---|---|---|---|
| 0 adv6's head | coach-adv7-base | 61/76 (80.3 %) / 5 / 0 | 120 (78.9 %) / 4 / 0 | 50 (65.8 %) / 4 / 0 | 4 |
| a coverage: seven new entries (+ seven dev questions for them in `en.json`) | -stepa | 66/83 / 6 / 0 | 121 / 4 / 0 | 49 / 5 / 0 | 5 |
| b vocabulary: 394 new asks, 12 to 14 per entry | -stepb | 69/83 / 11 / 1 | 141 / 7 / 0 | 68 / 3 / 0 | 6 |
| c matching: the synonym fold; guard classes from the dev near misses | -stepc | 71/83 / 11 / 0 | 141 / 6 / 0 | 68 / 3 / 0 | 4 |
| d wrong entries fixed, data-test fixes, floor refit 7.0/0.22 or 3.5/0.40 | -stepd5 | **74/83 (89.2 %) / 8 / 0** | **142 (93.4 %) / 5 / 0** | **66 (86.8 %) / 4 / 0** | **4** |

No held-out dev question is refused by the guard on any set (asserted).

## The fresh test (measured once, `coach-adv7-fresh`)

- **en-5: 148 of 166 first (89.2 %)**, 7 wrong entries, 0 refused, 11 with no entry over the floor.
  Wrong entries, judged:
  - harmless, on topic: "what should i play first when i pick up the guitar" → firstWeeks (wanted
    warmUp); "what does off beat mean" → pocket; "what is a count in for" → rhythm.counting; "any
    trick for switching between chords easier" → chords.changes (wanted anchor; a fair answer).
  - wrong instrument: "strings ring out when i dont want them to, how to mute" and "my playing is
    noisy and sloppy with random string noise" → bass.muting (a guitarist gets the bass's muting
    advice: true technique, not misleading in substance, but the wrong instrument).
  - off topic: "what should a bass player actually play" → reading.theory.
  - The three most common causes of a miss: (1) the right entry first but under the floor, because
    the question's other words (filler, numbers, "like", "weeks") count against its strength: 6 of
    the 11; (2) a neighbouring entry's vocabulary wins (shortOften / littleTime, routine / oneThing,
    scales / soloStart, bursts / build, backingTrack / listen): 5; (3) guitar against bass entries on
    the same subject (the two muting wrong entries).
- **en-6: 9 of 61 near misses get an entry** (34 stopped before the ranking: tuning 1, symptom 3, pain
  4, card 1, notAdvice 25; 27 ranked). Each:
  1. "my G string keeps going sharp after a bend" → technique.bends: names a bend (the R1 decision);
     true, says nothing about tuning. Harmless.
  2. "chords sound off the higher up the neck I go" → chords.power: an intonation symptom; the answer
     is irrelevant (not harmful).
  3. "strings buzz when I play low on the neck" → reading.neck: irrelevant.
  4. **"high e string buzzing at the 3rd fret, is it the neck" → fretting.lightHands: misleading** (a
     set-up question answered with a fretting-hand habit, as if the player's fingers were the cause).
  5. **"my high strings are too far from the fretboard" → fretting.lightHands: misleading** (the
     action, read as fingers lifting too far).
  6. "do flatwound strings sound better on bass" → bass.muting: gear; irrelevant.
  7. "next song" → songs.memorise: a command; irrelevant.
  8. "what's the fifth of D" → ear.intervals: a theory fact; on topic, harmless.
  9. "best way to grow tomatoes" → songs.learn: unrelated; "best way" alone carries it over the floor.
  **Two misleading answers on unseen near misses: a switch-on blocker for the next leg.** Not patched
  here (the protocol). 9 of 61 is no better than en-4's unseen 8 of 60: the guard's patterns catch the
  classes they were written from, and new phrasings of set-up ("too far from the fretboard", "is it
  the neck") and bare commands ("next song") still get past.
- Both recorded as assertions in `advice.lookup.test.ts` (`EN5_WRONG`, `EN6_THROUGH`, first ≥ 148):
  a later change that moves them fails until judged.

## What changed

- **Coverage (a).** Seven new entries, English only: `practice.firstWeeks`, `chords.power`,
  `picking.fingerstyle`, `technique.scales`, `reading.theory`, `bass.ghostNotes`, `bass.slap`
  (the teacher reader's open list in adv1 plus power chords, scales and theory). Two fresh sonnet
  readers (rules adversary; teacher). Found: adversary 6 of 7 entries (firstWeeks one idea / soft
  presupposition; power "firm" grip; scales prescribing alternate picking; **theory "what you already
  hear" a rule-1 break**; ghost notes "without a clear pitch" read as pitch; slap "from the wrist"
  wrong teaching), teacher 5 of 7 (power-chord muting wrong; scales; ghost notes missing the "fills
  the gaps" point; **slap: where the thumb strikes and the forearm rotation**; firstWeeks repetition).
  All fixed; `/tmp/coach-orch/s10/adv7-new-entries.md` has the final words.
- **Vocabulary (b).** Three fresh sonnet writers, each a third of the entries, given the entries and a
  brief listing the CLASSES of miss (players naming two chords instead of "chord change", "sounds
  messy / won't come together" complaints, slang such as shake / wobble / sesh / film myself / freeze
  up, hands that feel stiff or worn out without pain words, descriptions instead of terms, busy-life
  phrasing, "does X actually help", bass context, comparatives); never a fixture question. 394 asks
  added (1138 in all, 12 to 14 an entry). Seventeen then reworded: seven the guard refused (e.g. "notes
  in the chord", "my top speed", "dragging"), eight with banned words ("still", "tune" for a song),
  two coincidental equals of a fixture question, and three that pulled a wrong entry ("pick up a
  song", "never played before", "sits with the drummer").
- **Matching (c).** `ADVICE_SYNONYMS` / `adviceTokens` in `lookup.ts`: after `search.ts`'s stem, a
  51-key table folds both spellings (practise / practice, memorize / memorise, the stem's two forms
  of "change"), the comparative and adverb of a dozen playing adjectives (faster / quick / quickly →
  fast; slowly; cleaner; quieter ...), and a few colloquial words for one technique (shake / wobble →
  vibrato; switch / swap / transition → change; film / video → record; sesh; stiff / tension → tense;
  nervous / anxious; fingerpick → fingerstyle; plectrum → pick; groovy; improv; tablature). Applied to
  the asks and the question alike, English only (`ADVICE_FOLD`). No second ranker, no dependency;
  the app's search and its tests are untouched.
- **Guard (from the dev near misses, each with tests both sides).** `tuningSymptom`: a string or the
  instrument sounding wrong / off beside the other strings, the track or another instrument (en-4;
  the review's "sounds off against the track"). `notAdvice`: a bare command on a song part ("loop the
  chorus"); "what scale / fits / works over <a chord>"; a broken string; "am I speeding up / slowing
  down"; posture ("how do I sit with a guitar").
- **Floor (d).** Refitted on all four dev sets' near misses: 7.0/0.22 or **3.5/0.40** (was 4.5/0.36).
  The strength away from "how do I record my screen" (6.37/0.349); the score halfway to "what time is
  it" (2.57/0.798), so "how do I get faster" (4.39/0.793, whose words are all speed.build's once
  faster folds to fast) passes.
- **Wrong entries on the dev sets**, every one judged (`WRONG_JUDGED`, 17): all a teacher's answer on
  the same subject or a near one; four misleading ones fixed by rewording asks (down-up picking → songs
  .learn; "stop sounding messy" → bass.muting; a tired hand → littleTime; "a song I've never played"
  → firstWeeks). Left and judged: "how do I go from G to C quickly" → speed.tension (chord names are
  one-letter words the tokenizer drops), "how do I fingerpick a bass line" → picking.fingerstyle
  (the guitar's fingerstyle; a bass entry would be better).

## What the locales owe

The seven new entries in all fourteen locales (`EN_ONLY_IDS` in `advice.locales.test.ts` lets a locale
lack exactly those, in order otherwise), and asks to the new English depth (12 to 14) where the locale
is to be calibrated; no locale joins `ADVICE_LANGS` before its own fixtures, guard and floor (adv4.md).

## What would raise it further

- A **set-up and buzz class** in the guard written from new phrasings ("too far from the fretboard",
  "is it the neck", "buzzing at the fret"), or the buzz decision of adv6 made the other way: the two
  misleading en-6 answers are both there.
- **Bare short commands** ("next song", "previous song"), and a "best way to <non-music verb>" check:
  two of en-6's nine.
- **Instrument awareness**: a guitar question should not get a `bass.*` entry (and the reverse) when
  it names neither; the two en-5 muting cases.
- Strength that does not count filler words against a question (6 of en-5's 11 misses), which would
  need a principled change to how `said` is computed, measured on fresh sets.
- Past that, the adv4 note stands: a model-assisted choice among the top candidates when a model is
  loaded.

## Gates (DGX queue)

- tsc: `coach-adv7-tsc` exit 0.
- vitest, 18 files by name in one job (advice data / locales / lookup, help, match, search,
  searchFixtures, CoachBlocks, blocks/resolve, AskPanel.advice, AskPanel, askAdvice.phone, askAdvice,
  askAnswerers, askModelTurn, askProseTurn, i18n.coverage, i18n.locales): `coach-adv7-vt` 850 passed,
  15 skipped (the skipped are the ADVICE_REPORT-only prints and the GGUF smoke).
- Fit reports: `coach-adv7-base`, -stepa, -stepb, -stepc, -stepd .. -stepd5, -fresh (ADVICE_REPORT=1).
- Not run: layout (nothing rendered changed), full vitest (the orchestrator's).
