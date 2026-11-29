# fw-gpu: a weak GPU is turned flat by the step-down, and the Windows checks R1-R5 (fix wave, 2026-11-28)

Branch `fw-gpu` (worktree `~/projects/yames-fw-gpu`), from `fixwave2` 4b7f680f. Personal board card #149.
No audio callback, engine (Rust) or detection code touched. The changed app code is in `src/stage3d/` only:
`quality.ts` (`Adaptive`), `controller.ts`, `prefs.ts`, `NeckStageProvider.tsx` and `stage.css`. `engine/engine.ts` changed
only in a comment.

| Commit | What |
|---|---|
| `83ef94e6` | test: `tests/layout/gpu-probe.spec.ts`, an opt-in measurement (`YAMES_GPU_PROBE=1`, skipped otherwise) of the old read-back probe on the machine's GPU (R1, R4) |
| `257d4ffc` | fix: F2. The step-down running out and still slow counts as a slow-probe strike |
| `ea21b4e8` | fix: the independent review's findings on `257d4ffc` |
| `e8c407d5` | test(parity): the new settings key `stage.d3dRetryDone` recorded in the frozen surface |
| `98fbe024` | docs: R1's numbers beside the D3D probe skip; the RTX's real ANGLE string in the adapter test (R4) |
| (this file) | docs |

## F2 (review fw-neckperf): FIXED

**Before.** On named D3D11/D3D12 hardware the startup probe is skipped (6761cd8b). `Adaptive` lowered the resolution three
times, found nothing else to lower, and stopped for good, silently. Nothing ever wrote `stage.forceFlat`, so a weak
Windows GPU drew a stuttering 3D neck until the player picked Off.

**Now.**
- **The verdict.** Once its steps are spent, `Adaptive` keeps watching. A window (45 consecutive frames, off a Take) counts
  when its *median* gap is over 40 ms, that is under 25 fps. Three such windows in a row call `onSpent` once. A window under
  the line starts the count again.
  - The median, so one hitch per window (a screen mounting, a GC pause) cannot decide it.
  - Over 33.3 ms, so a steady 30 fps cap never decides it either. That covers macOS Low Power Mode, a 30 Hz display and
    remote desktop.
- **What happens.** Where the frame-time guard is on (`deps.probe`: the app, never the shots harness), the controller does
  what a slow probe does:
  - It gives the engine up, replaces the canvas and draws the SVG neck.
  - It calls `onSlow(v, "frames")`. The provider counts that with `noteSlowProbe`: flat for this session, remembered once
    it has happened on a second launch.
  - Only `stage.forceFlat` moves. The player's `stage.neck3d` ("Off") is never written.
- **What the player sees.** One line in the notices' pill (top centre, the same place as the audio-error and voice
  notices), in Settings' own words: "This computer drew the 3D neck too slowly, so Yames shows the flat one."
  - Settings > Appearance already offers "Try 3D again". The line can be closed, and it goes on its own after 12 s.
  - It sits in an always-mounted `role="status"` region, so screen readers announce it.
- **Strikes stay "in a row" where no probe runs.** `Adaptive.onCalm` fires after three windows on budget at full quality.
  When this launch had no probe verdict (`lastProbe === null`, the D3D case), the controller calls `onFast`, which clears
  an earlier launch's strike.
- **The D3D erase runs once.** 6761cd8b erased `stage.forceFlat` and the strikes on every launch on D3D hardware, which
  would also erase the new verdicts. It now runs once per machine (`stage.d3dRetryDone`). Old probe verdicts are still
  forgotten, and the new ones are kept.
- **Also:**
  - A window resize drops the partial window (frames while a window is dragged say nothing about the GPU).
  - A new engine (Try 3D again, Auto after Off) restarts the step-down. Before, a second engine inherited the first one's
    exhausted state.
  - The frame that gives the engine up does not draw on it afterwards.

**Proof.** Each test below fails with its fix reverted locally, then restored:

| Fix reverted | What fails |
|---|---|
| `onSpent` call | 5 tests (quality ×2, stage ×3) |
| the `this.engine !== engine` guard in `frame()` | "three slow windows … are a strike" (it draws on the disposed engine) |
| `adaptive.restart()` at hand-over | "a second strike is remembered; Try 3D again starts a fresh step-down" and the notice test |
| the once-only marker (back to erasing every launch) | both "the Direct3D erase is a one-time cleanup" tests |
| median → mean | "never flattens a steady 30 fps …" and "keeps the 3D neck at a steady 30 fps …" |
| `onCalm` → no-op | "where no probe ran, a calm 3D neck … clears an earlier launch's strike" |
| resize reset | "a window resize drops the partial window" |
| `useCallback` for `onDismiss` | the notice test, which plucks every 2 s (the timer was restarted by every pluck) |

**Independent review** (a fresh Opus agent, medium effort). Findings and what was done:
1. High: the notice timer restarted on every render, and so on every pluck. FIXED (`useCallback`), tested.
2. High: slow windows piled up across a session, judged by their mean, so a busy moment could flatten a good GPU. FIXED
   (the median, three in a row, and a reset on a good window and on resize), tested.
3. High: a 30 fps cap would flatten a good GPU. FIXED (the 40 ms line), tested.
4. Medium: on D3D no fast verdict ever cleared a strike. FIXED (`onCalm`), tested.
   - Not changed: a strike, then "Try 3D again", then a second strike in the same launch is remembered. That was already
     how the probe behaved (two separate measurements, the player asked for the second), and the test now asserts it.
5. Low: the switch to flat can come at an awkward moment. Left as it is. It needs about 4 s of continuous slow frames off
   a Take, it never happens during a Take, and the slot shows the same neck flat.
6. Low (a11y): a live region mounted with its text already in it. FIXED (the region is always mounted).

The reviewer checked the dispose-in-frame path, the context loss, the prewarm race, the harness (`probe: false`) and the
i18n keys (`settings.appearance.neck3dSlow` and `sheet.close` are in all 15 locales), and found them fine.

## The Windows checks on the RTX (through the queue, lock `coach-rtx`, hidden)

The jobs ran as dgx-delgado with the coach's RTX scripts, in its clone `C:\yt-coach\repo`. Headless Chromium, ANGLE
D3D11, 2 workers. Nothing was installed, no window was opened, and `C:\Users\delgado\src\yames` was not touched.

**R1: the old probe on D3D11 hardware. The skip stays.** Job 4862, `gpu-probe.spec.ts` at 83ef94e6. The probe's exact loop
(`engine.frame(0)` plus a 1-pixel `readPixels`, 5 frames, the first not judged) ran 8 rounds per size. Round 0 runs as soon
as the stage says "3d", the moment the app's probe runs:

| canvas | budget | round 0 median | rounds 1-7 medians | round 0 raw (ms) | frame alone, no read-back |
|---|---|---|---|---|---|
| 1400x900 | 8.04 ms | 5.55 ms | 1.2 - 3.05 | 14, 12.1, 5.8, 5.3, 2.9 | 0.2 - 2.15 |
| 2800x1800 (DPR 2) | 23.16 ms | 5.5 ms | 1.35 - 3.85 | 10.9, 10.9, 6.8, 4.2, 2.3 | 0.25 - 3.8 |
| 620x780 | 4.93 ms | **5.45 ms (slow)** | 1.35 - 3.4 | 10.2, 11, 7.1, 2.5, 3.8 | 0.2 - 2.3 |

- The cold read-back costs about 5.5 ms whatever the size: a fixed cost, not pixels.
- So on a narrow window the first probe judges the RTX slow, and two such launches would flatten it for good.
- 6761cd8b's claim holds in kind (the stall is the read-back), though the margin is small, not huge. In the app the probe
  runs straight after the build and warm-up, which is if anything colder than this.
- So the probe stays off on named D3D hardware. A weak D3D GPU is now caught by the F2 step-down instead.
- Caveat: this is Playwright's headless Chromium with `--use-angle=d3d11`, not the app's WebView2. The same ANGLE backend,
  but a different compositor.

**R2: the warm-up on D3D. PASS.** Job 4863, at 83ef94e6, `YAMES_TAKE_NECK_CHECK=hardware-3d`,
`smooth.spec "session-playing … (the neck)" --repeat-each=5`: **5 of 5 passed, 0 long tasks (longest 0 ms) in every run**.
That includes the check that no program is linked after the stage says "3d". Commits per window: 32-38.

**R4: the renderer string. Matches.** The RTX reports
`ANGLE (NVIDIA, NVIDIA RTX Spark N1X (6144-core Blackwell RTX GPU) (0x00002E03) Direct3D11 vs_5_0 ps_5_0, D3D11)`.
- That is not the string the test used: it has "(6144-core Blackwell RTX GPU)" in it.
- `isHardwareDirect3D` is true for it, and `isSoftwareRenderer` false. It is now in `quality.test.ts`.

**R5: the Windows gates at e8c407d5.** `gates-rtx.sh fw-gpu stage smooth neck`:
- sync: PASS
- tsc: PASS
- vitest: 54,819 passed, 20 skipped, PASS
- build: PASS
- layout (stage, smooth, neck): **65 passed, 0 failed** (5.2 min), PASS. The list includes "(the neck, flat)" and "(the neck)" in software mode
- `98fbe024` after it changes only a comment and a test line.

**R3: the installed app. Not run** (no installer here). How the owner can check it on Windows:
1. Quit Yames. In `%APPDATA%\com.yames.metronome\settings.json`, set `"stage.forceFlat": true` and
   `"stage.slowStrikes": 2`, and remove `"stage.d3dRetryDone"` if it is there.
2. Launch and open a Session. The 3D neck shows. In the file, `forceFlat` is now false, `slowStrikes` is 0 and
   `d3dRetryDone` is true.
3. Quit, set `"stage.forceFlat": true` again, and launch. The neck now stays flat. The erase ran once, so this reads as a
   new verdict, and Settings > Appearance offers "Try 3D again".
4. Set `"stage.neck3d": "off"`. The neck stays flat whatever the other keys say.

## Gates on the DGX (through the queue)

Job 4877 at e8c407d5 (load 25-46):
- tsc: PASS
- vitest: 54,819 passed, 20 skipped (575 files)
- Playwright stage, smooth and neck: **65 passed, 0 failed**

Two earlier runs failed while the tree was still changing:
- Job 4865 ran while files were being edited, so it does not count.
- Job 4870 failed on a real one: the parity test's frozen settings keys did not know the new key. Fixed in `e8c407d5`.
  Its one Playwright failure, "Ask commits nothing…" (one 80 ms long task at load 47), passed in 4877. The harness runs
  with the guard off, so F2 cannot act there.

## Left for the owner

- R3 on the installed app, steps above.
- Nothing blocks a merge.
