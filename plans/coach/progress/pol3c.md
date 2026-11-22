# pol3c: the polish list, Ask and the words

Branch `coach-pol3c` (worktree `/home/dgx-delgado/yames-coach-pol3c`), from `coach` at bde3c306 (int2 and inst2 merged).
Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "pol3c", plus inst2-review LOW-1 / LOW-2.

## Items

| Item | State | Test |
|---|---|---|
| inst2 LOW-1: retired Undo back after a failed save lands post-Take | done: the retired marker is the press's undo record (stable token), not the receipt object | `InstrumentAsk.notNow.test.tsx` "pol3c: a failed save that lands after a Take…" |
| inst2 LOW-2: Today's Not now receipt outlives the question | done: a "Not now" receipt renders nothing once `instrumentAskDue` is false | `InstrumentAsk.notNow.test.tsx` "pol3c: a Not now answered since in Settings…" |
| pol3a L1: pin note stays after a jam take | done: `notePinsTakeChanged()` (pinShape.ts), called beside `noteAskJamTake` in useCoachToolHost | `pinShape.test.ts` "pol3c: a jam take's end redraws…" |
| pol3a L2: short-window gap hits phones | done: `.main-window:not(.is-mobile)` prefix (metronome.css) | `src/styles/pol3c.css.test.ts` |
| pol3a L3: "Unsaved metronome" display:none | done: clipped visually-hidden (shell.css) | `src/styles/pol3c.css.test.ts` |
| pol3a L4: ja 1小節目 / ko 1마디째 refused by accident | done: one bar's exception only where the place ends where the count's unit ends | `recipe.locales.test.ts` "bar 1 as a place…"; ja/ko recipeCases `none` lines |
| pol3a L5: refocus debounce on Date.now | done: performance.now() | `src/coach/useReminder.refocus.test.ts` |
| pol3a L6: model working turn after the divider | NOT done, on purpose: appending the working line before the capability await flashes "Looking for more… Stop" on every gate-no (CPU backend etc.); the prose half is c3cd's file region. A navigation inside a few-ms await is the only case. |
| handoff 15b: "play some music" | done: optional `vagueThings` in the command tables (en, es); `parseVerb("start")` returns null on an exact match | `router.test.ts` NEAR_MISSES_NONE + "pol3c: es 'toca algo de música'…" |
| handoff A6 L5 | done: pinned as they read after rules1c (8 route, 3 unread on purpose) | `recipe.locales.test.ts` "pol3c: the show lines pol3a left" |
| handoff 12 (proposal marks the Step row), A4, A10 L5 (Rust), A11 (HANDOFF-S5 LOW list), C13 (flaky tests) | NOT reached (size) | |
| it "asticella" | no change: the glossary's it word for the pass mark IS "asticella" (`plans/COACH_I18N_BRIEF.md` line 30; the high-jump crossbar, as de Messlatte, es listón, pl poprzeczka, ru планка; the music bar is "battuta"). All 95 en "pass mark" strings carry it. No sonnet reader: nothing to replace. | `src/test/parity/passMarkWord.test.ts` (all 14 locales' glossary word on every "pass mark" string) |
| rules1d M1-M4, L2 | already fixed by rules1e (merged): each line passes on (`/tmp/coach-pol3c/rules1d-ml.txt`) | rules1e's |
| rules1d L1 (missed refusals) | left: es "cámbiame la nota a un diez" (nota is ambiguous: a fix refuses "cámbiame la nota a un re"), tr "bu denemeyi puanlama" (noun as often): both need a wider refusal. pl / tr "100 yap" / ja now refuse. | |
| rules1d L3 (ordinary commands unrouted) | ja / zh loop ranges done (`placedRange` in router.ts); de "moll pentatonisch" added; fr "montre ma progression" left ("progression" is also a chord progression: a wrong go_to risk); de "A-Moll" (hyphen) left | `router.test.ts` "pol3c: a range of bars…"; de recipeCases line |

## Gates

- DGX: `coach-pol3c-tsc` pass; `coach-pol3c-vt2` (src/coach/ask + the touched files) 1 fail, fixed (L4's test mid-line), `-vt3` pass; `-vt4` pass.
- RTX at 93d6449a (coach 8f57c323 merged): tsc PASS, build PASS, layout ask ask-tools ask-typed ask-cards ask-help PASS (28 + 27);
  vitest FAIL 1 of 53,110: `CoachReminderRow.test.tsx` "one read for the pair" faked Date but not `performance` (L5's clock): fixed in 504ce3e3.
- RTX at 504ce3e3: tsc PASS, vitest PASS (53,100 passed, 10 skipped), build PASS, layout tool-coach PASS (57; for the
  stylesheet change). The ask specs passed at 93d6449a, which differs only by that test file.

Fixtures after the router changes (`node scripts/coach-eval.mjs try --file … --quiet`): never.two-sided 0 "=" / 19 "!" missed,
never.reader 0 / 50, never.reader4 0 / 13: unchanged.
