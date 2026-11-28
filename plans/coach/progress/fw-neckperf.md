# fw-neckperf: the 3D guard, the running-neck budget, and the speed tests (fix wave, 2026-11-27)

Branch `fw-neckperf` (worktree `~/projects/yames-fw-neckperf`), rebased on `fixwave` c1bc6979.

| Commit | What |
|---|---|
| `45727cb6` | fix(stage3d): `StageEngine.warm`, so every shader program is linked and first used as the engine is built, not in a Take frame. Unit tests for the warm-up and for the null probe. |
| `272a8586` | test(smooth): the running neck is measured in 3D again, with the flat neck as a second test. The 3D run fails if any program is first used once the 3D neck is up. `hardware-3d` uses Vulkan off Windows. |
| (this file) | docs |

No audio callback, engine (Rust) or detection code touched. The changed app code is in `src/stage3d/` only:
`controller.ts` (one `engine.warm()` call before the probe), `engine/engine.ts` (`warm()`), `engine/guitar.ts` (`spareNote()`) and `engineTypes.ts`.

## Verdicts

### `6761cd8b`: no probe on named Direct3D hardware, saved flat fallback erased there, Jam warm-up kept out of Sessions. FIXED (its decisions kept, one side effect fixed)

- **The probe skip is correct in principle.** `speed.ts` says what the probe is for: catching a CPU rasteriser behind a
  renderer name that lies (WebKitGTK says "Apple GPU" everywhere). On Windows, ANGLE reports the real adapter. The skip
  needs `ANGLE (`, D3D11 or D3D12, and a named GPU vendor, and it never applies to a software name. The commit also adds
  WARP to the software names, so WARP, Basic Render and SwiftShader still get the flat neck by name before any probe runs.
  For a slow hardware GPU, two things still hold the line. Off a Take, `Adaptive` steps down (resolution to 0.62, then
  shadows). During a Take, `takeRate` falls back to 30 fps (`takeCeiling` starts Intel HD/UHD at tier 1). What is lost
  is turning a weak GPU flat. On D3D the probe could not be trusted for that anyway, if the commit's claim holds: the
  read-back's own stall put a real RTX over the budget. **I could not check that claim here.** It is item R1 below.
- **Erasing the saved flat fallback is correct.** `stage.forceFlat` is only ever set by the probe (`noteSlowProbe`). The
  player's own "Off" is a different key (`stage.neck3d`), and it is kept. The prefs test proves this: with `off`, the
  neck stays flat. Since the probe no longer runs on those adapters, a stored `forceFlat` there can only be an old
  probe verdict. A player whose weak GPU really needed the flat neck gets 3D again under the step-down and the 30 fps
  fallback. Settings still has Off.
- **The side effect: on Windows, nothing was drawn before the Session's first frame.** With the probe skipped, the
  prewarm drew no frame at all. So every program was linked, and its uniforms read, in the frame the Session opens on.
  ANGLE also builds D3D shaders at the first draw. On every platform, programs of objects hidden at build waited for the
  first Take frame that showed them. That is the running-neck stall below. Fixed by `StageEngine.warm` (`45727cb6`):
  one frame with everything shown (a spare note marker included), in a 2-pixel scissor, then cleared. The controller
  calls it once as the engine is built, before the probe, on every platform.
- **The Jam warm-up deferral is correct.** No library warm-up during a Session or a running transport, resumed when idle.
- **Proof** (each fails with its fix reverted locally, then restored):
  - prefs: `retry` forced off → 2 of 4 fail.
  - `useJamSession`: deferral off → "cancels a pending warm for a Session…" fails.
  - controller: without `if (!times) return true`, the new test "keeps the 3D neck … when the engine declines to probe"
    fails ('fallback', expected '3d').
  - controller: without `engine.warm()`, "draws the warm-up frame once … before the probe and before any frame" fails.

### `a4f76752`: the running-neck budget measured the flat fallback by default. FIXED (3D coverage restored, the stall fixed)

- **The 52 ms long task was a real app stall.** I traced it on SwiftShader-3D runs of `session-playing` (trace plus V8
  sampler, then a hook on every program's first `getUniforms`). The long tasks during the Take sat in
  `getShaderInfoLog` / `getProgramInfoLog` under three's `onFirstUse` ← `WebGLRenderer.render` ← `engine.frame`.
  Exactly one program was first used after the Take had started: the strings' vibration `ShaderMaterial` (`rib`, hidden
  at build). It cost 1283 ms and 42 ms in two runs on the loaded DGX. With `warm()`, all 8 programs are first used at
  build, before the Take.
  - On a GPU the same first use is a smaller wait. On D3D, ANGLE's shader build makes it bigger. A player on a weak
    GPU or on Windows would feel a hitch the first time a string vibrates.
- **The test.** The 3D run is back under its original title, "session-playing: … (the neck)". It runs on SwiftShader,
  which turns any GPU wait into a long task you can see. The flat neck the app picks on SwiftShader is kept as a
  second test, "(the neck, flat)". That is one test more than before; the RTX gate's name list grows by one.
  - The 3D run now also counts the link waits (`getActiveUniform`, `getProgramInfoLog`, `getShaderInfoLog`) after
    the stage first says `data-mode="3d"`, with a note played in each window, and expects none.
  - This check is deterministic, not a timing check. Without `warm()` (local flag, revert job 4671): 3 of 3 fail.
    With it: 3 of 3 pass (jobs 4671, 4686), and 0 long tasks.
- **`YAMES_TAKE_NECK_CHECK`:** default `software` (both runs). `forced-software-3d` or `player-software` runs one of
  them. `hardware-3d` runs on D3D11 on Windows and on Vulkan elsewhere: on the DGX that is the GB10.
- **On the DGX, `hardware-3d` is not a gate.** Under load 30-45, 3 of 8 runs timed out building the scene. In one earlier
  set, the stage was not in 3D in 3 of 4 runs, probably the probe under load (HANDOFF-smooth item 2, card #97). A
  missing 3D neck now says why in the failure: the probe's verdict and the engine's errors. The runs that came up in
  3D passed: 0 long tasks and no link waits.

### `65e8c972`: the tab Take's windows wait for a bar advance. KEPT

The window stays open until the engine reports a later bar (up to 12 s), so `commits > 0` cannot fail on a quiet stretch
of tab. A longer window can only add long tasks, never remove them, and the per-second commit limit uses the real
elapsed time. It still fails if bars stop advancing. Passed in the gates.

### `acb9d8c3`: Ask rendering across visible drill beats. KEPT

Two visible beat advances in the window guarantee the shell committed. A positive control (switching AskPanel's own tab
must register a render) proves the fiber probe can see a render, so the test can fail. The ToolCoach refactor is the
same logic as before, moved into the shared helper.

### `18d8cc34`: the Jam camera metadata wait. KEPT

A one-shot `readyState >= 1` read became a 15 s poll, the same pattern the peek test beside it already used. It still
fails on a preview with no video.

### `34bcf9af`, `d4871f1e`: Mesa software rendering for CPU-only Linux journeys. KEPT (by reading; not run)

`--software-gl` forces Mesa llvmpipe for the app and checks it with `eglinfo`. There, the journey expects the flat
fretboard (mode `fallback`, the board and labels inside the slot, markers inside, clear of the controls), which is what
the guard should pick. So the check fails if the guard leaves llvmpipe on 3D. I did not run it: it is not a gate, and it
needs a release build and Mesa's EGL vendor file.

## Gates

**Final gates, branch head `272a8586`** (job 4687, load 18-21, clean tree): tsc passed; vitest 54,788 passed and 20
skipped (571 files, 1 skipped); Playwright `smooth`, `neck`, `stage`, `runway` and all six `jam*` specs: **191 passed,
0 failed**, retries off.

On the same code one revision earlier (job 4665, fixwave d2ca9697 plus these changes):
- tsc and vitest passed: 54,788 passed, 20 skipped.
- Playwright: 189 passed, 2 failed, at load 30-68.
  - `phone-session-runway-playing` failed with "the lane is moving". Alone: 1 of 3 failed at load 68 (base 3 of 3
    passed), then 6 of 6 and 3 of 3 passed at load 15-25.
  - The Ask-during-Take long task (381 ms) passed 3 of 3 alone.
- **Watch this.** In the harness, a runway scene builds the engine just before its Take. The warm-up's pipelines then
  keep SwiftShader's GPU process busy for about 2 s, so the page got 78-102 frames instead of about 121 in the first 2 s
  window, then the full rate (job 4686). The base tree shows the same dip on its runs that draw (1 of 4).
  - In the app the engine is built on Today's idle prewarm, so this does not reach a Take. On non-Windows the probe's
    5 frames already paid the same cost there.
  - Under very high load the dip can push the phone-runway lane check under its 10 frames.

## For the Windows RTX (the relay runs these)

- **R1. Is the read-back probe really over budget on D3D11 hardware?** This is the claim 6761cd8b rests on. On the
  installed app at fixwave, temporarily make `isHardwareDirect3D` return false (or run a page with `?probe=1` in the
  shots harness under `--use-angle=d3d11`), then read `__NECK__.current.lastProbe` (median against budget) on the RTX
  Spark N1X. If the median is well under budget, the skip is not needed there, and the erase is only a cleanup.
- **R2. The warm-up on D3D.** `YAMES_TAKE_NECK_CHECK=hardware-3d npx playwright test tests/layout/smooth.spec.ts -g
  "session-playing: no long task.*\(the neck\)$" --repeat-each=5`: 0 long tasks, and no link waits after "3d".
  Optionally run once with `engine.warm()` commented out, to see whether D3D shows the first-use waits too.
- **R3. The erase in the installed app.** Put `"stage.forceFlat": true, "stage.slowStrikes": 2` in the settings store,
  launch, and check that the 3D neck shows and both keys are reset. Then set `"stage.neck3d": "off"` and check that the
  neck stays flat.
- **R4. The renderer string.** Check the RTX's real ANGLE string matches `isHardwareDirect3D` (the test uses `ANGLE (NVIDIA,
  NVIDIA RTX Spark N1X (0x00002E03) Direct3D11 vs_5_0 ps_5_0, D3D11)`).
- **R5. The rest of the layout gate on Windows.** The name list grows by one: "session-playing: … (the neck, flat)".

## Left for the owner

Nothing blocks a merge. One idea, not done: on adapters where the probe is skipped, nothing turns a truly weak D3D GPU
flat on its own; the step-down and the 30 fps fallback are all it gets. A non-blocking probe (GPU timer queries, or the
step-down running out of steps counting as a slow strike) would cover it, but it changes behaviour on every platform and
needs measuring first.

## Review round (independent review: MERGE, `fw-neckperf-review.md`)

`99c6efbc` fixes F1, F3 and F4. Each test was run with its fix reverted locally, and it failed:

- **F1:** after a WebGL context restore, `onRestored` warms the programs again before it asks for the next frame.
  Test: "warms the programs again after a WebGL context restore".
- **F3:** in the prewarm, the warm-up and the probe's frames now run in separate tasks. Test: "built ahead of need,
  draws the warm-up and the probe's frames in separate tasks". A timer set during the warm-up must have fired before
  the probe runs.
- **F4:** the warm-up frame moved into `engine/warm.ts` (`warmFrame`). It restores visibility, culling, the scissor
  rect and scissor test, and `autoClear`, even when a draw throws.
  - `warm.test.ts` checks this with no GPU. It also checks that the spare marker goes back to the pool: a second
    loan and a `setNotes` add no new marker.
  - Each restore was removed in turn and its test failed.
- **F2 is not done.** That is the auto-flat for a weak Windows GPU once the step-down runs out. The coordinator is carding it until R1 is
  measured on the RTX.

Gates on `e242bd4e`, through the queue (job 4693, load 12-17):
- tsc: passed.
- `vitest src/stage3d`: 197 passed (11 files).
- Playwright smooth, neck and stage: 64 passed, 1 failed.
  - The one failure: "session-playing … (the neck)" had a 166 ms long task in all three windows. The link-wait check in
    the same test passed, so the task was not a shader link.
  - Alone (job 4694, load 30-64), the test passed 6 of 6 on `e242bd4e`, with 0 long tasks. `71a619d4`, from before
    the review, also passed 6 of 6. I count it as load.

## The RTX vitest failure on fixwave 17164d10 (2026-11-28)

- **The test.** "prewarm builds the engine … and the first view uses it" waited one 5 ms timer. After F3 the prewarm
  takes three tasks (build the engine, warm-up, hand-over), and on Windows the timers order differently. It now awaits
  the promise that `StageController.prewarm()` returns, which settles when the build ends (up, flat or thrown away).
  The `NeckStage` API still returns void.
- **The app had a real case, and F3 made it.** After F3, the view, the notes, the palette and the size were applied in
  the warm-up's task. A Session view that arrived between that task and the hand-over was recorded, but never given to
  the engine: the 3D neck came up with the camera somewhere else. It is a one-task window, for example pressing Start
  just as Today's prewarm runs.
  - Fix: the warm-up's task only warms. Everything the screens asked for while the engine was being built is read and
    applied in the hand-over task, as it was before F3.
  - Test: "a view that arrives between the prewarm's tasks is the one the engine shows". It fails with the old order.
