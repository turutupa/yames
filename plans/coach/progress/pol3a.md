# pol3a: the polish list, Ask and the tools

Branch `coach-pol3a` (from `coach` 54c8aad9), worktree `/home/dgx-delgado/yames-coach-pol3a`, logs
`/tmp/coach-pol3a/`. Brief: `plans/tasks/coach/NEXT-LEGS-s7.md` "pol3a".

| Item | State | Test (fails without the fix) |
|---|---|---|
| pol2-review M1: divider after a chip's answer when Ask reopens elsewhere | done (ed038695): the host looks at nothing while closed; `closeAsk` forgets the open's mark | `useAskHost.divider.test.tsx` (host + real panel), `askStore.test.ts` "an open that never noted its screen" |
| L1: the divider's place an index | done (ed038695): the ids there at the open, not an index | `askStore.test.ts` "settled 'gone'" |
| L2: a chip's speech renders the feed twice | done (21dd9628): `revealIn` returns the same array | `useToolCoach.chipSpeech.test.tsx` "commits nothing" |
| L3: the drill's tempo line outside the reveal queue | done (21dd9628) | `useToolCoach.chipSpeech.test.tsx` "the drill's tempo line" |
| Brief 1: the view switch under the drawer at 1024 | done (58798b8a): the switch moves in, the kicker and title ellipsize; pictures `/tmp/coach-pol3a/shots-i1-{before,after}/` | `ask.spec.ts` "the view switch moves in" (1024x700, 1024x768, two themes) |
| Brief 6: the tool's line cuts the beat row at 1024x700 | done (9c742bbf): the beat view's gap 28 → 12 under 760 px tall; pictures `/tmp/coach-pol3a/shots-i6-{before,after}/` | `tool-coach.spec.ts` `beatRowWhole` (listen-on 1024 and the tip scene; failed at 548 px vs an edge at 510-524) |
| Brief 7: "Save preset" cut to "Sa" at 620 with the rail open | done (9c742bbf): older than c2a2 (c2a2's merge changes no context-bar rule); under 150 px of room the button is its icon and "Unsaved metronome" gives way; before `shots-i6-after/*-620`, after `shots-i7-after/` | `tool-coach.spec.ts` `saveNotUnderChips` (failed at 393-396 px vs the chips at 331) |
| A6: de "1 takt", count = ordinal fret, L5 cases | done: L1 fixed (one condition in router.ts' recipe reader, not a refusal rule, not a table row); L2 pinned as a deliberate miss (the review's second option: ordinals by place needs normalize() to track token positions, in the file rules1c is rewriting); two L5 lines (the de show / nl / pl chord lines of L5 are left) | `recipeCases/de.ts` |
| A7: "(Bbb sounds the same as A)" | read, reads well; no change | - |
| A8: Settings' Undo writes the original day back | left, as the brief says (not reachable from Ask) | - |
| A9 L1: a stop and Play in one task loses the stop's heard | done: one holder per run in `useHeard.ts` (**diff for review**) | `useHeard.test.ts` "stop and Play in the same task" |
| A9 L3: "not during a Take" stays under a live Undo after the Take | done: `pinNoteShown`, read at render | `pinShape.test.ts` "goes when the Take ends" |
| A10 L3: focus re-reads not debounced | done: one read per coming back (1 s) | `CoachReminderRow.test.tsx` "one read for the pair" |
| Brief 12, 15b; A4, A6 rest of L5, A10 L5, A11, C13 | left: `pol3a-HANDOFF.md` | - |
| Italian Take gender in ask.json | done: masculine throughout, as the other ~100 uses | `src/locales/itTakeGender.test.ts` |
