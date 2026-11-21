# tc4 — the tools' tip lines that still said more than their trigger measures

Branch `coach-tc4` (from `coach` 22363292), worktree `/home/dgx-delgado/yames-coach-tc4`, tools `/tmp/coach-tc4/`.
Work list: the follow-ups of `/tmp/coach-orch/tc3-review.md` (H3, H4, H5, M2 to M5, LOW) and tc3b's open point
("Stay here" / "Stay there" literal in de / es / fr). Keys with the finding and what each trigger measures:
`tc4.keys.txt` (131 keys, file:line per row).

## What the triggers compute (read in code)
- low_confidence `gatekeeper.ts:1308-1359`: mean `calibrationConfidence` < 0.5 for 30 s, once a session; that
  confidence is the fill of the 16-slot buffer of onsets matched to a beat (`timing.rs:1902-1909, 1974-1975`),
  which never shrinks. It means "few notes have matched the click so far". Nothing about noise, mic, room.
- check_in `:1283-1295`: 5 min since the coach last spoke. Nothing about the playing; no affordance.
- personal_best_streak `:1014-1035`: a non-miss streak >= 24, 8 over this session's best.
- new_band_locked `:1229-1281`: >= 85% hits over 16 beats, held 60 s in one 10-BPM band. No earlier sessions.
- recovery_confirmed `:1216-1227`: 3 non-miss beats after a drop.
- rushing / dragging_trend `:1037-1105`: one mean offset over every hit.
- ramp_complete `useToolCoach.ts:376-410`: the ramp reached its target.

## English (131 lines reworded, 0 cut; slot sizes unchanged)
- H3 (21): stroke qualities ("Pick attack is even" -> "Every beat landing. Yes."; "Down-up alternation is steady"
  -> "Steady on the click at ..."; "Stick attack's heavy" -> "You're late. Come in earlier ..."; "Touch is clean
  again" -> "Clean again."; "The pick's catching" -> "You're late. Start each note a hair earlier."), and every
  judged ramp ("Solid climb", "Good ramp", "picking clean", "groove stayed", "You held it to") -> the fact only.
- H4 (39): every low_confidence line: "Only a few of your notes have matched the click so far. Keep playing." /
  "My timing read is still settling." / "If that keeps up, check the input level." No noise, mic, cymbals, pedal,
  low end, room, "last half-minute", "you sound fine".
- H5 (40): check_in: no pocket / locked in / deep in it / solid run / nothing to flag; no "I'll listen for it", no
  offer to separate picking from rhythm etc. Now time + a plain option ("Five-plus minutes in. Keep going, or change
  the tempo."). `drums.check_in.neutral.6` "I'll lean into it" -> "Long groove going. Keep it, or try another tempo."
- M2 (16): "new ceiling / floor / baseline", "That's progress", "feels easy" -> "... for a minute".
- M3 (4): "today", "tightest", "best timing" -> "longest streak this session".
- M4 (1): "Accuracy's back." -> "Three clean beats in a row."
- M5 (9) + LOW (1): a drum told to move in a trend line ("Bring the kick up", "lift the hat", "Sticks are
  leading") -> "each hit"; "stop the fill" -> "Find the pulse, then re-enter clean."

## interventions.ts
`rest` and `posture-reset` cut (keyed on `fatigue`, which nothing fires; posture-reset said "stand up, drop your
shoulders, breathe"). Their constants and the `{minutes}` placeholder go with them; the `take-break` action kind
stays (chips use it). calibration-retry's line "Timing data looks unsteady" -> "Only a few notes have matched the
click so far — ...". Tests follow (`interventions.test.ts`: three ids; fatigue answers nothing at any length; no
intervention line names the body or a cause). The intervention lines are English-only (not in the locale files:
pre-existing).

## The lint (`src/coach/toolTips.locales.test.ts`)
New: STROKE_QUALITY (any slot), RAMP_JUDGED (ramp_complete), LOW_CONF_CAUSE (low_confidence), CHECK_IN_CLAIM
(check_in), SESSION_COMPARE (personal_best_streak, new_band_locked, recovery_confirmed), DRUM_INSTRUCT (rushing /
dragging_trend), FILL_CLAIM (any slot); one test of where each stops. Mirror `/tmp/coach-tc4/lint.mjs`: over
`coach`'s English 120 hits, over this branch 0.

## Translation
Four sonnet translators (de fr es it / nl pl ru tr / pt-BR vi ja / ko zh-CN zh-TW; brief `/tmp/coach-tc4/HELPER.md`,
told that an idiom about time must not become a body instruction and that low_confidence names no mic or noise),
inputs `/tmp/coach-tc4/i18n/in-<lng>.json`, checked by `/tmp/coach-tc4/check.mjs` (placeholders, no "!", not
English; body-word and mic / noise warnings), applied by `/tmp/coach-tc4/apply.mjs` (sets by key, refuses a file
that does not round-trip). Then four sonnet second readers (`PROOF.md`, fixes in `<lng>.proof.txt`): de 3, fr 6
("coup de grattage" -> "coup de gratte"; "change de vitesse"), es 3, it 6 ("battito" reads as heartbeat), nl 3
("vastgelockt"), pl 15 ("Zostań przy tym tempie" -> "Utrzymaj to tempo"; "strum" -> "uderzenie w struny"), ru 10
("Ровно" = exactly; "Отзывы" = reviews; "Оставайтесь" -> "Держите этот темп"), tr 9 ("bu tempoda kal" -> "bu
tempoyu koru"; "sabitlendi"), pt-BR 4 ("Travado" = stuck), vi 1, ja 2 ("前に出して" physical), ko 3, zh-CN 1 (脉搏 is
the body's pulse), zh-TW 1.
"Stay here / there" (tc3b's open point): de / es / fr re-read all 26 English lines that say it; each now reads
"stay at this tempo" or "keep it like this" ("bleib bei diesem Tempo" / "halte es so", "garde ce tempo" / "garde-le
comme ça", "mantén este tempo" / "sigue así"). pl / ru / tr changed it in the lines they touched.
Lines set: 131 per locale; de / es / fr 157.

Native reads wanted: pl ("uderzenie" for hit and strum, "puls" for beat), tr ("vuruş" for beat and hit), ru
("удар боя" for strum), ko (타이밍 오프셋 loanword), zh-TW (節拍器 for the click, as the file has it), it ("cambia
focus"), pt-BR ("batida" for strum and beat).

## Status
- [x] English + lint + interventions + keys file
- [x] fourteen locales (translators, second readers), plus de / es / fr "Stay here / there"
- [x] merged `coach` (clean), then gates on the RTX at 398cda53 (`gates-rtx.sh coach-tc4 tool-coach`, 2026-11-21):
  tsc PASS; vitest PASS (52008 passed, 10 skipped); build PASS; layout tool-coach PASS (57 passed).
  Earlier on the DGX: `toolTips.locales.test.ts` + `interventions.test.ts` 82/82 (coach-tc4-vt1).

## Left (not this leg's)
- The intervention lines (`interventions.ts`) are English only: they are not in the locale files.
- `useToolCoach.ts:607-612` lists a "rest" scenario among the non-urgent ones; no such scenario exists (harmless).
- Native reads (above). `drums.tempo_milestone.encouragement.0` "until the kick is automatic" (not fired) left.
