# fw-neckperf review (independent, 2026-11-27)

Scope: `git diff fixwave..fw-neckperf` (45727cb6, 272a8586, 71a619d4), plus the original commits 6761cd8b and a4f76752.
Read-only review. I ran `nice npx vitest run src/stage3d`: 10 files, 190 tests, all pass. I did not run Playwright.

**Verdict: MERGE.** Nothing here blocks a merge. One small follow-up (F1) is worth doing soon. It is not a regression.

## The three claims

1. **6761cd8b is right.** Agreed, as far as can be checked off Windows.
   - `isHardwareDirect3D` (webgl.ts) needs all of: an `ANGLE (` prefix, D3D11 or D3D12, a named vendor, and a name that is not a software renderer.
   - WARP, Basic Render, RDP and VM adapters, and D3D9 all still get the probe or the flat neck by name.
   - Only the probe ever writes `stage.forceFlat` (prefs.ts:91/103). So erasing it on D3D hardware only drops old probe verdicts, and `stage.neck3d: "off"` is kept (the prefs test covers this).
   - The Jam deferral (`view === "session" || isPlaying`) re-arms when the flag clears.
   - The claim the skip rests on, that the D3D read-back is over budget on a real RTX, is still unmeasured (R1). That should be confirmed before a release, not before the merge.
2. **The 52 ms task was real, and warm() fixes it.** Agreed.
   - `rib` (guitar.ts:399-403) is a `ShaderMaterial` hidden at build, and `compileAsync` does not run three's `onFirstUse`.
   - `warm()` (engine.ts:371-411) shows every hidden object and turns off frustum culling. It draws the scene and the overlay into a 2x2 scissor, clears it, and restores everything in a `finally`.
   - `spareNote()` (guitar.ts:710) makes the mapped disc and sprite variants exist even with no notes on screen.
   - The palette and the quality step-down create no new program variants (setPalette only changes colours and maps; lowerQuality only resizes). So warming once at build covers every program a Take uses.
3. **The running-neck test is honest again.** Agreed.
   - The default `software` setting runs both forced-3D and flat.
   - The 3D run asserts SwiftShader, `data-mode="3d"`, and that `getActiveUniform`, `getProgramInfoLog` and `getShaderInfoLog` are not called after "3d" (smooth.spec.ts:152, 232).
   - `playANote` (smooth.spec.ts:179) plucks inside the measured window, so the rib and the flash are forced to draw.
   - The shots harness does not probe, so warm() is the only thing that draws before "3d". Without it the check has to fail, and it fails deterministically, not on timing.

## The questions asked

**Visible state left behind: none found.**
- The canvas is `alpha: true` with a clear colour of (0,0,0,0). The 2x2 region is cleared after the draw, on a fresh canvas that has never drawn, so no stray pixel or frame is shown.
- `applyRig()` copies the current rig into the camera, the same thing `frame()` does. warm() does not call `rig.step` or `guitar.update`, so no animation moves forward and no `frames` count goes up.
- Only objects that were hidden are shown, and the same ones are hidden again.
- The spare note goes back to the pool hidden, with `o = to = 0`. When it is reused, `setNotes` sets `kind = null` and calls `placeNote`, so it is fully repainted. Pool order is unchanged.
- The scissor test is left off. The scissor rect stays at 2x2, but `frame()` always sets the scissor test explicitly, so that is harmless.

**Paths that build the engine.**
- There is one shared `StageController`, and every engine is built in `ensureBackend` (controller.ts:442). warm() is called there (controller.ts:501) on every platform, probe or not. That covers Today/Paths/Progress (the prewarm), Jam, Songs, a Session opened cold, a re-attach, and `prefsChanged` going back to 3D.
- A quality step-down does not rebuild the engine (lowerQuality only changes `dprScale`), so it needs no warm.
- The one gap is a context restore. See F1.

**Cost on weak GPUs and phones.**
- Pixel cost is close to nothing (the 2x2 scissor), and vertex cost is one pass over a few hundred meshes.
- The real cost is linking about 8 programs, plus ANGLE's build of D3D shaders at the first draw. That cost is moved, not added: it used to land in the first frame, or in the first Take frame for hidden programs.
- Where `KHR_parallel_shader_compile` is missing (WebKitGTK, some Android WebViews), `compileAsync` resolves at once and warm() does the compile and link synchronously.
  - On the prewarm path that is an idle Today, which is fine.
  - On a cold path (Jam, Songs, a Session not started from Today/Paths/Progress), it runs as the screen opens. That can overlap a count-in, but it replaces a stall that used to come mid-Take, so it is still better than before.
- See F3 for a small improvement to the prewarm.

**Probe skipped on Windows: can a weak D3D GPU get stuck on 3D?** Yes, but I rate it Low (F2).
- `Adaptive` only samples outside a Take (controller.ts:628). It steps the resolution down three times to 0.62, then `lower("shadows")` returns false and it stops for good, silently (quality.ts:63). Nothing writes `forceFlat`.
- During a Take, `TakeRate` drops to 30 fps and stays there after two strikes. Below that there is no floor.
- So a hardware D3D GPU that cannot draw the flat neck at 30 fps at 0.62 resolution stutters until the player picks Off.
- Why Low:
  - The neck is unlit and nearly untextured, so any D3D11 hardware adapter that is named should cope.
  - The stutter is visual only: the click runs in Rust.
  - The failure the probe really exists for, a CPU rasteriser, is still caught by name on D3D.
  - The alternative, a probe that flattens a real RTX, hurts the most common platform.

**Do the tests fail without the fix?**
- Controller test (stage.test.tsx:619): yes, by construction. The fake engine's `warm` is a stub (stage.test.tsx:37).
- Null-probe test: yes. Without `if (!times) return true`, `judgeProbe(null)` throws, the call goes to `toFallback`, and the mode is "fallback", not the expected "3d".
- Prefs test: yes, the hardware rows fail.
- The e2e first-use check: yes as far as I can see. It is deterministic, and the report says it failed 3 of 3 times with warm() reverted. I did not re-run it.
- Gap: nothing tests warm()'s own body (F4).

## Findings

### F1. Low-Medium. Nothing warms the programs again after a WebGL context restore. controller.ts:559 (`onRestored`)
- **Scenario.** A Windows GPU reset (TDR), a GPU process crash, or Android WebView dropping the context in the background. three rebuilds every program lazily after a restore, but the engine is kept and warm() is not called.
  - The first frame after the restore links the visible programs.
  - The first pluck in the next Take links `rib` (the same 42 to 1283 ms stall) and the flash.
- This is not a regression: before this branch, nothing ran again on restore either.
- **Fix.** In `onRestored`, call `try { this.engine?.warm(); } catch {}` before `scheduler.invalidate()`. three's own `webglcontextrestored` listener is registered first (in the renderer constructor), so it has already set up the context again by then.
- **Test.** Fire `onRestored` on the fake engine and expect a second "warm".

### F2. Low (follow-up card, not a merge blocker). On D3D hardware where the probe is skipped, nothing ever turns the neck flat on its own. engine.ts:424, quality.ts:63, controller.ts:628
- **Scenario.** An old Intel HD laptop on Windows at high resolution: three resolution steps, then `exhausted`, then 3D at 30 fps with dropped frames, for good.
- **Fix (follow-up).** Treat "Adaptive ran out of steps and the average is still over budget" as a slow strike (`noteSlowProbe`). That needs no read-back, works on every platform, and uses the two-strike memory that already exists.
- Before that, do R1. If the D3D read-back median turns out to be well under budget on the RTX, put the probe back on D3D and keep the erase as a cleanup.

### F3. Low. In the prewarm, warm() shares the second task with the probe. controller.ts:487-512
- In `inPieces` mode, the second task now links every program and then draws 5 frames that each wait on a read-back. Where compiling is synchronous (WebKitGTK, Android without the parallel-compile extension), that is one longer idle-time task than before.
- **Fix (optional).** When `inPieces`, run warm() in its own `setTimeout(0)` before the probe, the way the engine and the probe are already split.

### F4. Low. warm() itself has no test. engine.ts:371-411
- The unit test only checks that the controller calls a stub. The e2e proves no program is used for the first time late, but it does not prove the state is restored afterwards.
- A regression could leave `rib.visible`, a spare note marker, the scissor test or `frustumCulled` changed after warm(). It would show up as a visual bug, not as a failing test.
- **Fix.** Add a small check in the stage e2e or an engine test: record the set of visible objects, the pool size and `getScissorTest()` before and after `warm()`, and expect them to be equal.

### F5. Nit. The e2e does not exercise the spare-note path or `sweep()`. smooth.spec.ts:179
- `session-playing` already has visible markers when the Take starts, so `spareNote()` is not what makes the check pass there.
- `sweep` uses the same MeshBasic+map program as the flash, so in practice it is covered.
- **Optional.** Run one forced-3D case that starts with no notes, then calls `setNotes` and `sweep()` after "3d".

## Before release (RTX relay)
R1 (is the D3D read-back really over budget?) is the one that matters for 6761cd8b. R2 to R5 as the leg report lists them.
