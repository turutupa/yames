# w3-polish2: the audit's nine decisions and the small items (2026-12-10/11)

Branch `w3-polish2` (from `wave3`@d43d347e, with `wave3`@c102c7c8 merged in). Not pushed.
The owner said to auto-approve, so the panel (designer, intermediate guitarist, tech) made
the decisions. Designer-first: mocks, one panel round on the mocks plus a re-approval of
the revision, code matched to the mocks, one final panel on the built screens.

- Decisions with reasons and who asked for each change: `~/projects/fw-shots/w3-polish2/mocks/DECISIONS.md`
  (mocks and `NOTES.md`, `PANEL-guitarist.md`, `PANEL-tech.md` beside it).
- Built screens: `~/projects/fw-shots/w3-polish2/after/` (per package) and `after-merged/` (merged branch).
- Final panel: `~/projects/fw-shots/w3-polish2/FINAL-designer.md`, `FINAL-guitarist.md`, `FINAL-tech.md`.
- Per-package detail (tests that fail without each fix, files, mock differences):
  `w3-polish2-a.md` (learning pages), `w3-polish2-b.md` (shell and tools), `w3-polish2-c.md` (Settings).

## Card #179: the nine decisions

| # | Decision | Reason | Verdict |
|---|---|---|---|
| 1 | "my Paths" is the one word for membership: "Add to my Paths", "✓ In my Paths", a quiet "Remove from my Paths"; the SUBSCRIBED chip is gone; the "In my daily mix" switch sits inside the In-my-Paths card. Ask and help say the same (no "follow"). Wording and visibility only. | Membership and the mix really are two things in the state (the mix is a flag on a Path that is in my Paths); nesting shows that without touching mix or planner state. | FIXED |
| 2 | Outside a Session the input chip names the input that will be heard (saved device, else the system default); plain mic on a phone; "Set up input" only when no input is found; nothing flashes before the device list arrives. | A device name reads as a fact, "Input off" with a crossed mic as a fault. | FIXED |
| 3 | The button does what it says: "Start / Continue · Step N" plays the Step's next Exercise (the Step page's own rule and `actions.playExercise`), names that Exercise on a second line and follows the Level. When it cannot play it says "Open Step N". The Paths list's Continue does the same; the card still opens the Path page. The Step title is the link to the Step page. | A big Start must start; the second line means no surprise; one tap fewer. No Take-flow change. | FIXED |
| 4 | "Push the tempo" everywhere (was also "Find my edge"); results say "Top clean tempo…"; "Test out" is "Skip by testing out". The model-facing `find_edge` note is untouched. | One action, one name; the button says it skips. | FIXED |
| 5 | Drill and Zen say "Tempo 6 of 16 · Bar 3/8" and "16 tempos"; looped or adaptive runs drop the total. The Setlist "step → part" rename is deferred (card #181). | "Step" stays a Path word. Saved setlists hold "Step 3" names, so that rename needs a migration. | FIXED / deferred |
| 6 | "Easy, under your clean tempo of 70." and "Next in “On the beat”." The pinned test's literal changed, with a note; its no-BPM check stays. | All three panelists judged it clearly better: the same term as the Step page and Progress; quotes mark a Step title as a name. | FIXED |
| 7 | Five fixed phone tabs, always. Library, Sound and Zen moved to the tool's "⋯" menu (phones, tools only); the Library row names what is inside ("Setlists ›"). | The bar no longer moves Settings under the thumb. | FIXED |
| 8 | "Remove from today" on the YOUR EXERCISE row, with "Taken off today. It stays in My exercises." and Undo (same day; retired when a run starts; disabled during a run or while exercises are being built). Reuses My exercises' own writes. | The removal existed but had no door on Today. | FIXED |
| 9 | No change: the Hands-free step stays on a computer always, and off a phone. | The keys are for everyone, and a gamepad cannot be detected until a button is pressed. | KEPT |

## Card #180 and the audit's small items

| Item | What | Verdict |
|---|---|---|
| 10 | Tools' switches and the Paths mix switch reach ≥3:1 in all 13 themes (lowest 3.67 and 3.82; were 1.35 to 1.85). Jam's Off lane fades its contents, not its switch. | FIXED |
| 22 | Ivory and the other light themes: Settings' tonal buttons take the tonal ink (chrome.css only, no global.css change); the coach's Removes are tonal. | FIXED |
| 15 | About after a failed install: "The update did not work" with Install again ("Check again" with no version). `settings.about.failed` retired. | FIXED |
| 16 | BETA pill on `--btn-tint` / `--btn-tint-ink`. | FIXED |
| 17 | "Metronome" whole in the phone header at 360 px (Sound moved into "⋯"; 16 px name at ≤374 px). Russian still ellipsizes at 360 (full name in the tooltip). | FIXED |
| 11 | Coach model hint reworded; the group heading is "Nudges". | FIXED |
| 12 | Drill's "Up and down" is "Round trip". | FIXED |
| 13 | Progress week: "No clean tempo moved that week." and an "All time" kicker over the tiles. | FIXED |
| 14 | Songs on a phone no longer says to drop a file. | FIXED |
| 18 | Settings' 12 switches say `role="switch"` and are named by their row. | FIXED |
| 20 | Swap keeps its word under ⇄ on a phone. | FIXED |
| 21 | Jam's Bass chips fade before the slider. | FIXED |
| 23 | Wizard coach step keeps the recommended tier's "already downloaded" reason. | FIXED |
| 19 | German "Diese Woche": not fixed, noted in `LOCALES-UNREAD.md`. | left |

## The two scale items

| Item | What | Verdict |
|---|---|---|
| S1 | Today, Paths and Progress paint the theme's backdrop. Cause (tech): `data-neck3d` means "this machine can draw 3D", and those pages painted nothing once 3D warmed up, at any width. One rule in `session.css`, right under the backdrop rule. | FIXED |
| S2 | From 1700 px the Settings rail stands 48 px right of the content column (`SettingsTimeline.measure()`, one block in `chrome.css`'s existing ≥1700 media rule). 1440 and phone unchanged, pinned by a test. | FIXED |

## Shared files touched

- `src/containers/main-window/MainWindow.tsx`: one import; `inputName`, `inputListed`, `onToggleLibrary`, `onZen` passed to the header;
  `libraryOpen`, `onToggleLibrary`, `onZen` removed from `<MobileTabBar>` (line by line in `w3-polish2-b.md`).
- `src/hooks/useEvaluation.ts`: only the `devicesListed` flag (no start/stop/restart/serial change; nothing in the audio callback or engine).
  `src/platform.inert.ts`: one line for the same type.
- `src/styles/session.css` (S1 rule, Paths mix switch, Swap word, Path page and Today row styles, the neutral "In my Paths" tag),
  `shell.css`, `tools-chrome.css`, `jam.css`, `chrome.css` (items 22 and S2), `settings.css` (BETA pill).
- `src/containers/settings/SettingsTimeline.tsx` (S2, inside `measure()`), `tests/layout/settings.spec.ts`.
- `src/session/chosenToday.ts`: comment only. `src/shots/main.tsx`, `src/shots/mockIpc.ts`: shot scenes and two shot-only params.
- `src/test/parity/localeKeys.test.ts`: `settings.about.failed` in `DELIBERATELY_REMOVED`. `locale-keys.en.json` NOT regenerated (relay's job).
- `plans/coach/LOCALES-UNREAD.md`: 51 rows (52 keys ×15 locales new or changed, one removed) and two notes on other languages.
- `tests/layout/polish-shots.spec.ts`: opt-in behind `YAMES_SHOT_DIR` (coordinator's request); this leg's three shots specs are opt-in too.
- Not touched: `global.css`, `useSessionRun.ts`, `src/session` logic, `src/stage3d`, the Take/pause flow, zoom, detection, `src-tauri`,
  the curriculum, the planner, grading, the model-facing tool notes.
- For leg `attempt`: the "Push the tempo" / "Top clean tempo" wording also shows on the Session's offer and result screens (copy only).

## Panels

- On the mocks: guitarist approved with changes (fallback label, "Top clean tempo", the tool's noun in "⋯", receipt without the title,
  "Nudges", the Ivory 360 clip); tech approved with changes and stopped the Setlist rename; both re-approved the revision.
- On the built screens: designer, guitarist ("ship it", 21 of 21 better) and tech (no blocking, no medium) approve. Fixed after it:
  Remove with a key already gone, the Swap word rule shrinking Remove's word, receipt retired when a run starts, the list card's
  fallback test, the Step help's "Skip by testing out" in 15 locales, the neutral "In my Paths" tag.
- Left as ideas (card #196): mix card above the Level card; input chip fallback to the first device; other help/Ask "Test out" texts.

## Gates

- `tsc --noEmit` on the merged branch: clean (also after the final panel's fixes).
- Per package, before the merge (each on its own branch, through the queue):
  - B: touched vitest files + locale/parity tests 1583 passed; layout 560 passed, 0 failed (phone-header, phone-transport, phone-tabs,
    switch contrast, grading, songs, jam and six more phone/tools specs); every new layout assertion failed with its fix reverted.
  - C: touched vitest files + the four locale parity tests pass; layout 40 of 40 (settings, settings-ink, switch contrast).
  - A: touched vitest files + locale/parity tests, 19 files, 328 tests pass; full vitest 597 files pass, 5 fail on load
    (`useSessionRun.*`, `shell.parity` timeouts at load 70-90, also failing on the untouched base). A's layout job is still queued.
- After the final panel's fixes: the three touched vitest files pass.
- NOT YET RUN on the merged branch (queued 2026-12-11, behind another account's job #10068, which needs 109 GB and holds every
  Yames job): `yames-w3-polish2-vitest` (full vitest), `yames-w3-polish2-layout` (29 specs: this leg's, today-*, progress-line,
  paths-prereq, my-exercises, jam, coach-*, firstrun, grading, rail, wizard-fit, wizard-desktop-calm, phone-*, scale, session-polish),
  `yames-w3-polish2-shots` (merged-build pictures into `after-merged/`; the panel asked to confirm there that Today and Settings show
  the new input chip, since packages A and C took their pictures without B). Logs land in `~/projects/fw-shots/w3-polish2/logs/final-*.log`,
  each ending in `EXIT=<code>`. Known, older than this leg: `SupportSection.test.tsx` "Export my practice data" fails on the base too.
