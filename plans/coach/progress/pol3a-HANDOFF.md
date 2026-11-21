# pol3a handoff: what the next polish leg takes

Branch `coach-pol3a`, worktree `/home/dgx-delgado/yames-coach-pol3a`. Status per item and its test:
`plans/coach/progress/pol3a.md`. pol3a stopped by plan at its size limit (the queue was six jobs deep
for most of the run, so each check cost a long wait).

## Not reached

- **Brief item 12** (mock 16, note 5: "the page marks the row the proposal points at"). What it needs,
  found while reading: the mock's rule is `.step-rows li[data-target] { box-shadow: inset 3px 0 0
  var(--l-amber) }` (`~/yames-coach-design-out/mocks/coach.css:180`). A `Proposal` carries no
  `resolved` by design (`src/coach/tools/run.ts:145`), so the tool must hand out a display-only
  target, like `preview` (`types.ts` `Proposal`): `play_exercise`'s `propose` in
  `src/coach/tools/practice.ts` already resolves `{ pathId, exerciseId }`. Then the open proposal
  turn's target (askStore, `kind: "proposal"`, `state: "open"`) marks the matching exercise row of the
  Paths Step page; a static box-shadow in a theme token (no animation, nothing during a Take, the
  panel is not mounted then); gone when the proposal is dismissed, expired or pressed. A layout scene
  in `ask-tools.spec.ts` or `ask-path-cards.spec.ts`.
- **Brief item 15, second half** ("play some music" → a near-miss): waits for c5a1b's merge (the
  command tables are its); not merged when pol3a stopped.
- **A4** (a) the plateau's "Rest it till Monday 4:49 AM" needs the owner's call or a planner change
  (t2e's file); (b) Paths at 1160: the suggestion card 34 px short of the grid (`.coach-note` 820 px
  against ~850; Progress overrides to 980): a picture first.
- **A6, rest of L5**: the de show lines (`zeig mir as dur`, `zeig mir dis moll`, `zeig mir es dur` as
  NONE), nl `toon es majeur` / `toon as mineur`, nl chords `es7` / `as7`, pl / ru chord `h7`, es / pt
  `muestra a menor escala` / `mostra a menor escala` as NONE. Pin them in the per-locale cases after
  rules1c merges (it is rewriting the router's tests).
- **A10 L5**: the Rust test of `listAttemptTimesSince` checks the cascade, not the join (an orphan
  attempt written with foreign keys off); a Rust test only.
- **A11**: HANDOFF-S5's LOW list (`int1b-review.md` six, `c4a2b-review.md` three, `chip1b-review.md`
  fast-tap, `lb1b-review.md` three, `c3b2ab-review.md` 1 and 3, `c5b2-review.md` L5), under
  `/tmp/coach-orch/`.
- **C13**: the load-flaky tests (`pol2-extras.md` item 13); `ToolCoach.test.tsx` "after Listen goes off"
  and `useSessionRun.startPath` are pol3b's.

## Seen, not mine

- it/ask.json says "asticella" (the bar) for the pass mark in about a dozen strings. The owner's rule
  is "the pass mark" in English; whether the other languages follow it is the i18n brief's call.
