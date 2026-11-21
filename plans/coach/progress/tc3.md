# tc3 — the tools' tip lines that credit a hand, instruct the body, or imply a detector

Branch `coach-tc3`, worktree `/home/dgx-delgado/yames-coach-tc3`, tools and fragments `/tmp/coach-tc3/`.
Keys with what each trigger measures: `tc3.keys.txt` (triggers mapped from code, file:line in each row).

## The facts the lines are held to
- The app hears ONE onset stream (`src-tauri/src/onset.rs:16-33`: timestamp, amplitude, centroid,
  confidence) and times it against the click. No hand, finger, foot, limb, or drum (kick / snare / hi-hat)
  is known. So no line credits one, and none instructs the body (breathe, stay loose, tap your foot,
  drop your hands to your lap, muscle memory).
- `fatigue` is fired by nothing in production (no detector; only tests force it). The owner's rule of
  2026-11-21: say only what we measured; keep fatigue lines only as plain general tips, or cut them.
- Not fired in production either (lines kept, held to plain wording): `recovery`, `tempo_milestone`,
  `boundary_signal_b`, `session_start_cold`, defaultMode `rushing` / `noodling`.

## What changed (English)
- Group 1, 159 lines reworded: hands / limbs / drum voices credited with timing ("Picking hand is landing
  before the click" -> "Notes are landing before the click"; "Kick-snare locked." -> "Groove locked.";
  "Left and right re-synced" -> "Re-synced with the click"), body instructions removed ("take a breath" ->
  "count a bar"; "tap your foot" -> "count every subdivision"; "stay loose" -> "stay with it"), unmeasured
  claims in the same lines ("limbs stayed locked" on ramp_complete, which only knows the ramp ended;
  "Signal's a touch noisy" on low_confidence, which measures calibration fill; "the hands aren't settling"
  on pace_coaching -> "{attemptCount} sessions around {bpm} BPM have scored low").
  Piano practice steps keep their method in musical words ("the bass notes alone, then add the melody").
- Group 2: `generic.check_in.neutral.5` "Long run with no slips" -> "Five minutes since my last tip.
  What's next?"; `drums.fatigue.encouragement.1` is cut with group 3.
- Group 3: the five instruments' `fatigue` slots cut (80 lines, the loader falls back to generic);
  `generic.fatigue` 24 -> 9 plain break tips with no measurement and no body (15 cut, 9 new).
  Stamina lines (tc2b's) left: they state the measured cross-session comparison and offer a break.

## The lint (`src/coach/toolTips.locales.test.ts`)
- `HAND_BODY` everywhere (hand, finger, wrist, arm, foot, limb, grip, muscle, relax, loose, breath, "left
  and right"; "let the pulse breathe" and "loosely" let by); `DRUM_VOICE` in drums (a drum as the subject
  of a timing claim); `FATIGUE_DETECT` in `fatigue` (any measurement word; instruments may not have it).
- Mirror `/tmp/coach-tc3/lint.mjs`: over `coach`'s English 165 hits, over this branch 0.
- Line count 1318 -> 1223 leaves.

## Status
- [x] English (169 changed, 95 cut) + lint + keys file.
- [ ] Fourteen locales (translators, one second reader per language).
- [ ] Gates: tsc, vitest, build, layout `tool-coach`.

## Open (not this leg's)
- bass lines that time against "the kick" (there is no kick, only the click): `bass.accuracy_drop.correction.1`,
  `dragging_trend.correction.0`, `personal_best_streak.encouragement.0`, `new_band_locked.encouragement.0`,
  `recovery.encouragement.2`, `recovery_confirmed.encouragement.1`, `check_in.neutral.1`, `ramp_complete.neutral.0`.
- `low_confidence` lines claim a noisy / murky signal and "the last half-minute"; the trigger measures the
  calibration buffer's fill over the last 32 beats, held 30 s.
- check_in offers to separate things the app cannot ("picking, rhythm, or both", "strumming or chord changes").
- `interventions.ts` keeps a `rest` and a `posture-reset` intervention keyed on `fatigue` (never fired).
