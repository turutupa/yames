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

## Translation
Four sonnet translators (de fr it es / nl pl ru tr / pt-BR vi ja / ko zh-CN zh-TW; brief
`/tmp/coach-tc3/HELPER.md`), inputs `/tmp/coach-tc3/i18n/in-<lng>.json` (old English, new English, current line
per key), fragments `<lng>.lines.json` + `<lng>.fatigue.json`, checked by `/tmp/coach-tc3/check.mjs`
(placeholders, no "!", none equal to English; CJK body-character warnings), applied by `/tmp/coach-tc3/apply.mjs`
(sets by key, refuses a file that does not round-trip). Then one sonnet second reader per group that had not
translated it (`PROOF.md`, fixes listed in `<lng>.proof.txt`): 34 fixes. de 2, fr 1, it 3 (calques), es 2,
nl 5 ("racet de klik voorbij" said more than the English), pl 0, ru 1 (grammar), tr 3 ("çalış" not a noun),
pt-BR 1, vi 0, ja 6 (calques, a body idiom 体に入れて), ko 3 (a particle after a number placeholder twice, a body
idiom 몸에 새기세요), zh-CN 4 / zh-TW 3 (遍 is the Take word: runs are 轮/輪).
pl keeps three drum lines unchanged: "stopa" is already the kick drum.

Native reads wanted: pl masculine "gotowy" / "Doszedłeś" (as the file already had); ru "в кармане"; zh-TW mixes
節拍器 and 滴答 for the click and leaves "pocket" in Latin script; pt-BR / vi "sit back", "lean into" calques;
de "Bleib flach", es "Quédate plano".

## Status
- [x] English (169 changed, 95 cut) + lint + keys file.
- [x] Fourteen locales, second-read. Key diff against `coach` with `tc3.keys.txt`: every locale 169 changed, 0
  listed but unchanged (pl 166: the three "stopa" lines), 95 outside = the 95 removed fatigue keys.
- [x] Merged `coach` (clean).
- [x] Gates (2026-11-21, after merging `coach`): tsc pass (coach-tc3-tsc); build pass (coach-tc3-build);
  `npm run test` 495/497 files (coach-tc3-test, `/tmp/coach-tc3/test.log`): the known TabStage.render symlink
  file, and `useSession.split.test.tsx`'s call-log snapshot, which recorded the old "Right hand is in the
  pocket" tip: snapshot updated (coach-tc3-snap, only that line in three places changed).
- [ ] Layout `tool-coach.spec.ts --workers=2`: first run (coach-tc3-layout) failed before any test, port 5646
  already in use by another run; the re-run coach-tc3-layout-2 (after 50 min waiting for the lock) failed the
  same way (`/tmp/coach-tc3/layout-2.log`). `dgx-status ports` shows 127.0.0.1:5646 listening with no process
  name visible to this user: a server outside the `coach-layout` lock. Not killed (not mine). OWED: re-run
  `npm run test:layout -- tool-coach.spec.ts --workers=2` in this worktree once 5646 is free.

## Open (not this leg's)
- bass lines that time against "the kick" (there is no kick, only the click): `bass.accuracy_drop.correction.1`,
  `dragging_trend.correction.0`, `personal_best_streak.encouragement.0`, `new_band_locked.encouragement.0`,
  `recovery.encouragement.2`, `recovery_confirmed.encouragement.1`, `check_in.neutral.1`, `ramp_complete.neutral.0`.
- `low_confidence` lines claim a noisy / murky signal and "the last half-minute"; the trigger measures the
  calibration buffer's fill over the last 32 beats, held 30 s.
- check_in offers to separate things the app cannot ("picking, rhythm, or both", "strumming or chord changes").
- `interventions.ts` keeps a `rest` and a `posture-reset` intervention keyed on `fatigue` (never fired).
