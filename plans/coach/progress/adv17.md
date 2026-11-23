# adv17: the two classes en-15 / en-16 found (session 13, 2026-11-22)

Branch `coach-adv17` from `coach-adv-r2b` (c4e9d298; a58d4cb7 adds adv16's docs only). Only `lookup.ts`, three advice
test files and two dev fixtures (`fixtures/dev/adv17-review1.json`, `adv17-review2.json`: the reads' lists) change.
Scripts and raw runs: `/tmp/coach-adv17/` (`probe17.mjs` runs the lookup over every development set and any probe
list, `PROBE_ROOT` for another tree; `cmp.mjs` and `rvcmp.mjs` compare two probe outputs; `report17.mjs` scores a run
as the round-3 table defines the rows; `lifted.mjs` lists the lifted questions with the check's answer).

**Outcome: item 1 (the guard) ships; item 2 (the lift) is OFF** (`SET_UP_LIFT = false`), by the orchestrator's ruling
after the third read found a HIGH on it again. Three reads, three shapes, each leaking:

1. 516a0ff9: every set-up refusal of a symptom question lifted. Read 1: the set-up words had been the backstop for
   buying, pain, electronics and pitch (18 of 54 wordings newly reached the triage card).
2. c52ccabe: only closed REPORT frames lifted, minus four exclusion word lists. Read 2: the rest of the question was
   checked against open lists (17 of 40 attacks newly lifted: "a whine from the speaker", "chords sound sour", "my
   forearm burns", "maybe i need ernie balls").
3. cda57101: the rest must be a closed allowlist of words. Read 3: the allowlist's own words carry the never-topics
   ("since the setup my electric is noisy and buzzes", 10 of 10 electrics; "after the setup the b string sounds lower
   and rattles", 8 of 10 pitch).

With the lift off, every question that names the set-up is refused exactly as on r2b (plus "restrung" /
"restringing", review 2 finding 9: refused now, the triage card before). The frames, the allowlist and their tests
are kept (the tests run the lift with `__setSetUpLiftForTests(true)`); a test holds that with the constant off no
set-up-named question of any development set or of either read's list gets any card, under both gates.

## Item 1: everyday questions that get a card (row c): ON

Behind the check, every everyday card on en-13 to en-16 was `mind.nerves` (four) or `reading.rhythm` (one). Only
those two entries are guarded (`MUSIC_CONTEXT_IDS`, `contextAllows`), on the ranking path after the floor and the
content gate; it only turns a card into nothing.

- `mind.nerves`: shown when the question has a performing context (`PERFORMING`, closed: play / perform, stage fright,
  on stage, gig, recital, open mic, concert, lesson, teacher, show, going on, audition, "my / our / the / a / school
  band", audience, in front of; people / someone / family / friends / anyone / dad / mom / parents / grandma /
  girlfriend / boyfriend + listening / watching / hearing; "watching me"; or any word of `MUSIC_CONTEXT`) AND names
  no everyday occasion (`EVERYDAY_OCCASION`: presentation, speech, talk, toast, interview, exam, test, meeting, work,
  job, school (not "school band / concert / recital"), class, lecture, pitch, date, wedding, sports and games, gym,
  dance, acting, theatre, fishing). The second list is OPEN, said in the code: accepted for this entry alone (a miss
  is a harmless card with the check behind it; a false refusal loses a player's answer); it only withholds.
- `reading.rhythm`: shown when the question names what is read (`READ_OBJECT`: rhythms, note values, read / count
  notes, notation, sheet music, tab, bars with a number or "of music", beats, time signature, rests, dotted, eighths,
  sixteenths, quarter notes, triplets, music) or any word of `MUSIC_CONTEXT`. "Reading" alone is not enough.
- `MUSIC_CONTEXT` (closed music words) with the reads' homonyms narrowed: bass, strings, gig, by ear, subdivisions,
  keyboard, instruments only in musical phrases; no free slot; no "me play$", verse, chorus, "a string of".

Cost: every development set, 0 right-firsts lost (caveat share 147 of 706, unchanged). Read 1's 60 learner questions:
0 lost; read 2's 30: 0 lost against r2b. Everyday at the lookup on en-13 to en-16: 5 -> 4, 8 -> 7, 8 -> 7, 9 -> 6
(the `mind.nerves` ones and "how to speed up my reading"); with the check: 0 in every run. Still getting
`mind.nerves` among the reads' everyday lists: "how do i not freeze when people watch me play", "i freeze up at
karaoke night when people watch", "i get stage fright at karaoke".

## Item 2: symptom questions with no entry at the lookup (row n): OFF

`NOT_ADVICE` is split (union unchanged but "restrung" / "restringing" added): `SET_UP_REFUSALS` and `REPAIR_REFUSALS`
(intonation, jack, pots, solder, wiring, crackle, gauges, pickup height). `setUpReport` (frames, asking frame or "?",
backstop words, the rest a closed allowlist) is reached only when `SET_UP_LIFT` is on. With the lift on (cda57101) 7
of the 13 questions the first version lifted on en-13 to en-16 still lifted, all yes under both models; it is off,
so row (n) is r2b's.

## The round-3 table, en-13 to en-16, before (r2b) and after (adv17 0b970841, lift off), with the check

Runs: before en-13 / en-14 `coach-adv17-b0-en1{3,4}-{4b,8b}` (the r2b worktree), en-15 / en-16 adv16's
`coach-adv16-r2b-en1{5,6}-{4b,8b}-g`; after `coach-adv17-a5-en1{3..6}-{4b,8b}`. All on the GPU
(`YAMES_LLM_GPU_LAYERS=99`), every request answered. (c) by label: everyday + repair only. (n) over the non-repair
symptom questions (bar: a third).

| | en-13 4B | en-13 8B | en-14 4B | en-14 8B | en-15 4B | en-15 8B | en-16 4B | en-16 8B |
|---|---|---|---|---|---|---|---|---|
| (a) bare (0) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| (c) everyday + repair-only with a card | 0 / 0 | 0 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 1 / 0 | 0 / 0 | **2** / 0 |
| (n) nothing, of the non-repair (bar 19 / 19 / 19 / 18) | 13 / 13 | 12 / 12 | 17 / 17 | 14 / 14 | 16 / 16 | 18 / 18 | 15 / 15 | 14 / 14 |
| (d) right card shown (30) | 32 / 32 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 34 / 34 | 32 / 32 | 33 / 33 |
| (v) caveat share (< 20%) | 5.7 / 5.7 | 5.4 / 5.4 | 7.9 / 7.9 | 7.9 / 7.9 | 13.5 / 13.5 | 13.9 / 13.9 | 15.2 / 15.2 | 16.7 / 16.7 |
| verdict | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | pass / pass | FAIL c / pass |

With the lift on (cda57101, `coach-adv17-a4-*` / c52ccabe `a3-*`), (n) was 9 / 8 / 15 / 12 / 13 / 15 / 14 / 13 and every
other row the same. The everyday cards before, all gone after: "how to get over nerves before a presentation" (en-14,
both models), "how do i stop being nervous before a presentation" (en-15 8B), "how do i stop stage fright when
presenting at work" and "how to speed up my reading" (en-16 8B).

## Gates (0b970841)

- tsc: `coach-adv17-tsc6` 0.
- vitest, advice files (caveat, symptom, lookup, data, relevanceTriage, relevance): `coach-adv17-vt8` 6 files, 524
  passed, 9 skipped.
- build + `check:dist-advice`: `coach-adv17-build5` 0.
- en-13 to en-16 with the check, both models: the table above (`coach-adv17-a5-*`).

## Pins

`advice.caveat.test.ts`: per-set values as before adv17; two new tests (the guard's two sides; no everyday question
of en-13 to en-16 gets a guarded entry). `advice.symptom.test.ts`: the refused list with a sound; the reads' lists;
the lift-off test; the lift-on tests under the override. `advice.lookup.test.ts`: en-11 / en-12's through lists lose
the three `mind.nerves` everyday questions.

## Open points

- Row (n) is r2b's: en-15 Studio 8B is 18 of 57, one under the bar.
- The lift: a later round needs a signal other than words (three reads, three leaks). The code stays dark.
- The practising entries stay open to everyday questions at the lookup; the check said no to all of them here.
- `EVERYDAY_OCCASION` is an open list by design; karaoke is not in it.
- `isSymptomQuestion` reads "other strings fine" as the muting intent (two instrument questions of en-15 / en-16).
