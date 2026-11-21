# rtx3: the coach's own clone on the RTX, node_modules, a browser, and gates beyond Rust (2026-11-21)

Session 7, leg rtx3. Branch `coach-rtx3`. Tooling only, no app code. Everything on the RTX through jobq
(`job submit --machine rtx --env any --lock coach-rtx`), hidden, nice 19 / BelowNormal; written only under
`C:\yt-coach\` (plus the removals the brief names in the owner's repository). Scripts:
`plans/coach/tools/rtx/` (README there).

## Plan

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
