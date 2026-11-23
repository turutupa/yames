# edges (session 14): the plain rough edges of findings 17 and 18

Worktree `/home/dgx-delgado/yames-coach-edges`, branch `coach-edges`, from `coach` 66a62dd6.
Brief: `plans/tasks/coach/NEXT-LEGS-s14.md`, section "edges". Pictures under
`/home/dgx-delgado/scratch/yames-e2e/reports/`.

## 1. "Only When I Ask" (new-player/13-settings-coach.png)
- Picture: Settings → Practice Coach, Suggestions row: "On | Only When I Ask"; "Voice Name" above it.
- Cause: `.toggle-btn { text-transform: capitalize }` (settings.css) capitalises every word of the
  phrase "Only when I ask". Neighbours in the same section with the slip in the string itself:
  en "Voice Name", "Scoring Mode", "Coaching Style"; tr "Puanlama Modu", "Ses Adı", "Konuşma Sıklığı".
- Fix: `#settings-coach .toggle-btn { text-transform: none }` (chrome.css; every coach choice is
  already authored in sentence case in all locales, checked), and the strings in sentence case.
- Test: `src/containers/settings/coachSentenceCase.test.ts`.

## 2. "Settings → Coach" against "Practice Coach" (new-player/18-today-not-now.png)
- Picture: the Not now receipt "Settings → Coach → Practice reminder asks it too."; the section's
  heading is "PRACTICE COACH".
- Cause: seven strings point at the section; in en all said "Coach"; de/es/it's cards' Hide receipts
  and model status lines, ja/ko/nl's model status lines said a shorter name; it's tab said "Coach"
  under the heading "Coach di pratica"; fr's reminder receipts said "Réglages" where fr says
  "Paramètres".
- Fix: every pointer names the section as `settings.coach.title`, the tab too. 15 locales checked.
- Test: `src/containers/settings/coachSectionName.test.ts`.

## 3. "No signal" right after a heard Take (practice-day/07-good-take-result.png)
- Picture: "PASSED", 36 of 36 notes heard, and the bar's chip "No signal".
- Cause: `InputChip` read `hasSignal` = the last spectrum frame's rms > 0.01; a player reading the
  result makes no sound.
- Fix (display only): `useInputQuiet` — "No signal" once the input has been quiet 10 s since it last
  heard anything (a level, or a graded Take that heard notes); never heard since it came on: at once,
  as before. No timer while a Take runs.
- Test: `src/containers/session/hooks/useInputQuiet.test.tsx`.

## 4. "Hand: index finger at fret 1" on an open-strings Exercise (practice-day/05)
- Cause: derived (`handOf`) from the pack's `position: 1` on One note a click, which is open strings.
- Fix: an Exercise whose every note is open has no hand line (7 shipped Exercises). Content untouched.
- Test: `src/containers/session/practice/HandLine.test.tsx`.

## 5. The tour toast over Vol and Voice (practice-day/03-today-opens.png, ask-off/02-today-open-ask.png)
- Cause: `.tour-offer` absolute, top 44 px, centred: on the bar's controls.
- Fix: portalled into the bar's slot (`headerSlot`, desktop only): only the room the controls leave;
  the sentence gives way first; under 200 px of room it hangs below the bar.
- Test: `tests/layout/edges.spec.ts` (480, 800, 1024, 1400, 1280 with Ask docked).

## 6. Mixed "？" in Japanese
- 18 half-width marks after Japanese text (Ask's empty title, its 16 chips, the Notebook's goal
  question) now full-width. Test: `src/test/i18n.jaPunctuation.test.ts`.

## 7. SWAP's label at 1280 px with Ask docked (ask-off/02-today-open-ask.png)
- Cause: the word hid under a 560 px list (container query); Today's column is 560 px at most, so a
  docked Ask always took it. Fix: under 440 px. Test: `tests/layout/edges.spec.ts`, `swap.spec.ts`.

## 8. TEST-TOMORROW.md checklist body (finding 17)
- Weekday above Today, "Tempo 120 → 115 BPM", Ask's foot "Off", Jam's "Listen", and the two receipts
  quoted with "Settings → Practice Coach".

## Review (/tmp/coach-orch/s14/edges-review.md: MERGE AFTER 1, 2; 0 HIGH, 2 MEDIUM, 7 LOW)
- Fixed: 1 (the offer waits on Songs, whose head fills the bar's slot), 2 (the hanging toast is
  placed against the bar, inside its gutters, wraps; measured in French at 1280 docked), 3 (one
  timer per silence), 6, 7 (comments), 8 (SWAP at 600 px, en and de).
- Left: 4 (ref writes in render: benign, as the review says), 5 (no InputChip-level test: the hook
  is tested; rendering SessionView's bar needs a whole session mock), 9 (the full vitest is the
  orchestrator's run on the combined head).
- Gates after the fixes: coach-edges-tsc3 0, coach-edges-build2 0, coach-edges-lay4 41 passed
  (edges, tour, swap, coach-settings), coach-edges-vt6 772 of 774 with sessionOrigin.test.tsx timing
  out under load, coach-edges-vt7 the same two files alone 18 passed.

## Left (not this leg's)
- The 5- against 10-minute plan's tempo choice (a planner rule); "Hear it work" 7 dots / a bare "70";
  Settings showing "Electric Guitar" while asking "What do you play?".
