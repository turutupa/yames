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
