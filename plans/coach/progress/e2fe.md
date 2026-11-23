# e2fe: the model's sentences and names (findings 9, 15)

Branch `coach-e2fe` from `coach` 5c3b9fb7. Work order: OWNER-UPDATES "2026-11-22 20:45 PT relay"; brief: NEXT-LEGS-s14.md "e2fe".

## (9) "No model downloaded — the coach uses short written tips"
- Picture: `reports-after/settings-notebook/14-settings-coach-standard*.txt` line 122 (the status line under the fixed dialog).
- Cause: e2fb rewrote the selector's descriptions but not the status lines (`coachStatus.ts` keys). With no model the
  coach is not reduced to "short written tips": every note, report, Session line and Ask answer is the app's own.
- Fix (wording only, 15 languages): `settings.coach.statusTemplateBuild`, `statusNoModel`, `statusWarmingUp`,
  `statusNoCoachModel` say "every note is the app's own"; `statusReadyNotLoaded` drops "it loads when you start
  practising" (a Session loads nothing since the selector); `tiersAllModel` / `tiersTipsTemplate(Measured)` say what a
  model does (the tips while you play, in English, and the tools' Listen notes), no more "Reports: AI" (a Session's
  notes stay the app's own); `brainStandardHint` drops "The floor —".
- Swept and left as true: the selector's states (`coachModel.*`), the router's lines (rule-made), the wizard's
  `onboarding.coach.*` (e2fb's), `help.coach.modelSelector`, `voiceNameBrainOffHint` / `cuesNoVoice` (the voices come with
  a model's download). Not touched: "Only when I ask" and the section's name (edges), the wizard's look step (wizlook).
- Tests: `src/i18n.test.ts` "the model's status lines say what the build does" (every key in every language, no old
  words in English); `CoachSettingsSection.router.test.tsx` (the rendered lines).

## Review (opus, `/tmp/coach-orch/s14/e2fe-review.md`): VERDICT: MERGE AFTER 1
- Fixed: 1 (the measured seconds sat after the Listen notes; they are the tips' rephrase median: now "Tips while you
  play: the app's own (the model took N s a tip here) · ..." in 15 languages), 3 (ru "не скачана", "от самого
  приложения"; tr tips "ipuçları"), 4 (a test title quoting the old line).
- Left: 2 (LOW: during a tier switch before Rust raises its loading flag, or at startup with both tiers on disk and a
  model already resident, the line can briefly show the GGUF's own name; a fix wants the loader's resident tier in its
  snapshot, a store change for a later leg); 5 (LOW, optional: `brainHint` / `coachDownload.stdDesc` name only the
  Listen notes, not the English tips; true as far as they go).
- Gates after the fixes: vitest 8 files 67 tests green (coach-e2fe-vitest3); before them tsc, build, layout
  (coach-settings, coach-model, settings, firstrun: 80 passed) green.

## (15) "Qwen3 4B Instruct Awq on CPU" beside "Standard · Qwen3 4B · 2.5 GB"
- Picture: `reports-after2/ask-model/10-settings-with-model.png`.
- Cause: the running line printed the GGUF's own `general.name`. e2fb read it as "the journey's own file", but the
  journey links the pinned Standard file (sha256 7485fe6f…, the same pin as `models.rs`): every player with Standard
  would see that name.
- Fix: `coachStatusLabel(caps, downloaded, names)`: Settings passes the loader's resident tier (the selector row in
  state "ready") as `coachModel.name` ("Standard · Qwen3 4B", new key, identical in all 15) and the router's
  `ROUTER_MODEL_NAME`; a stock model the loader cannot place in a tier keeps the file's own name and no tier label.
  No Rust change.
- Tests: `coachStatus.test.ts` "one name for one model"; `CoachSettingsSection.router.test.tsx` "Standard loaded: the
  running line names it as the list does" (fails without the fix: the line read "Qwen3 4B Instruct Awq").
