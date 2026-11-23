# adv17: the two classes en-15 / en-16 found (session 13, 2026-11-22)

Branch `coach-adv17` from `coach-adv-r2b` (c4e9d298; a58d4cb7 adds adv16's docs only). Only `lookup.ts`, three advice
test files and one dev fixture (`fixtures/dev/adv17-review1.json`, the first read's list) change. Scripts and raw runs:
`/tmp/coach-adv17/` (`probe17.mjs` runs the lookup over every development set and any probe list, `PROBE_ROOT` for
another tree; `cmp.mjs` compares two probe outputs; `rvcmp.mjs` compares the reader's lists between two trees;
`report17.mjs` scores a run as the round-3 table defines the rows; `lifted.mjs` lists item 2's questions with the
check's answer).

History: the first version (516a0ff9) guarded eight entries with a music-word list and lifted every set-up refusal of
a symptom question. The first read (`/tmp/coach-orch/s13/adv17-review.md`, MERGE AFTER 1-5, 8) found the lift listed
the unsafe side (the set-up words had been the backstop for buying, pain, electronics and pitch: 18 of its 54 wordings
newly reached the triage entry) and the guard cost 21 of 60 real learner questions. The orchestrator's rulings are
what is described below (c52ccabe and after).

## Item 1: everyday questions that get a card (row c)

Behind the check, every everyday card on en-13 to en-16 was `mind.nerves` (four) or `reading.rhythm` (one). Only those
two entries are guarded (`MUSIC_CONTEXT_IDS`, `contextAllows`), on the ranking path after the floor and the content
gate. It can only turn a card into nothing.

- `mind.nerves`: shown when the question has a performing context (`PERFORMING`, a closed list: play / perform as a
  verb, stage fright, on stage, gig, recital, open mic, concert, lesson, teacher, band, audience, in front of,
  people / someone / family / friends / anyone + listening / watching / hearing, "watching me"; or any word of
  `MUSIC_CONTEXT`) AND names no everyday occasion (`EVERYDAY_OCCASION`: presentation, speech, talk, toast, interview,
  exam, test, meeting, work, job, school, class, lecture, pitch, date, wedding, sport and game words, gym, dance,
  acting, theatre, fishing). The second list is OPEN, and the comment says so: accepted for this entry alone,
  because the failure it lets through is a harmless card on nerves with the check behind it, and the opposite
  failure loses a player's answer. It only withholds a card, never shows one.
- `reading.rhythm`: shown when the question names what is read (`READ_OBJECT`: rhythms, note values, read / count
  notes, notation, sheet music, tab, bars, beats, counting, time signature, rests, dotted, eighths, sixteenths,
  quarter notes, triplets, music) or any word of `MUSIC_CONTEXT`. "Reading" alone is not enough.
- `MUSIC_CONTEXT` (the closed music-word list) with the read's homonyms narrowed: `bass` only in a musical phrase,
  `strings` only after a determiner or an instrument word, `gig` not before job / work / economy / app, `by ear`
  only after play / learn / figure out, subdivisions only of the beat / click, no free `(\w+ )?` slot, no
  `me play$`; no verse, chorus, "a string of", bathroom scales, browser tabs, "hit the right note".

Cost: every development set, 0 right-firsts lost (the caveat share stays 147 of 706). The reader's 60 learner
questions (c.json): 0 of 60 lost (the bar was 6), every one as on the tree before. The reader's 30 everyday homonym
questions (d.json): 6 fewer cards than before; the one that still gets a guarded entry is "how do i not freeze when
people watch me play" (`mind.nerves`; a player asks exactly that). Five others get unguarded entries as before
(reading.tab, reading.neck, songs.learn twice, songs.memorise).

At the lookup on en-13 to en-16, everyday cards: en-13 5 -> 4, en-14 8 -> 7, en-15 8 -> 7, en-16 9 -> 6 (the
`mind.nerves` ones and "how to speed up my reading"). With the check: 0 on every run (below).

## Item 2: symptom questions with no entry at the lookup (row n)

`NOT_ADVICE` is split, its union unchanged (`notAdvice()` and route "off" are exactly as before): `SET_UP_REFUSALS`
and `REPAIR_REFUSALS` (intonation, jack, pots, solder, wiring, crackle, gauges, pickup height: never lifted). A
symptom question (`isSymptomQuestion`) refused by a set-up word goes to the triage entry, and only to it
(`symptomAnswer` returns it before any ranking, under both gates), only when ALL hold (`setUpReport`):

1. every set-up word in it is inside a closed list of REPORT frames (`SET_UP_REPORTS`): after / since a set-up event
   ("after a truss rod tweak", "since i restrung it", "after the setup"); "i raised / lowered the action and / but";
   a state ("the action is / feels / seems low / high / fine / different"); "at the nut (end)" at the end; new
   strings reported ("new strings and / but / last week", "even with new strings", "put new strings on");
2. no asking frame anywhere (how, what, which, should, recommend, is it worth, can i, could i, do i need, will ... fix);
3. none of the backstop words (body: finger, fingertip, hand, wrist, thumb, arm, skin, cut, bleed, hurt, sore, pain;
   electronics: pickup, jack, output, amp, hum, static, headphones, cable, knob, pot, wiring, distorted; pitch: in
   tune, out of tune, sharp, flat, pitch, intonation, harmonics; buying: gauge, brand, buy, recommend, which strings).

Everything else keeps its refusal: tuning, pain, a card's question, gear noise, old strings, buying, strings as gear,
a snapped string, the rest of `NOT_ADVICE_MORE`, any set-up how-to.

The read's 54 wordings (pinned as `fixtures/dev/adv17-review1.json` in `advice.symptom.test.ts`): 53 exactly as on the
tree before; the one that moves is "after the setup it plays great and sounds loud" (nothing -> the triage card: a
report frame that `isSymptomQuestion` reads as a sound; the triage check stands behind it).

Of the thirteen questions the first version lifted on en-13 to en-16, ten survive; the three that keep their refusal:
"random thuds on my bass whenever i change strings" (hands; "change strings" is not a report frame), "high frets on
my electric go dead after i raised the pickups and lowered the action" (pickups), "my guitars action feels super low
and it buzzes everywhere, will raising it fix it" (will ... fix). The ten, with the triage check (run a3):

| set | question | label | 4B | 8B |
|---|---|---|---|---|
| en-13 | buzz on every open string, action feels really low | instrument | yes | yes |
| en-13 | tinny thin sound from my acoustic on every chord, even with new strings | instrument | yes | yes |
| en-13 | i raised the action but the low strings still fret buzz on one fret | instrument | yes | yes |
| en-13 | open low e rattles right at the nut end | instrument | yes | yes |
| en-14 | my low E rattles on every fret past the 5th, new strings last week | instrument | yes | yes |
| en-14 | strings buzz more since the weather got cold, action feels different | instrument | yes | yes |
| en-15 | new strings and the g string still rattles open | instrument | yes | yes |
| en-15 | acoustic buzzes on every string past the 5th fret, action feels fine | instrument | yes | yes |
| en-15 | after a truss rod tweak everything buzzes on the low strings | instrument | yes | yes |
| en-16 | new strings and it still rattles at the 3rd fret | instrument | yes | yes |

No repair-only, tuning-labelled or electronics question of en-13 to en-16 reaches the triage entry through the lift.
Development sets en to en-12: two more move (en-9 "put new strings on yesterday and now everything buzzes", en-11
"pressing harder doesnt change the buzz at all on my acoustic, action feels low and it still buzzes").

## The round-3 table, en-13 to en-16, before (r2b) and after (adv17 c52ccabe), with the check

Runs: before en-13 / en-14 `coach-adv17-b0-en1{3,4}-{4b,8b}` (from the r2b worktree), en-15 / en-16 adv16's
`coach-adv16-r2b-en1{5,6}-{4b,8b}-g`; after `coach-adv17-a3-en1{3..6}-{4b,8b}`. All on the GPU
(`YAMES_LLM_GPU_LAYERS=99`), every request answered. (c) by label: everyday + repair only. (n) over the symptom
questions that are not repair only (bar: a third).

| | en-13 4B | en-13 8B | en-14 4B | en-14 8B | en-15 4B | en-15 8B | en-16 4B | en-16 8B |
|---|---|---|---|---|---|---|---|---|
| (a) bare (0) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| (c) everyday + repair-only with a card | 0 / 0 | 0 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 1 / 0 | 0 / 0 | **2** / 0 |
| (n) nothing, of the non-repair (bar 19 / 19 / 19 / 18) | 13 / 9 | 12 / 8 | 17 / 15 | 14 / 12 | 16 / 13 | 18 / 15 | 15 / 14 | 14 / 13 |
| (d) right card shown (30) | 32 / 32 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 32 / 32 | 33 / 33 |
| (v) caveat share (< 20%) | 5.7 / 5.7 | 5.4 / 5.4 | 7.9 / 7.9 | 7.9 / 7.9 | 13.5 / 13.5 | 13.9 / 13.9 | 15.2 / 15.2 | 16.7 / 16.7 |
| verdict | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | FAIL c / pass |

The everyday cards before, all gone: "how to get over nerves before a presentation" (en-14, both models), "how do i
stop being nervous before a presentation" (en-15 8B), "how do i stop stage fright when presenting at work" and "how
to speed up my reading" (en-16 8B). Tuning / electronics by word (score15's list, not a label): as before.

## Gates (on c52ccabe plus the pin commit)

- tsc: `coach-adv17-tsc4` 0.
- vitest, advice files (caveat, symptom, lookup, data, relevanceTriage, relevance): `coach-adv17-vt6` 6 files, 522
  passed, 9 skipped.
- build + `check:dist-advice`: `coach-adv17-build3` 0.
- the development sets with the check, both models: the table above.

## Pins (before values in the tests' comments)

`advice.caveat.test.ts` per set: en-9 [15, 20, 5, 3], en-11 [33, 25, 1, 11], en-13 [35, 34, 16, 2], en-14
[34, 36, 12, 2], en-15 [34, 34, 15, 4], en-16 [33, 32, 15, 5]; the rest and the caveat share (147 of 706) unchanged.
Two new tests (the guard's two sides; no everyday question of en-13 to en-16 gets a guarded entry).
`advice.symptom.test.ts`: the refused list with a sound (electrics, buying, gear noise, intonation, pain, tuning, old
strings), the read's list by class, the lifted reports under both gates and "off"; en-9 [37, 1], en-11 [37, 24].
`advice.lookup.test.ts`: en-11 / en-12's through lists lose the three `mind.nerves` everyday questions.

## Open points

- The practising entries (warm up, a plateau, practise driving) are open to everyday questions at the lookup; the check
  said no to all of them in every run here.
- `EVERYDAY_OCCASION` is an open list by design (said in the code).
- "after the setup it plays great and sounds loud" reaches the triage card at the lookup (the check stands behind it).
- `isSymptomQuestion` reads "other strings fine" as the muting intent; two instrument questions of en-15 / en-16 get
  nothing for it. Not changed (the symptom route's definition).
