# w3-gatefix (2026-12-10): the two RTX gate failures on wave3 at 34bc12ea

Branch `w3-gatefix`, from `wave3` at efb0381b.

## 1. betaFeedGuard.test.ts > scripts/ci/beta-live-feed.sh (3 cases, RTX only)

- Cause: the cases spawn `bash <ROOT>/scripts/ci/beta-live-feed.sh`. On the RTX, `bash` is WSL's
  launcher: it strips the backslashes of a Windows path (`C:yt-coachrepo...`, exit 127), and
  it would not see the stub `gh` the test puts on a Windows PATH either, so a POSIX path alone
  would not make the cases run there.
- Fix (ed12815d23, test only): `describe.skipIf(process.platform === "win32")` with the reason in a
  comment. The script only runs on Linux CI runners. On Linux the 10 cases still run and pass.
- Verdict: FIXED (test portability; no app change).

## 2. session-variant-text.spec.ts:47, "the runway's ready notes carry the variant's lines"

- Fails on the DGX too. Cause: w3-neck (ddd59ce9, merged in 34bc12ea) shows a theory Take the
  neck instead of the runway (`takeHasRunway` / `shownPracticeView`, "This Exercise has no
  Runway"). The scene `session-variant-runway` played Triads (a theory Path), so it rendered
  the neck and `.session-runway-notes` did not exist. The app is right; the scene was stale.
- Fix (6fdce65aec): the scene now plays a mechanics key-move (Funk Lines
  `second-pair.bm-vamp`, variant 2, D minor), and the spec asserts the runway notes are shown
  and carry that variant's own second line (fret 9 / fret 10). Proof it discriminates: with
  variant 1 (G minor) the spec fails, receiving the "fret 2 ... fret 3" line.
- Shared file touched: `src/shots/scenarios.ts` (that one scene only).
- Verdict: FIXED (test/scene; no app change).

## Gates
Merged wave3 at c102c7c8 (w3-neck2) into the branch (7706bdb778, no conflicts). Both fixes were re-checked
on top of it: session-variant-text.spec.ts 6/6, betaFeedGuard.test.ts 10/10.

- tsc --noEmit: clean.
- Full vitest (job yames-w3-gatefix-unit, before the merge): 55041 passed, 0 failed. After the merge (unit3,
  load ~110, running beside the layout job): 6 failed out of 55068. All are timing: a 507 ms vs 500 ms budget,
  a 20 s timeout, and "expected 0 > 0" waits in useSessionRun.{input,listen,loop} and shell.parity
  app_ready. None of them touches files on this branch.
- Full layout suite, three shards run one after another in ONE job, `--output` OUTSIDE the checkout
  (/home/dgx-personal/projects/.pw-gatefix/shardN): 738+748+545 passed, 20+10+14 failed. Every failure is a
  Test timeout, or a smooth.spec long task, at load average ~110. session-variant-text is green in shard 3.
- A narrow rerun of those 30 spec:lines plus the 6 vitest files is queued as job `yames-w3-gatefix-rerun`
  (results in /home/dgx-personal/projects/.pw-gatefix/rerun.log). It is waiting on another account's 56 GB
  job.
- Gate lesson: an `--output` folder INSIDE the checkout kills the run. Vite watches the trace screencasts,
  hits the inotify limit (ENOSPC) and dies, and then ~500 tests per shard fail with ERR_CONNECTION_REFUSED.
  Three parallel shards in one checkout also share `.layout-cache`.
