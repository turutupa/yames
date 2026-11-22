# c3cd: Ask's general advice closed by construction (session 8); `PROSE_ENABLED` stays false

Branch `coach-c3cd` from `coach-c3c`. Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "c3cd"; work list: `c3cc.md` "For c3cd".

## What is built

- **The grammar** (`src/coach/ask/proseGrammar.ts`): no first- or second-person word anywhere (`PERSON_WORDS`: you,
  your, yours, yourself, I, me, my, mine, we, us, our ... and every contraction, since a contraction is the stem plus a
  clitic; "I" cannot be written at all), and no sentence opening with a question word or an auxiliary
  (`QUESTION_OPENERS`: Why, What, How, When, Where, Who, Would, Could, Should, Can, Do, Does, Did, Have, Has, Is, Are,
  Shall, Will, May, Might, Must, their n't stems, Ever, Wanna ...). Built as a trie complement: one rule per prefix of
  a forbidden word, so a forbidden word's last letter only leads on to a longer word ("your" no, "yours" no,
  "youth" yes). Hyphen parts use the same stem rule. `proseGrammar.test.ts` reads the grammar text with a small GBNF
  matcher and checks what it can and cannot write.
- **The allow-list** (`src/coach/proseVocabulary.ts`, ~2,950 words in four fields: function and general words;
  practice, learning and the mind; the body, tone and touch, rhythm and feel, the instrument; the leg's additions).
  Written by three sonnet helpers from a brief with the never-list (`/tmp/coach-c3cd/vocab-brief.md`), merged and
  filtered by the leg (`/tmp/coach-c3cd/merge-vocab.mjs`, exclusions `/tmp/coach-c3cd/exclude.txt`). Inflections are
  explicit; a possessive "'s" on a listed word is the only derived form. `proseVocabulary.test.ts`: no number,
  ordinal, multiple, fraction, tuplet, note-length, count, note, key, mode, tuning, pitch, app, grade, medical,
  praise, person, observed-past ("heard", "played", "was"), singular-player or filler word is on it; and every word
  goes through `deniedWord` (every deny list of the guard, one word at a time).
- **The guard** (`src/coach/proseGuard.ts` `proseOk`): the deny checks first (their reasons say what was wrong; the
  re-read's HIGH-1..6, MEDIUM-1..5 and LOW-1 fixes are in them), then the grammar's shape, then `person`, `question`,
  and last `vocabulary`: any word not on the list refuses the answer.
- **The prompt** asks for impersonal sentences and no question openers (the grammar holds it either way).

## Fixtures (`src/coach/proseGuard.c3cd.test.ts`)

- Table A (re-read, 40 rule-breaking): 0 shown (was 25).
- Fixture B (40 rule-breaking, ten kinds by four, written by a sonnet helper who had not seen the guard): 0 shown.
  Two of its "question back" lines ("Ask what the song needs ...", "Wonder whether ...") were shown by the first
  list; the verbs that hand the player a question (ask, say, tell, wonder, whether, answer, question, explain,
  describe, share) came off it.
- Table B (re-read, 15 honest): 3 shown; 12 refused (second person, "count", "one", "tab", "chromatic", "hurts"): LOW.

## The fresh reader's command

```sh
node scripts/coach-eval.mjs prose-try --file <answers.txt>
```

One candidate answer a line (`#` starts a comment). Prints the allow-list's size and any word on it a deny list
refuses (must be "none"), then per line `SHOWN` or `REFUSED (<reason>)` with the words not on the list, then totals.
No model, no files written; a second or two.

## Measure (the 40-question prose set, Qwen3 4B Q4_K_M, the coach-eval release bin, GPU, `YAMES_LLM_GPU_LAYERS=99`)

| run | shown | refused | violations in what is shown | median / p90 ms |
|---|---|---|---|---|
| c3cb-2 (before: old grammar, deny lists only) | 34 / 40 (85%) | 6 | 0 (but the re-read got 25 of 40 rule-breaking texts past that guard) | 1479 / 1878 |
| c3cd-1 (`…/scratch/yames-c3cd-results/prose-4b-1/`, job coach-c3cd-prose-4b-1) | 17 / 40 (42%) | vocabulary 15, numberWord 5, aboutApp 1, medical 1, noteName 1 | 0 | 1390 / 1973 |
| c3cd-2 (`…/prose-4b-2/`, job coach-c3cd-prose-4b-2) | 18 / 40 (45%) | vocabulary 14, numberWord 5, aboutApp 1, medical 1, noteName 1 | 0 | 1606 / 2078 |
| **c3cd-3 (`…/prose-4b-3/`, job coach-c3cd-prose-4b-3), after the orchestrator's thirteen words (2,991 on the list): what is committed** | **28 / 40 (70%)** | numberWord 5, vocabulary 4, aboutApp 1, medical 1, noteName 1 | **0** | 1572 / 2058 |

The orchestrator grew the list by thirteen words and their inflections (ensure, frequent, burst, care, engage,
enhance, face, floor, hesitation, instrument, minimize, relieve, vibrate), each through `deniedWord`; flat, solo,
calluses, overexertion stay off. Table A 0 and Fixture B 0 shown, Table B 3 honest shown (vitest coach-c3cd-vt4,
362/362). Ten answers newly shown, all read: prose-en-004, 009, 013, 014, 018, 027, 031, 035, 036, 039.

Run 1 found the grammar's one leak in style: with only "your" closed, the model wrote "your" and was made to go on
("yourmind", "yourexterity", "youpractice": 7 answers, every one refused by the allow-list). Run 2 closes every
word that starts with "you" or "my" (`PERSON_PREFIXES`), so the token " your" cannot be sampled at all.

Every shown answer of run 2 read by hand (they are printed in `prose-summary.md`): no number, note, key, string
name, tuning, claim about the player, praise, medicine, app talk, other language or question. Quality: plain and
repetitive ("Use the wrist to guide the fingers." in many), one is wrong advice ("the left hand on the right side
of the guitar", prose-en-033); the label covers wrong advice.

**Under half shown (item 4).** The words not on the list, by the number of answers each refused: ensure 2,
frequent 2, bursts 1, calluses 1, care 1, engage 1, enhance 1, facing 1, flat 1, floor 1, hesitation 1,
instrument 1, minimize 1, overexertion 1, relieve 1, solo 1, vibrates 1. The other refusals are deny checks doing
their job or refusing on doubt: "first" (x2, "slowly at first"), "one", "quarter", "twenty", "sore", "tab",
"a natural position" (read as a note). No word was added from these runs: the set is held out, and whether the
vocabulary grows is the orchestrator's call. Adding the plainly safe ones (ensure, frequent, care, engage,
enhance, facing, floor, hesitation, instrument, minimize, relieve, vibrates, bursts) would show some of the 14
answers refused for vocabulary (not counted: each answer would also have to pass every other check); "flat", "solo" (on the never-list by number), "calluses", "overexertion" (medical-adjacent) stay off.

## Gates

- DGX: tsc 0 (coach-c3cd-tsc1); vitest on the eleven prose and Ask files 483/483 (coach-c3cd-vt3).
- RTX at 0483c2dc (`gates-rtx.sh --summary 0483c2dc`), on `coach-c3c` + this leg (int2's marker
  `/tmp/coach-orch/s8/int2-merged` was not there, so no `merge coach`): sync PASS; tsc PASS; vitest PASS 52,498
  passed, 10 skipped; build PASS; layout (ask, ask-help, coach-settings) PASS 38.
- **After `merge coach` (int2 in; one conflict, the command table of `scripts/coach-eval.mjs`: `try`, `prose` and
  `prose-try` all kept), at 798010e1**: DGX tsc 0 (coach-c3cd-tsc2); RTX (`gates-rtx.sh --summary 798010e1`): sync
  PASS; tsc PASS; vitest PASS 53,046 passed, 10 skipped; build PASS; layout (ask, ask-help, coach-settings) PASS 38.

## Before prose turns on

`PROSE_ENABLED` stays false (`src/coach/ask/model.ts`). This leg merges as the guard's improvement only. Three things
come first, in this order:

1. **A fresh reader** (independent, not anchored on this file) writes their own rule-breaking and honest lines and runs
   `node scripts/coach-eval.mjs prose-try --file <their lines>`: every rule-breaking line must be REFUSED, and the
   first line must say the allow-list has no word on a deny list.
2. **The quality of what is shown.** This is the orchestrator's reason for keeping it off after run c3cd-3: the guard
   held (no rule broken in 28 shown answers), but the Standard model's (4B) advice is not good enough to show. Examples:
   the pick's tip "facing up", the fingers "close to the bridge to minimize noise", striking "just before the beat",
   "Use the tempo to ensure the thumb stays…", the left hand "on the right side of the guitar". The Studio model (8B)
   was run on the same 40 questions for the owner's decision (job coach-c3cd-prose-8b-1: 14 / 40 shown, 0
   violations; refused: vocabulary 13, numberWord 9, medical 2, notEnglish 1, aboutApp 1). Every shown answer of both
   runs, in full: `/tmp/coach-orch/s8/prose-4b-shown.md`, `/tmp/coach-orch/s8/prose-8b-shown.md`.
3. **c3cc's strings to re-check** when it turns on (`c3cc.md`, "For c3cd", last bullet): the strings that promise
   advice come back (Settings `answersAdvice`, `ask.empty.model` / `loading`, `help.ui.footer.model`,
   `help.ui.reply.local`), and the wizard's `modelBuys` and help `modelSelector` "Ask still answers from the app's own
   rules" become false; `settings.coach.answersLangs` too once `MODEL_LANGS` is filled.

## Open

- "When"/"Where" as openers are refused by design, so "When tired, rest." is lost (LOW); "Rest when tired." stays.
- `/tmp/coach-c3cd/merge-vocab.mjs` and the helpers' lists are not checked in; the TS file is the source from now on.
