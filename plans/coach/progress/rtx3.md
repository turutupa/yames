# rtx3: the coach's own clone on the RTX, node_modules, a browser, and gates beyond Rust (2026-11-21)

Session 7, leg rtx3. Branch `coach-rtx3`. Tooling only, no app code. Everything on the RTX through jobq
(`job submit --machine rtx --env any --lock coach-rtx`), hidden, nice 19 / BelowNormal; written only under
`C:\yt-coach\` (plus the removals the brief names in the owner's repository). Scripts:
`plans/coach/tools/rtx/` (README there).

## State at the end (2026-11-21 ~11:05 PT): done

`C:\yt-coach\repo` (own clone, LF, `node_modules`, at coach 2f6eb7b2, clean), `C:\yt-coach\pw` (headless
Chromium), `C:\yt-coach\target` (warm). The owner's repository has neither `C:/yt-coach/wt` nor
`refs/remotes/dgx/coach` any more; `refs/remotes/dgx/win-mmcss` + `C:/yt-mmcss/wt` (not the coach's) left.
Usage: `bash plans/coach/tools/rtx/gates-rtx.sh <branch> [--rust] [--paths] [--shards N] [specs...]`,
then `--summary <sha8>`.

## Plan (as run)

1. `rtx-setup.ps1 look` (read-only): bun? how the owner's tree was installed; disk; git config.
2. `clone`: `C:\yt-coach\repo` = `git clone --no-hardlinks --no-checkout` of the owner's repository, then
   its `refs/remotes/dgx/*` (the thin bundles' base), origin removed; sync `coach` into it from a bundle.
3. `npm-install`, `versions`, `pw-install` (`C:\yt-coach\pw`, headless shell only).
4. Gates in the clone: tsc, then rust-lib (target `C:\yt-coach\target` as before).
5. Owner's repository: `owner-look` before, `owner-undo` (worktree `C:\yt-coach\wt` + `refs/remotes/dgx/*`),
   `owner-look` after.
6. vitest, build, paths-check, layout `ask` + `today-line`; minutes beside the DGX's.
7. `gates-rtx.sh` for the orchestrator.

## RTX jobs

| job | what | result |
|---|---|---|
| coach-rtx3-tools-look | copy the scripts to `C:\yt-coach\tools`; `setup look` | PASS. No bun (pnpm via winget, unused). node v26.13.0 arm64, npm 11.20.0, registry npmjs.org. git 2.56, no global autocrlf/longpaths. Owner's tree installed by **npm** (untracked, gitignored `package-lock.json` + `node_modules\.package-lock.json`, 2026-11-20 06:16), versions = the DGX's. Owner's HEAD `revamp`; owner's repo 681 MiB packed. `C:\yt-coach\wt` at e9f63895, no tracked changes. 1382 GB free on C:, 17 GB RAM free |
| coach-rtx3-clone | first try | FAIL at parse (`$code:` in a PowerShell string); nothing done |
| coach-rtx3-clone-2 | `setup clone` | PASS, 0.1 min. `git clone --no-hardlinks --no-checkout` + `fetch +refs/remotes/dgx/*` from the owner's repo (`dgx/coach` e9f63895, `dgx/win-mmcss` 6cd8f788), origin removed, `core.longpaths true`, no alternates file, detached at e9f63895 |
| coach-rtx3-sync-coach | bundle `coach` 2f6eb7b2 (base e9f63895), `sync` into the clone | PASS, 1 s |
| coach-rtx3-npm | `setup npm-install` | PASS, 0.2 min: `npm ci` with a copy of the owner's package-lock.json (sha256 3745EAB5...B3CB), 159 packages. npm skipped esbuild's postinstall (allowScripts); the binary comes from `@esbuild/win32-arm64` |
| coach-rtx3-versions | `setup versions` | PASS (table below) |
| coach-rtx3-pw | `setup pw-install` (`--only-shell chromium`) | PASS, 0.1 min: `C:\yt-coach\pw\chromium_headless_shell-1255`, `ffmpeg-1013`, `winldd-1007` |
| coach-rtx3-tsc | `gate tsc 2f6eb7b2` | PASS, 0.2 min |
| coach-rtx3-rust-lib | `gate rust-lib 2f6eb7b2` in the clone (target `C:\yt-coach\target`) | PASS, 6 min: 1276 passed, 0 failed, 4 ignored (tests 226 s) |
| coach-rtx3-owner-before | `setup owner-look` (read-only, `git --no-optional-locks`) | PASS; output below |

## The owner's repository `C:\Users\delgado\src\yames`, before (09:49 PT)

```
== git status --short | head
 M scripts/build-windows-arm64.ps1
 M src-tauri/Cargo.toml
== git branch -vv
* revamp 9970a23e [origin/revamp] merge(inbox): test sessions upload themselves to a tailnet-only inbox on the DGX (test builds only, off by default); Android copies to Documents for adb
== git worktree list
C:/Users/delgado/src/yames 9970a23e [revamp]
C:/yt-coach/wt             e9f63895 (detached HEAD)
C:/yt-mmcss/wt             6cd8f788 (detached HEAD)
== git for-each-ref refs/remotes/dgx
e9f638957c5ac58c4303f1f7eb3bfff4ac73727a commit	refs/remotes/dgx/coach
6cd8f78889c013b48d154084653e7c9d6661f45d commit	refs/remotes/dgx/win-mmcss
== HEAD
9970a23ecf9cf464a63eb07373cf9bf5c5e16efe
refs/heads/revamp
```

**Different from rtx1.md:** a second worktree `C:/yt-mmcss/wt` and a second ref `refs/remotes/dgx/win-mmcss`
(6cd8f788). Nothing in the coach's plans names either (grep of `plans/` and the design-out folder): they are
another effort's, made the same way. The coach's two items are as rtx1/rtx2 describe them (`C:/yt-coach/wt`
detached at e9f63895, the commit rtx2's last sync left; `refs/remotes/dgx/coach` at the same sha). So the
undo removes **only the coach's two** (`git worktree remove C:\yt-coach\wt`, `git update-ref -d
refs/remotes/dgx/coach e9f63895...`) and leaves `win-mmcss` and `C:/yt-mmcss/wt` exactly as they are; that
one is for the owner / relay to decide.

| coach-rtx3-owner-undo | copy scripts; `setup owner-undo` | PASS: `C:\yt-coach\wt` had no tracked or untracked changes; `git worktree remove C:\yt-coach\wt` (no `--force`), `git update-ref -d refs/remotes/dgx/coach e9f63895...` (old value checked). No gc, no prune |
| coach-rtx3-owner-after | `setup owner-look` | PASS; output below |

## After (09:51 PT)

```
== git status --short | head
 M scripts/build-windows-arm64.ps1
 M src-tauri/Cargo.toml
== git branch -vv
* revamp 9970a23e [origin/revamp] merge(inbox): test sessions upload themselves to a tailnet-only inbox on the DGX (test builds only, off by default); Android copies to Documents for adb
== git worktree list
C:/Users/delgado/src/yames 9970a23e [revamp]
C:/yt-mmcss/wt             6cd8f788 (detached HEAD)
== git for-each-ref refs/remotes/dgx
6cd8f78889c013b48d154084653e7c9d6661f45d commit	refs/remotes/dgx/win-mmcss
== HEAD
9970a23ecf9cf464a63eb07373cf9bf5c5e16efe
refs/heads/revamp
```

Equal to "before" apart from the two removed lines (`C:/yt-coach/wt ...` in the worktree list,
`refs/remotes/dgx/coach` in the refs): status, branches, HEAD unchanged.

## Gates on `coach` 2f6eb7b2 (the first `gates-rtx.sh coach --paths ask today-line`)

| job | what | result |
|---|---|---|
| coach-rtx-2f6eb7b2-sync | bundle 323 KB (base e9f63895) | PASS, 1 s |
| coach-rtx-2f6eb7b2-tsc | tsc | PASS, 0.2 min |
| coach-rtx-2f6eb7b2-vitest | vitest, CRLF checkout | FAIL, 7.3 min: 20 tests, all byte/hash comparisons of checked-in files with generated output (`src/paths/generate.test.ts` x16, `evalSet`, `grammar`, `train`, `trainData`); and the run rewrote 3 `__snapshots__` files' line endings |
| coach-rtx-2f6eb7b2-build | npm run build | PASS, 0.3 min |
| coach-rtx-2f6eb7b2-paths | paths check, CRLF checkout | FAIL, 0.1 min: 16 errors (packs vs specs) |
| coach-rtx-2f6eb7b2-layout | layout `ask` + `today-line`, headless shell, 2 workers | PASS, 2.9 min: 39 passed |
| coach-rtx3-eol | `setup eol` | FAIL (refused: the 3 rewritten snapshots); nothing done |
| coach-rtx-2f6eb7b2-vitest-2 | vitest again | cancelled (still CRLF) |
| coach-rtx3-eol-2 | `setup eol` with the line-endings-only check | PASS at the check, but `checkout-index -f` skips stat-clean files: still CRLF (marked FAIL by the script) |
| coach-rtx-2f6eb7b2-paths-2 | paths check | FAIL (still CRLF) |
| coach-rtx-2f6eb7b2-vitest-3 | vitest | cancelled; **its Windows processes outlived the cancel** (found by `procs`, stopped by `procs-stop`) |
| coach-rtx3-eol-3 | `setup eol`: `read-tree HEAD` + `checkout-index -a -f -u` | PASS: `w/lf` everywhere, no tracked changes |
| coach-rtx-2f6eb7b2-paths-3 | paths check, LF | PASS, 0.1 min |
| coach-rtx3-procs / -procs-stop | list / stop processes naming `C:\yt-coach` (and their children) | 9 orphans of vitest-3 stopped by PID |

| coach-rtx-2f6eb7b2-vitest-4 | vitest, LF | **PASS, 5.8 min**: 497 files, 52090 passed, 10 skipped (52100); no tracked file changed by the run |
| coach-rtx-2f6eb7b2-layout-1 / -2 | `gates-rtx.sh coach --no-node --shards 2 ask today-line` | PASS 1.2 min (20 passed) / PASS 0.6 min (19 passed) |

## Resolved versions (RTX clone, `npm ci` from the owner's lockfile) beside the DGX's `node_modules`

| package | RTX | DGX |
|---|---|---|
| typescript | 5.9.3 | 5.9.3 |
| vite | 6.4.6 | 6.4.6 |
| vitest | 3.2.7 | 3.2.7 |
| @playwright/test (playwright-core) | 1.65.1 | 1.65.1 |
| react / react-dom | 18.3.1 | 18.3.1 |
| happy-dom | 20.14.6 | 20.14.6 |
| esbuild | 0.25.12 | 0.25.12 |
| @vitejs/plugin-react | 4.7.0 | 4.7.0 |
| @testing-library/react | 16.3.3 | 16.3.3 |
| **rollup** | **4.68.7** | **4.68.4** (the one difference: a patch release of vite's bundler) |

node v26.13.0 (arm64) / npm 11.20.0 on the RTX. `bun.lock` was not usable there: no bun, and its URLs name a
registry the RTX cannot reach; and it is not what either machine has installed (it pins vite 6.4.2, vitest
3.2.4, happy-dom 20.9.0).

## RTX beside the DGX, `coach` 2f6eb7b2 (minutes are the run's own, queue wait excluded)

| gate | RTX (job) | DGX (job, my worktree = coach + tooling only) |
|---|---|---|
| tsc | PASS 0.2 | PASS 0.8 (coach-rtx3-dgx-tsc) |
| vitest | PASS 5.8: 497 files, 52090 passed, 10 skipped | FAIL 15.8 (coach-rtx3-dgx-vitest): 496 files passed, 52083 passed, 10 skipped; the 1 failed file is the known `TabStage.render.test.tsx` that cannot load through the `node_modules` symlink. Its 7 tests are the whole difference (52090 = 52083 + 7): **the counts are equal**, no test differs on Windows |
| build | PASS 0.3 | PASS 0.9 (coach-rtx3-dgx-build) |
| paths check | PASS 0.1 (LF) | PASS 0.4 (coach-rtx3-dgx-paths) |
| layout ask + today-line | PASS 2.9: 39 passed (one job); 1.2 + 0.6 as two shards | FAIL 1.6 (coach-rtx3-dgx-layout): 31 passed, 8 failed, every one a 30 s timeout in `ask.spec.ts` (`locator.count`, `waitForFunction`) with the DGX at 6/6 jobs and twenty queued: load, not the app (the RTX passed the same 39) |
| rust-lib | PASS 6.0: 1276 passed, 4 ignored (tests 226 s; the clone's first build against the warm `C:\yt-coach\target`) | PASS 8.1 (coach-rtx3-dgx-rust): 1280 passed, 4 ignored (tests 363 s). The 4 are `#[cfg(unix)]` tests in `models.rs` (lines 3206, 3454, 3511, 3577): Unix-only by design |

The DGX's numbers were taken while it ran six jobs (trainings among them) with ~20 queued; its jobs also
waited 7 to 22 minutes in the queue before starting, the RTX's under a minute.

**Why the CRLF:** Git for Windows' system config has `core.autocrlf=true`; the clone (like the old worktree)
checked out CRLF, and the tests and `paths check` compare files byte for byte with what the code generates
(LF). The test is what differs, not the app (the app never reads its own sources). The clone now keeps LF
(`core.autocrlf false`, `core.eol lf`; the `clone` step sets it before the first checkout).
