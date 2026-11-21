# tc3b — the independent reader's must-fix findings for tc3

Branch `coach-tc3` (same worktree as tc3), tools `/tmp/coach-tc3/tc3b/`. Work list `/tmp/coach-orch/tc3-review.md`.
English edits applied with `/tmp/coach-tc3/apply.mjs en <file>` (sets by key, refuses a file that does not round-trip).

| finding | keys | fix |
|---|---|---|
| H1 bass timed against "the kick" | bass.accuracy_drop.correction.1, dragging_trend.correction.0, personal_best_streak.encouragement.0, new_band_locked.encouragement.0, recovery_confirmed.encouragement.1, check_in.neutral.1, ramp_complete.neutral.0, recovery.encouragement.2 (8) | the click, as the review gave them (`en-h1.json`) |
| H2 a stroke direction / one beat credited with timing (the trend is one mean over all hits) | electric-guitar.rushing_trend.correction.0, electric-guitar.dragging_trend.correction.0, acoustic-guitar.rushing_trend.neutral.0, drums.dragging_trend.correction.4 (4) | review's lines; "Put each pick" -> "Put each note" (a pick is also the plectrum); acoustic "Let it wait" -> "Let them wait for it" (the subject is now plural) (`en-h2.json`) |
| M1 "since my last tip" (check_in fires 5 min after the last SPOKEN event; written and segment tips do not reset it, and the first may come with no tip before it) | generic.check_in.neutral.5, .correction.4, .correction.5 (3) | "Five-plus minutes in." rather than the review's "Five minutes in.": the second check-in comes ten or more minutes in, and the timer only guarantees five or more; correction.4 "Long stretch of playing." (`en-m1.json`) |
| M6 + the idioms: a body instruction, or an English idiom a translator turns into one ("lean into / back / forward", "sit back / deeper / further back / in it", "the seat", "eyes closed", "stay flat" (also reads as pitch), "lay it back" (the "it" read as the click), "settle into the next click") | 41 keys, `en-m6.json` (generic 14, drums 6, electric 4, acoustic 3, bass 5, piano 7, defaultMode 2) | "aim a little earlier / later on the next beat", "place each note a little later in the beat", "stay with it", "stay at this tempo", "wait a hair longer for it", "long clean run" |

## Status
- [x] H1 English
- [x] H2 English
- [x] M1 English
- [x] M6 / idioms English
- [x] fourteen locales re-translated for the 56 changed keys, second-read; de / es / fr translation-only fixes (`extra-keys.txt`)
- [x] lint (`coach-tc3b-lint`: toolTips.locales.test.ts 54/54, 0 hits over English)

## Translation
Four sonnet translators (de fr es / it nl pl ru / tr pt-BR vi / ja ko zh-CN zh-TW; brief `/tmp/coach-tc3/tc3b/HELPER.md`,
told about the literal-body trap), inputs `/tmp/coach-tc3/tc3b/i18n/in-<lng>.json` (old English, new English, current
line, reviewer notes), checked by `/tmp/coach-tc3/tc3b/check.mjs` (placeholders, no "!", not English, a per-language
posture-word warning), applied by `/tmp/coach-tc3/apply.mjs` (sets by key, refuses a file that does not round-trip).
Then four sonnet second readers who had not translated (`PROOF.md`; fixes in `<lng>.proof.txt`): de 1, fr 1, es 4
("Vas arrastrando el tempo" -> "Vas con retraso": it could read as dragging the click), it 3, nl 3, pl 4, ru 1, tr 4
("oturmak" = sit, in two lines), pt-BR / vi / ja / ko / zh-CN / zh-TW 0.
Lines set per locale: 56 everywhere; de 57, es 60, fr 69 (with the translation-only fixes: "la gratte" -> "le
grattage" in 12 acoustic lines, "Calme-toi" -> "Laisse passer une mesure", "Te estás arrastrando" x3, "seguir tu
tiempo", "Zieh dich zurück" -> "Nimm dich zurück").
Open, for a native reader: "Stay here" / "Stay there" (generic.recovery.correction.3 after "tempo bump",
drums.recovery.encouragement.6 after "back in the groove") translated literally in de / es / fr (it, pl, ru say
"at this tempo"); zh-CN says 节拍声 and zh-TW 節拍器 for the click (as their files already did).
- [x] merged `coach` (clean), then gates (2026-11-21): tsc pass (coach-tc3b-tsc); build pass (coach-tc3b-build);
  `npm run test` 496/497 files, 51990 tests passed (coach-tc3b-test, `/tmp/coach-tc3/tc3b-test.log`): the one
  failure is the known TabStage.render symlink file.
- [ ] Layout `tool-coach.spec.ts`: NOT run. 127.0.0.1:5646 is still listening with no process name visible to this
  user (`dgx-status ports`), as in tc3's two attempts; not touched. OWED: the orchestrator runs the scene on the RTX.

## Not done here (tc4, per the brief)
H3 (attack / touch claims), H4 (every `low_confidence` line), H5 (`check_in` pocket claims and offers to separate),
M2 to M5, LOW (drums "Sticks are leading"). `drums.check_in.neutral.6` "I'll lean into it" is left for H5.
