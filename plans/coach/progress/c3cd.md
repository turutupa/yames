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

## Measure (the 40-question prose set, Qwen3 4B Q4_K_M, GPU)

Pending.

## Gates

Pending.
