Cause (2026-11-23 00:15 PST, first written): the TEST ORDER, on the PC's headless Chromium. 405 is not slow and
the app is not slow: the test before it in the same Playwright worker, 302 ("the tools' coach under the stage
... while Listen is on"), leaves that worker's browser so that the next page load in it stalls for about 35 s
after its first second; 405 has the default 30 s and times out in `page.goto`. Which part of 302 does it: being
measured (probe below). Out: the dev server (it answers other workers meanwhile), the 3D test (388) before or
beside it, load on the machine (CPU 1-8 % before each run, 15 GB free).

# smooth405: `tests/layout/smooth.spec.ts:405` on the PC

The owner's item (OWNER-UPDATES 2026-11-22 23:35, d): "`smooth.spec.ts:405` on the PC: find why the page load
times out there; fix it if it is the test or the app, say which".

## Evidence so far

- Earlier runs (RTX gate logs `C:\yt-coach\logs\gates\`): `layout-5c4c8ae8-213223.log` (shard 4/4) and
  `layout-93f58ce7-220937.log` (23 specs). Both times `page.goto` of
  `/shots.html?shot=metronome...` waits for `load` for the whole 30 s. Both times the test ran right after
  "the 3D neck is ready before the first Start" (388) passed (9 s).
- Run `a` (job `coach-smooth405-rtx-a`, 2026-11-22 23:50, the gate's own layout step at 5cdfc246, whose
  smooth.spec / fits.ts / config / vite config / stage3d equal bac25048's): **`smooth` alone reproduces it**:
  17 passed, 405 failed with the same timeout (36 s). The metronome scene at line 302 passed earlier in the same run.
- Its trace (`/tmp/coach-smooth405/a-1.zip`): the document, `@vite/client`, `main.tsx`, `App.tsx` and ~20
  modules answer within 350 ms; the Vite socket connects (101); then about **350 module requests issued from
  349 ms on never get a response** (no status, no timing) for the rest of the 30 s: `ipc.ts`, `MainWindow.tsx`,
  every `src/locales/*/*.json?import`, pre-bundled deps (`@tauri-apps_api_core.js`, `i18next.js`, chunks).
  No console error. So the page is not slow to run: the dev server (or the path to it) stops answering.

## Hypotheses and tests (in order of cost)

Runs `b` to `f` use a new script of this leg's (`plans/coach/tools/rtx/smooth405-pw.ps1`, driven by
`smooth405-rtx.sh pw`): Playwright in the gate clone at 5cdfc246 with the arguments given, the same environment as
the gate's layout step, a JSON report (which worker ran what, when) and Vite's availability log. The gate scripts
were not changed.

1. Alone, 405 passes: run `b` (job `coach-smooth405-rtx-bc`), 405 only, one worker, 3 of 3 passed (6.3-6.8 s).
2. After the 3D test in the same worker, 405 passes: run `c` (same job), 388 then 405, one worker, 2 of 2 rounds passed.
3. The whole spec fails every time: runs `d1`, `d2` (job `coach-smooth405-rtx-d`), 2 workers: 405 timed out in both
   (with `a` and the two gate runs: 4 of 4). The JSON reports: in both, 405 started in one worker within 0.3 s
   (d1) and 4.4 s (d2) of 388 starting in the other, and ran while 388 ran; both times the test before 405 in its
   own worker was 302 ("the tools' coach under the stage ... while Listen is on").
4. The d1 trace shows the stall is in the browser, not in the server: every request issued in the first 0.9 s is
   answered within 0.6 s; then **the page issues no request at all for 32 s**; when the test times out and
   Playwright closes the context, requests are issued again at 33.1 s and the server answers them in 2-8 ms.
   (Trace `a` showed the same stall seen from the other side: ~350 requests issued, none answered while it lasted.)
   The server answered the other worker's tests through the whole window (shard 4: songs-seek passed meanwhile).
   So the page's renderer (or its browser) is stuck, and the dev server is not.

5. Not the 3D test beside it: run `e` (job `coach-smooth405-rtx-ef`), 388 and 405 at the same time in two
   workers, three pairs: 6 of 6 passed (405 in 7.1-7.3 s).
6. **302 before it in the same worker is enough**: run `f` (same job), one worker, 283, 302, 405, twice: 405 timed out
   both times (35.9 s, 37.0 s); 283 and 302 passed. (After a failure Playwright starts a new worker, a new browser:
   that is why the second round started clean.)
7. **The stall is ~35 s and then ends; it is not 405's**: run `g` (job `coach-smooth405-rtx-g`), one worker, 302 then
   356 ("the level meter pulses", `test.slow()`, 90 s): 356 passed but took 44.8 s (9-11 s in every other run). Its
   trace: ~565 requests answered in the first 1.1 s, then **no request at all from 1.1 s to 36.5 s**, then the rest
   of the page's ~440 modules in 2.5 s, and the test went on normally. 302's own trace: ~1000 requests answered in
   2 s, all local (nothing outside localhost), its context closed 5 s after its last step.

8. **Probe 1** (`plans/coach/tools/rtx/smooth405-probe.spec.ts` with its own config, outside `tests/layout`; job
   `coach-smooth405-rtx-probe1`, the clone synced to 512ca334; smooth.spec's launch arguments). Each step, then a
   timed load of the metronome scene in a new context, while the test process asks the dev server itself for
   three of the stalled modules once a second:

   | before the timed load | goto (ms) |
   |---|---|
   | nothing (first test of the worker) | 1727 |
   | 302's steps (perf, Listen on, Play, sample, Listen off) | 36209 |
   | Listen on, Play, Listen off (no perf) | 35203 |
   | Listen on, Play, Listen left on | 34287 |
   | **Play only** | **34441** |
   | Listen on, then off, **no Play** | **1510** |
   | Listen on, Play, Listen off, then a SECOND page in the same context, the first still open | 35908 |

   Every load of the scene a test makes for itself, before it presses anything, took 1.5-1.7 s. The dev server
   answered the test process in 1-18 ms all through every stall. The playing page's own `fetch` stayed at 20-40 ms
   before, during and after the second page's stalled load.
   So: **pressing Play on the metronome scene** makes every NEW page load in that browser (same context or a new
   one, while the playing page lives or after it is closed) stop after its first second for ~33-35 s. Listen and
   the perf probe have nothing to do with it. On the DGX the same probe (job `coach-smooth405-probe-dgx2`) loads in
   0.4-1.1 s after every step.

9. **Probe 2** (`smooth405-probe2.spec.ts`, the config's four projects = four Chromium launch configurations; job
   `coach-smooth405-rtx-probe2b`, clone at f7dca5d0): a first load, Play left playing, a load after it.

   | launch arguments | first load | after Play | WebGL renderer |
   |---|---|---|---|
   | smooth.spec's: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` | 1552 | **32772** | ANGLE, Vulkan SwiftShader |
   | the project's (fake media only) | 1423 | 1424 | ANGLE, Vulkan SwiftShader |
   | `--use-gl=angle --use-angle=d3d11` | 1568 | 1413 | ANGLE, NVIDIA RTX Spark N1X, D3D11 |
   | `--disable-gpu` | 1457 | 1448 | ANGLE, Vulkan SwiftShader |

   (goto, ms.) So the stall belongs to smooth.spec's launch arguments on this PC's Chromium (Windows ARM64
   headless shell, Playwright 1.65.1, Chromium 159): with them the browser's whole GPU process runs on
   SwiftShader, and a page that keeps animating (the metronome playing) holds up every new page's start for
   ~33 s. WebGL itself is SwiftShader in three of the four rows, so it is not WebGL; with the project's
   arguments, the ones every other spec uses, nothing stalls. (An earlier reading of "GL Driver Message
   (OpenGL ...)" in a trace as a desktop-OpenGL driver was wrong: that is ANGLE's message text.)

## Verdict: the TEST (its launch arguments and its neighbour), on this machine's browser

Not the app: the stall needs a new page load beside or after a playing page (the desktop app's second
webview, the floating widget, loads at start, not while the click plays); the app on Windows runs in WebView2
on the GPU (D3D11 above: no stall), and even `--disable-gpu` does not stall; and the page that plays stays responsive (its own fetches 20-40 ms through the
stall). Not load on the machine: CPU 1-8 %, 15-16 GB free before every run, and the stall is the same ~33 s
every time. It is the test: 405 ran in smooth.spec.ts, whose top-level `test.use` gives every test in the file
`--use-angle=swiftshader` (and drops the project's fake-media flags), and in a whole-spec run it always followed
302, which presses Play, in the same worker. It needs none of those arguments.

## The fix (d9fd03bc)

- `tests/layout/smooth.spec.ts`: 405 removed; a comment where it was points to its new place.
- `tests/layout/neck.spec.ts`: "a tool never loads the 3D engine", same check (the metronome scene, then
  `window.__NECK__?.current?.mode ?? "idle"` must be `"idle"`), under the project's launch arguments. The wait
  after the scene is ready is 4 s instead of 2.5 s: the warm-up starts 1.2 s after a warm view opens and then
  waits for an idle callback allowed up to 2 s (`useNeckPrewarm`), so 2.5 s could miss a tool that warmed on a
  busy machine.
- No player-visible change, no new sentence, no locale.

## Gates and checks of the fix

- **It still fails when a tool loads the engine** (job `coach-smooth405-mutant`, DGX): with `"beat"` (the
  metronome) added to `useNeckPrewarm`'s warm views, uncommitted and reverted after, the moved test failed:
  `Expected: "idle", Received: "3d"` (6.4 s).
- RTX, the gate's own layout step on d9fd03bc, `smooth neck` (2 workers):
  - `coach-smooth405-rtx-fix1`: PASS, 49 passed (4.1 min); the moved test ok in 6.8 s.
  - `coach-smooth405-rtx-fix2`: the moved test ok in 6.9 s; the run FAILED on two of smooth.spec's long-task checks
    ("a running Take, desktop › session-playing" longest 81 ms, "session-runway-playing" 101 ms). Not this
    change: the same check failed the same way on untouched 5cdfc246 in run `d2` (longest 71 ms). A flake of
    the PC's, left as it is.
  - `coach-smooth405-rtx-fix3`: PASS, 49 passed (4.0 min); the moved test ok in 6.8 s.
- DGX, `npx playwright test --trace off tests/layout/smooth.spec.ts tests/layout/neck.spec.ts` (job
  `coach-smooth405-dgx-layout`): 49 passed (1.2 min).
- Independent read (opus, `/tmp/coach-orch/s15/smooth405-review.md`): VERDICT: MERGE; five LOW findings, 1-3
  (wording: "every time", 1.5 -> 1.4 s, the second-webview caveat) fixed in 49c12668 (comment only); 4 (an
  optional request listener on the engine chunk) not taken; 5 is the follow-up below.
- The RTX gate clone was left at d9fd03bc, clean (the delivery's gates check out their own sha).

## What is left (not this leg's to change; wants its own card: no board in this build, so the orchestrator files it)

- **Every other test in smooth.spec.ts that follows a Play in the same worker pays the same ~33 s on the PC**,
  silently, because they are all `test.slow()` (90 s): run `g`, 356 took 44.8 s instead of 9-11 s. smooth.spec's
  whole run on the PC is longer than it needs to be by up to ~33 s per such pair. Changing its launch arguments
  on Windows (e.g. dropping `--use-angle=swiftshader` there, where WebGL is SwiftShader by default anyway) would
  change what the Take tests measure there; it wants its own decision and its own A/B on the PC.
  `runway.spec.ts` and `stage.spec.ts` use the same arguments.
- smooth.spec's `test.use` replaces the project's `--use-fake-device-for-media-stream` /
  `--use-fake-ui-for-media-stream`; nothing in it opens a camera or a microphone today.
