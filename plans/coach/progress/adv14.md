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
