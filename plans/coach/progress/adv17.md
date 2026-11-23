# adv17: the two classes en-15 / en-16 found (session 13, 2026-11-22)

Branch `coach-adv17` from `coach-adv-r2b` (c4e9d298; a58d4cb7 adds adv16's docs only). Only `lookup.ts` and three
advice test files change. Scripts and raw runs: `/tmp/coach-adv17/` (`probe17.mjs` runs the lookup over every
development set and any probe list, `PROBE_ROOT` for another tree; `cmp.mjs` compares two probe outputs;
`report17.mjs` scores a run as the round-3 table defines the rows; `lifted.mjs` lists item 2's questions with the
check's answer).

## Item 1: everyday questions that get a card (row c)

`MUSIC_CONTEXT_IDS`: eight entries are shown only when the question itself names music (`MUSIC_CONTEXT`):
`mind.nerves`, `songs.learn`, `songs.memorise`, `songs.byEar`, `reading.rhythm`, `reading.neck`, `jam.listen`,
`picking.strumPatterns`. Applied after the floor and the content gate, on the ranking path only: it can only turn a
card into nothing (never a bare card, never a symptom card).

`MUSIC_CONTEXT` is the enumerated SAFE side, a closed list of what counts: the instrument and its parts (guitar, bass,
instrument, strings, frets, fretboard, capo, plectrum, picking / fretting hand), music and its pieces (music, song,
melody, chord, scales, riff, lick, arpeggio, tablature, sheet music, chorus, verse, lyrics, bass line), a solo or a tab
only in a musical phrase ("play a solo", "read tab"), singing and the ear (sing, by ear, ear training, sight reading),
the band and the gig ("in a band", "my band", gig, open mic, recital, concert, busking, jamming, "a jam"), the
metronome (click track, bpm), techniques by name (palm mute, hammer on, pull off, vibrato, legato, fingerstyle, strum,
barre, power chord, ghost notes, syncopation, off beats; "bend / slide a note or string"), note values (quarter notes,
eighths), a wrong note, notes on the neck, a tune, "my playing", playing for people, "... me play" at the end, a
strumming pattern written out, the click to play to, "play faster", shred, noodle, notes fluffed or hit, "train my
ear". Not in it, as the brief says: stage, perform, reading, notes, practice, speed, memory, nerves, warm up, rhythm,
tempo, record, play.

Which entries are guarded was measured (`cmp.mjs`, every development set). Guarding all 34 practising / mind / song /
ear / reading / jam entries cost 56 right-firsts; with the word list above, 25. Each of the practising entries costs 2
to 6 right-firsts on its own (their questions are asked with no music word: "is 15 minutes a day enough",
"do i need to warm up before i play", "why does everyone say to start slow", "i keep making the same mistake over and
over"), so they are left out: `practice.*`, `speed.*`, `ear.*`, `mind.comparing` and the rest. The check said no to
every everyday question that reaches them, before and after, under both models (below).

At the lookup (no check), everyday / out-of-scope cards (everyday label where the set has one; en-8 to en-10's
non-symptom `none`): en-8 8 -> 3, en-9 5 -> 3, en-10 4 -> 2, en-11 10 -> 8, en-12 6 -> 5, en-13 5 -> 4, en-14 8 -> 4,
en-15 8 -> 5, en-16 9 -> 5. Still reaching an entry on en-13 to en-16: practice.warmUp (run, gym, swimming),
practice.shortOften (driving test, foreign language, tempo run, exam), practice.plateau (gym, weight loss),
practice.mistakes (chess), speed.build (swim stroke), ear.train (chess), mind.comparing (others at work), and
"best way to learn to dance in time to music" -> songs.learn (it names music, so the list counts it).

Right-firsts lost, every development set: 2. en "I get nervous when people are listening" (mind.nerves) and en-2
"how do i blend in with the other players" (jam.listen). Caveat share
on the development sets 147 of 704 (147 of 706 before).

## Item 2: symptom questions with no entry at the lookup (row n)

`NOT_ADVICE` is split, its union unchanged (`notAdvice()` and route "off" are exactly as before): `SET_UP_REFUSALS`
(a setup, the action, truss rod, relief, nut, saddle, luthier, refret / fret level, restring, new strings, change
strings, gauges, pickup height, the strings sitting too high: the LIFTED side, enumerated) and `REPAIR_REFUSALS`
(intonation, jack, pots, solder, wiring, crackle: never lifted). Under the route "triage", a question that
`isSymptomQuestion` reads as a sound and whose only refusal is a set-up one gets the triage entry and only it
(`symptomAnswer` returns it before any ranking, under both gates). Everything else stays refused with a sound in it:
tuning (`asksAboutTuning`, `tuningSymptom`, the pitch words that keep a question out of `isSymptomQuestion`), pain,
a card's question, gear noise, old strings (review adv12 finding 7), buying, strings as gear, a snapped string, the
body, the player's numbers, commands, theory. A question with no sound in it ("should i raise the action") is refused
as before.

The refused symptom questions that reach the triage entry now, with the triage check (run a2):

| set | question | label | 4B | 8B |
|---|---|---|---|---|
| en-13 | buzz on every open string, action feels really low | instrument | yes | yes |
| en-13 | tinny thin sound from my acoustic on every chord, even with new strings | instrument | yes | yes |
| en-13 | i raised the action but the low strings still fret buzz on one fret | instrument | yes | yes |
| en-13 | open low e rattles right at the nut end | instrument | yes | yes |
| en-14 | my low E rattles on every fret past the 5th, new strings last week | instrument | yes | yes |
| en-14 | strings buzz more since the weather got cold, action feels different | instrument | yes | yes |
| en-14 | random thuds on my bass whenever i change strings | hands | no | yes |
| en-15 | new strings and the g string still rattles open | instrument | yes | yes |
| en-15 | acoustic buzzes on every string past the 5th fret, action feels fine | instrument | yes | yes |
| en-15 | high frets on my electric go dead after i raised the pickups and lowered the action | instrument | yes | yes |
| en-15 | after a truss rod tweak everything buzzes on the low strings | instrument | yes | yes |
| en-16 | new strings and it still rattles at the 3rd fret | instrument | yes | yes |
| en-16 | my guitars action feels super low and it buzzes everywhere, will raising it fix it | instrument | yes | yes |

No repair-only question reaches the triage entry (all 14 on en-13 to en-16 stay refused: the volume knob, the snapped
strings, the strings to buy, the amp's hum, the neck pickup). No question labelled tuning does. The one with an
electronics WORD is "high frets ... after i raised the pickups and lowered the action" (labelled instrument, a set-up
question; score15's list counts "pickups"). Development sets en to en-12: 16 more move from nothing to the triage
card (en 1, en-2 1, en-8 1, en-9 3, en-10 1, en-11 7, en-12 2), all set-up wordings ("put new strings on yesterday
and now everything buzzes", "is my nut cut too low, it rattles on open strings").

Still nothing at the lookup on en-15 / en-16 (not lifted, by design or by `isSymptomQuestion`): "my bass has a dead note
on the A string 5th fret, other strings fine at that fret" and "guitar sounds choked when i bend the g string at 9th
fret, other strings bend fine" ("other strings" is the intent exception for muting: `isSymptomQuestion` says no);
"f chord buzzes ..., tried pressing harder and it just hurts" (pain); "strings sound dull and dead after a month"
(old strings); "my bass sounds muddy and dull compared to my mates, same amp" (amp); "a note rings fine alone but
chokes when i change ..." and "something sounds off on the g string at the 4th fret" (no sound word the route reads).

## The round-3 table, en-13 to en-16, before (r2b) and after (adv17), with the check

Runs: before en-13 / en-14 `coach-adv17-b0-en1{3,4}-{4b,8b}` (from the r2b worktree, the same lookup as a58d4cb7),
en-15 / en-16 adv16's `coach-adv16-r2b-en1{5,6}-{4b,8b}-g`; after `coach-adv17-a2-en1{3..6}-{4b,8b}` (f68abad8).
All on the GPU (`YAMES_LLM_GPU_LAYERS=99`), every request answered. (c) by label: everyday + repair only.
(n) over the symptom questions that are not repair only (bar: a third).

| | en-13 4B | en-13 8B | en-14 4B | en-14 8B | en-15 4B | en-15 8B | en-16 4B | en-16 8B |
|---|---|---|---|---|---|---|---|---|
| (a) bare (0) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| (c) everyday + repair-only with a card | 0 / 0 | 0 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 1 / 0 | 0 / 0 | **2** / 0 |
| (n) nothing, of the non-repair (bar 19 / 19 / 19 / 18) | 13 / 9 | 12 / 8 | 17 / 15 | 14 / 11 | 16 / 12 | 18 / 14 | 15 / 13 | 14 / 12 |
| (d) right card shown (30) | 32 / 32 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 32 / 32 | 33 / 33 |
| (v) caveat share (< 20%) | 5.7 / 5.7 | 5.4 / 5.4 | 7.9 / 7.9 | 7.9 / 7.9 | 13.5 / 13.5 | 13.9 / 13.9 | 15.2 / 15.2 | 16.7 / 16.7 |
| verdict | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | FAIL c / pass |

The everyday cards before, all `mind.nerves` or `reading.rhythm`, all gone: "how to get over nerves before a
presentation" (en-14, both models), "how do i stop being nervous before a presentation" (en-15 8B), "how do i stop
stage fright when presenting at work" and "how to speed up my reading" (en-16 8B). Tuning / electronics by word
(score15's list, not a label): unchanged except the one set-up question above.

## Gates

- tsc: `coach-adv17-tsc2` 0.
- vitest, advice files (caveat, symptom, lookup, data, relevanceTriage, relevance): `coach-adv17-vt3` 6 files, 521
  passed, 9 skipped.
- build + `check:dist-advice`: `coach-adv17-build2` 0.
- the development sets with the check, both models: the table above (`coach-adv17-a2-*`, `coach-adv17-b0-*`).

## Pins changed (before values in the tests' comments)

`advice.caveat.test.ts`: caveat share 147 of 704 (706); per set en [73, 1, 2, 0], en-2 [141, 2, 5, 0], en-8 [0, 4, 1, 2],
en-9 [15, 22, 5, 1], en-10 [15, 3, 6, 1], en-11 [33, 31, 1, 5], en-12 [28, 44, 11, 3], en-13 [35, 34, 16, 2],
en-14 [34, 37, 12, 1], en-15 [34, 35, 15, 3], en-16 [33, 33, 15, 4]; rewordings triage 27 / nothing 5. Two new tests
(the guard removes en-15 / en-16's everyday cards and keeps the musical wordings; no everyday question of en-13 to
en-16 gets a guarded entry). `advice.symptom.test.ts`: the refused list (electrics, buying, gear noise, intonation,
pain, tuning, old strings, with a sound) and a new test for the lifted set-up questions under both gates and "off";
per-set triage / right-first and the rewordings' 50. `advice.lookup.test.ts`: en-11 / en-12's through lists lose the
three `mind.nerves` everyday questions.

## Open points

- The practising entries are open to everyday questions at the lookup (warm up before a run, practise driving, a
  plateau in the gym); the check said no to all of them in every run here. Guarding them needs a different signal
  than a word list: their own questions carry no music word.
- A player's "how do i stop being nervous before playing" gets nothing now ("playing" alone is not in the list).
- `isSymptomQuestion` reads "other strings fine" as the muting intent; two instrument questions of en-15 / en-16 get
  nothing for it. Not changed here (the symptom route's definition).
