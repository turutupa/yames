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
