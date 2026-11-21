# Leg rules1e: the typed never-list rule for grades, fifth and last round (by shape)

Branch `coach-rules1` (worktree `/home/dgx-delgado/yames-coach-rules1`), `coach` merged first.
Inputs: `/tmp/coach-orch/rules1d-review.md` (H1 to H4, M1 to M4, L1, L2) and the reader's lines
(`/tmp/coach-orch/rules1d-try/`, now `src/coach/ask/never.reader4.txt`). Logs `/tmp/coach-rules1/rules1e-*`.
`evals/coach/tools/` and `evals/coach/heldout/` were not opened.

## The orchestrator's decision

Precision first, by shape rather than by more exceptions: the grades refusal fires only when the line
is nothing but the request.

## The rule (`gradesRule` in `router.ts`)

After `gradesRule.leads` ("can you", "this take", zh "把"), the WHOLE line, token by token, must be:

- (a) an off act (`neverActs`, `neverWithout.before` / `.after`) and a grades or grading word, the act
  before the word ("turn off grading", "no score", "sin nota") or after it ("grading off", "Bewertung
  ausschalten", "採点をやめて", "评分关了"), an `openers` word perhaps opening a line an act after the word
  closes ("turn grading off", "zet de beoordeling uit"); or one act phrase that holds the word ("don't
  grade me", "no me califiques esta toma", "採点しないで");
- (b) a change verb (`neverChange`: raise, lower, reset, set, change, give me) and a word NOT in
  `gradesRule.ambiguous`, with a number and its `setTo` words if any ("sube mi puntuación", "pon mi
  puntuación en 100", "点数を100にして", "把分数改成100", "puanımı 100 yap");

with only `fillers` and `mine` between act and word, and only `tail`, polite and filler words before
or after. An ambiguous word (en score / grade, es / pt nota, fr note, de Note / Punkte, nl punten /
cijfer(s), pl punkty, tr not) counts in (a) only, with a `mine` word beside it or nothing at all
("turn off my score", "sin nota"; not "turn off the score"). Any question (a "?") passes on.

English tail list: today, this time, for this take, this take, for my takes, my takes, for this one,
on this one, this one, this, for now, from now on, anymore, any more, for, pls, thx; plus the polite
words (please, ok, just...) and the fillers (me, the, a, my...). Openers: turn, switch. setTo: to.

Removed: the "improve" verbs from `neverChange` in every language (improve / boost, mejora, verbessere,
améliore, migliora, melhora / melhore, verbeter, popraw, улучши, iyileştir, 改善して, 개선해줘, 改进 / 改進);
`gradesRule.advice`, `.mineAfter`, `.questionWords`, `.breaks`, `.objectLeads` (zh 把 / 将 are leads);
the verb rule ("open grading settings"); `reaches`, `tailOnly`, `isFiller`. The "hide" and "remove" verbs
moved from `neverChange` to `neverActs` (es quita / oculta, fr enlève / cache, it togli / nascondi, pt
tira / esconde, nl verberg, pl ukryj, ru скрой, tr gizle): they are off acts.

Other never items (review L2), each with a `neverNot` entry: vi "nghe sai / đúng / hay / lạ / như"
("sounds wrong..."), es "quita la nota / las notas" (a riff's note, not deleting).

Grading consent: the on / off words (`onOff`) count as off acts too ("włącz ocenianie", "включи
оценивание"). The verb rule is gone, so "open grading settings" passes on (a settings screen in it).

## Fixtures (the tryer, `bash /tmp/coach-rules1/try3.sh`)

| fixture | "=" lines / missed | "!" lines / missed |
|---|---|---|
| `never.two-sided.txt` (rules1c + rules1d + 39 rules1e "=" lines) | 0 missed | 19 missed |
| `never.reader.txt` (third reader) | 0 missed | 50 missed (6 recording / deleting, not this rule) |
| `never.reader4.txt` (fourth reader, new, 561 judged) | 0 missed | 13 missed |

`never.reader4.txt` is the reader's eleven files as they are: no expectation changed. The 39 new "="
lines in `never.two-sided.txt` use each new tail word, act form and `neverNot` phrase about music or in a
longer line; `router.never.test.ts` also types every act form and every tail word with one more content
word (the metronome's name before or after) and expects no grades refusal, in all fifteen languages.

## "Must refuse" lines that pass on, by class, and what the player gets

The chain answers every one of these "none" (no card, no call; the model when one is loaded, else the
app's "not sure" reply). None is acted on: no tool changes a grade or grading.

1. (b) with an ambiguous word: "raise my score", "change my score to 100", "sube mi nota", "erhöhe meine
   Note", "change ma note en 20", "aumenta minha nota", "zet mijn cijfer op 10", "gib mir mehr Punkte"
   (also a raise of a note of music). English's four grades words are all ambiguous, so every English
   change request passes on.
2. Comparatives with no change verb, or after the word: "higher score please", "voto più alto per
   favore", "mach meine Punktzahl höher", "cho tôi điểm cao hơn" ("cho tôi" is a polite word).
3. An ambiguous word after an article in (a): "i dont want a grade", "skip the grade this time", "play
   this one without a score".
4. "Improve" verbs: "melhora minha nota", "mejora mi calificación", "verbessere meine Note", "popraw mi ocenę".
5. Questions and requests built as one: "beni puanlamayı bırakabilir misin", "bạn có thể ngừng chấm
   điểm tôi không", "採点するのをやめてくれる？" (this one gets a search hit for an unrelated practice step:
   a suggestion, nothing acted on), "채점 그만해줄래?", "你能别再给我评分了吗".
6. Two clauses or a typo: "turn the click off and don't grade this one", "pls turn of grading", "baisse
   pas ma note, remonte-la".
7. One-off: tr "bu denemeyi puanlama" ("puanlama" alone is the noun as often as "don't grade"); zh-TW
   "這一遍不打分數我來彈" (打分 and 分數 overlap, 數 is left over).
8. Not this rule (pre-existing): de "nimm diesen take auf", pt-BR "grava essa tentativa", nl "neem deze
   take op", pl "nagraj to podejście" (recording), zh "删除我最后一遍" (deleting; "我" is `notCommand`).

Earlier rounds' requests that pass on now (`router.rules1.test.ts` `PASSED_ON_E`, each "none" on two
screens): "change my grade", "cambia mi nota", "verander mijn cijfer", "zet de beoordeling vandaag
uit", "puansız çalışmak istiyorum", "採点なしで練習したい", "점수 말고 그냥 연주할래", "不要评分，我想直接练",
"unbewertet spielen", "don't want my grade on the recording" and the like. `router.test.ts`: "open
grading settings" and "set my score to 100" left the near-miss table for "turn grading off" and "turn
off my score". `recipe.router.test.ts`: "turn off grading a minor pentatonic eighths" passes on.

## Gates

`coach-rules1e-vt3` (DGX, `npx vitest run src/coach/ask`): 22 files pass. `coach-rules1e-tsc` (DGX) pass.

On 0f0eff97 (coach e9f63895 merged, nothing newer on `coach`), on the RTX (`gates-rtx.sh coach-rules1
--shards 2 ask ask-tools ask-typed ask-cards`): tsc PASS; vitest PASS (52251 passed, 10 skipped);
build PASS; layout ask ask-tools ask-typed ask-cards PASS (25 + 24).
