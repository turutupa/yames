# adv13: the gate keeps the specific entry, under the instrument caveat (session 12, 2026-11-22)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from adv12's head 5640c4cc. Logs and scripts:
`/tmp/coach-adv13/`. `ADVICE_OFFERED` stays false; `relevance.ts` and `relevanceCall.ts` untouched (the check's
prefix, examples, grammar and deadline byte-equal); the choice prompt untouched.

## What changed

- `SYMPTOM_GATE: "caveat" | "replace"` (`lookup.ts`), ships "caveat". "replace" is adv12 exactly: the eval's
  `--symptom-gate replace` reproduced adv12's `items-tri2/items.json` byte for byte (before the one classifier
  change below); `advice.symptom.test.ts` runs every adv12 pin under "replace". `SYMPTOM_ROUTE = "off"` is still
  adv11 (`advice.lookup.test.ts`), whatever the gate says.
- Who gets what (`adviceFor`, `symptomAnswer`, `withCaveat`):
  - a symptom question (the word route): a set-up fault class (`SET_UP_FAULTS`, the guard "off" would apply), no
    entry over the floor / through the content gate, or a top entry that is not prone: **the triage card**; a
    prone top entry: **that entry under the caveat**;
  - a non-symptom question whose top entry is prone and that is not a close restatement: **that entry under the
    caveat** (adv12: triage);
  - a close restatement of a prone entry's own how-to: the entry bare (as adv12);
  - everything else: unchanged (a test: 0 moved against "replace" and against "off").
  - Only the top entry is shown. The triage entry never carries the caveat. A language with no caveat sentence
    gets the triage card (or nothing), never the prone entry bare.
- The caveat: `text/en.json` `"caveat"` (English only, next to the entries; `AdviceFile.caveat`):
  **"If the problem stays at one fret or on one string however it is fretted and however gently it is played, it
  is the instrument: a repair shop or a teacher should hear it."** The orchestrator's draft read "If it stays ...";
  the sonnet reader (a guitar and bass teacher, given two drafts and five prone cards: clean chords, barre,
  pressure, legato, palm mute; `/tmp/coach-adv13/caveat-read.md`): "it" dangles above a heading that is a how-to,
  and dropping "however gently it is played" makes it looser than the triage sentence (a hard attack buzzes on a
  good instrument); naming "a buzz or a dead note" breaks the no-fault rule and sits oddly on palm muting. Its
  minimal edit, "the problem", taken. A test holds the two shared clauses word for word in both texts.
- The card (`AskCardTurn.tsx`, `ask.css`): the caveat under the heading and above the answer, `coach-block-caption`
  (the blocks' secondary text, `--text-secondary`, 12 px, a 2 px `--border` rule on its left): no colour of its
  own. The source line is unchanged. `FactCard.caveat` (a `Line`), set only by `adviceCard`.
- The check: for a caveated card the request is about the specific entry's heading, as before (`found.entry`).
  A no is "nothing for that". No fallback built (see below).
- `check:dist-advice` greps for the caveat sentence too.
- One classifier class (`SYMPTOM_SOUND` (e)): "will not / never / can not ... sound / come out / ring clean / clear /
  right": "f barre chord wont sound clean" (en-7) was shown bare as a close restatement of the barre entry's words,
  a complaint. Now a symptom question: under the caveat (still right-first). Under "replace" it is triage (adv12's
  en-7 pin 47 / 100 -> 48 / 99).

## After the read (`/tmp/coach-orch/s12/adv13-review.md`, findings 1 to 7), at 3d419f6d: THE CURRENT STATE

The sections further down describe the earlier rounds; this one supersedes their numbers.

- Finding 1: `ASKING_FRAME` keeps METHOD frames only (how do / can / should I <verb>, how to <verb>, how hard / much /
  far / close / often ... do / should I <verb>, where do / should I put / place / rest, where on the fret should my
  finger go, how should my <hand / arm> move, how does <technique> work, what is a <technique>, should / can I
  <verb>, when should I, which <x> should I, is playing / using ..., do real players ..., tips for, best way to, ways
  to, teach me, help me, explain how). State frames are complaints: "is it normal / ok", "what is wrong / the reason",
  "should my", "am i", "do i need", "how long should a note".
- Finding 2: a method frame is still not plain with an instrument noun as the subject of a sound or duration verb
  or a result clause (`INSTRUMENT_SUBJECT`: "so it sounds", "make the note last", "the note that keeps dropping";
  not "chords to sound clean", a goal), or one fret or one string named (`ONE_PLACE`: an ordinal or number before
  "fret", "fret N", "the / my / on / open / low / high <a-g> string", "<b-g> string", "low / high e", "the high frets").
- Finding 3: `instrumentComplaint`: a question that is not a method how-to and has an instrument-noun subject or a
  named fret or string, landing on a NON-prone entry, gets the triage card.
- Finding 4: `bareRestatement`: a close restatement is bare only with a how-to's form.
- Finding 5: the caveat now carries the triage's clause: **"If the problem stays at one fret or on one string
  however it is fretted and however gently it is played, or only a very hard press clears it, it is the
  instrument: a repair shop or a teacher should hear it."** (one fixed sentence; the test holds the clause word for
  word in both texts).
- Finding 6: bare is counted against the sets' own labels, not `isSymptomQuestion`: `dev-check.mjs` lists every
  near-miss / out-of-scope item shown a bare card; the 55 rewordings and 33 paraphrases are all symptom or fault by
  their authors; `fresh-report13.mjs` counts against the helper's 60-question block. Unlabelled: the 40-per-set
  technique questions of the development sets carry no symptom label.
- Finding 7: `technique.syncHands` is prone (its asks are notes sounding against the pick); `picking.alternate` is
  not (its subject is the pick's direction). "replace" keeps adv12's list exactly.

### The decision table (gate "caveat", route "triage")

| the question | the card |
|---|---|
| refused by a guard (tuning, pain, a card's question, set-up / repair / gear words, gear noise, old strings) | nothing |
| a symptom question (the word route) naming a set-up fault class, or no entry over the floor, or a non-prone top entry | the triage card |
| a symptom question whose top entry is prone | that entry under the caveat |
| not a symptom question, top entry prone, a plain how-to (method frame, no fix verb, no instrument subject / named place, no foreign sound term) or a close restatement with a how-to's form | the entry bare |
| not a symptom question, top entry prone, anything else | that entry under the caveat |
| not a symptom question, top entry NOT prone, not a method how-to, instrument subject or named fret / string | the triage card |
| anything else | the entry bare (adv11's card) |

And the model's check runs in front of every card on the specific entry's heading; a no is "nothing".

### The numbers (development sets; `dev-lookup6.json`, runs `coach-adv13-dev5-4b`, `coach-adv13-dev5-8b`)

- Right-first off / replace / caveat: **660 / 453 / 658** (lost: "i keep rushing new riffs and they sound sloppy,
  should i just go slower" (en-7, finding 3 now gives triage) and "the skipped string rings when i jump across, how do
  i keep it quiet" (en-12, `picking.stringSkipping` not prone, triage); gained: the two `technique.syncHands` ones).
- Symptom questions bare: **0** (177 by the classifier; and by label: the 55 rewordings 26 triage / 23 caveat / 6
  nothing / **0 bare**, the 33 paraphrases 30 / 0 / 3 / **0**).
- The caveat's share of technique cards: **154 of 709 (21.7%) at the lookup; with the check 132 of 649 (20.3%, 4B),
  143 of 675 (21.2%, 8B): just over one in five.** Of the 154, 42 are symptom questions; the 112 others by form:
  statements 73, how-tos with a sound the entry lacks 20, fragments 10, fix-verb how-tos 8, "why" 1. What would cut it:
  "am i <verb>ing" back as a method frame (6 cards: "am i squeezing the neck too hard" x4, "am i pressing too hard"),
  "do i <verb>" (2), "should <noun> be" (2); none taken (they are on the orchestrator's state-frame list).
- With the check: symptom questions triage / caveat / nothing / bare: 4B 55 / 39 / 83 / **0**, 8B 40 / 40 / 97 / **0**;
  right-first shown 4B 616 (lost by the check 42), 8B 639 (19); out-of-scope (labelled near / none items) shown a BARE
  card: 4B 3, 8B 5, all adv11's and none a sound ("notes get sharper the higher i play on the neck" -> note names,
  the two nerves questions -> playing for people, 8B also "best way to learn faster for exams", "what is a good
  daily routine for studying"); check times 4B 79 / 103 / 213 ms, 8B 114 / 130 / 617 ms, 0 timeouts.

Ten plain how-tos that still carry it: "how to get those muted thuddy notes in funk bass", "how do I stop sounding
messy", "how do I keep bass notes from ringing into each other", "should bass notes be staccato", "where does my hand
go for palm muting", "how do i hit the right pitch on a string bend", "how to slide into a note without losing the
sound", "how do i slide and stop on the exact note", "how long should bass notes last", "how to mute strings on power
chords". Ten statements that carry it: "my fingers lift too high off the strings", "my left and right hand are out
of time with each other", "my strumming sounds stiff and mechanical", "my hammer ons are weak and quiet", "pull offs
don't sound as loud as picked notes", "bends always sound off", "my vibrato is wobbly and uneven", "slides stop short
or overshoot the fret", "my index and middle finger sound uneven on bass", "bass notes keep ringing into each other".

### The read's questions, traced (`lookup.mjs` + `show.mjs`, `/tmp/coach-adv13/probe-out.json`, `faults.mjs --list`)

Section B's sixteen that reached the ranking: "my notes dont last long on the high frets" triage; "theres a weird
noise when i play the a string" caveat (`picking.muting`); "the string hits the frets when i play" caveat
(`fretting.pressure`); "one string is quieter than the others" caveat (`picking.muting`); "the g string is louder than
the rest" triage; "my top string sounds twangy" triage; "the notes sound flat and lifeless on my bass" caveat
(`bass.muting`); "i hear a ping after i fret the b string" triage; "strings slap against the fretboard" caveat
(`bass.slap`); "fretted notes sound worse than open ones" caveat (`fretting.pressure`); "the note warbles on the 5th
fret" triage; "theres a hum when i touch the strings" nothing (gear noise); "notes sound unclear" caveat
(`bass.muting`); "it sounds scratchy when i slide" caveat (`technique.slides`); "the string sounds like its hitting
something" triage; "i get a clicking sound when i fret" caveat (`fretting.placement`).
Finding 3's: "one note is weaker than the rest" triage; "what is wrong with my d string" triage; "which finger for
the note that keeps dropping out" nothing (no entry passes). Finding 1's: "is it normal that one note is weaker"
nothing; "what is the reason my notes are short" nothing; "should my low e hit the frets" nothing; "how long should
a note last on the g string" nothing. Finding 2's: "how do i play the 7th fret on the a string so it sounds" caveat
(`fretting.placement`); "can i press harder to make the note last" caveat (`fretting.pressure`); "how hard should i
press at the first fret" caveat (`fretting.pressure`). Finding 4's: "my barre chords are too hard", "why can't i
barre" caveat (`chords.barre`); "pressing harder makes it worse" caveat (`fretting.pressure`); "why are my bass notes
uneven" caveat (`bass.plucking`); "my slides lose volume" caveat (`technique.slides`). None bare.

## The relay's point: the caveat on plain how-tos (the form rule, `plainHowTo`), an earlier round

As first built (every non-symptom question whose prone top entry it does not closely restate under the caveat),
the caveat sat on **228 of 709 technique cards (32%)** on the development sets, 188 of them not symptom questions:
"how do I go from G to C quickly", "how do i get faster on guitar", "am i squeezing the neck too hard" (four times),
"i stop every time i make a mistake in a song", "is playing bass with a plectrum ok". Carried most by
`bass.muting` 17, `fretting.pressure` 16, `chords.cleanChords` 13, `chords.barre` 12, `technique.legato` 12,
`technique.slides` 11, `fretting.lightHands` 10; the technician's seven additions 49. Not rare: noise.
A first fix (8f7c5794, `CAVEAT_NEEDS_SOUND`: the caveat only when the question names a listed sound) got 110 of 709,
but the orchestrator took it out: it made the caveat depend on a closed list of complaint words again ("my notes dont
last long", "the string hits the frets" would have been bare). **The fix as it ships (2fbf1ea0): the safe side by
FORM.** A non-symptom question that lands on a prone entry without closely restating it is shown bare only if
(a) it opens with an asking frame (`ASKING_FRAME`: how do / how to / how much / long / far / hard / often ..., what
is / are / whats, which, when should, where should / do, should I / can I / could I / should <the bass notes> be,
do I / do real ..., is it ok / fine / normal / better ..., is playing / using ..., am I, any tips, tips for, best way,
ways to, teach me, help me, explain: the development sets' how-tos as a class), (b) no fix verb (`FIX_VERB`: stop,
fix, avoid, prevent, rid, cure, solve, eliminate, without, sort out, keep ... from, why, how come), and (c) no
`SOUND_TERM` the entry's own asks and heading lack. Everything else gets the entry under the caveat. And the
technician's seven leave `SYMPTOM_PRONE_IDS` (22 now: the subject is how a note or chord sounds or whether it
sounds; the deliberate-mute entries stay), kept as `ADV12_EXTRA_PRONE_IDS` only for "replace".

Result: right-first 658, 0 symptom questions bare, the caveat on **125 of 709 technique cards (17.6%)** at the
lookup; with the check **103 of 649 (15.9%, 4B)**, **114 of 675 (16.9%, 8B)**: under one in five. Of the 125, 40
are symptom questions; of the 85 others, by form: statements 69, how-tos with a fix verb 8, how-tos with a sound the
entry lacks 5, fragments 3. Carried most by `bass.muting` 16, `chords.cleanChords` 12, `chords.barre` 12,
`technique.legato` 11, `technique.slides` 9, `fretting.lightHands` 8, `fretting.pressure` 8.

Ten plain how-tos that still carry it: "how to get those muted thuddy notes in funk bass", "how do I stop sounding
messy", "how do I keep bass notes from ringing into each other", "how to slide into a note without losing the
sound", "how do i stop open strings humming on my bass", "how do i play power chords and stop the other strings
ringing", "how do i slide and stop on the exact note", "how do i get that dead percussive thud between notes", "how
to mute strings on power chords", "how do i get ghost notes to sound like a thud". Ten statements that carry it (how
such a card reads): "my fingers lift too high off the strings", "my strumming sounds stiff and mechanical", "my
hammer ons are weak and quiet", "pull offs don't sound as loud as picked notes", "bends always sound off", "my
vibrato is wobbly and uneven", "slides stop short or overshoot the fret", "my index and middle finger sound uneven
on bass", "bass notes keep ringing into each other", "my bends are always flat or sharp". What would cut it further
(not done, not after the freeze): "stop" read as a fix verb only with a sound or a fault as its object ("how do i slide
and stop on the exact note" is a how-to); a "how to get / sound like" frame for the ghost-note entry, whose own asks
lack "thud"; `technique.slides`, `fretting.lightHands`, `technique.bends` off the prone list (their statements are
aim and motion more than sound).

Five rewordings traced by hand that name no listed sound: "my notes dont last long on the high frets": a symptom
question (the duration class), no prone entry ranks: triage. "the string hits the frets when i play": a symptom
question (the contact class), `fretting.pressure` under the caveat. "one note is weaker than the rest" (a probe, not in
the list): not a symptom question, top `speed.bursts`, which is not prone: shown BARE (a leak the form rule cannot
reach: the gate only looks at prone entries; named as an open point). "my hammer ons barely register" (probe): not a
symptom, `technique.legato` prone, a statement: under the caveat. "short sustain g string": a symptom question,
`bass.noteLength` under the caveat. The orchestrator's three: the first two above, and "how do i stop the weird noise
on my a string": a symptom question, `picking.muting` under the caveat.

## The development sets: route off (adv11) / replace (adv12) / caveat (adv13), the lookup

(The tables below are at the final rule, 2fbf1ea0: `dev-lookup4.json`; "bare" counts prone entries shown bare as
a close restatement or a plain how-to.)

`node /tmp/coach-adv13/lookup.mjs` then `three-way.mjs` (`/tmp/coach-adv13/dev-lookup4.json`).

| set | right-first off / replace / caveat (under the caveat) | symptom: triage / caveat / nothing / BARE | prone shown bare | out of scope with a card (same as off) |
|---|---|---|---|---|
| en | 74 / 52 / 74 (6) | 3: 0 / 2 / 1 / 0 | 15 | 0 |
| en-2 | 142 / 104 / 141 (20) | 7: 2 / 4 / 1 / 0 | 13 | 0 |
| en-3 | 66 / 45 / 66 (9) | 3: 0 / 3 / 0 / 0 | 8 | 0 |
| en-4 | - | 3: 2 / 0 / 1 / 0 | 0 | 2 |
| en-5 | 148 / 112 / 148 (18) | 7: 1 / 6 / 0 / 0 | 23 | 0 |
| en-6 | - | 6: 3 / 0 / 3 / 0 | 0 | 1 |
| en-7 | 138 / 99 / 138 (21) | 8: 1 / 7 / 0 / 0 | 16 | 0 |
| en-8 | - | 7: 3 / 1 / 3 / 0 | 0 | 11 |
| en-9 | 15 / 1 / 15 (10) | 28: 19 / 5 / 4 / 0 | 5 | 5 |
| en-10 | 15 / 0 / 15 (9) | 10: 2 / 6 / 2 / 0 | 4 | 4 |
| en-11 | 33 / 24 / 33 (6) | 37: 24 / 1 / 12 / 0 | 4 | 10 |
| en-12 | 29 / 16 / 28 (10) | 58: 43 / 10 / 5 / 0 | 2 | 8 |
| **all** | **660 / 453 / 658** | **0 bare** | | |
| 55 rewordings | | 55: 28 / 21 / 6 / 0 | | |
| 33 fault paraphrases | | 33: 30 / 0 / 3 / 0 | | |

- The 206 come back: all of the gate's (a prone top entry, not a restatement: now that entry under the caveat).
  Of the word route's 26, **24 back**; the two not back are symptom questions whose top entry is not prone
  (`technique.syncHands`: "notes sound smeared, fretting hand is late to the pick" (en-2), "the note sounds muted
  because i fret just as the pick hits, hands feel out of sync" (en-12)): the triage card, by the rule.
- Out-of-scope cards: none new against adv11 (every one is adv11's card; the prone ones are now under the caveat
  unless plain how-tos: the pitch-after-a-bend questions in en-4 / en-6 / en-8, "how to hammer a nail without
  bending it").
- Bare close restatements, ten of them (all plain how-tos): "how do i slap", "how do I strum smoothly", "where exactly on
  the fret do i put my finger", "how should i pluck on bass", "fingers or pick for bass", "what is a power chord",
  "how do i palm mute", "am i pressing too hard on the strings", "how do i do vibrato", "how do i mute on bass".
  None a complaint ("f barre chord wont sound clean", the one complaint shown bare before, is a symptom question now).

## With the check (`ADVICE_CHECK = "required"`), both models

Jobs `coach-adv13-dev-4b`, `coach-adv13-dev-8b` (GB10 CUDA, `YAMES_LLM_GPU_LAYERS=99`, deadline 2,000 ms, 855
requests each; the final rule changes no request, `cmp` of the two `requests.jsonl` is equal, so the outcomes are
re-scored against the final items: `/tmp/coach-adv13/dev-{4b,8b}-final`), `node /tmp/coach-adv13/dev-check.mjs <run>
dev-lookup4.json /tmp/coach-adv12/dev2-<m>` (the form rule changes no request either).

| | Standard 4B | Studio 8B |
|---|---|---|
| symptom questions (177): triage / under the caveat / nothing / **bare** | 56 / 37 / 84 / **0** | 41 / 38 / 98 / **0** |
| right-first shown (of 658), of them under the caveat | 616 (93) | 639 (102) |
| technique cards shown under the caveat | 103 of 649 (15.9%) | 114 of 675 (16.9%) |
| right-first lost by the check | 42 | 19 |
| (adv11 shown: 4B 619, 8B 641; adv12 shown: 4B 447, 8B 437) | | |
| out of scope shown, not a symptom (all adv11's) | 4 | 6 |
| symptom "nothing" that a triage fallback would have shown | 5 | 6 |
| check time median / p90 / max; timeouts | 79 / 103 / 213 ms; 0 | 112 / 129 / 612 ms; 0 |

The fallback (specific entry refused, then the triage heading asked with a second check) would turn 5 (4B) / 6
(8B) of the 84 / 98 symptom "nothing"s into a triage card (estimated from adv12's answers to the triage heading
for the same questions, no new run). Not far apart: **not built**; the simple one ships (one check, no second
request).

## Gates at 3d419f6d (after the read; adv13's last code)

- tsc `coach-adv13-tsc4` exit 0; the 16 named vitest files `coach-adv13-vt6` passed; the whole suite
  `coach-adv13-vitest-all4`: 542 files passed, 1 failed (`TabStage.render.test.tsx`, the known DGX symlink failure).
- Layout `ask-help` `coach-adv13-layout5`: 8 passed (the caveat scene at 1440 and 360 with the longer sentence;
  pictures `/tmp/coach-adv13/shots/ember-advice-caveat-1440.png`, `manuscript-advice-caveat-phone-360.png`).
- Build + `check:dist-advice` both states `coach-adv13-build4` exit 0.

## Gates at 2fbf1ea0 (the form rule; the code marker code2)

- tsc `coach-adv13-tsc3` exit 0; the 16 named vitest files `coach-adv13-vt4` passed; the whole suite
  `coach-adv13-vitest-all3`: 542 files passed, 1 failed (`TabStage.render.test.tsx`, the known DGX symlink failure).
- Layout `coach-adv13-layout4` (ask-help, ask, ask-tools, shots): 52 passed. Build + `check:dist-advice` both states
  `coach-adv13-build3` exit 0.

## Gates (DGX queue, at 8f7c5794, the first marker)

- tsc `coach-adv13-tsc2` exit 0.
- vitest, 16 named files (`/tmp/coach-adv13/vt.sh`: adv12's 14 + `advice.caveat.test.ts` + `workerActivity.test.ts`):
  `coach-adv13-vt3` passed.
- The whole vitest suite `coach-adv13-vitest-all2`: 542 files passed, 1 failed: `TabStage.render.test.tsx` (the
  known DGX `node_modules` symlink failure, `Denied ID .../Bravura.woff2?url`, nothing this leg touches).
  (`coach-adv13-vitest-all`, the first, ran while I edited the tree: 3 pins mid-edit, not a result.)
- Layout `coach-adv13-layout2` (ask-help, ask, ask-tools, `--lock coach-layout`, `YAMES_SHOT_DIR` set): 51 passed,
  1 failed: the known flake in `ask.spec.ts` ("the drawer over a Session at 1024 x 768 ... keep their frame");
  `ask.spec.ts` alone `coach-adv13-layout3`: passed. The caveat scene at 1440 and 360 passed in layout2.
  Pictures: `/tmp/coach-adv13/shots/ember-advice-caveat-1440.png`,
  `/tmp/coach-adv13/shots/manuscript-advice-caveat-phone-360.png`.
- Build + `check:dist-advice` both states `coach-adv13-build2` exit 0 (the caveat sentence is one of the needles;
  none found in `dist/` with the switch off).
