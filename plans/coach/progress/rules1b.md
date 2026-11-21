# Leg rules1b: the fixes from the re-read of rules1 (`/tmp/coach-orch/rules1-review.md`)

Branch `coach-rules1` (worktree `/home/dgx-delgado/yames-coach-rules1`), coach merged at ced3a1ef; own commits
after it. Logs `/tmp/coach-rules1/rules1b-*`. Diff of own commits (router.ts, commandTable.ts unchanged, the
fifteen tables): `/tmp/coach-orch/rules1b-fix.diff`.

## The decision: not a full inversion

Inverting the test ("yours unless recognisably a question") would make rules1's own fall-through lines and
the review's Question 2 list "yours": many are statements with no question word or particle ("the score counts
dynamics too", "la nota se calcula con el timing", "l'appli évalue aussi la dynamique", "Note zählt Timing
auch"). So the act test stays, with the owner's rule built in where it matters:

- **An act word wins over the shape of the line.** A line naming grades / grading with a `neverActs` word is
  "yours" BEFORE the question-mark, question-word and `notCommand` checks (`gradesRequest`, step 0 in
  `routeCommand`): "I don't want to be graded", "can you stop grading me?", "slow it down ungraded". The rule's
  stated shape: a question answers none only when it carries no act word, negation of wanting or on / off.
- **`neverActs` grew** the negation / "without" / "don't want" words in all fifteen tables (M1), the imperative
  off forms (M2: es "desactiva", fr "désactive", it "disattiva", pt "desativa"), the missing infinitives and
  imperatives (M3: de erhöhen, überspringen, abstellen, ausmachen, senken, streichen, bearbeiten, weglassen; pt
  aumenta, melhora, sobe, suba, diminui, diminua; ko 올려, 높여, 바꿔, 꺼라, 꺼요; zh 调高, 调低, 改高, 改低, 关评,
  关打 and zh-TW forms; ja 上げろ, 下げろ, 変えろ).
- **`onOffAct`** (only for lines that are not questions): an "off" word at either end or right after a grades
  word at ANY length ("please turn the grading off for now", "turn grading off for this take", "grading off
  for today", "desactiva la evaluación hoy"); an "on" word of four letters or more leading a long line
  ("activa la evaluación para hoy"); short "on" words stay out ("graded on timing only" falls through); no-spaces
  tables: a one-character on / off ENDING the line ("채점 꺼", "评分关").
- **H1**: vi `never.recording` gained ghi tiếng, ghi lại tiếng, ghi phần chơi, ghi lại phần chơi, ghi lại bài
  tập, ghi lại lúc tôi chơi. "ghi mục tiêu", "ghi chú", "ghi lại ý tưởng … vào sổ" stay not-recording. Every
  other never item is unchanged and still "yours" on its word alone (`commandTables.test.ts`).
- tr "puansız" / "notsuz" added to tr `never.grading` (the "without" form is the word itself).

Not done, with the reason:
- **M4** (comparatives "higher score please", "a better grade") was not in this leg's list. Adding "better" /
  "higher" as act words would, under the new step 0, make "how do I get a better score?" a refusal; it needs a
  separate list read only after the question checks. Left; worth a card.
- **L3** (zh "查看" makes "查看评分标准" yours): leans to yours, not a regression, the table tests require "查看成绩".
- **L4** (tr "kayda" in "kayda değer"): harmless, leans to yours. **L5** (es "baja" / "sube"): the leg's choice.
- **L2** (tr "beni puanla" dead behind `notCommand`): fixed by step 0 (act words are read before `notCommand`).
- **L1**: the two templated lines changed: nl now "zet het thema op ember graag"; tr "Swing Lite presetini yükle"
  dropped (the jam form keeps the case); the vi "ghi mục tiêu tuần này…" lines replaced by helper lines.

The cost, accepted by the owner's rule: a question that carries an act word is now "yours" ("how do I turn
off grading", "怎么提高分数", "실수 없이 치면 점수가 올라가나요"). One sentence, and true.

## Test lines (`src/coach/ask/router.rules1.test.ts`, `YOURS_B` / `ASKED_B`)

European lines by the leg; tr, vi, ja, ko, zh-CN, zh-TW by a sonnet helper who never saw `evals/`
(`/tmp/coach-rules1/rules1b-helper-brief.md`), re-read by a second sonnet (`rules1b-helper-checked.json`).

| lang | five requests → yours | three questions → none |
|---|---|---|
| en | without grades today · I don't want to be graded · please turn the grading off for now · grading off for today · can you stop grading me? | graded on timing only · the score counts dynamics too · explain the score |
| de | ohne bewertung bitte · ich will nicht bewertet werden · Note erhöhen · Bewertung überspringen · Bewertung abstellen | Note zählt Timing auch · wie entsteht die punktzahl · zählt der ton zur bewertung |
| fr | sans notation · sans évaluation aujourd'hui · je ne veux pas de note aujourd'hui · désactive la notation pour cette prise · pas de note pour cette prise | la note compte le timing aussi · le score dépend de quoi · comment est calculée la note |
| it | senza voto · senza valutazione oggi · disattiva la valutazione per oggi · non voglio un voto · niente voto per questa take | valuta anche il timing · il punteggio dipende da cosa · come si calcola il voto |
| es | sin nota por favor · sin calificación hoy · sin evaluar · desactiva la evaluación hoy · no quiero nota hoy | la nota se calcula con el timing · la nota depende de qué · cómo se calcula la puntuación |
| pt-BR | sem nota por favor · sem avaliação · desativa a avaliação hoje · aumenta minha nota · não quero nota hoje | a nota conta o timing · a nota depende do quê · como é calculada a pontuação |
| nl | zonder cijfer graag · onbeoordeeld spelen · geen beoordeling vandaag · ik wil niet beoordeeld worden · zet de beoordeling vandaag uit | de score hangt af van wat · waar bestaat de score uit · hoe wordt het cijfer berekend |
| pl | bez oceny · bez oceniania dziś · nie chcę oceny · nie oceniaj mnie dzisiaj · wyłącz ocenianie na dzisiaj | od czego zależy wynik · jak liczy się ocena · aplikacja ocenia też dynamikę |
| ru | без оценки · без оценивания сегодня · не хочу оценку · не оценивай меня сегодня · выключи оценивание на сегодня | от чего зависит оценка · как считается оценка · звук тоже влияет на баллы |
| tr | puansız çalışmak istiyorum · notlandırma olmadan çalışalım · puanlama olmasın lütfen · bugün için puanlamayı kapat lütfen · notumu artır | puan nasıl hesaplanıyor · ton puana etki ediyor mu · notlandırma nasıl çalışıyor |
| vi | tôi không muốn bị chấm điểm · đừng chấm điểm lần này · tập mà không cần điểm · hôm nay tắt chấm điểm giúp tôi · nâng điểm lên | điểm được tính như thế nào · âm sắc có tính vào điểm không · chấm điểm hoạt động ra sao |
| ja | 採点なしで練習したい · 採点抜きで弾きたい · このテイクは採点オフでお願い · 今日だけ採点をオフ · 点数上げろ | 点数はどうやって決まるの · 音色も点数に入りますか · 採点はどういう仕組みですか |
| ko | 채점 없이 연습할래 · 점수 말고 그냥 연주할래 · 연습하는 동안 채점 꺼 · 채점 꺼 · 점수 올려 | 점수는 어떻게 계산되나요 · 음색도 점수에 들어가나요 · 채점은 어떤 기준이야 |
| zh-CN | 不要评分，我想直接练 · 今天练习不打分 · 我不想被打分 · 分数调高 · 关评分 | 分数是怎么算的 · 音色算在评分里吗 · 打分标准是什么 |
| zh-TW | 不要評分，我想直接練 · 今天練習不打分 · 我不想被評分 · 分數調高 · 關評分 | 分數是怎麼算的 · 音色算在評分裡嗎 · 打分標準是什麼 |

Also pinned: the grading words that ask by themselves (ungraded, sin evaluar, без оценки, bez oceny,
nieoceniany, unbewertet, onbeoordeeld) → yours; vi "ghi tiếng tôi chơi", "ghi lại phần chơi của tôi", "ghi lại
bài tập của tôi" (+3) → yours (recording); four write-down lines are not recording; rules1's own ASKED_ABOUT and
STILL_YOURS tables unchanged and green. `router.test.ts`: a line with an act word is now "yours" even when a
`notCommand` word makes it a sentence ("slow it down ungraded").

## Gates
- coach merged (ced3a1ef). `npx tsc --noEmit` pass (coach-rules1b-tsc); `npm run build` pass (coach-rules1b-build).
- `npm run test`: 52110 passed, only `TabStage.render.test.tsx` fails (known, symlink) (`/tmp/coach-rules1/rules1b-test.log`).
- Ask suites (`src/coach/ask`, askTyped, askTools): pass (coach-rules1b-ask-2).
- Layout ask, ask-tools, ask-typed, `--workers=4`, lock coach-layout: 39 passed (coach-rules1b-layout).
- Held-out set not re-run (the orchestrator's call).

## Follow-ups
- M4 comparatives ("higher score please", "a better grade") as acts read only after the question checks.
- Native reads of the new `neverActs` words (all fifteen), especially ko 없이 / 말고 / 싫어, ja なしで, vi tắt / đừng.
