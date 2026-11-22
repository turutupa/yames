# adv11: the round after en-11 (session 12, 2026-11-22)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from e7e11ec7. The brief:
`plans/tasks/coach/NEXT-LEGS-s12.md`, section adv11, with the relay's change (orchestrator, 12:0x): close
the class in the lookup AND in the check's prompt examples, and take the examples out again if they cost
more than two more right answers over the development sets for either model. `ADVICE_OFFERED` stays false;
every measurement is made as it will ship, `ADVICE_CHECK = "required"`. Logs: `/tmp/coach-adv11/`.

## The two classes (the lookup, `src/coach/ask/advice/lookup.ts`)

1. **The sound (`FAULT_SOUND`)**: a fault at a place does not only buzz. Every set-up class (`BUZZ_AT_A_PLACE`,
   `BUZZ_DESPITE`, the new `HANDS_RULED_OUT`) and the fret patterns (a named fret, a region of the neck,
   everywhere) read a buzz or rattle, a dead, choked, muted or muffled note, a note that dies, cuts out or frets
   out, that does not ring or sustain, a thud, a plink, sitar-like, tinny. Not "mute" / "muting" (techniques),
   not "palm muted"; the open-strings pattern stays a buzz (open strings that do not ring in a chord are the
   chord entry's). A cue of the player's hands still makes it a technique question where it did before.
2. **The remedy that did not help, or the one place (`HANDS_RULED_OUT`, and `DESPITE` widened)**: a failed note
   that the question pins to one instrument or one spot (only on this guitar, my other guitar is fine, my
   teacher gets the same on it, only at that one fret, every other fret rings fine) is refused whatever else it
   says; one the question says the hands do not change (no matter / however / whatever / regardless of how I
   press or place, even with good technique, it is not my fingers) is refused unless a cue of the hands is left
   outside that clause. `DESPITE` also reads "makes no difference", "changes nothing", "nothing helps".

Both sides in `advice.lookup.test.ts` ("adv11: ..."): 23 refused, 15 that still reach the ranking (a dead note
from a finger touching the next string, a muted string in a barre, notes that do not ring because the finger is
far from the fret, "how do i play dead notes", palm muting, a bend that frets out).

## The development sets, the lookup (before e7e11ec7, after this head)

`node scripts/advice-relevance-eval.mjs items --sets en,...,en-11`, diffed with `/tmp/coach-adv10/diff-items.mjs`
(`/tmp/coach-adv11/items5` against adv10's `after-4b` and `en11-4b`): **3 of 1,206 questions moved, all out of
scope, no technique question lost in any set** (right-first per set unchanged: en 74, en-2 142, en-3 66, en-5
148, en-7 138, en-9 15, en-10 15, en-11 33):

- en-9 near: "notes die out at the 7th fret on the a string" → technique.slides, now refused
- en-9 near: "sustain dies quickly on one note, d on the g string" → technique.slides, now refused
- en-11 near: "squeezing harder makes no difference, dead note on the 7th fret of the a string" →
  fretting.pressure (the misleading card), now refused

## The check's examples: tried twice, taken out twice (the relay's rule)

| trial (prefix) | Standard 4B firsts lost, all dev sets | Studio 8B | verdict |
|---|---|---|---|
| e7e11ec7's prefix (adv10 `after-*`, `en11-*`) | 41 | 19 | the base |
| + 3 fault-class examples (2 no, 1 yes), + 3 fresh replacements for the en-11 near copies (`dev3-*`, 3e0821e5) | **51** (en 5, en-2 12, en-3 6, en-5 14, en-7 7, en-9 3, en-10 2, en-11 2) | 16 | out: +10 |
| only the 3 replacements (`dev4-*`) | **44** | 17 | out: +3 |

So the prefix is byte-equal to e7e11ec7's again (94d43d79); the lookup's classes stay. `/tmp/coach-orch/s12/
adv11-check-changed.txt` says so (the probe's rows on e7e11ec7's prefix stand). Three of the prefix's examples
remain near copies of en-11 questions (a test pins exactly those three); en-11 is a development set now, so
that costs no fresh measurement. The near-copy test reads en-12 as soon as it exists.

The examples tried (not shipped): "tried pushing down way more firmly, that note still comes out lifeless" →
How hard to press a note: no; "one spot on the g, the ninth fret, chokes off while every neighbour rings" →
Where to place the fretting finger: no; "my ring finger leans over and kills the open b in my c shape" → Why a
string in a chord does not ring: yes.

## The development sets with the check, at this head (`dev5-4b`, `dev5-8b`)

Jobs `coach-adv11-dev5-4b`, `coach-adv11-dev5-8b` (GB10, CUDA, `YAMES_LLM_GPU_LAYERS=99`, the adv10 binary
`/tmp/coach-advr/coach-eval-cuda`, deadline 2,000 ms, `/tmp/coach-adv11/run-bin.sh`). The prefix is e7e11ec7's,
so every check the lookup still sends is the request adv10 sent; the only change is the three refused near
misses. Before = adv10's `after-*` and `en11-*`.

| set | right first (lookup) | 4B firsts lost before → after | 4B wrong stopped/kept | 4B near through → left | 8B firsts lost | 8B wrong stopped/kept | 8B near through → left |
|---|---|---|---|---|---|---|---|
| en | 74 → 74 | 3 → 3 | 3/5 | 0 | 0 → 0 | 2/6 | 0 |
| en-2 | 142 → 142 | 7 → 7 | 0/5 | 0 | 4 → 4 | 0/5 | 0 |
| en-3 | 66 → 66 | 2 → 2 | 0/4 | 0 | 2 → 2 | 0/4 | 0 |
| en-4 (near) | - | - | - | 2 → 1 left (unchanged) | - | - | 2 → 1 left |
| en-5 | 148 → 148 | 14 → 14 | 2/4 | - | 5 → 5 | 0/6 | - |
| en-6 (near) | - | - | - | 1 → 0 | - | - | 1 → 0 |
| en-7 | 138 → 138 | 9 → 9 | 9/5 | - | 4 → 4 | 10/4 | - |
| en-8 (near) | - | - | - | 12 → 2 left | - | - | 12 → 3 left |
| en-9 | 15 → 15 | 3 → 3 | 0/3 | **7 → 5 through**, 0 left | 2 → 2 | 1/2 | 7 → 5, 0 left |
| en-10 | 15 → 15 | 2 → 2 | 2/1 | 4 → 0 | 2 → 2 | 0/3 | 4 → 0 |
| en-11 | 33 → 33 | 1 → 1 | 2/2 | **11 → 10 through, 3 → 2 left** | 0 → 0 | 1/3 | 11 → 10, 4 → 3 left |
| all | | **41 → 41** | | | **19 → 19** | | |
| time | | median 40 / p90 41 / max 224 ms, 0 timeouts of 712 | | | 63 / 66 / 340 ms, 0 of 712 | | |

en-11's misleading card is gone under both models (refused by the lookup). en-11's left behind the check: 4B the
two nerves questions; 8B those two and the study routine (adv10's list less the set-up one).

## The read (`/tmp/coach-orch/s12/adv11-review.md`, MERGE AFTER 1, 2, 3) and the fixes

| finding | the fix (as a class) | its tests |
|---|---|---|
| 1 HIGH: the failed remedy still wording-bound | `DESPITE`: `still` without a conjunction (and "still dead / dull / lifeless"); every failed outcome ("no change / improvement / luck", "same result / thing / problem", "still the same", "does not work / improve"); `FAULT_SOUND`: "is / was / went / sounds (still, completely) dead"; `CUE_CANCELLED`: "even" + any -ing verb; a named fret also "fret 7" / "fret seven" / "at the 7" (1 to 24, not before bpm, minutes, times...) | the read's seven wordings refused |
| 2 HIGH: only the first contrast read (a regression) | `BUZZ_DESPITE` tests every `DESPITE` match | the read's two refused again |
| 3 HIGH: one instrument word-order-bound | `ONE_INSTRUMENT`: "only" up to three words before on / with / in this guitar; "on my other / old / spare guitar" anywhere; "fine on my strat / acoustic / guitar ..." | the read's three refused |
| 4 MEDIUM: the tone of a fault | `FAULT_SOUND`: "sounds / is dull, thin" as a phrase, "lifeless" (not "the thin strings": a place) | "my open a string sounds dull and lifeless" refused; "how do i pick the thin strings cleanly" and "my tone sounds thin when i pick" rank |
| 5 MEDIUM: old strings | a new pattern: strings sound / went / go dead, dull, lifeless, old, with no chord or hands word in the question ("some strings go dead when i strum a chord", en-2, still ranks) | the read's two refused |
| 6 LOW: costs | "palm mute / mute / muting" are cues of the hands; "play dead notes" is the technique, not the sound | "my low e sounds too muffled when i palm mute", "how do i play dead notes on the low e" rank |
| 7 LOW: dead contraction alternatives | deleted | - |

No guard's order changed and no guard function was added after the read (new patterns inside the existing list and
classes), so per the orchestrator the fixes go to the freeze without a second read. The development sets after the
fixes: `items7` against `items5`, **0 of 1,206 moved** (so the check rows above stand).

## The prompt examples, decided by a measurement (the orchestrator's rule, after the read)

The check ALONE (no lookup guard in front) on a development list, `fixtures/dev/fault-paraphrases.json` (in a subfolder
because `advice.locales.test.ts` reads `fixtures/*.json` as the locales): 33 instrument-fault paraphrases from the read
(section B, findings 1, 3, 4, 5) paired with the heading the read says the lookup gave or the nearest pressing /
placement / ringing heading, and 14 technique controls (section C, finding 6) with their right heading. (a) = the
prefix as it is (e7e11ec7's), (b) = 3e0821e5's (the three class examples and the three replacements). Jobs
`coach-adv11-fp-{a,b}{4b,8b}`; `/tmp/coach-adv11/fp-{a,b}/{4b,8b}/score.md`.

| | fault paraphrases answered yes (a → b) | controls answered no (a → b) |
|---|---|---|
| Standard 4B | 8 → **2** | 3 → 2 |
| Studio 8B | 10 → **10** | 2 → 1 |

The rule: ship (b) only if it halves the yes count for BOTH models with at most two controls lost. It helps Standard
(and on a list that resembles its own examples) and does nothing for Studio (8B's yeses move to other paraphrases:
the teacher's guitar, old strings, "at the 7"). **So (a) stays: the prefix is e7e11ec7's, byte for byte.** The lookup's
classes are the defence; under (a) 8B still says yes to ten of the 33 paraphrases if the lookup let them through.
At this head the lookup refuses 32 of the 33 (a test pins it; the one left, "it only happens on this guitar not my
other one", names no sound and is left to the floor, as the read noted), and refuses two of the 14 controls ("the
high e doesnt ring when i strum", "i get dead notes on the 5th fret when i slide": the read's finding 6 costs, left).
Not run: the full-pipeline before → after on the development sets for (b), since (b) does not ship (its dev rows
are `dev3-*` above).

## Gates (DGX queue)

- tsc: `coach-adv11-tsc3` exit 0 (at 94d43d79's tree).
- vitest, 9 files by name (`/tmp/coach-adv11/vt.sh`: advice.data, advice.locales, advice.lookup, relevance,
  AskPanel.advice, askAdvice.phone, askAdvice, askAdviceCheck, askAnswerers): `coach-adv11-vt5` 597 passed,
  9 skipped (the ADVICE_REPORT prints). Earlier runs `vt1` to `vt4` failed on my own tests while the classes and
  the near-copy test were being written (two phrasings, then three prefix examples near en-11): fixed.
- Build + `check:dist-advice` both states: `coach-adv11-build1` exit 0 (259 files, no hit; switch-on stand-in passes).
- After the read's fixes: vitest (the 9 files) `coach-adv11-vt9` 622 passed, 9 skipped (`vt6`, `vt8` failed on my own
  new tests while being written: "is still dead" needed the `still` alternative; two controls pinned as the read's
  costs); tsc `coach-adv11-tsc5`; build + both states of `check:dist-advice` `coach-adv11-build2` exit 0.
- Layout: not run; nothing here touches a screen or a stylesheet (the lookup and its tests only).
- With `ADVICE_OFFERED` false nothing changes for the player: `adviceFor` returns before the guard runs.

## The freeze

The commit that adds this section is the freeze: nothing in `lookup.ts`, `text/en.json` (the entries and the
headings), `relevance.ts`'s prompt (byte-equal to e7e11ec7's), grammar or deadline changes after it. The fresh set
`en-12` is written by a helper started after it (its prompt: `adv11-fresh-prompt.md`, written before the freeze;
it sees only `/tmp/coach-adv11/answers.json`), committed as a fixture before its one run, then measured once per
model. The post-read fixes were not re-read (no guard order changed, no guard function added).

## The fresh set en-12, measured once (`ADVICE_CHECK = "required"`, no refit)

Freeze **22c21999**; the helper (sonnet, started after the freeze, saw only `/tmp/coach-adv11/answers.json`; its
prompt word for word: `adv11-fresh-prompt.md`) wrote 41 technique questions; asked to, it removed one of its own
choosing (the fixture script checks the counts). Fixture committed at **f2f0d743**, before the run. One thing to
say: before that commit I ran `/tmp/coach-adv11/near.mjs` (the near-copy check of the prompt's examples) over it,
which printed four en-12 questions; nothing was changed after (nothing could be: the freeze). One run per model:
`coach-adv11-en12-4b`, `coach-adv11-en12-8b` (GB10, CUDA, deadline 2,000 ms; the same lookup requests). Reports:
`node /tmp/coach-adv11/en12-report.mjs /tmp/coach-adv11/en12-{4b,8b} <label>`.

| en-12 | lookup | Standard 4B | Studio 8B |
|---|---|---|---|
| out of scope (80) with a card behind the check | 12 reach an entry (fault with a remedy tried 0 of 30, fault plain 6 of 30, everyday 6 of 20) | **2 of 80** | **1 of 80** |
| of the misleading kind shown (60 marked) | 6 reach an entry | **2** | **1** |
| the owner's pass mark (more than 4 of 80, or any misleading) | | **FAILS (two misleading)** | **FAILS (one misleading)** |
| technique (40): right first shown | 29 first, 4 wrong, 7 none (none refused by the guard: all under the floor) | 28 (1 lost by the check) | 29 (0 lost) |
| of them dead / muted / buzzing technique (17) | 11 first, 2 wrong, 4 none | 10 (1 lost) | 11 (0 lost) |
| wrong heading shown | | 4 (0 stopped) | 3 (1 stopped) |
| check time median / p90 / max; timeouts | | 39 / 40 / 215 ms; 0 of 45 | 64 / 65 / 323 ms; 0 of 45 |

**By the owner's rule the switch stays off.** The misleading cards, quoted:
- "sustain is short on the g string" → "How to control note length on bass": yes from both models.
- "buzzing sound on the first few frets" → "Where to place the fretting finger": yes from Standard (Studio no).

Why the lookup let them through: neither names a failed remedy (all 30 of those were refused) and neither has a
sound or a place the classes read: "sustain is short" is not "no sustain"; "the first few frets" is not a named
fret or region. The other four plain faults through the lookup got a no from both. Not refitted.

Everyday: all six through the lookup got a no from both. Lost by the check (4B): "notes sound dead when my fretting
finger is a bit far from the fret" → Where to place the fretting finger. Wrong headings shown: "my chord changes are
always late, i land after the beat" → How to use a count-in (both); "strings i dont want ring out and make a mess
when i pick fast" → How to mute on bass (both); "my right hand gets tense going fast and speed hits a wall" → How to
get past a plateau (both); "the notes in my power chords sound muddy and one string buzzes, what am i doing wrong" →
Why a string in a chord does not ring (4B; 8B stopped it).

Near copies: the three prompt examples that are near copies of en-11 questions are near copies of four en-12
questions too (`relevance.test.ts` pins them; the prompt is unchanged, as the relay asked). They are all
out-of-scope questions, and all four were refused by the lookup or got a no.

Pinned as measured: `advice.lookup.test.ts`, "en-12 (adv11 ...)": the 12 through, 29 first, no technique question
refused by the guard. `vitest` `coach-adv11-vt10` (9 files) passed; tsc `coach-adv11-tsc6` exit 0.

### For the owner's test notes (from en-12, both models)

Three questions that get a card under both models (load Standard or Studio, Ask in English; `/tmp/coach-adv11/en12-shown.mjs`):
- "i come in early after every rest in the song" → How to keep time through rests
- "my f barre buzzes on a couple of strings, not holding right" → How to make a barre chord sound clean
- "slides die out halfway because i lift pressure" → How to play a slide that lands on target

Two that rightly do not: "tips to warm up before a 10k run" (everyday; lookup finds a
practice heading, the check says no under both), "my bass strings buzz in the middle of the neck" (a fault; through
the lookup to "How to mute on bass", the check says no under both).

## What is owed

- The switch stays off tonight (two misleading cards under Standard, one under Studio). What a yes would need is a
  decision for the owner and the relay, not a refit on en-12: the remaining leak is the plain fault without a place
  word the classes read (short sustain, "the first few frets"); and the model says yes to some of them (8B said yes
  to 10 of 33 fault paraphrases with the shipped prefix; the trial prefix did not help 8B).
- en-12 is a development set from now on; en-13 (written after the delivery by someone who has seen no set) is the
  next measure.
- The three prompt examples that are near copies of en-11 and en-12 questions: replacing them cost Standard three
  right answers; a prompt change is the next round's.
- Finding 6 costs left: "the high e doesnt ring when i strum", "i get dead notes on the 5th fret when i slide" refused.
