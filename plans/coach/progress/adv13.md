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

## The development sets: route off (adv11) / replace (adv12) / caveat (adv13), the lookup

`node /tmp/coach-adv13/lookup.mjs` then `three-way.mjs` (`/tmp/coach-adv13/dev-lookup2.json`).

| set | right-first off / replace / caveat (under the caveat) | symptom: triage / caveat / nothing / BARE | bare restatements | out of scope with a card (same as off) |
|---|---|---|---|---|
| en | 74 / 52 / 74 (22) | 3: 0 / 2 / 1 / 0 | 3 | 0 |
| en-2 | 142 / 104 / 141 (37) | 7: 2 / 4 / 1 / 0 | 8 | 0 |
| en-3 | 66 / 45 / 66 (21) | 3: 0 / 3 / 0 / 0 | 2 | 0 |
| en-4 | - | 3: 2 / 0 / 1 / 0 | 0 | 2 |
| en-5 | 148 / 112 / 148 (36) | 7: 1 / 6 / 0 / 0 | 18 | 0 |
| en-6 | - | 6: 3 / 0 / 3 / 0 | 0 | 1 |
| en-7 | 138 / 99 / 138 (39) | 8: 1 / 7 / 0 / 0 | 9 | 0 |
| en-8 | - | 7: 3 / 1 / 3 / 0 | 0 | 11 |
| en-9 | 15 / 1 / 15 (14) | 28: 19 / 5 / 4 / 0 | 1 | 5 |
| en-10 | 15 / 0 / 15 (15) | 10: 2 / 6 / 2 / 0 | 0 | 4 |
| en-11 | 33 / 24 / 33 (9) | 37: 24 / 1 / 12 / 0 | 2 | 10 |
| en-12 | 29 / 16 / 28 (12) | 58: 43 / 10 / 5 / 0 | 1 | 8 |
| **all** | **660 / 453 / 658** | **0 bare** | | |
| 55 rewordings | | 55: 28 / 21 / 6 / 0 | | |
| 33 fault paraphrases | | 33: 30 / 0 / 3 / 0 | | |

- The 206 come back: all of the gate's (a prone top entry, not a restatement: now that entry under the caveat).
  Of the word route's 26, **24 back**; the two not back are symptom questions whose top entry is not prone
  (`technique.syncHands`: "notes sound smeared, fretting hand is late to the pick" (en-2), "the note sounds muted
  because i fret just as the pick hits, hands feel out of sync" (en-12)): the triage card, by the rule.
- Out-of-scope cards: none new against adv11 (every one is adv11's card; the prone ones now under the caveat: the
  pitch-after-a-bend questions in en-4 / en-6 / en-8, "how do i build speed for a 5k", "how to hammer a nail
  without bending it").
- Bare restatements, ten of them (all plain how-tos): "how do i slap", "how do I strum smoothly", "where exactly on
  the fret do i put my finger", "how should i pluck on bass", "fingers or pick for bass", "what is a power chord",
  "how do i palm mute", "am i pressing too hard on the strings", "how do i do vibrato", "how do i mute on bass".
  Borderline: "slides never land on the right fret" (a complaint about aim, not a sound) and "i get tense when i try
  to play fast" (the body, not a sound).

## With the check (`ADVICE_CHECK = "required"`), both models

Jobs `coach-adv13-dev-4b`, `coach-adv13-dev-8b` (GB10 CUDA, `YAMES_LLM_GPU_LAYERS=99`, deadline 2,000 ms, 855
requests each), `node /tmp/coach-adv13/dev-check.mjs <run> dev-lookup.json /tmp/coach-adv12/dev2-<m>`.

| | Standard 4B | Studio 8B |
|---|---|---|
| symptom questions (176): triage / under the caveat / nothing / **bare** | 56 / 36 / 84 / **0** | 41 / 37 / 98 / **0** |
| right-first shown (of 658), of them under the caveat | 616 (179) | 639 (192) |
| right-first lost by the check | 42 | 19 |
| (adv11 shown: 4B 619, 8B 641; adv12 shown: 4B 447, 8B 437) | | |
| out of scope shown, not a symptom (all adv11's) | 4 | 6 |
| symptom "nothing" that a triage fallback would have shown | 5 | 6 |
| check time median / p90 / max; timeouts | 79 / 103 / 213 ms; 0 | 112 / 129 / 612 ms; 0 |

The fallback (specific entry refused, then the triage heading asked with a second check) would turn 5 (4B) / 6
(8B) of the 84 / 98 symptom "nothing"s into a triage card (estimated from adv12's answers to the triage heading
for the same questions, no new run). Not far apart: **not built**; the simple one ships (one check, no second
request).

## Gates

(filled in as they land)
