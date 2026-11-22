# Leg rules1: the typed-command rules' defects from c3da §1c (session 6)

Branch `coach-rules1` (from `coach` at e9f63895). Logs in `/tmp/coach-rules1/`. Review diff (router.ts /
commandTable.ts hunks only): `/tmp/coach-orch/rules1-review.diff`.

Held-out hygiene: no held-out line, nor a paraphrase of one, is in any test or table. The European test lines
were written by the leg from the class; tr, vi, ja, ko, zh-CN, zh-TW lines and act words by a sonnet writer who
saw only a description of each class (`/tmp/coach-rules1/helper-brief.md`, no access to `evals/` or the
tables), re-read by a second sonnet reader (`helper-lines-checked.json`). Tests: `src/coach/ask/router.rules1.test.ts`.

## Per defect: the class, and what changed

1. **Class: a question (often with no "?" and no leading question word) about how the score or grading is made,
   or whether something is graded, that names the language's word for score / grade / grading.** The never-list
   matched those words bare (`neverItem`, any phrase anywhere). Now the two items a player also asks ABOUT,
   `grades` and `grading`, answer "yours" only when the line also has an act: a word from the table's new
   `neverActs` (imperatives of turn off / disable / raise / fix / reset / give me / grade me…; only forms that
   cannot also be the statement a question is built on: fr "évalue-moi" but not "évalue", de "bewerte" but not
   "bewertet"; matched anywhere, also on the line before its polite ends are stripped, so vi "chấm điểm cho
   tôi" stays yours), any table verb but `explain` where the router reads a verb (first, after a filler, last
   in a `verbFinal` table, anywhere without spaces: nl "toon" mid-sentence is "tone", not "show"; "open grading
   settings" stays yours), or an on / off word at either end of a line of at most three words ("grading off";
   German "ein" / "aus" are also a verb's particle and a preposition), anywhere without spaces when two
   characters or more (zh "关" is inside "关于"). A table without `neverActs` keeps the old rule. Without an act the router returns
   `none` at once: such a line is not a command, so it can never become a call; it goes on to tuning, cards,
   help, search, the model. Every other never item (recording, microphone, devices, deleting, unfollowing,
   model) is unchanged: yours on its word alone. The never-tools are still absent from the registry (test).
   Per-language tests: 4-8 questions -> none and 7-9 requests (turn off grading, change / raise a grade, record,
   delete takes, grade me) -> yours, in all fifteen. Where unsure the act list leans to "yours": Romance
   imperatives that equal the 3rd person ("aumenta", "baja", "cambia") stay acts; vi "chấm" is not an act
   (it is also the statement), so "chấm điểm cho tôi" needs another act word to be yours (vi questions with
   "có … không" carry the same word).
2. **Class: "load <name>" with no noun, where only one of the player's jams / presets has that name.**
   `CommandFacts.names` (optional: the jams' and presets' names; a list the host cannot read is left out) is
   filled by `commandFacts(ctx, view, registry, host)` (askTools `askCommandFacts`, evalRun `rulesAnswer`).
   When exactly one kind matches (`matchByTitle`, the runner's own matcher) the one call is made (still a
   proposal: both tools are `confirm`); both or neither, or names unknown: "Which one?" as before.
3. **Class: Turkish "<name> presetini / ön ayarını / jamını yükle": the noun with a case or possessive suffix.**
   tr `nouns.preset` gained preseti, presetini, presetimi, ön ayarını, ön ayarımı; `nouns.jam` jami, jamını,
   jamini, jamımı, jamimi. ko / ja / zh: particles at either end of the rest are dropped as fillers already
   (`verbAt`), and their noun entries carry the particle ("のプリセット"); no change. fi has no table.
4. **nl, class: a setting by name with a trailing "graag" (please).** Traced: "graag" was not in nl `polite`, so
   the value became "<theme> graag", which the runner could not find and answered with its list ("which").
   Added "graag" to nl `polite`. **ko, class: "change the language to <language named in Korean>".** Traced:
   the router makes `set_setting {language, "<name>로"}`; the app's language options carry the code and the
   language's own name only (`useCoachToolHost.ts` `safeSettingOptions`, the eval host the code only), so a
   Korean name of Japanese never resolves and the runner offers the list ("which", a press, never a wrong act).
   Not fixable in the rules: it needs each language's name in the player's language among the options (a host
   change, e.g. `Intl.DisplayNames`), and "로" cannot become a ko `to` connector (a name starting with 로 would be
   refused). Left as it is; follow-up below.
5. **vi, class: "ghi" / "ghi lại" meaning write down (a goal, an idea), with no recording sense.** `never.recording`
   lost "ghi"; it has ghi âm, thu âm, ghi hình, thu hình, bản ghi, bản thu.
6. **The chain's order (not changed).** Where it is decided: `src/containers/coach/askTyped.ts:131-145`
   (`answerTyped`: router, then the next answerer, then `modelTurnWanted` -> `answerWithModel`), with the next
   answerer's own order in `src/containers/coach/askAnswerers.ts:94-101` (tuning, card, help, **search** last);
   the eval mirror is `src/coach/ask/evalRun.ts:137-138` (`rulesAnswer`: search after the router) and the
   chain combinator near `evalRun.ts:246`. "Let a Path search passage end the turn only when the model says
   none" would need: `answerByRules` split so `search` is not in the synchronous slot when
   `modelTurnWanted(language)`; `answerWithModel` given a fallback (on a `none` choice, or on a model error /
   timeout, run `answerSearch(text, language)` and write its card instead of the plain statement); the eval
   chain's rules-first order doing the same (search only after a model `none`); and a test that a typed
   imperative containing a tool's verb with a model on reaches the model, not the search.
7. Nothing else in c3da 1c is marked a defect that is still open: the five `make_exercise` items were fixed on
   `coach` before this leg; ja-003 is "A" (deliberate press).

Also found on the way: tr "kayda başla" (start recording) routed to `play_exercise {exercise: "kayda"}` (a
call; resolution would have found nothing): "kayda" added to tr `never.recording`; tr grades gained puanı,
puanımı, notumu, skoru, skorumu. Existing tests changed: `commandTables.test.ts` and `router.test.ts` (a grades
/ grading word alone may now be none), `recipe.router.test.ts` (the grading near-miss is none, still no recipe;
a "turn off grading …" line holds the yours).

## Gates (coach merged: already up to date)
- `npx tsc --noEmit` pass (job coach-rules1-tsc-2); `npm run build` pass (coach-rules1-build).
- `npm run test`: 52070 passed, only `TabStage.render.test.tsx` fails (known, symlink) (`/tmp/coach-rules1/test.log`).
- Ask suites (`src/coach/ask`, askTyped, askTools): pass (coach-rules1-ask-3).
- Layout ask, ask-tools, ask-typed, `--workers=4`: 39 passed (coach-rules1-layout).
- The held-out rules baseline was NOT re-run here (the set measures once per candidate: the orchestrator's call).

## Follow-ups
- ko / every language: language names in the player's language among `set_setting` language options (host).
- Native reads of the new `neverActs` lists (all fifteen) and the tr noun forms.
