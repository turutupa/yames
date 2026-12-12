# w3-polish2, work package A ("learning pages"): progress

Branch `w3-polish2-a` (worktree `yames-w3-polish2-a`), from `w3-polish2` @ 13a31efa. Spec: `fw-shots/w3-polish2/mocks/`
(DECISIONS.md first, then NOTES, PANEL-tech incl. Round 2, PANEL-guitarist incl. Round 2). Commits are listed in the
"Commits" section at the end; every item names the test that fails without its fix. "Verified failing" means the test was
run against the unfixed code (a throwaway worktree at the base commit with only the new tests copied in, or, for CSS, the
base `session.css` swapped in for the run) and failed there.

## Items

| # | Verdict | What changed | Test that fails without it (verified failing) |
|---|---|---|---|
| 1 | FIXED | "my Paths" for membership, "daily mix" for the switch. Path page: "Add to my Paths" (tonal) / "✓ In my Paths" + quiet "Remove from my Paths" (a `<button>`, 36/44 tall), the SUBSCRIBED chip on the page removed, the mix switch inside the card under a hairline. List cards' tag "In my Paths" (`data-badge="subscribed"` kept). Test ids `path-subscribe` / `path-unsubscribe` kept. 7 session + 3 help + 10 coachTools keys. `follow_path` / `find_edge` tool names and notes untouched. | `PathsView.test.tsx` "a Path in my Paths says so…", "…offers Add to my Paths", the list badge and `levelSubscribed` tests; `learningWords.test.ts` (20 keys never say subscribe/follow); `w3-polish2-a.spec.ts` (Remove ≥44 px on a phone) |
| 3 | FIXED | One helper `nextExerciseOf` (StepDetail's `next` rule, StepDetail now uses it) and `stepPlayOf` (plays only when the next Exercise is gradable and the Path runnable). The Path page's big button and the list card's Continue call `actions.playExercise(path, step, next)` and name the Exercise on a second line; else they read "Open Step {{n}}" (new key `session.paths.openStepPage`; `openStep` stays in DELIBERATELY_REMOVED), have no second line and open the Step page. The where-card's Step title is a link (button, underline, ›, `data-testid="path-where-step"`). The list card itself and its title still open the Path page without playing (guitarist's round-2 condition). No change in `src/session` or the Take flow. | `PathsView.test.tsx` "the Path page's big button plays" (4 tests: plays the first unpassed gradable Exercise, Start on a new Path plays, the title opens the Step page, the fallback says Open Step N and opens it) and "Continue on a followed Path plays its next Exercise, named"; `PathsView.prerequisites.test.tsx` "…which still starts" (now: it plays) |
| 4 | FIXED | "Push the tempo" (`session.edge.start/kick/offerTitle`, `coachTools.verb/receipt/propose.findEdge*`), "Top clean tempo so far / Your top clean tempo today / Top clean tempo", "Skip by testing out" (`session.paths.testOut`, `coachTools.verb.testOut`), the help clause. Phone Exercise actions are a 2+1 grid (Hear it + Play this, Push the tempo full width). 13 keys. | `learningWords.test.ts` (climb keys never say "edge"; button/result/Test out text); `w3-polish2-a.spec.ts` "Step page: the Exercise buttons are 2+1" |
| 6 | FIXED | "Easy, under your clean tempo of 70." / "…under your clean tempo of {{clean}}." (English only: every other locale already said "clean tempo"), "Next in “{{step}}”." and "Unfinished from “{{step}}”…" with each locale's own quotes (ru already had «»). `TodayView.test.tsx` 159 literal updated with the panel note; `not.toMatch(/BPM/)` kept. | `TodayView.test.tsx` "gives every row its own short reason…" (fails on the old copy) |
| 8 | FIXED | "Remove from today" on the YOUR EXERCISE row (the finisher's button, same cell; accessible name `mineRemoveLabel` with the title). New `containers/session/mineRemove.ts`: the same `updateChosenToday(withoutKey)` write as My exercises' "Take off today", Undo = `withKeyAt` at the same index, same day only. Receipt "Taken off today. It stays in My exercises." + Undo (`coachTools.undo.generic`); a refused store says `session.myExercises.notSaved`. Disabled (opacity .6) while a run is not idle or while added exercises are being built (`chosenPending`). No planner change; `chosenToday.ts` header comment only. 2 new keys. | `TodayView.mine.test.tsx` (4 tests: the button on the player's row only with its label; the write, the receipt without the title, Undo at the same index; Undo after midnight puts nothing back; disabled while a run is going and while building) |
| 9 | KEPT | No change (decision: always on a computer, never on a phone). | – |
| 10 (Paths half) | FIXED | `.session-mixswitch` Off is hollow: `--l-control-edge` (`color-mix(in srgb, var(--l-ink) 60%, var(--l-panel-solid))`) as a 1.5 px inset ring and a 12 px knob at 4/4; On unchanged in look (accent, 14 px knob). Measured in all 13 themes: Off ring vs card 3.82 (Sand, lowest) … 6.8 (Ember); knob vs well ≥ 4.33; On vs card ≥ 5.76. Before: 1.35 (Sand), 1.43 (Ivory), 1.81 (Ember). | `paths-mix-switch-contrast.spec.ts` (13 themes + knob centred at scale 1 and 1.5); fails on the base `session.css` (Ivory 1.43, Sand 1.35, Ember 1.81) |
| 13 | FIXED | `companion.weekly.say.held` → "No clean tempo moved that week." (`{{sessions}}` dropped in all 15; `weekly.ts` still passes the value, harmless), and an "All time" kicker (`companion.weekly.allTime`, new) over Progress's three tiles. | `ProgressView.test.tsx` (the kicker over the tiles; the held sentence carries no count in any locale) |
| 20 | FIXED | Swap keeps its word under ⇄ in a narrow list (the `today-plan` container ≤440 px): 9.5 px caps, width auto, 44 px at least. | `w3-polish2-a.spec.ts` "Today: Swap keeps its word…" (word shown, inside its button, button inside its row, ≥44 px) at 360/412, Ember/Ivory |
| S1 | FIXED | One session.css rule, placed right under the `:has()` backdrop rule (after the transparent rule at the top, same specificity): `.main-content:is([data-view="today"],[data-view="paths"],[data-view="progress"]) { background: var(--l-backdrop, var(--bg-primary)); }`. Session and Tools left out. | `learning-backdrop.spec.ts` (Today, Paths, Progress at 1440 and 2560, Ember and Ivory, `?neck3d=on`): fails on the base `session.css` ("rgba(0, 0, 0, 0) / none") |

## Files touched
- Owned (WP-A): `src/containers/session/PathsView.tsx`, `PathsView.test.tsx`, `PathsView.prerequisites.test.tsx`, `TodayView.tsx`,
  `TodayView.test.tsx`, new `TodayView.mine.test.tsx`, new `mineRemove.ts`, `ProgressView.tsx`, new `ProgressView.test.tsx`, new
  `learningWords.test.ts`, `src/session/chosenToday.ts` (header comment only), `src/styles/session.css`, `tests/e2e/run.mjs`
  (lines 817-820: "Add to my Paths" / "Remove from my Paths"), new layout specs `paths-mix-switch-contrast.spec.ts`,
  `learning-backdrop.spec.ts`, `w3-polish2-a.spec.ts`, and the opt-in picture spec `w3-polish2-a-shots.spec.ts` (skipped unless
  `YAMES_SHOT_DIR`).
- Locales, all 15: `session.json`, `help.json`, `coachTools.json`, `companion.json`. A JSON re-serialise also normalised one
  `"key":"value"` spacing line in some of these files (no value change).
- **Shared files: `src/styles/session.css`** (w3-neck and w3-attempt also edit it; my hunks: the S1 rule after line 47, the token
  block near 99, `.session-subscribe`/`.session-mine-*`/`.session-path-mix` after 1648, the mix switch 2317-2360, the where-card
  2590-2640, `.session-path-continue`, `.session-exercise-actions` phone grid, the Remove/receipt rules near 5990, the narrow-list Swap
  block near 6350, `.session-stat-kick`). `session.json` also edited by w3-neck/w3-attempt (distinct keys).
- **Not touched:** global.css, useSessionRun.ts, `src/session/*` logic, stage3d, the Take flow, zoom, detection, src-tauri,
  `locale-keys.en.json`, `coach/tools/practice.ts`, the frozen choice prompt, `plans/coach/LOCALES-UNREAD.md`.
- **Separate spec file, not an edit of `settings-switch-contrast.spec.ts`:** the Paths-mix contrast check is the same method in its
  own file, so it cannot conflict with WP-B's tools half (which the split table gives its own "tools contrast spec").

## Deviations from the mocks (recorded)
- `p1-…-level`: the mock drew the Path still outside my Paths with "Start · Step 4". In the app choosing a Level on a Path you do not
  have adds it (existing behaviour, acceptance P2-10, unchanged here), so the built page reads "Where you are · Continue · Step 4"
  with Step 4's Exercise and "In my Paths · starting at Step 4". The button and its line follow the Level, which was the condition.
- `p1-…-open` and `p8-…-building` were not pictured: the harness has no scene with a current Step without gradable Exercises or with
  added exercises still building. Both states are covered by unit tests (`PathsView.test.tsx` fallback, `TodayView.mine.test.tsx`
  disabled while building). Not adding harness scenes kept `src/shots/scenarios.ts` (shared) untouched.
- Path page: the Level card shows on a started Path too (as today); the mock left it out of `mine`/`mixoff` for room ("backgrounds
  are simplified").
- The scenes' data differ from the mock's (Alternate Picking instead of Shred, the week scene's sentence is "Clean tempos that moved
  that week: 2."), and the header's input chip is WP-B's item 2.

## LOCALES-UNREAD rows (for the integrator to append)
| key | commit | leg | English |
|---|---|---|---|
| `session:session.paths.subscribe` (changed) | 288277f1 | w3-polish2 | "Add to my Paths" (the Path page's button) |
| `session:session.paths.unsubscribe` (changed) | 288277f1 | w3-polish2 | "Remove from my Paths" (a quiet link-style button beside "✓ In my Paths") |
| `session:session.paths.subscribed` (changed) | 288277f1 | w3-polish2 | "In my Paths" (the state on the Path page, the list card's tag) |
| `session:session.paths.subscribeHow` (changed) | 288277f1 | w3-polish2 | "Today plans from your Paths. You can have up to {{cap}}." |
| `session:session.paths.subscribeCap` (changed) | 288277f1 | w3-polish2 | "You can have up to {{cap}} Paths in this test. Remove one first; its history stays." |
| `session:session.paths.unsubscribedNote` (changed) | 288277f1 | w3-polish2 | "Not in your Paths now. Your history is kept; add it again any time." |
| `session:session.paths.levelSubscribed` (changed) | 288277f1 | w3-polish2 | "In my Paths · starting at Step {{n}}" |
| `session:session.paths.openStepPage` (new) | 288277f1 | w3-polish2 | "Open Step {{n}}" (the Path page's button and the list's Continue when there is nothing to play) |
| `session:session.edge.start` / `session.edge.kick` (changed) | 288277f1 | w3-polish2 | "Push the tempo" |
| `session:session.edge.offerTitle` (changed) | 288277f1 | w3-polish2 | "Push the tempo from here" |
| `session:session.edge.reached` (changed) | 288277f1 | w3-polish2 | "Top clean tempo so far: {{bpm}} BPM" |
| `session:session.edge.done` (changed) | 288277f1 | w3-polish2 | "Your top clean tempo today: {{bpm}} BPM" |
| `session:session.edge.recap` (changed) | 288277f1 | w3-polish2 | "Top clean tempo" |
| `session:session.paths.testOut` (changed) | 288277f1 | w3-polish2 | "Skip by testing out" (the Step page's button) |
| `session:session.today.reason.warmUpClean` (English changed) | 288277f1 | w3-polish2 | "Easy, under your clean tempo of {{clean}}. Nothing's graded." (other locales already said "clean tempo"; unchanged) |
| `session:session.today.reason.backEased` (English changed) | 288277f1 | w3-polish2 | "{{days}} days off, so we ease back in under your clean tempo of {{clean}}." (other locales unchanged) |
| `session:session.today.reason.nextInStep` (changed) | 288277f1 | w3-polish2 | "Next in “{{step}}”." (each locale's own quotes; ru unchanged, it had «») |
| `session:session.today.reason.reviewDueLeft` (changed) | 288277f1 | w3-polish2 | "Unfinished from “{{step}}”. Worth tidying up." (ru unchanged) |
| `session:session.today.mineRemoveLabel` (new) | 288277f1 | w3-polish2 | "Remove {{title}} from today. It stays in My exercises." (accessible name of the YOUR EXERCISE row's Remove) |
| `session:session.today.mineRemoved` (new) | 288277f1 | w3-polish2 | "Taken off today. It stays in My exercises." (the receipt, with Undo) |
| `help:help.entry.screen.path` (changed) | 288277f1 | w3-polish2 | "…with the button that plays the next Exercise of your Step… and Add to my Paths puts it in Today's plan…" |
| `help:help.entry.screen.today` (changed) | 288277f1 | w3-polish2 | "Today builds your Session from your Paths… when you have more than one Path…" |
| `help:help.entry.word.benchmark` (changed) | 288277f1 | w3-polish2 | "…counted from the day you add the Path…" |
| `help:help.entry.screen.step` (changed) | 288277f1 | w3-polish2 | "…and Push the tempo raises it bit by bit while you stay clean, once you have played it…" |
| `coachTools:coachTools.receipt.followPath` (changed) | 288277f1 | w3-polish2 | "Added {{path}} to your Paths" |
| `coachTools:coachTools.receipt.followPathLevel` (changed) | 288277f1 | w3-polish2 | "Added {{path}} to your Paths, from {{level}}" |
| `coachTools:coachTools.propose.followPath` / `coachTools.choice.followPath` (changed) | 288277f1 | w3-polish2 | "Add {{path}} to my Paths" |
| `coachTools:coachTools.propose.followPathLevel` (changed) | 288277f1 | w3-polish2 | "Add {{path}} to my Paths, from {{level}}" |
| `coachTools:coachTools.verb.follow` (changed) | 288277f1 | w3-polish2 | "Add it to my Paths" |
| `coachTools:coachTools.why.notNow.notFollowed` (changed) | 288277f1 | w3-polish2 | "{{path}} isn't in your Paths." |
| `coachTools:coachTools.why.notNow.following` (changed) | 288277f1 | w3-polish2 | "{{path}} is in your Paths already." |
| `coachTools:coachTools.why.refused.cap` (changed) | 288277f1 | w3-polish2 | "You have {{cap}} Paths, the most there can be. Remove one on its page first." |
| `coachTools:coachTools.yours.unfollowing` (changed) | 288277f1 | w3-polish2 | "That one is yours. The coach never takes a Path out of your Paths. Remove it on its page in Paths." |
| `coachTools:coachTools.verb.findEdge` (changed) | 288277f1 | w3-polish2 | "Push the tempo" |
| `coachTools:coachTools.receipt.findEdge` (changed) | 288277f1 | w3-polish2 | "Pushing the tempo on {{title}}" |
| `coachTools:coachTools.propose.findEdge` / `findEdgeNoBpm` (changed) | 288277f1 | w3-polish2 | "Push the tempo on {{title}} ({{path}} · Step {{step}}), from {{bpm}} BPM" / without the tempo |
| `coachTools:coachTools.verb.testOut` (changed) | 288277f1 | w3-polish2 | "Skip by testing out" |
| `companion:companion.weekly.say.held` (changed, `{{sessions}}` dropped) | 288277f1 | w3-polish2 | "No clean tempo moved that week." |
| `companion:companion.weekly.allTime` (new) | 288277f1 | w3-polish2 | "All time" (the kicker over Progress's three tiles) |

Notes for the read-back: the other languages name the Paths with the nav's own word (de Pfade, es rutas, fr parcours, it percorsi,
ja コース/マイコース, ko 코스/내 코스, nl leerpaden, pl ścieżki, pt-BR trilhas, ru курсы, tr yollar, vi lộ trình, zh 路线/路線);
the old subscribe strings in es/ja/ko/ru/zh used a second word (camino, パス, Path, путь, 路径), now gone from these keys.
"Push the tempo" reuses each locale's existing `session.today.role.edge`. Help's step entry still names the button by the noun
"Test out" (copy sheet: one clause only), in every language.

## Gates
- `npx tsc --noEmit`: clean.
- Touched vitest files + locale tests (`src/test/i18n*`, `src/test/parity/localeKeys.test.ts`, PathsView*, TodayView*,
  ProgressView, learningWords, `coach/ask/help.test.ts`, `coach/weekly.test.ts`, `session/chosenToday.test.ts`,
  MyExercises.test): 19 files, 328 tests, all pass.
- Full vitest (queue, `yames-w3-polish2-a-vitest2`, log `fw-shots/w3-polish2/logs/a-vitest2.log`): 597 files pass, 6 fail. One was
  mine (`coach/ask/help.test.ts` pinned "counted from the day you subscribe"; updated, now passes). The other five
  (`useSessionRun.{hearHold,listen,race,startPath}.test.tsx`, `shell.parity.test.tsx`) are timing tests that time out at about 1 s
  while the DGX load average was 70-90; they fail the same way on the untouched base (checked in a throwaway worktree at 13a31efa),
  a different subset each run, and nothing in this package touches `useSessionRun.ts` or the shell.
- Layout: `learning-backdrop.spec.ts` 12/12 and `paths-mix-switch-contrast.spec.ts` 17/17 pass (`yames-w3-polish2-a-layout1`); both fail
  on the base `session.css` (`yames-w3-polish2-a-revert1`). `w3-polish2-a.spec.ts`: the Today (Swap word, Remove) and Step (2+1) cases passed at 360/412 in Ember and Ivory; the Path-page case read the Remove button's height through the page's entry scale animation (43.86 px), so it now reads the laid-out height (`offsetHeight`). The rerun, and the check that the Swap and 2+1 cases fail on the base `session.css`, are in the queued job below.
- The layout specs for the touched screens (today-mine, swap, paths-prereq, phone-learning, my-exercises, planner, progress-line,
  companion, today-focus, today-anchor, today-line, session-contrast, scale): **queued, not yet run** as job `yames-w3-polish2-a-final` (#10080, script `~/projects/.w3p2a-scripts/final-layout.sh`). On 2026-12-11 it sat behind a 109 GB job that blocked every Yames job on the DGX for over 1h40m. It writes `fw-shots/w3-polish2/logs/a-phone.log`, `a-layout.log` and `a-phone-revert.log`, and it re-takes the `p1-…-mixoff` pictures. While it runs, its step 4 swaps the base `session.css` in for one run and then puts it back.

## Anything left
- Pictures not made for `p1-…-open` and `p8-…-building` (no harness scene; unit-tested instead, see Deviations).
- `session.edge.kick/offerTitle/reached/done/recap` show on the Session's offer and result screens (w3-attempt's area): copy only,
  no flow change; the relay may want to tell w3-attempt.
- The model-facing `follow_path` / `find_edge` tool names and notes still say "follow" / "edge" by design (frozen choice prompt).
- `coach/weekly.ts` still passes `sessions` to the held line; harmless, left (not this package's file).

## Commits
| commit | what |
|---|---|
| 5306e28d | items 1, 3: PathsView (my Paths card, Start / Continue play, Open Step N, title link), PathsView tests, e2e driver |
| 7e868db4 | item 8: mineRemove.ts, TodayView row + receipt, chosenToday.ts comment, TodayView.mine.test |
| 540c9338 | extra 13: ProgressView kicker + ProgressView.test |
| 288277f1 | the copy of items 1, 3, 4, 6, 8, 13 in 15 locales; learningWords.test; TodayView.test literal (note); help.test pin |
| 2d14f8bd | session.css (S1, item 10 Paths half, extra 20, and the styles the items need) + the layout specs |
| (this note) | docs |

## Final panel fixes (2026-12-11)
From `fw-shots/w3-polish2/FINAL-tech.md` and `FINAL-designer.md`. Tech #4 and designer #3 are left for the owner as follow-ups. Each unit test was checked to fail with its fix reverted locally. The two layout assertions were added but not run, because the queue is blocked; the queued gate jobs will run them.

| fix | commit | test |
|---|---|---|
| tech #1: `removeMine` returns "unchanged" when the key is already gone, so there is no receipt and no Undo | 290877073e | `TodayView.mine.test.tsx` "a key already gone from today gives no receipt and no Undo" |
| tech #3: a run leaving idle clears the receipt and its Undo (a small `useEffect` in TodayView; `useSessionRun.ts` and `src/session` not touched) | 290877073e | `TodayView.mine.test.tsx` "a run starting retires the receipt and its Undo" |
| tech #2: the narrow list's 9.5px is scoped to `.session-swap-btn:not(.session-remove-btn) .session-swap-btn-word` | 8ba704190e | `tests/layout/w3-polish2-a.spec.ts` Today case: the Remove word is 10.5px (not run) |
| tech #5: test for the list card's fallback (Open Step 1, no second line, opens the Step page) | db2c0f1880 | `PathsView.test.tsx` "the list card's fallback too" (fails if the fallback opens the Path) |
| designer #2: `[data-badge="subscribed"]` uses the neutral tag style (quiet ink, line2 border, no fill), as the mock drew it. This is global, so the rare non-runnable Path page badge and the "later" rows match | cf23b13623 | `tests/layout/w3-polish2-a.spec.ts` new "Paths list" case on `phone-paths-mix` (not run) |
| tech #6: `help.entry.screen.step` names each locale's `session.paths.testOut` label, in all 15 locales | 9456c6df3d | `learningWords.test.ts` "the Step's help names the button by its own words" (15 locales) |
| tech #6 and #7: LOCALES-UNREAD row for the help text; ru «Подсказки» note under "Notes on other languages" | 5320a0f8ea | (docs) |

Note for the queued `yames-w3-polish2-a-final` job: its step 4 swaps in the base `session.css` for a revert run, and `session.css` now also carries tech #2 and designer #2.
