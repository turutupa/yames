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
