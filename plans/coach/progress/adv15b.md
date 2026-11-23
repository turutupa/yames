# adv15b: the caveat's share, and the read of the freeze's fixes (session 13, 2026-11-22)

Worktree `~/yames-coach-adv15b`, branch `coach-adv15b`, from d95c98c0. Only `src/coach/ask/advice/lookup.ts`, its
caveat test and a new development fixture (`fixtures/dev/adv15b-adversarial.json`). Nothing dark switched;
`relevance.ts`, `relevanceCall.ts`, `askModelTurn.ts`, the entries' text and the staged languages untouched.
Scripts and logs: `/tmp/coach-adv15b/` (`probe.mjs` = the lookup over the development sets and any probe list;
`diff.mjs` = what moved between two probe runs).

## 1. advr's read (`/tmp/coach-orch/s13/advr-review.md`: FIX 1, 2, 3, 4)

First, the read's quoted wordings through the real lookup at d95c98c0 (`/tmp/coach-orch/s13/advr-verified.md`): 4 of
37 bare at the lookup, one of them a fault question ("my cheap old guitar is hard to play" -> mind.talent), which the
check refuses under both models (nothing shown). Of adv15b's 64 variants, 7 bare at d95c98c0; one of them, "how do i
make my notes sound better" -> technique.vibrato (prone, through MANNER's "better"), the check passes under both
models: the delivered build shows it bare.

Fixed as classes (`lookup.ts`), both sides in `advice.caveat.test.ts` ("advr findings 1 to 9"):

1. MANNER = articulation and timing words only (even, together, smooth, in time, connected, legato, staccato, fluid,
   tight; one intensifier allowed: "really even"); never a quality word. A result clause with one fret or string
   named is the instrument's with or without a manner word (`RESULT_CLAUSE`, `instrumentSubject`).
2. / 7. NOTE_SUBJECT by POSITION, not by verb: a note or string opening the question (one modifier), after a
   conjunction or a causative, or after an auxiliary that is not a where / what (order) / which / how question; with a
   determiner two words may stand before the noun. Any word may follow. The timing veto counts only within three words
   after the noun (the predicate), and has no duration or stiffness words. Not a modifier: note values and roles
   (quarter, root, ghost, wrong ...), technique gerunds ("skipping strings"); not the head of a compound or a list
   ("string leaps", "notes and eighths").
3. / 4. / 8. / 9. INSTRUMENT_ITSELF: the instrument's nouns, plural and common names (strat, tele, les paul, uke ...),
   up to two words before (never a role word: rhythm, lead, slide, backing), then ANY auxiliary or linking verb (a
   closed class of the grammar: is, has, does, will, feels, sounds ...), "has" back with its safe objects enumerated
   ("has 22 frets", "has a short scale"); a statement with the instrument after on / with / for; "stiff / tight my
   strings are". "bass" in a mix or a backing track is the part.
5. The safe side of a method frame that names a place: only an enumerated tail may follow the last fret or string
   named (nothing, a technique object, "properly", "on the g string" ...); anything else makes it a statement.
6. SECOND_CLAUSE's "it is" not inside an embedded question ("which fret it is on"), not "this is my first week"; the
   dead "its" / "theyre" / contraction forms gone.

Also (from the adversarial wordings): `ONE_INSTRUMENT_OF_MINE`, one particular instrument described ("on my old guitar",
"with this cheap bass"; a kind such as acoustic, bass or classical is no description) is the instrument's in any frame.

## 2. The caveat's share: the 155 by form (development sets en .. en-12, at d95c98c0)

| form | n | the caveat is |
|---|---|---|
| statement about a note, chord or string's sound ("my bends are always flat", "hammer ons are so weak") | ~95 | right: kept |
| how-to with a fix verb ("how do i stop open strings ringing") | ~14 | right: kept |
| how-to with a sound term the entry lacks or a result clause ("how do i get that dead percussive thud") | ~8 | kept |
| "am i squeezing / pressing ... too hard" | 5 | wrong: now bare |
| "fingers or pick (for / on) bass" | 4 (+1 en-14, +1 en-13) | wrong: now bare |
| the player's fingers flying / lifting off | 6 | wrong: now bare |
| the two hands not together / out of sync | 3 | wrong: now bare (not "notes feel smeared", "why ...") |
| "should my fingers ...", "where does my hand go ...", "do i press / need to squeeze ..." | 4 | wrong: now bare |
| a body part then a how-to ("flying fingers, how do i keep them close") | 1 | wrong: now bare |
| a technique and a bare ask ("ghost notes on bass how"; en-13's "hammer ons and pull offs how") | 1 (+1) | wrong: now bare |
| where to start, learning a technique (en-13 / en-14 only) | (+2) | wrong: now bare |
| a bass line's articulation ("how long should bass notes be", "should bass notes be staccato") | 3 | left: the re-read of adv13 (finding 1) pinned them as state frames |
| thumb and fingers will not work together; hand tired then how much pressure; slap technique for bass | 3 | wrong: now bare |
| landing a slide ("how do i slide and stop on the exact note") | 1 | wrong: now bare |
| statement + how-to ("hand gets tired fretting, how much pressure do i need") and other fragments | ~8 | left: kept |

## 3. The forms added (`SAFE_FORMS`, `SAFE_OPEN_FORMS`; `plainHowTo`)

Each counts only with no fix verb, no second clause, no instrument subject or result clause, no fret or string, no
instrument or note as a subject, and NO sound term at all (outside the technique's own name: "palm mute"):
1. a technique + a bare ask (how / tips / help / technique / exercises / basics), anchored;
2. where / how do i (even) start / begin (with) a technique, anchored;
3. learning / trying to learn / working on / practising (how) to + a technique verb, or + a technique, five words after;
4. "am i <action> (the neck / strings) too hard / lightly ...", anchored;
5. fingers or pick (for / on bass) (which is right), anchored;
6. my fingers / hand fly / lift / jump / move (too high) off (the strings) (when i play (fast) / after each note), anchored;
7. my left and right hand(s) are not together / out of sync / do not line up, anchored;
8. (open) "should my <body> ...", "where does my <body> go ...", "do i (need to) press / squeeze / hold ...", a body part
   then a how-to: the tail after the frame at most twelve words, and no clause opener in it (a subject pronoun,
   "mine", "there", a conjunction);
9. thumb and fingers / left and right hand(s) will not / do not / never work together, anchored;
10. my hand / fingers get(s) tired (fretting) how much pressure / how hard do i need / use / press, anchored;
    and "<technique> technique / basics / tips for bass (thumb and finger)", anchored;
11. FIX_VERB: "stop on / at the (exact / right / target / next) note / fret / chord / beat" is landing, not stopping.

## 4. Numbers

| | d95c98c0 | adv15b |
|---|---|---|
| caveat's share at the lookup, en .. en-12 | 155 of 710 (21.8%) | **126 of 710 (17.7%)** |
| the same with en-13 / en-14 | 162 of 789 (20.5%) | 128 of 789 (16.2%) |
| right-first (en .. en-12) | 659 | 659 |
| symptom questions bare (sets' classifier) | 0 | 0 |
| the 55 rewordings: triage / caveat / nothing / bare | 26 / 23 / 6 / 0 | 26 / 23 / 6 / 0 |
| the 33 fault paraphrases | 30 / 0 / 3 / 0 | 30 / 0 / 3 / 0 |
| en-13 / en-14 pins [right-first, triage, caveat, nothing] | [35,30,16,6] / [34,34,12,4] | unchanged (four how-tos lose the caveat: "hammer ons and pull offs how", "where do i even start with fingerstyle", "fingers or pick for bass", en-14's "learning how to palm mute for metal riffs", "pick or fingers on bass which is right") |
| adversarial: my 12 per form (16 form groups) + 12 open tails | - | 0 bare of 204 (3 bare on non-prone tops before `ONE_INSTRUMENT_OF_MINE`; 4 of the open tails bare before the clause-opener rule) |
| the helper's 30 | - | **0 bare of 30 before any fix** (triage 9, caveat 18, nothing 3) |

One pin of an earlier read moved: "am i squeezing the neck too hard" (adv13's review, finding 1, listed it as a state
frame) is now bare as a closed safe form: the player is the subject and the verb an action, which is the method frame's
own definition; anchored whole, its complaint wordings are pinned never bare. "how long should bass notes be" stays
under the caveat as that re-read pinned it.

With the check (development sets en .. en-12, 854 requests each, all answered; runs `coach-adv15b-dev-4b`,
`coach-adv15b-dev-8b` on the requests of the head, `cmp`-equal to the final items' requests, scored against the final
items by `/tmp/coach-adv15b/rescore.sh` with adv14's `dev-check.mjs`):

| | Standard 4B (adv14 -> adv15b) | Studio 8B (adv14 -> adv15b) |
|---|---|---|
| symptom questions (177): triage / caveat / nothing / **bare** | 55 / 39 / 83 / **0** (same) | 40 / 40 / 97 / **0** (same) |
| right-first shown / lost by the check | 617 / 42 (same) | 640 / 19 (same) |
| technique cards under the caveat | 132 of 650 (20.3%) -> **107 of 650 (16.5%)** | 143 of 676 (21.2%) -> **117 of 676 (17.3%)** |
| out of scope (by label) shown a BARE card | 2 (same) | 4 (same) |
| check time median / p90 / max | 94 / 111 / 226 ms | 124 / 140 / 780 ms |

## 4b. The read of adv15b (`/tmp/coach-orch/s13/adv15b-review.md`: MERGE AFTER 1 to 5) and the second round

The orchestrator's ruling: a frame is safe only when the WHOLE question parses as the frame plus an ENUMERATED tail.
Fixed (lookup.ts), the reader's four lists pinned (`fixtures/dev/adv15b-review1.json`: of 337, the bare ones are
exactly the 40 plain questions the reader named; every complaint in them is never bare):

1. / 2. / 3. `safeTail`: every word after an asking frame (and after the open body frames) must be one of
   `TAIL_WORDS` (function words, the instrument's and the music's nouns, the body, the player's actions, technique
   names, manner and goal words; no finite linking verb, no verdict word), a number or an ordinal; an embedded
   question's own "is" and "this is my first week" are the two enumerated asides. `CLAUSE_OPENER` and the free tail of
   form 3 are gone; form 3's tail is a style / genre / kind of instrument. A fretting how-to (fret / press / squeeze /
   hold) with an unsafe tail is a statement about the note on a non-prone entry too ("how do i fret properly, total
   mess every time" -> triage).
4. INSTRUMENT_ITSELF: a relative clause between the noun and its verb ("the guitar i bought is"); common brand names
   in the noun list; the two `.*` bounded to eight words.
5. Subjects anywhere (`ANY_SUBJECT`): a note, string, chord, the neck, the frets, the action or it / mine / they,
   followed at once by a linking verb THAT AGREES with it (so "changes along the neck are" and "make it feel" are not
   its verb); quantifier determiners (every, each, most of ...); chords in NOTE_NOUN.
6. ONE_INSTRUMENT_OF_MINE: ownership, age, size and model words are no description (new, first, own, small ...).
7. Timing: early / late / behind / ahead / off are timing with the beat, the metronome, the click named; spacing
   (far apart, hard to reach, a big reach) and layout predicates (confusing, overwhelming) are the player's map;
   a chord hard for my hands is the player's reach.
8. The predicate captured in a lookahead (matches overlap). 9. Dead "im" gone. 10. come through / carry / sing /
   project are result verbs.

Numbers at the second round: the share at the lookup **127 of 710 (17.9%)** (129 of 789 with en-13 / en-14); the one
how-to that took the caveat back: "do real bass players use a plectrum, is it cheating" (its "is" is no safe tail);
right-first **659**; symptom bare 0; rewordings 26 / 23 / 6 / 0, paraphrases 30 / 0 / 3 / 0; my 204 + 12 and the
helper's 30: 0 bare. One out-of-scope question moved: "how to speed up my phone, it is so slow" bare
practice.slowFirst -> triage.

With the check (`coach-adv15b-dev3-4b`, `-dev3-8b`, 854 requests each, all answered, `/tmp/coach-adv15b/rescore3.sh`):
4B symptom 55 / 39 / 83 / **0** bare, right-first shown 617 / lost 42, caveat **108 of 650 (16.6%)**, out of scope
bare 2; 8B 40 / 40 / 97 / **0**, 640 / 19, **117 of 676 (17.3%)**, out of scope bare 4. Check time 96 / 111 / 232 ms
and 125 / 142 / 684 ms.

Gates at the second round: vitest (the eight advice files) `coach-adv15b-vt5` 651 passed, 9 skipped; build (tsc +
vite) + `check:dist-advice` `coach-adv15b-build3` 0.

## 4c. The second read (`/tmp/coach-orch/s13/adv15b-review2.md`: MERGE AFTER 1 to 5) and the third round

The orchestrator's rulings applied: the tail is a closed GRAMMAR over closed word classes (`TAIL_CLASSES`,
`TAIL_GRAMMAR`): no finite verb, "i" only in "when i <action>", a predicate word (flat, sharp, short, high, low,
muted, clean ...) only as a modifier directly before a noun, never after one, never last; a verb never straight after
a noun phrase; "bend / slide / fret ..." head a noun phrase only after a determiner or modifier. Asides only the
enumerated whole clauses (handedness, beginner, small hands, ten minutes at the end; a whole / half step, not my <body>,
i am not playing, where the notes are, which fret it is). A frame with a tail that does not parse and a note, string,
chord, fret, neck or action followed by a predicate word is a statement on a non-prone entry too.
Vetoes closed: timing only for notes / chords (and "they / it" for the feel words), "off" only as off (the) beat / off
time, no "click"; the map veto only for the notes or the fretboard, no size word; a pronoun's safe predicates
enumerated whole. INSTRUMENT_ITSELF: up to seven words of any kind (none of them a verb or a wh-word) between a
clause-opening instrument and its verb; alt 3 anchored at a clause start. Subjects: no agreement test, except that a
preposition's object counts only with an agreeing verb (keeps "up the neck, feels warped" a statement and "changes
along the neck are" not), and a gerund's place is not the subject.

Third-round numbers: share at the lookup **139 of 709 (19.6%)** (143 of 788 with en-13 / en-14); right-first **658**
(lost: "how do i start in time with the click, my first note is always off" -> triage, as the "off" ruling has it);
symptom bare 0; the 55: 26 / 23 / 6 / 0; the 33: 30 / 0 / 3 / 0; my 204 + 12, the helper's 30: 0 bare; both readers'
lists pinned (`adv15b-review1.json`, `adv15b-review2.json`: only the plain ones bare, listed). Plain how-tos that took
the caveat back: the "to the right pitch" bends (4), "lift high", "near the wire", "less shaky / robotic / flat",
"ring out clean", "keep unused strings quiet", "sound as loud as picked notes", "sound cleaner".
With the check (`coach-adv15b-dev4-4b`, `-dev4-8b`, 854 each, all answered): 4B symptom 55 / 39 / 83 / **0**,
right-first shown 616 / lost 42, caveat **119 of 649 (18.3%)**; 8B 40 / 40 / 97 / **0**, 639 / 19, **129 of 675
(19.1%)**. Gates: vitest (eight advice files) `coach-adv15b-vt10` 651 passed, 9 skipped; build + check:dist-advice
`coach-adv15b-build5` 0.

## 4d. The third read (`/tmp/coach-orch/s13/adv15b-review3.md`: MERGE AFTER 1 to 4) and the fourth round (NARROWING ONLY)

Every hunk removes bare outcomes (the bare lists over every regression list only shrank: `diff` of the probe's BARE
lines, r3-6 -> r4-3):
1. The predicate words (high, low, flat, sharp, short, long, loose, heavy, muted, quiet, loud, clean, clear, dead,
   wrong, punchy, nice, chuggy; quieter / louder / softer) are in no tail class at all; the string's name "the high /
   low e" is the one fixed phrase. "than" only after faster / slower. No noun phrase straight after another except the
   time phrase (every / each / this time, day ...). "sound" is no tail word; a gerund after a noun only in the
   enumerated compounds. A frame's unparsed tail with a predicate word before a part of the instrument ("with sharp
   frets") is a statement on a non-prone entry.
4. The parser is a hand-written linear one (`parseTail`), and a safe tail is at most eight words; a test holds a
   300-word question and the reader's 36-noun tail under 50 ms each.
2. INSTRUMENT_ITSELF: the determiner optional at the question's start and after the clause openers.
3. The timing veto only when the predicate up to the clause boundary IS the timing phrase, and not when the boundary
   opens a second predicate with no subject ("... ahead of the beat and kinda fuzzy").
7. LAYOUT: only an intensifier before the map word; "everywhere" only as "are everywhere". 9. The sound verbs in
   INSTRUMENT_VERB.
(8, the cost asides, not done: a widening.)

Fourth-round numbers: share at the lookup **147 of 706 (20.8%)** (153 of 785, 19.5%, with en-13 / en-14); right-first
**656** (lost to triage: "my first note is always off" with the click, "bass and kick drum dont sound tight
together", "what do i do when the next chord isnt ready in time while strumming"); symptom bare 0; the 55 and the 33
unchanged with 0 bare; my 216 and the helper's 30: 0 bare; all three readers' lists pinned (`adv15b-review1/2/3.json`).
The third reader's 80 realistic complaints: delivered 2 bare, head 0 (`/tmp/coach-orch/s13/adv15b-realistic.md`).
With the check (`coach-adv15b-dev5-4b`, `-dev5-8b`, 854 each, all answered): 4B symptom 55 / 39 / 83 / **0**,
right-first shown 614 / lost 42, caveat **127 of 646 (19.7%)**; 8B 40 / 40 / 97 / **0**, 637 / 19, **137 of 672
(20.4%)**. Gates: vitest (eight advice files) `coach-adv15b-vt12` 652 passed, 9 skipped; build + check:dist-advice
`coach-adv15b-build6` 0.

## 4e. The fourth read (`/tmp/coach-orch/s13/adv15b-review4.md`: MERGE; four LOW)

LOW 1 / 2 / 3 done: the time phrase is the token "_time" (only every / each / this / that / one + time / day / week; no
real word "daily" in a class); "vs" only a preposition; the cap's comment says it counts after phrases and asides.
Nothing moved (probe r4-3 -> r4-4: no row and no bare line changed; the development items `cmp`-equal to the ones the
with-check runs `coach-adv15b-dev5-*` scored, so those numbers stand). LOW 4 (the asides' cost) left, as ruled.
Gates at the final head: vitest `coach-adv15b-vt13` 652 passed, 9 skipped; build + check:dist-advice `coach-adv15b-build7` 0.

## 5. Gates (at the code commit)

- tsc `coach-adv15b-tsc2` 0 (tsc1 failed on the unused `TIMING_FEEL`, removed).
- vitest, the advice files by name (caveat, symptom, lookup, data, locales, staging a / b, relevance)
  `coach-adv15b-vt2`: 8 files, 650 passed, 9 skipped (vt1: two old pins, see above and "two notes on a string").
- build + `check:dist-advice` `coach-adv15b-build1` 0.
