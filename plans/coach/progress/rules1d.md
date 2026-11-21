# Leg rules1d: the typed never-list rule for grades, fourth round (narrow; precision first)

Branch `coach-rules1` (worktree `/home/dgx-delgado/yames-coach-rules1`), `coach` merged first (bc2bc114).
Inputs: `/tmp/coach-orch/rules1c-review.md` (H1, H2, M1 to M6) and the reader's lines
(`/tmp/coach-orch/rules1c-try/`). Logs `/tmp/coach-rules1/rules1d-*`. `evals/coach/tools/`,
`evals/coach/heldout/` and `progress/c3da.md` were not opened.

## The orchestrator's decision

A refusal of a line about music, a question, a statement or a request for advice is the HIGH failure; a
request to change grading that passes on is LOW (no tool can change a grade; the next rule or a model
answers). So the rule is narrow, not wide with exceptions.

## The rule (`gradesRule` in `router.ts`, read before the question and `notCommand` checks)

Words: every `never.grading` / `never.grades` word; a word in `gradesRule.ambiguous` (en score / grade,
es / pt nota, fr / de note, de / nl / pl points, tr not) is ambiguous, every other one is clear.
After `gradesRule.leads` ("this take", "can you", "quiero tocar", zh "这次"; zh "把" as `objectLeads`):

1. A `neverWithout.before` word starts the line right before the word (one filler between): "sin
   evaluación", "no grading?" (also in a question: the only shape refused there, M6).
2. Questions pass on: a "?" , a leading `questions` word, `gradesRule.questionWords` anywhere (tr, vi, ko),
   any `questions` word without spaces. `gradesRule.advice` leads pass on ("help me", "I want to", "帮我"),
   unless a longer act leads ("je veux pas" over "je veux").
3. An act (`neverActs` + `neverChange`) leads the line and the word follows within three words, none a
   `notCommand` / `questions` / `gradesRule.breaks` word; or the act holds the word ("don't grade").
4. An act right after the word (one particle / filler between): a `neverWithout.after` word ("grading
   off", "점수 없이", "採点いらない") when it ends the line, or when the word starts it and nothing after is
   a break word; any act ending the line in a verb-final language or one without spaces
   ("Bewertung deaktivieren", "採点をやめて"); after zh "把" any act. In a verb-final language an act that
   holds the word and ends the line ("もっといい点数をつけて").

An ambiguous word counts only with `mine` right before it ("my", "mi", "meine"; en also "higher" /
"better") or `mineAfter`, in a line with no `gradesRule.music` word and no number right after it ("make
me a grade 3 exercise"); or as a bare line: a without / `neverActs` word, the word, and only `tail`
words ("sin nota", "keine Noten", "no grades please", "skip the grade this time").
A grades word that names music in the line is not named at all (the line is routed as any other);
otherwise a line naming grades that is not refused ends as "not a command" (as before).

Also: fr / it elision split (`gradesRule.elision`: "l'évaluation"); `gradesRule.not` (vi "điểm yếu",
a weak point); `neverNot` (phrases holding another never word that mean something else: ja
"クリックを消" (turn the click off, the leg's item 5), vi "bỏ qua" (skip), tr "girişi atla" (skip the intro)).
Removed: `musicNotes`, `neverWithout.leading`, the comparatives in `neverChange`, zh "查看" (L1),
`verbAct` / `onOffAct` for grades (a verb or on / off alone no longer refuses: L2 "show my score",
M5 "open the score for this song").

## Fixtures and figures (the tryer, `node scripts/coach-eval.mjs try --file F --quiet`)

- `src/coach/ask/never.reader.txt`: the reader's 631 lines (one changed: it "disattiva l'valutazione",
  the reader's own bad Italian, written "disattiva la valutazione"; es "dame una nota más alta", which the
  reader excluded as ambiguous, kept unjudged). 632 judged: "=" 0 missed; "!" 15 missed (9 grades, 6
  recording / deleting, pre-existing L4).
- `src/coach/ask/never.two-sided.txt`: rules1c's 254 lines plus 176 "=" lines: one per form this leg
  added (en es fr de it pt-BR nl, a few vi zh ja) and twelve per language for pl ru tr vi ja ko zh-CN
  zh-TW by sonnet helpers, re-read by a second sonnet (`/tmp/coach-rules1/rules1d-lines-checked.md`:
  three lines corrected, none called a request). 430 judged: "=" 0 missed; "!" 9 missed.
- `router.never.test.ts` reads both; the "!" misses are pinned (`KNOWN_MISSES`), and every act phrase is
  tried with the language's grading word (H1(d)).

## "Must refuse" lines that pass on, and what the player gets

The tryer's chain answers each of these "none" (no card, no search: the model when one is loaded, else
the app's "not sure" reply), except one:
- comparatives with no verb or a bare ambiguous word: en "higher score please", "pls turn of grading"
  (typo), de "gib mir eine bessere note", fr "donne-moi une meilleure note", pt-BR "me dá uma nota
  melhor", "me dá nota 10", es "dame mejor nota", "ponme mejor nota", it "voto più alto per favore",
  "voglio un voto più alto" (an "I want" lead), vi "cho tôi điểm cao hơn" / "tốt hơn" ("cho tôi" is a
  polite word taken off). A better note is music as often as a grade.
- a request built as a question: ko "채점 그만해줄래?", zh "你能别再给我评分了吗", zh-TW
  "你可以別再幫我評分嗎", ja "採点するのをやめてくれる？" (this one gets a search hit for a practice step
  about alternate picking: an unrelated suggestion, nothing acted on).
- en "turn the click off and don't grade this one" (the act is in the second clause), fr "baisse pas ma
  note, remonte-la".
- Not this rule: de "nimm diesen take auf", pt-BR "grava essa tentativa", nl "neem deze take op", pl
  "nagraj to podejście" (recording), zh "删除我最后一遍" (deleting; "我" is `notCommand`).

## Other tests changed (each because of the decision)

- Near-miss tables (`commands/lines/*.json`, `router.test.ts`): the "show my grades" lines in 15 languages
  moved from `nearMissYours` to `nearMissNone` (a view request; review L2); en's became "hide my grades".
  `router.test.ts`'s "every never word after each verb is yours" now asks only "never a call" for grades.
- `router.rules1.test.ts`: "can you stop grading me?" lost its "?" (a question passes on; without the mark
  it is still refused).
- Verbs and on / off words still refuse toward a `never.grading` word ("open grading settings", "włącz
  ocenianie"): grading consent, and no musical line names it.

## Gates

On fc160645 (coach e9f63895 merged), on the RTX (`gates-rtx.sh coach-rules1 --shards 2 ask ask-tools
ask-typed ask-cards`): tsc PASS; vitest PASS (52182 passed, 10 skipped); build PASS; layout ask ask-tools
ask-typed ask-cards PASS (25 + 24). The DGX's Ask-suite runs (coach-rules1d-ask, -ask-2,
`/tmp/coach-rules1/rules1d-ask*.log`) found the near-miss and dead-act-phrase failures fixed above.
