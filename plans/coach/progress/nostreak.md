# nostreak (session 14): no streak anywhere (e2e finding 7)

Owner, 2026-11-22 19:45 item 3: "No streak anywhere, as DESIGN says: the recap's 'STREAK 1 day',
Progress's 'DAY STREAK' and the wizard's 'Your minutes and streak still count.' go. Where a number
stood, the plain fact stays (...whatever that screen already measures), never a count that punishes
a missed day. Fifteen locales. Its own commit."

## The pictures
- `reports/practice-day/13-recap.png`: the recap's stat row PLAYED 3 min · TAKES 3 · STREAK 1 day.
- `reports/practice-day/15-progress-after.png`: Progress's top row 3 MINUTES IN TAKES · 2 SESSIONS · 1 DAY STREAK.
- `reports/new-player/05-wizard-grading.png`: W? grading card "No, just the click and the visuals":
  "Nothing listens and no microphone is asked for. Your minutes and streak still count."
- (found by the sweep, not in the finding) `reports/tools/06-tool-runs.txt`: Progress's empty state
  "Play today's Session and it shows up here: minutes played, your streak, and the clean tempo ...".

## The sweep (`grep -rni streak src`, then the English locale values), with the sense of each

DAY streak (consecutive days practised), what a player sees: ALL changed
| where | key / code | shown as |
|---|---|---|
| Session recap | `SessionView.tsx` RecapScreen, `session.recap.statStreakLabel` / `statStreak(_other)` | "STREAK 1 day" |
| Progress top row | `ProgressView.tsx` Stat i=3, `session.progress.statStreak` | "1 DAY STREAK" |
| Progress empty state | `session.progress.emptyBody` | "...minutes played, your streak, and..." |
| Wizard grading step | `onboarding.audioInput.ask.noDesc` | "Your minutes and streak still count." |
| Tour (grading off) | `onboarding.tour.steps.progress.bodyOff` | "Progress keeps your minutes, your streak and..." |
| Ungraded Take note | `session.ungraded.body`, `session.ungraded.bodyOff` | "...for your minutes and your streak." |
| Help set (Ask) | `help.topics.progress` | "...Sessions, your day streak, and..." |
| The computation | `session/totals.ts` `totalsFrom().streak` | read only by the two stats above |

Other senses: LEFT (a measured fact of the playing, or code-only):
- In-Take runs of beats: `coachReport.bestStreak` (tool run report, beats), `eval.longestStreak`
  (drill evaluation, beats), `toolTips.*.personal_best_streak` (spoken mid-run tips: "Streak holding"),
  `gatekeeper.ts` streak suppression / PB streak, `miniReport.ts` / `usePracticeHistory.ts` /
  `session.rs` "Longest clean streak: N beats" (model-side report text, beats), `sessionNarrative.ts`.
- Runs of Sessions / Takes (planner and nudges): `planner.ts` STRUGGLING_STREAK, `rotation.ts`,
  `nudges.ts`, `takeNote.ts` (answers in a row): code names, planner rules untouchable anyway.
- Input matching: `ask/advice/lookup.ts` and `proseGuard.ts` regexes contain the word "streak" to
  recognise it in a question or a model's prose; they never print it.
- Comments that already say "no streak" (`todayLine.ts`, `reminder.ts`, `songDue.ts`, `PresetSidebar.tsx`).
- The model's context (`coach/context.ts`): no day streak is given to the model. Nothing to leave.
- Visual "streaks" in `RainEffect.tsx`.

## The fix (display and wording only; stored data untouched)
- Recap: the STREAK cell goes; PLAYED and TAKES stand (the row already rendered without the cell
  whenever the old count was 0, so no hole).
- Progress: the third card is TAKES (`totalsFrom().takes`, the count of the Takes the page already
  reads), label `session.progress.statTakes` (each locale's existing recap "Takes" word).
- `totalsFrom` no longer computes a day count.
- Wording: the five sentences above say "Takes" where they said "streak".
- Removed keys (all 15 locales, named in `localeKeys.test.ts`): `session.recap.statStreakLabel`,
  `session.recap.statStreak` (+ plural forms), `session.progress.statStreak`.

## Tests
- `src/test/noStreak.test.ts` (new): fifteen locales have no `session.(recap|progress).statStreak*` key
  and a `session.progress.statTakes`; the six sentences carry no day-count word in their language;
  English says "streak" only in the in-run keys (`toolTips.*`, `coachReport.bestStreak`, `eval.longestStreak`).
- `src/session/totals.test.ts`: `totalsFrom` returns minutes, seconds, sessions, takes and nothing
  else; a gap of days changes nothing.
- `tests/layout/session.spec.ts`: "progress and the recap count no days in a row" at both sizes
  (Progress's Takes card in one row of three; no "streak"/"day" in the recap's stats).
- `localeKeys.test.ts`: the four removed keys named in DELIBERATELY_REMOVED.

## Translations
Two sonnet translators (de es fr it pt-BR nl pl / ru tr vi ja ko zh-CN zh-TW), one sonnet read-back:
no problems (cosmetic: pt-BR keeps "takes" in the one sentence that already said "takes avaliados").

## Gates (all on 4bdaaac0 + b26d0720)
- coach-nostreak-tsc1: exit 0
- coach-nostreak-vitest1: 14 files, 368 passed (noStreak, localeKeys, totals, myExercises, i18n x4,
  itTakeGender, help, tools/read, askCards, askAnswerers, tendencies)
- coach-nostreak-build1: exit 0
- coach-nostreak-layout1: session + companion + firstrun specs, 145 passed

## Independent read (opus, /tmp/coach-orch/s14/nostreak-review.md): MERGE AFTER 1-5
- 1 (MEDIUM, pt-BR "seus takes" -> "suas tomadas ... tomadas avaliadas"), 2 (fr "vos" -> "tes"),
  3 (ru list comma -> "а также"), 4 (stale comment in runner.jump.test.ts): fixed in 671e28b8.
- 5 (one revert): not a defect as asked: the branch is this finding only, so the orchestrator's merge
  commit of `coach-nostreak` is the one revert (`git revert -m 1 <merge sha>`); no squash/amend
  (rules forbid rewriting history).
- 6 (guard scope), 7 (Italian feminine "la take" in lines outside this finding; German "Latte"): left,
  outside this finding.
- Re-gate: coach-nostreak-vitest2, 11 files, 272 passed (locale and comment changes only; tsc, build
  and layout unchanged in substance from the first gates).
