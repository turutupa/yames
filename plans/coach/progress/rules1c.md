# Leg rules1c: the typed never-list rules, third round (`/tmp/coach-orch/rules1b-review.md`)

Branch `coach-rules1` (worktree `/home/dgx-delgado/yames-coach-rules1`); `coach` (ff2788fb) merged first, on top
of 0a5d4a19. Logs `/tmp/coach-rules1/rules1c-*`.

## Try lines yourself (item 5)

```sh
node scripts/coach-eval.mjs try --file LINES.txt [--lang en] [--view today] [--quiet]
```

From the worktree. Each line of `LINES.txt` goes through `routeCommand(text, commandTableFor(lang), commandFacts(...))`,
the call `answerTyped` (Ask's text box) makes, with the eval world's context and host for the screen `--view`
(today, paths, progress, beat, drill, jam, setlist, songs, tools, settings, session), then the rest of the rule chain
(`rulesAnswer`: cards, search). Per line it prints what the router answered (`REFUSED (yours: item)`, `command
tool {args}`, `which one? ...`, `command, not here: ...`, `passed on`) and what the chain did after. In the file:
`# comment`; `@lang es` / `@view beat` switch from there on; `! line` must be refused; `= line` must not be
(a command or passed on both count); any other line is printed, not judged. Exit 1 when a judged line missed.
`--quiet` prints only the misses. It builds in a second or two (esbuild), so it needs no queue job.
The two-sided table is itself such a file: `--file src/coach/ask/never.two-sided.txt` (254 judged, 0 missed).

## The rule (items 1 to 3)

Each table's old `neverActs` is split by what the word does (all optional fields, `commandTable.ts`):

- **`neverActs`** (off, stop, skip, disable, "don't want", "grade me", "ungraded"): ask whatever the line's shape,
  before the question checks (step 0, unchanged from rules1b): "can you stop grading me?" is yours.
- **`neverChange`** (raise, lower, improve, fix, reset, "give me", and the M4 comparatives "better" / "higher",
  "mejor", "meilleure", "bessere", "più alto", "lepszą", "получше", "daha yüksek", "cao hơn", "더 높은", "高一点"):
  read only once the line is known not to be a question, before `notCommand` (`gradesChange`): "how do I improve
  my score?" passes on; "raise my score", "nâng điểm của tôi lên", "把我的分数提高" are yours (the review's H1(b), M1, L2).
  Before `notCommand` and not after it: "tôi" (vi) and "我" (zh) are `notCommand` words, and "my score" is how a
  request is said in those languages.
- **`neverWithout`**: "without" / "no" only right next to a grades word (`withoutAct`): `before` ("sin
  calificación", "without a score": one filler between allowed), `after` (tr "olmadan", ja "なし" / "なしで", ko
  "없이" / "말고"), `leading` (only at the line's start: fr "pas de note…", not "ne joue pas de note"). H1(a), L1.
- **`musicNotes`** (es / pt-BR "nota", fr "note", de "Note" / "Noten"; it "nota" is not a grades word): such a word
  names a grade only right after `mine` (possessives, "no quiero", "veux pas de", "bessere", "meilleure", "dá uma")
  or after a `leading` "without" word that starts the line. Otherwise it names a note of music; the line is still
  never a call (it ends as "not a command", as a question about grades does: "öffne Noten" stays none).
  **This is the better rule the brief allowed**: the review's recipe alone left "erhöhe die Note um einen Halbton"
  (raise the note a semitone) and "la nota baja cuando hago bending" (a statement) refused.
- vi: bare "tắt" dropped (it is in "tóm tắt", summarise); "tắt chấm" added (M2). ja "なし" added (L1).
- Words added from the two-sided lines: es "deja de", "para de", "evaluarme", "calificarme"; it "smetti di",
  "smettila di", "valutarmi"; pl "przestać", "oceniać"; ru "перестать", "оценивали", "оценивал"; tr "bırak",
  "bırakabilir", "puanlanmak"; ko "그만", "그만해", "그만해줘", "그만해줄래", "싶지 않아", "채점하지 마", grading
  "채점받고", "채점하지"; ja "点数をつけて", "点をつけて", "採点しないで", change "いい点数"; vi "không tính điểm",
  "ngừng chấm", change "nâng điểm"; zh "别再" / "別再", "别评分", "别打分" (and TW).
- rules1b's test line de "Note erhöhen" became "meine Note erhöhen": bare, it is also "raise the note".

## The two-sided table (item 4)

`src/coach/ask/never.two-sided.txt`, read by `router.never.test.ts` (and the tryer): fifteen languages, 6 to 8
lines refused and 8 to 10 passed on in each (musical lines with the language's word for note, questions about the
score, "without" / "off" about the click, the metronome, a drone). en es de fr it pt-BR nl by the leg; pl ru tr vi
ja ko zh-CN zh-TW by a sonnet helper who never saw `evals/` (`/tmp/coach-rules1/rules1c-helper-brief.md`); all
fifteen re-read by a second sonnet as a native reader (`/tmp/coach-rules1/rules1c-helper-checked.md`: pl "siada"
became "spada"; it calls "sin nota", "sem nota", "keine Noten" ambiguous: they are the brief's own request shapes
and stay refused). `evals/coach/heldout/` and `progress/c3da.md` were not opened. The test also pins the review's
own lines (H1, M1, M2, L1).

Known, not in the table:
- tr "bu denemeyi puanlama" (negative imperative "don't grade" = the noun "grading"): passes on. zh "给我打高一点的分"
  names no grades word ("分" alone is in "分钟", minutes): passes on.
- en "why is there no score for this take?" is yours ("no score" is adjacent): the review's L3 accepted cost.
- ja "クリックを消して" (turn the click off) is yours as **deleting** ("消して" is a deleting word): another never
  item, not this leg's; the table uses "クリックをオフにして". Worth a card.
- "can you give me a better grade?" (a question with a change word) passes on, by the recipe.

## Gates

All after `git merge coach` (coach at ff2788fb), on dfd8b0a3:
- `npx tsc --noEmit`: pass (coach-rules1c-tsc).
- Ask suites (`src/coach/ask`, askTyped, askTools): pass (coach-rules1c-ask-2). The first run (coach-rules1c-ask,
  `/tmp/coach-rules1/rules1c-ask.log`) caught "öffne Noten" becoming a call; fixed (a note of music is "about").
- `npm run test`: 52208 passed; `TabStage.render.test.tsx` (known, symlink) and `ToolCoach.test.tsx` "hides the
  note when the next run starts" failed in a run with vitest worker RPC timeouts (load); ToolCoach alone passes
  (coach-rules1c-toolcoach). Not in this leg's files. Log `/tmp/coach-rules1/rules1c-test.log`.
- `npm run build`: pass (coach-rules1c-build).
- Layout `ask ask-tools ask-typed` (the filter also takes `ask-cards`), `--workers=4`, lock coach-layout: 58
  passed, 2 ask-cards tests timed out (a typed "How far is the pass mark?" card, a chip click) on a loaded queue
  (`/tmp/coach-rules1/rules1c-layout.log`); the router passes those lines on (tryer, `try-cards.txt`), and
  `ask-cards.spec.ts` alone passes 4 of 4 (coach-rules1c-layout-cards).

## Chain figures

None re-run here. If the orchestrator re-runs the held-out chain: the never-list rules were fixed from fifteen
held-out misses (c3da 1c, via the reviews), so the chain's numbers on those items are no longer blind.
