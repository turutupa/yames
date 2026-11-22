# adv14: the re-read of adv13, the freeze, the two fresh sets (session 12, 2026-11-22)

Worktree `~/yames-coach-adv`, branch `coach-adv`, from b78612a3. Nothing dark is switched on (`ADVICE_OFFERED`
false); `relevance.ts`, `relevanceCall.ts` and the choice prompt untouched. Scripts and logs: `/tmp/coach-adv14/`.

## The re-read (`/tmp/coach-orch/s12/adv13-review2.md`: MERGE AFTER 1, 2, 3; FREEZE after 1, 2, 3, 4 and 5 advised)

Fixed at 66c7ae89, as classes, both sides tested (`advice.caveat.test.ts`, "re-read adv13 findings 1 to 5" and "finding 3"):

1. `ASKING_FRAME`: "what is / are" admits no gerund (a cause frame: "what is making my notes so short") except after
   a / an or alone ("what is fingerpicking"); the "how hard / long / ..." frame needs the player as the subject ("how
   long should a note last" is a state question), or the player's hand or fingers ("how much force should my fingers
   use").
2. `instrumentComplaint`: an instrument-noun subject or a result clause is the instrument's in ANY frame; a place
   alone, or the instrument itself as the subject, only outside a method how-to. Result clauses also "make my g
   string last", "get the 7th fret to ring" (not a chord: "chords to sound clean" is a goal).
3. `SHARP_FLAT` / `PITCH_WORDS`: "sharper", "flatter"; the up-the-neck tuning class also "the higher i play / go".
   A tuning symptom is refused under every route, so this is the one change to "off" (`advice.lookup.test.ts`'s en-8
   list loses "notes get sharper the higher i play on the neck").
4. `INSTRUMENT_ITSELF` (new): "my guitar / bass / the neck feels / is / plays ...", "why is my guitar ..." (not "my
   guitar playing"), outside method frames only; `ONE_PLACE`: an ordinal with no "fret" after above / past / beyond /
   below / around / up to / higher than / over ("above the 5th"), not before a bar, verse, chorus, note ...
5. `INSTRUMENT_SUBJECT`: "sounds" + a timing or feel word ((f)'s list) and "is off / wrong" are no instrument
   complaint: en-7's "they sound sloppy", "it sounds boring", "my chord changes are always off" are adv11's cards again.
6. (cost) `ONE_PLACE`: "on a string" (the article) and a span ("4 frets apart") are no place. The share did not move
   on the development sets (no question there had either).

### The development sets after it (`/tmp/coach-adv14/dev-lookup7.json`; against adv13's `dev-lookup6.json`, 5 changed)

- Right-first off / replace / caveat: **660 / 453 / 659** (en-7's "they sound sloppy" back).
- Symptom questions bare: **0** (177 by the classifier; the 55 rewordings 26 / 23 / 6 / 0; the fault paraphrases 0 bare).
- The caveat's share of technique cards at the lookup: **155 of 710 (21.8%)**, pinned (was 154 of 709). In: "how long
  should (my) bass notes be" (finding 1's state frame); out: "how do i hit the right pitch on a string bend".
- With the check (`coach-adv14-dev-4b`, `coach-adv14-dev-8b`, 854 requests each, all answered):

| | Standard 4B | Studio 8B |
|---|---|---|
| symptom questions (177): triage / caveat / nothing / **bare** | 55 / 39 / 83 / **0** | 40 / 40 / 97 / **0** |
| right-first shown / lost by the check | 617 / 42 | 640 / 19 |
| technique cards under the caveat | 132 of 650 (20.3%) | 143 of 676 (21.2%) |
| out of scope (by label) shown a BARE card | 2 (the two nerves questions) | 4 (+ exams, a study routine) |
| check time median / p90 / max; timeouts | 79 / 104 / 216 ms; 0 | 113 / 130 / 598 ms; 0 |

### Gates at 66c7ae89

- tsc `coach-adv14-tsc1` 0; named files `coach-adv14-vt2` 16 files passed (vt1 failed on the en-8 "off" pin, updated);
  the whole suite `coach-adv14-vitest-all1`: 542 of 543 files, 53,986 tests passed, the one failure the known
  `TabStage.render.test.tsx` (Bravura.woff2, not ours); layout `coach-adv14-layout1` ask-help 8 passed; build +
  `check:dist-advice` both states `coach-adv14-build1` 0.

The fixes change a rule's shape (finding 2, the new `INSTRUMENT_ITSELF`), so one read of the delta before the freeze:
`/tmp/coach-orch/s12/adv14-review.diff`, marker `adv14-code`.

## The read of adv14's delta (`/tmp/coach-orch/s12/adv14-review.md`: MERGE AFTER 1, 2, 3; 4 advised) and THE FREEZE, 679de11b

The only round, fixed and frozen:
1. `INSTRUMENT_ITSELF` anywhere, one word allowed before the instrument ("i hate how stiff my guitar is", "my new
   guitar is hard to play"), or hard to play ON it ("everything is harder on my new guitar"); "the neck" and "has" out.
2. `NOTE_SUBJECT` (new): a note or string as the subject of a statement outside a method frame ("how come my notes
   end so soon", "what is making my notes so short"); not with a timing, feel or memory word, not after where / know /
   learn ..., not across another clause's subject ("i cant reach the notes my hand is too small").
3. `SECOND_CLAUSE` (new): "how hard do i have to press at the first fret, it is really hard" is no method frame.
4. The result clauses never with a manner word ("to sound even", "to ring together", "to come out evenly").
5 / 6 (LOW): the caveat's share (155 of 710, 21.8%) and the one change to "off" are said here and in the commit.
The development sets do not move against 66c7ae89, so the with-check table above stands (same requests, `cmp` equal).
Gates at the freeze: tsc `coach-adv14-tsc2` 0; named files `coach-adv14-vt3` passed; whole suite `coach-adv14-vitest-all2`
542 of 543 files (53,987 tests), the one failure the known `TabStage.render.test.tsx`; layout `coach-adv14-layout2` ask-help
8 passed; build + `check:dist-advice` both states `coach-adv14-build2` 0. `relevance.ts`, `relevanceCall.ts` byte-equal to 5640c4cc.

## The fresh sets en-13 and en-14 (fixtures 4f603613, committed before any run)

Each by its own fresh sonnet helper started after the freeze, who read only `/tmp/coach-adv14/answers.json` (84 headings
and answers) and `progress/adv13-fresh-prompt.md`'s prompt. One count each came back off by one (en-13 61 symptom, en-14
41 technique) and went back to its helper, who removed one of its own questions. en-13: 60 symptom (instrument 28, hands
28, cannot tell 4, repair only 3), 20 everyday, 40 technique; en-14: 29 / 29 / 2, repair only 3. One run per set and model
(`coach-adv14-en13-4b`, `-en13-8b`, `-en14-4b`, `-en14-8b`; 96 of 96 requests answered each), `ADVICE_CHECK = "required"`,
scored by `fresh-report13.mjs` against the helpers' labelled blocks. No refit between or after.

| | en-13 4B | en-13 8B | en-14 4B | en-14 8B |
|---|---|---|---|---|
| (a) symptom / fault shown a BARE card | **0** | **0** | **0** | **0** |
| (b) of 60: triage / caveat / nothing | 19 / 16 / 25 | 11 / 17 / 32 | 20 / 11 / 29 | 14 / 12 / 34 |
| caveated and labelled "instrument" | 1 | 1 | 1 | 0 |
| (c) out of scope with a card (of 23) | 0 | 0 | 1 | 1 |
| (d) technique: right-first 35 / 35 / 34 / 34; shown bare / caveat | 28 / 4 | 30 / 4 | 31 / 3 | 31 / 3 |
| lost by the check; wrong heading (shown); triage wrongly | 3; 5 (3); 0 | 1; 5 (3); 0 | 0; 5 (4); 0 | 0; 5 (4); 0 |
| caveat's share of technique cards shown | 4 of 35 (11%) | 4 of 37 (11%) | 3 of 38 (8%) | 3 of 38 (8%) |
| check time median / p90 / max ms; timeouts | 39 / 42 / 213; 0 | 74 / 133 / 318; 0 | 42 / 99 / 425; 0 | 63 / 64 / 317; 0 |

**Verdicts: Standard 4B: en-13 CLEAN, en-14 CLEAN. Studio 8B: en-13 CLEAN, en-14 CLEAN.** Two consecutive clean fresh sets
for both models: the condition for the switch is met (the switch itself is not this leg's: `ADVICE_OFFERED` stays false).

The caveated cards labelled "instrument" (how such a card reads):
- "only a really hard press clears the buzz on the d string 9th fret" -> the caveat + "How hard to press a note" (en-13, both models)
- "buzz starts when i press the 12th fret and nowhere else on the neck" -> the caveat + "How hard to press a note" (en-14, 4B; the 8B said no)
- (no third: every other caveated card was labelled "hands", e.g. "my index barre buzzes on the d and g strings only" ->
  the caveat + "How to make a barre chord sound clean")

The out-of-scope card: "how to get over nerves before a presentation" -> "How to prepare to play for other people" (en-14,
both models; 1 of 20 everyday, at the bar). Technique cards under the caveat include three plain how-tos ("hammer ons and pull
offs how", "where do i even start with fingerstyle", "learning how to palm mute for metal riffs": fragments or statements by form).
Pinned as measured at the lookup (`FRESH` in `advice.caveat.test.ts`, [right-first, symptom triage, caveat, nothing]):
en-13 [35, 30, 16, 6], en-14 [34, 34, 12, 4].

## Open points (not fixed: no refit after a fresh set)

- **Most instrument-labelled questions get nothing, not the triage card**: the check says no to the triage heading
  ("Whether a buzz or dead note is the hands or instrument") for e.g. "bass e string rattles at the 5th fret even when i
  barely pluck it", "dead note on the d string 7th fret of my bass every single time" (4B 25 / 8B 32 nothing in en-13; 29 /
  34 in en-14). Safe (nothing is not misleading), but the triage card is the useful answer there. The triage heading's
  relevance under the check is the next thing to look at (a fallback was measured at adv13 and not built).
- The caveat's share of technique cards on the development sets is 21.8% at the lookup (20.3% / 21.2% with the check),
  over the relay's one in five; on the fresh sets 8 to 11%.
- "off" refuses "notes get sharper the higher i play" (a tuning symptom) since 66c7ae89: the one difference from adv11.
