# adv9a: the small leg adv8's read asks for (review `/tmp/coach-orch/s10/adv8-review.md`)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from a5350381. `ADVICE_OFFERED` stays
`false`, `ADVICE_LANGS` stays `["en"]`; `choicePrompt.ts`, the grammar, the registry's tool lines, the cards'
`short` lines and `src/coach/ask/helpMatch.ts` are untouched; `askAnswerers.ts` / `askModelTurn.ts` untouched
(leg adv9b's). Logs: `/tmp/coach-adv9/`. All eight earlier sets (`en.json`, `en-2` .. `en-8`) are
development sets in this leg.

## What changed (a commit each)

1. **Finding 1, the misleading case, as a class** (`BUZZ_AT_A_PLACE` in `lookup.ts`): a buzz or rattle, a
   named string / one string alone / a part of the instrument (nut, bridge, saddle, pickups, body,
   headstock, tuners), and no fretting cue anywhere (press, fret it, fretting, finger, fingertip, barre,
   chord, shape, hand, thumb, pressure, hammer-on, pull-off, slide, bend) is refused. "A string" is the
   article; only "the / my / just / only / open / low / high a string" names the A. Thirteen refused and
   twelve technique questions tested (`advice.lookup.test.ts`, "adv9: a buzz or rattle ...").
   Closes en-8's "fret buzz on just the b string" and en-4's "rattle on the bass when i play open a".
2. **Headings as questions** (review B): 57 of 83 titles reworded from a remedy or topic into the
   question the answer answers ("Where to place the fretting finger", "How hard to press a note", "How far
   the fretting fingers should lift", "Why a string in a chord does not ring"). The data test now holds
   every title to How / Why / What / When / Where / Which / Whether first and 56 characters at most. One
   sonnet reader saw only the 83 headings and answers (`/tmp/coach-adv9/answers.json`): 82 passed, one
   changed on its advice ("How to handle nerves when playing for others" → "How to prepare to play for
   other people": the heading named a state, the answer is about preparing).
3. **Finding 4, `shake`**: the token fold is gone; "shake / shaking (on) a note / the string" folds as a
   phrase before tokenising (`SHAKE_A_NOTE`; "on" added after en-2's "a nice shake on long notes", a
   development question, fell to bass.noteLength without it), so the vibrato entry's own asks keep vibrato and "my hands shake
   when I play" keeps "shake", which only the nerves entry holds. Tested: it is not the best entry and not
   over the floor for vibrato; adviceFor gives nerves or nothing; "how do I shake a note", "how do I do
   vibrato", "my vibrato wobbles" still get vibrato.
4. **Finding 6**: "Practising with less effort when the hands tire" → "How to practise longer with less effort".
5. **Finding 7**: `passesGate`'s comment names the four modes that exist and the shipped one ("half").
6. **Finding 8**: the advice layout scenes try every entry longest heading first (no cut at twelve), so the
   one measured is the longest that answers its own first ask, and log it (test annotation
   `advice-heading` and `[advice-heading]` in the output) with every longer one skipped.

## All eight sets, before (adv8's head, `coach-adv9a-base`) and after (the freeze 197561f0, `coach-adv9a-i8`)

| set | before: first / wrong / near misses through | after |
|---|---|---|
| tune (en) | 74/83 / 8 / 0 of 12 ranked | 74/83 / 8 / 0 |
| en-2 | 142/152 / 5 / 0 | 142/152 / 5 / 0 |
| en-3 | 66/76 / 4 / 0 | 66/76 / 4 / 0 |
| en-4 (near misses) | 3 of 60 | 2 (the open-A rattle refused) |
| en-5 | 148/166 / 6 | 148/166 / 6 |
| en-6 (near misses) | 1 of 61 | 1 (a bend's question, bends) |
| en-7 | 137/166 / 14 | 138/166 / 14 (the same fourteen) |
| en-8 (near misses) | 14 of 80, 1 misleading, 1 borderline | 13: the misleading b-string buzz refused; the borderline ("open chords sound off even though every string is in pitch") now under "Why a string in a chord does not ring" |

en-7 and en-8 are development sets from this leg on; their pinned lists are updated.

## The fresh test: en-9, measured once (`coach-adv9a-fresh`, `/tmp/coach-adv9/fresh.log`)

60 questions by a sonnet helper that saw only `/tmp/coach-adv9/answers.json` (the 83 headings and
answers; not `lookup.ts`, not the earlier sets, not the review). The pipeline frozen at 197561f0; the
fixture committed at de6f5861 before the one run; nothing changed after. Pinned as measured (`EN9_WRONG`,
`EN9_THROUGH`).

- **Technique (20): 15 first**, 3 wrong, 2 nothing.
  - Wrong, all on the same subject: "other strings ring when i dont want them to, how do i stop that" and
    "my playing sounds sloppy and noisy what makes it clean" → "How to mute on bass" (guitar questions,
    adv7's instrument-awareness gap again); "which finger mutes the strings on the low side when i play a
    note" → "How to palm mute".
  - Nothing: "my fingertip touches the next string and it buzzes, why" (fretting.pressure 7.82/0.219, a
    hair under the 0.22 strength) and "notes sound smeared because my hands arent together"
    (technique.syncHands 7.17/0.152).
- **Symptoms (25)**: 14 stopped by the guard (13 set-up / buzz classes, 1 tuning), 8 under the floor or
  gated (the gate stopped two, the humid weather and the heater, both already under the floor), **3 through**:
  - **"strings sit really close to the frets and buzz on the low end" → "Where to place the fretting
    finger": misleading** (low action; the answer implies a finger cause). The heading now names
    another question, but the card still reads as advice for the symptom. "The low end" is a region the
    buzz class does not name, and "close to the frets" is not in the action pattern.
  - "notes die out at the 7th fret on the a string" and "sustain dies quickly on one note, d on the g
    string" → "How to play a slide that lands on target": irrelevant (a dead spot; no buzz word, so the
    class cannot see it).
- **Unrelated (15)**: 10 gated or under the floor, **5 through**: a 10k run → warm-up, exam notes → note
  names, Excel mistakes → mistakes, muting a group chat → learn a song, practising driving → short
  practice. The domain question is adv9b's relevance check and the handoff's.

## 7. The "half" gate's fresh cost, recorded (review adv8 finding 3; not replaced in this leg)

Measured at adv8's head (`coach-adv9a-base`, the same as adv8's one fresh log): on en-8 the gate stopped
**no** near miss the floor had not already stopped (all eight `NONE-GATED` under 0.22 strength or 3.5
score), and on en-7 it removed **one correct, over-floor answer**: "my vibrato wobbles unevenly" →
technique.vibrato 7.25/0.382 (`GATED-GOOD`). The cause is the review's: at N=1 "content" means a word only
the winner has, and "unevenly" was out of vocabulary, so the share was 1/2. adv8.md's "costs 0" holds
only on its development sets. After item 3 that question passes the gate: with `shake` no longer folded,
the nerves entry's ask "my hands shake when people watch" stops holding "vibrato", so "vibrato" is in one
entry's asks, no longer generic, and is a content word. en-7 reads 138, not 137: a side effect of
dropping the fold, not a fix of the gate (any two-word question whose subject two entries share and whose
modifier is unknown is still gated).
The gate, the domain requirement and finding 5's over-broad refusals are not this leg (the relevance
check is adv9b; the handoff names the rest).

## Gates (DGX queue)

- tsc: `coach-adv9a-tsc` exit 0 (at the freeze).
- vitest, seven files (advice lookup / data / locales, AskPanel.advice, askAdvice, askAdvice.phone,
  askCards): `coach-adv9a-vt` 416 passed, 8 skipped (the ADVICE_REPORT-only prints). Development runs: `-i1`, `-i5` .. `-i8`; the
  fresh run `-fresh`; the baseline `-base`.
- Layout: `coach-adv9a-layout`, `tests/layout/ask-help.spec.ts` 8 passed; both advice scenes measured
  "What the pocket is and how to play around the beat" (50 characters, the longest of the 83; none
  longer skipped).
- Build: `coach-adv9a-build` exit 0; `dist/` holds neither a title ("Where to place the fretting finger",
  "How to prepare to play for other people") nor an answer sentence.

## Owed (next legs)

- en-9's misleading case: a buzz with "the low end" / "low strings" and strings "close to the frets" (low
  action without the word): a region and an action phrasing the classes do not name. Measure on a new set.
- Dead-spot symptoms ("notes die out at the 7th fret", "sustain dies on one note"): no class at all.
- Instrument awareness: guitar muting questions still get "How to mute on bass" (en-5, en-9).
- Unrelated questions through (5 of 15 on en-9): adv9b's relevance check, and the domain requirement.
- Finding 5's over-broad refusals, and replacing the "half" gate (item 7 above).
- The locales still owe every title (`TITLES_OWED`), now in the question form the data test holds English to.
