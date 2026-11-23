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

Next: the probe (`plans/coach/tools/rtx/smooth405-probe.spec.ts`, its own config, outside `tests/layout`): 302's
steps one part at a time, each followed by a timed load of the metronome scene in a new context.
