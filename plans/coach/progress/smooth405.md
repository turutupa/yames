Cause: not yet known (written 2026-11-22 23:56 PST). Being measured on the RTX.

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

Next: run `e` (388 and 405 at the same time in two workers, three pairs) and `f` (283, 302 then 405 in one worker).
