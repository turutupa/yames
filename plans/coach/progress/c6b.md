# c6b: the docs say what the coach build built

Brief: `plans/tasks/coach/c6b-docs.md` plus `NEXT-LEGS-s9.md` "c6b". Branch `coach-c6b` from `coach` at
689d58ce. Docs only: no file under `src/`, `src-tauri/`, `tests/`, `scripts/`. Every claim below was read
from the code on `coach` at 689d58ce (or from branch `coach-fin1` / `coach-c3d3a` where named).

## What changed

| File | Change |
|---|---|
| `plans/UI_DECISIONS.md` | U4.1 marked superseded (owner decision 7), with what replaced it; U4.3 amended (DESIGN 13's rule, three kinds, never-list, the chip decision, model calls as proposals); U4.4 marked no longer true (CoachCard deleted in c2a2); §9's ROADMAP Q5 line points at the superseded note. |
| `plans/COACH_UX.md` | Status note at the head; a one-line "Superseded" pointer under each of A, B, C, D, E; new section F "The coach as built (2026-11)". |
| `plans/MOBILE_IMPLEMENTATION_PLAN.md` | The Cut row and the "No coach in any form" / "No mic evaluation" non-goals marked amended; §1's amendment gains the c6b record (Settings → Coach on a phone, the sheet's selector, the header button, no CoachCard); §3's bundle gate lists what the script forbids now. |
| `TESTING.md` | New section 7, the coach's gates (maintainers); "Pass bars" → "Pass marks" in section 4. |

## Claims and what each rests on

UI_DECISIONS:
- U4.1 superseded by owner decision 7: `plans/tasks/coach/BRIEF.md` "Owner decisions", (7).
- CoachLine one line, glyph then words; TakeOrder one order fixed before the count-in: `CoachLine.tsx` header and `TakeOrder` comment.
- CoachNote headline, bar strip, fact line with check / cross / dash, chips: `CoachNote.tsx` header.
- Ask's three shapes and breakpoints (dock ≥1160, over Today from 981, drawer ≤1159 and in a Session, sheet 92%, landscape 360 px; 380 / 320 under 720): `src/styles/ask.css` lines 1-28; not mounted during a Take: `AskPanel.tsx` comment.
- Selector at Ask's foot, opening upward; in the sheet's head on a phone, downward: `AskPanel.tsx` lines 53-55, 103-107, 179-182.
- U4.3: three kinds, `go` at once, `confirm` proposal, `read` draws: `src/coach/tools/go.ts` / `read.ts` kinds, `run.ts` `run()`; never-list items: `coachTools.yours.*` keys; chip press: `run.ts` `chipPressable`, `registry.ts` `CHIP_PRESS`; model's go → proposal: `run.ts` `proposeGo`.
- U4.4: CoachCard deleted in c2a2: `progress/c2a2.md` "Deleted"; the name forbidden: `scripts/check-mobile-bundle.mjs` FORBIDDEN; Notebook as Ask's second tab: `Notebook.tsx` header, `AskPanel.tsx`.

COACH_UX section F:
- Per screen: `TodayView.tsx` / `TodayReminder.tsx` render the line; `SessionCoach.tsx`, `PathsView.tsx` (`PathSuggestion`), `ProgressView.tsx` (`CompanionCard`, its header: milestone, look-back, plateau, one per run), `ToolCoach.tsx` (Jam's stop line: `progress/c5a1.md` item 2), `SongReview.tsx` renders `CoachNote`; phone Ask button: `MainHeader.tsx` `header-ask`.
- Answer chain: `askTyped.ts` header (router, next answerer, model or plain statement; router first even with a model); inside the next answerer (tuning refusal, cards, help, search): merge c2cb's message (51464eaf), not re-read in code.
- No model works: BRIEF "Off still gives the whole rule-made coach"; `MODEL_LANGS` empty, `PROSE_MODELS` false (`model.ts`).
- Model's languages none, numbers: `model.ts` `MODEL_LANGS`; `progress/c3d2bt.md` section 2 table, `evals/coach/results/2026-11-21-c3d2b-stock.md`.
- General advice built and off, why: `model.ts` `PROSE_MODELS` and its comment; `HANDOFF-S8.md` item 4; merge e3b2e40b.
- Router: `routerModel.ts` on `coach-c3d3a` (`ROUTER_LANGS` empty, comment "Rust's ROUTER_OFFERED is false"); not on coach (grep for `routerModel` / `ROUTER_LANGS` on coach: only a comment in `choicePrompt.ts`); 81.4%: `progress/c3d2bt.md` section 4.
- Notebook: `Notebook.tsx` header; Bring back in `CoachNotebookGroup.tsx`.
- Reminder in-app, the line's text: `src/coach/reminder.ts` header; BRIEF owner decision.
- Stored keys: `src/coach/store.ts` header table; `coach.finisher` and `instrumentPicked` in `src/test/parity/manifest.json`; `coachBrainTier` in the code's store keys.
- Instrument question: `InstrumentAsk.tsx` (`INSTRUMENT_ANSWERS`, receipts per answer, Not now), `progress/inst3.md` (Settings has no Not now); Settings only while the reminder is on: `CoachReminderRow.tsx` line 95.
- Wizard: `InstrumentStep.tsx` lines 52-79; mouse focus: merge 689d58ce's message and `progress/wiz1.md` follow-up.
- Hear it: `useExerciseHear.ts` (`HEAR_BOUND_MS`), `progress/hear1.md` "Built" and "Held to" tables; chip key `coachTools.make.hearIt` "Hear it".
- Look-back once: `store.ts` `coach.lookBacks` row and lines 1008-1040; merge 00f0dcdf.
- Finisher Remove: branch `coach-fin1` at c890ef15: `src/locales/en/session.json` lines 134-136, `finisherRemove.ts` `REMOVE_UNDO_MS` 10_000, `progress/fin1.md` (held while the run is idle; not a tool). Marked as not on coach.

MOBILE plan:
- Settings → Coach on a phone: `CoachSettingsGroups.tsx` `CoachSettingsPhone`, `PhoneAnswers` (`answersRuleMade`: "The coach answers from your Takes and Paths."); no wizard coach step: `progress/c6a.md` line 38-39.
- Bundle check list, sideload and beta lists: `scripts/check-mobile-bundle.mjs` lines 1-120.
- Mic back on a phone (M7): the script's comment at FORBIDDEN.

TESTING:
- `--llm-load` / `--llm-cancel` text and their exclusivity and `--gguf` need: `click-jitter-probe.rs` lines 485-542; c3a: `progress/c3a.md`.
- coach-eval commands: `scripts/coach-eval.mjs` lines 4-14 and comments; held out and its hashes, leak guard: `evals/coach/README.md` lines 1-9, 127-130; parts: `coach-eval.mjs` comment at 157-163.
- Layout specs: `git ls-files tests/layout`; smooth cases: `smooth.spec.ts` test titles 140-302.
- Parity keys and the update command: `manifest.json` lines 1703-1757, `surface.test.ts` header.
- Pictures: `grep YAMES_SHOT_DIR tests/layout` (18 specs), `ask.spec.ts` `YAMES_ASK_SHOTS`; the owner's words: `OWNER-UPDATES.md` 2026-11-20 16:20.

## Link check (gate)

`bash /tmp/coach-c6b/linkcheck.sh /tmp/coach-c6b/paths.txt <worktree>`: every repo path named in the four
files, `git ls-files` each: **checked 76, missing 0**. The paths:
AGENTS.md; plans/tasks/coach/BRIEF.md; plans/coach/progress/{c2a2,c3ce,c3d2bt}.md;
src/containers/coach/{CoachLine,CoachNote,AskPanel,Notebook,InstrumentAsk,HearItChip,PathSuggestion,CompanionCard,ToolCoach}.tsx;
src/containers/coach/askTyped.ts; src/containers/session/{SessionCoach,TodayReminder}.tsx;
src/containers/songs/review/SongReview.tsx; src/containers/main-window/MainHeader.tsx;
src/containers/main-window/hooks/useExerciseHear.ts; src/containers/settings/{CoachSettingsGroups,CoachNotebookGroup}.tsx;
src/containers/onboarding/steps/InstrumentStep.tsx; src/styles/ask.css; src/coach/tools/{registry,run}.ts;
src/coach/{todayLine,proseGuard,reminder,store}.ts; src/coach/ask/{router,model,proseGrammar}.ts;
src/coach/blocks/ (index.ts); src/coach/train/ (trainData.test.ts); src/coach/ask/evalSet.test.ts;
src/instrumentChoice.ts; src/test/parity/{manifest.json,surface.test.ts}; scripts/{check-mobile-bundle,coach-eval,coach-train}.mjs;
src-tauri/src/bin/{click-jitter-probe,coach-eval}.rs; evals/coach/README.md; evals/coach/prose/README.md;
evals/coach/train/ (env/pipeline.sh); evals/coach/results/2026-11-21-{c3d2b-stock,c3d2-selection}.md;
tests/layout/README.md and the 24 coach specs named in TESTING §7 plus smooth.spec.ts;
plans/MANUAL_TEST_CHECKLIST.md (pre-existing reference). Outside the repo (exists):
`/home/dgx-delgado/yames-coach-design-out/DESIGN.md`.

## Contradictions found and not resolved

- `src/coach/store.ts` comments (lines 8, 414) and `InstrumentStep.tsx` line 8 still name the old
  "Guitar or bass?" question (inst3's open point); code, not mine.
- `tests/layout/ask.spec.ts` reads `YAMES_ASK_SHOTS`, not `YAMES_SHOT_DIR` (written as is in TESTING).
- COACH_UX's answer-chain detail inside the "next answerer" rests on c2cb's merge message, not on a read
  of each answerer's code.

## Owed / left

- Nothing of the brief's six items is left. "Remove from today" is described as on `coach-fin1`; when it
  merges, the COACH_UX F line's "not on `coach`" sentence should be dropped.
