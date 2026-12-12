# w3-askoff: Ask with the coach model Off

Branch `w3-askoff`. The design is `fw-shots/w3-askoff/DECISIONS.md` (rounds 1 and 2) and the approved mocks
`fw-shots/w3-askoff/mocks/`. Built screens: `fw-shots/w3-askoff/built/`.

## What changed

- **Phase 1 (pure logic, 6428580609):**
  - `coach/ask/pointer.ts`: a question to a Path or Step, with its own goal quoted.
  - `offRules.ts`: the model-off sentences.
  - `helpOff.ts`: a looser English help matcher.
  - `offSession.ts`: the tempo ladder and bar folding.
- **Phase 2 (wiring and UI):** one predicate, `askModelOff(lang)` in `containers/coach/askOff.ts`. With a model
  selected nothing runs.
  - **`answerTyped`, after the router:**
    - Session tempo and loop:
      - On a Take's ready screen, typed "slower" / "faster" / "N bpm" one rung away act at once, through the
        chip door (`pressChip`).
      - Several rungs away act through the new host `setRung`, with an Ask-local Undo. Its still-good check
        is: tempo, ready screen, same Exercise, no Take. It is retired by noteAskUndos / noteAskTake /
        noteAskToolView, and a chip press and a typed tempo retire each other's Undo.
      - Off the ladder: Ask's own proposal to the nearest end, with the range as its first fact line. When the
        tempo is already at that end, the line alone.
      - A bare "60", or a tempo typed on a result screen, stays a proposal.
      - "loop bar 3" on a 2-bar Exercise: the loop proposal, with the fold fact line first.
    - Then the off rules:
      - A complaint gives the Slower / Faster proposal, or the tempo help entry where no tempo moves.
      - A bare start word on the ready screen plays the Take through the new host `startTake`. Its record is
        written only when the Take has really started, and held until the Take ends.
      - "what next" is the plan-next card in a Session, and the Start today's Session proposal on Today.
        "what should I learn" is that proposal too.
      - "how do I get faster" is the What should I try? card.
      - "why did I fail" gives the pass-mark-distance card. "loop the bars I messed up" gives the Session's
        own loop bars.
      - "go back to 70" and "back to Today": the router keeps "back" out of commands, so these two shapes are
        handled here, model off and in English only.
  - **`answerAsk`'s non-model branch:** the looser help matcher, then the new pointer turn, then the fallback.
    - The pointer turn: "Closest match in your Paths:", the card with its own goal quoted, "Open this Step" or
      "Open this Path" (the existing open_step / open_path call), the source line, and up to 2 "Also:" links.
    - The fallback is `off` / `offSession` / `offPlain`. `offModelHint` is added only under askNothingKey's exact
      `offer` condition. While a model loads, the getting-ready line stays.
  - **UI:**
    - The pointer card.
    - Fact lines on proposals.
    - The chip row: one wrapped row with action chips first. On a phone it also shows while typing in the
      empty state, as one line that scrolls sideways. Both test ids are kept.
    - No head model chip on a phone when there is no model to choose.
    - The thread scrolls to the end, but never past the top of the last question.
    - The `font` shorthand fix (chips and buttons are now 14 px).
    - The quote rule uses `--text-faint` in light themes.
    - Card sentences in Ask are 15 px.
  - **Strings:** 10 new keys, in 15 locales, listed in `LOCALES-UNREAD.md`.

- **Final-panel fixes (tech):**
  - "back to 70" without its unit is now the one-press proposal; only "back to 70 bpm" acts at once.
  - A line with "?" ("start?") never starts the Take.
  - A typed "start" is bound to that one start: if no Take follows, it is forgotten when the view or step
    moves, when another line is typed, or after `START_WAIT_MS` (15 s). A Take started later by hand is never
    recorded as the typed one.

- **After the merge (w3-askoff-fix):** 5 tests outside the earlier 33-file run pinned the old bare "Nothing…"
  line or the outcome "asked" where the model-off answer now speaks: askAdvice, askAdvice.phone (×2),
  askProseTurn (de) and askModelTurn (tier Off). Only their expected text or outcome changed; no code changed.
  The no-model-call assertions were kept, and askAdvice's model-Off case gained an explicit one. Advice-card
  and prose rules are unchanged.
- Full vitest on the merged state: 620 files passed, 2 failed (tokens.test and mobileComposition). Both also
  fail on wave3 before w3-askoff (they came in with w3-setup) and were not fixed here.

## Decisions taken in the build

- `{{topic}}` uses the Paths screen's order (`pathTracks`), so it is "Rhythm Foundations" for the reviewers'
  player. The mocks say "Triads".
- A pointer whose Path title matched names the Step that introduces it, and opens that Step.
- The eval's judge (`offEval/classify.ts`) is still strict:
  - A pointer is `good` only for the expected Path, and for the expected Step when one is expected. The
    expected Path at another Step is `pointer`.
  - The fallback is `good` only for `fallback` items.
  - A host change that is not expected is `wrong-action`.
  - Host-run calls (`startTake`, `setRung`, `nudgeTempo`) and receipts with no router call are read as the
    calls they stand for.
  - A loop proposal whose fact line names the asked bar counts as saying the fold.
- The eval world gained the Session's doors (`nudgeTempo`, `setRung`, `startTake`). Its below-the-mark Take now
  carries the spot the Session would name.

## Before / after (`askOffEval.test.ts`, 80 items)

| | good | pointer | fallback | wrong-answer | wrong-command | wrong-action |
|---|---|---|---|---|---|---|
| before | 28 | 0 | 48 | 3 | 1 | 0 |
| after | 73 | 2 | 2 | 1 | 2 | 0 |

That is 73 good (91%), or 75 counting the two right-Path pointers (94%). Table: `w3-askoff-eval-after.md`.

Still failing:
- `rv-what-next-today` and `rv-learn-today`: the set expects cards, but DECISIONS says Today's "what next" and
  "what should I learn" give the Start today's Session proposal. The expectations disagree with the approved
  design. They are listed for the owner and were not edited.
- `loop-2-3-ready`: the runner's `printedLoopBars` refuses bars across rounds (`acrossRounds`). That is a runner
  rule, not this leg's.
- `plan-skip-ready` ("skip this"): there is no tool to move to the next part.
- `topic-change-chords-today`: every word is generic, so there is no pointer.
- `topic-pentatonic-today` and `topic-145-step`: the right Path at another Step.

## Tests

- **New:** `askOff.test.ts` (39), `AskPanel.askoff.phone.test.tsx` (3), and phase 1's pointer, offRules,
  helpOff and offSession tests. The askOff tests were checked against a revert: 20 fail without the wiring.
- **Updated for the intended change:** askTyped, AskPanel and chipPress (`askOff.ts` is now a caller of the
  chip door), plus the eval ratchet.
- **Layout (run directly, Chromium):**
  - `ask-typed.spec.ts` has new scenes: the pointer and the fallback at 1440 and 412, the Session's Slower chip
    in view with a draft and after an answer, and the built pictures.
  - `ask.spec.ts`: the phone model button is hidden, and "why is 90 slow?" is never a pointer.
  - ask-cards, ask-help, ask-make, ask-make-phone and ask-path-cards: their measuring helpers skip the
    keyboard-up row, which scrolls sideways by design. ask-help also counts the pointer turn.
  - All Ask layout specs, notebook and coach-model: green.
- `npx tsc --noEmit -p .` is green.

Not run: the full vitest suite and the full layout suite (the DGX queue is blocked). They are left to the
relay's RTX gate.

## Shared files touched (outside src/coach/ask and src/containers/coach)

- `src/coach/tools/host.ts`: `setRung` and `startTake` members, and stubs.
- `src/coach/tools/chipPress.test.ts`: the callers list.
- `src/styles/ask.css`.
- `src/locales/*/ask.json`, `help.json` and `coachTools.json` (45 files).
- `plans/coach/LOCALES-UNREAD.md`.
- `tests/layout/ask.spec.ts`, `ask-typed.spec.ts`, `ask-cards.spec.ts`, `ask-help.spec.ts`, `ask-make.spec.ts`,
  `ask-make-phone.spec.ts` and `ask-path-cards.spec.ts`.

`src/containers/coach/useCoachToolHost.ts` (the real host's `setRung` / `startTake`) is in containers/coach.
Nothing frozen moved, and the router pin is green.
