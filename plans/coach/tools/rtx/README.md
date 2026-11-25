# The coach build's gates on the RTX (through jobq only)

Use `job submit --priority low --setenv JOBQ_PROJECT=yames --machine rtx --env any` on the RTX (Windows 11 ARM64, RTX Spark N1X).
The job runs in the RTX's WSL, hidden, and these scripts call the Windows side by full path
(`/mnt/c/Windows/System32/...`; a jobq WSL job has no Windows PATH). Nobody runs ssh/scp from the DGX:
the RTX pulls from the DGX with its own Windows ssh config (host `dgx`, the one dgx-run uses), `scp -B`.

Everything written there is under `C:\yt-coach\` (`tools`, `bundles`, `logs\gates`, `repo`, `target`, `pw`,
`npm-cache`, `tmp`). Low priority (nice 19, BelowNormal). One RTX job at a time: every coach RTX job takes
`--lock coach-rtx`; `--ram` honest (about 13 GB available).

**`C:\yt-coach\repo` is the coach's own clone** (leg rtx3, 2026-11-21): `git clone --no-hardlinks` of the owner's
`C:\Users\delgado\src\yames`, origin removed, so nothing the gates do reaches the owner's repository. It has
`node_modules` (`npm ci` from a copy of the owner's gitignored `package-lock.json`, whose versions equal the
DGX's) and Playwright's headless Chromium in `C:\yt-coach\pw` (`PLAYWRIGHT_BROWSERS_PATH`). The old worktree
`C:\yt-coach\wt` and the `refs/remotes/dgx/*` refs in the owner's repository were removed (progress/rtx3.md).

## The one line (orchestrator)

```sh
bash plans/coach/tools/rtx/gates-rtx.sh <branch> [--rust] [--paths] [--no-node] [--shards N] [layout specs...]
#   e.g. gates-rtx.sh coach --rust ask today-line
bash plans/coach/tools/rtx/gates-rtx.sh --summary <sha8>     # one line per job: state, PASS/FAIL, minutes
```

It bundles the branch, submits `coach-rtx-<sha8>-sync`, then `-tsc`, `-vitest`, `-build` (not with
`--no-node`), `-paths` (`--paths`), `-rust-lib` (`--rust`), and `-layout` (the named specs; `ask` =
`tests/layout/ask.spec.ts`) or `-layout-1..N` (`--shards N`: `--shard i/N` of the named specs, or of the whole
suite). It prints the names and returns at once; wait with `job wait <name> --timeout 9m`.

| File | Where it runs | What |
|---|---|---|
| `gates-rtx.sh` | DGX | the one line above |
| `rtx-bundle.sh` | DGX | thin bundle of a branch from a base the RTX has -> prints sha + path |
| `rtx-job.sh` | RTX WSL (`C:\yt-coach\tools\`) | `check`, `sync <sha> <bundle>`, `gate <step> <sha> [layout args]`, `setup <step>` |
| `rtx-sync.ps1` | RTX Windows | fetch the bundle into the clone's `refs/remotes/dgx/*`, refuse on a dirty tree, checkout detached |
| `rtx-gate.ps1` | RTX Windows | `check`, `tsc`, `vitest` (6 workers), `build`, `paths-check`, `layout <specs / --shard i/n>` (2 workers), `rust-lib`; checks the sha out itself when HEAD moved; log `C:\yt-coach\logs\gates\<step>-<sha8>.log`; last line PASS/FAIL + minutes |
| `rtx-setup.ps1` | RTX Windows | rtx3's steps: `look`, `owner-look` (read-only), `clone`, `eol`, `owner-undo`, `npm-install`, `pw-install`, `versions`, `procs`, `procs-stop` |
| `look.sh` | RTX WSL | rtx1's first read-only look (argument of `bash -c`) |
| `installer-rtx.sh` | DGX | the Windows ARM64 installer of a branch (section "The Windows installer") |
| `rtx-installer.sh` / `.ps1` | RTX WSL / Windows | its `look`, `prep` and `build` steps |

## The lines by hand

```sh
J=/home/dgx-delgado/.local/bin/job
# 0. after changing these scripts: copy them to C:\yt-coach\tools, then `check` (the DGX folder holding them is $1;
#    not a mode of rtx-job.sh, because Windows cannot overwrite the script bash is running)
$J submit --name coach-<leg>-rtx-tools --machine rtx --env any --ram 1G --est 2m --lock coach-rtx -- bash -c 'renice -n 19 $$ >/dev/null; mkdir -p /mnt/c/yt-coach/tools && cd /mnt/c/yt-coach && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q dgx:$1/rtx-job.sh dgx:$1/rtx-sync.ps1 dgx:$1/rtx-gate.ps1 dgx:$1/rtx-setup.ps1 tools/ && bash tools/rtx-job.sh check' _ /home/dgx-delgado/<worktree>/plans/coach/tools/rtx
# 1. bundle on the DGX (prints SHA and BUNDLE), then sync
bash plans/coach/tools/rtx/rtx-bundle.sh <branch> e9f638957c5ac58c4303f1f7eb3bfff4ac73727a
$J submit --name coach-<leg>-rtx-sync --machine rtx --env any --ram 1G --est 3m --lock coach-rtx -- \
  bash /mnt/c/yt-coach/tools/rtx-job.sh sync <SHA> <BUNDLE>
# 2. gates at <sha8> (a gate checks it out if the clone has it)
$J submit --name coach-<leg>-rtx-rust-lib --machine rtx --env any --ram 10G --est 30m --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh gate rust-lib <sha8>
$J submit --name coach-<leg>-rtx-tsc    --machine rtx --env any --ram 6G  --est 3m  --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh gate tsc <sha8>
$J submit --name coach-<leg>-rtx-vitest --machine rtx --env any --ram 10G --est 12m --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh gate vitest <sha8>
$J submit --name coach-<leg>-rtx-build  --machine rtx --env any --ram 8G  --est 4m  --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh gate build <sha8>
$J submit --name coach-<leg>-rtx-layout --machine rtx --env any --ram 8G  --est 15m --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh gate layout <sha8> ask today-line
# read-only look at the tools, HEAD, node_modules, browsers, free RAM
$J submit --name coach-<leg>-rtx-check --machine rtx --env any --ram 1G --est 1m --lock coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh check
# follow
$J wait <name> --timeout 9m; $J logs <name> -n 40
```

Sync and gates are separate jobs on purpose (one RTX job at a time). A thin bundle needs its base in the
clone: the clone has e9f63895 and every commit a PASS sync brought; `gates-rtx.sh` uses e9f63895 (or the
merge-base with it), `RTX_BASE=<sha>` for a later one; `full` makes a whole-history bundle (~700 MB, slow).

## The coach router's eval on Vulkan (leg rtx2)

| File | Where it runs | What |
|---|---|---|
| `rtx-eval.sh` | RTX WSL (`C:\yt-coach\tools\`) | `look`, `pull <dgx-path> <dest> <sha256>`, `hash`, `build <sha>`, `eval <gguf> <label> <sha256>` |
| `rtx-eval.ps1` | RTX Windows | `build`: pv1's toolchain + `cargo build --release --features coach-llm-vulkan --bin coach-eval` -> `C:\yt-coach\bin\coach-eval-vk.exe`; `eval`: the binary on `C:\yt-coach\evals\requests.jsonl`, nvidia-smi sampled; log `C:\yt-coach\logs\s6\` |
| `rtx2-outcomes.sh` | DGX | cut an eval job's outcomes (printed between markers) out of `job logs` |
| `rtx2-score.sh` | DGX (jobq, run.sh) | `score` RTX outcomes with the b5170fca snapshot's harness (alone + both chains); `cuda` the frozen CUDA binary on a GGUF |
| `rtx2-diff.mjs` | DGX (plain node) | items whose answer differs between two outcome files, latency quantiles |

```sh
J=/home/dgx-delgado/.local/bin/job; T=/home/dgx-delgado/yames-coach-rtx2/plans/coach/tools/rtx
# copy the eval scripts (line 0 again) and build (warm target: 1 min; needs the worktree at <sha8>)
$J submit --name coach-<leg>-build --machine rtx --env any --ram 10G --est 30m -- bash -c 'renice -n 19 $$ >/dev/null; cd /mnt/c/yt-coach && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q dgx:$1/rtx-eval.sh dgx:$1/rtx-eval.ps1 tools/ && bash tools/rtx-eval.sh build <sha8>' _ $T
# pull a file (refuses on a hash mismatch: the file is moved to .bad)
$J submit --name coach-<leg>-pull --machine rtx --env any --ram 2G --est 5m -- bash /mnt/c/yt-coach/tools/rtx-eval.sh pull <dgx-path> models/<name>.gguf <sha256>
# requests: the pipeline's heldout/alone/requests.jsonl (rendered on the DGX; the harness needs esbuild, which the RTX lacks)
$J submit --name coach-<leg>-eval-<label> --machine rtx --env any --ram 4G --gpu 4G --est 10m -- bash /mnt/c/yt-coach/tools/rtx-eval.sh eval <name>.gguf <label> <sha256>
$J logs coach-<leg>-eval-<label> -n 1000 > <dir>/joblog.txt; bash $T/rtx2-outcomes.sh <dir>/joblog.txt <label> > <dir>/outcomes.jsonl
$J submit --name coach-<leg>-score-<label> --ram 3G --est 3m --cwd ~/scratch/yames-c3d/code/b5170fca -- bash ~/yames-coach-build/plans/coach/tools/run.sh bash $T/rtx2-score.sh score <label> <dir>/outcomes.jsonl
```

The first turn after a model loads on a cold Vulkan shader cache takes 5-8+ s (pipeline compile; the
eval's 8 s deadline timed it out once). Run a quant once before measuring it, or read the second run.

## The click-jitter probe's quiet-machine runs (leg rtx4)

| File | Where it runs | What |
|---|---|---|
| `probe-rtx.sh` | DGX | submits the jobs below one at a time (`--lock coach-rtx`), waits for each, prints its summary |
| `rtx-probe.sh` | RTX WSL (`C:\yt-coach\tools\`, copied by the build job, not by line 0) | `build <sha>`, `run <sha> <label> [probe flags]` |
| `rtx-probe.ps1` | RTX Windows | `build`: a second checkout `C:\yt-coach\probe-wt` (`git worktree` of the clone; `C:\yt-coach\repo` is never moved), `cargo build --release --bin click-jitter-probe` with no feature, BelowNormal, target `C:\yt-coach\target` -> `C:\yt-coach\bin\click-jitter-probe-<sha8>.exe`. `run`: waits for the CPU to average under 25 % over 10 s (six looks 20 s apart, else SKIP, exit 3), runs 60 s at `--volume 0` on the default output device at Normal priority (never lowered: it measures the callback), reads the CPU for 10 s after; exit = the probe's. Logs `C:\yt-coach\logs\probe\` |

The one line that repeats them (the clone must have the sha: a `gates-rtx.sh` sync brings it):

```sh
bash plans/coach/tools/rtx/probe-rtx.sh build <sha8> && bash plans/coach/tools/rtx/probe-rtx.sh runs <sha8> p1
#   five runs: baseline --no-llm; hear (+ --hear-take); hear-song (+ --song-loop --song-take); jam (--jam-swap --jam-move --jam-take); song (--song-loop --song-take)
#   a second pass: `runs <sha8> p2`; one run: `one <sha8> <pass> <label> <flags...>`; PREFIX=coach-<leg> names the jobs
```

## Vulkan: the router b2d, the probe with the router and M2 (leg rtxh, session 12)

`rtxh-b2d.sh`, `rtxh-probe.sh [branch]`, `rtxh-m2.sh [branch]` (DGX; `--dry-run`, `--summary`), sharing
`rtxh-lib.sh`; `rtxh-rtx.sh` / `rtxh-probe.ps1` on the RTX (`model`, `file`, `build` = coach-llm-vulkan
probe + coach-eval into `C:\yt-coach\bin\*-vk-<sha8>.exe`, `run`, `cold`); `rtxh-b2d-score.sh` and
`rtxh-lat.py` score on the DGX. The order, the commands and what a PASS looks like: `plans/coach/progress/rtxh.md`.

## The Windows installer (leg win1)

The owner tests from a Windows ARM64 installer in `C:\Users\delgado\Desktop\yames-test\` (OWNER-UPDATES
2026-11-21 ~20:55). One line on the DGX, from the main checkout:

```sh
bash plans/coach/tools/rtx/installer-rtx.sh coach            # returns at once: tools, prep, build submitted
job wait coach-inst-<sha8>-build --timeout 9m                # 124 = still running (or queued for memory)
bash plans/coach/tools/rtx/installer-rtx.sh --summary <sha8> # PASS installer <sha> <file> <bytes> <SHA-256> (<min> min)
bash plans/coach/tools/rtx/installer-rtx.sh --look <branch> [sha]   # read-only: gate clone HEAD / status, does <sha> resolve
```

**It never writes the gate clone `C:\yt-coach\repo`** (not its HEAD, tree, refs or index; reads use
`git --no-optional-locks`, and its HEAD is printed before and after each prep and build). All jobs take only the
lock `coach-rtx-build`, in submission order:

| Job | What |
|---|---|
| `coach-inst-<sha8>-tools` | a plain `scp.exe -B` (cwd `C:\yt-coach`) of rtx-installer.sh/.ps1, written by `git show <sha>:` on the DGX, into `C:\yt-coach\build-tools\` (never while a build runs: same lock) |
| `coach-inst-<sha8>-prep` | `rtx-installer.sh prep`: scp of the bundle to `C:\yt-coach\bundles\build.bundle`, `git fetch` into the build clone `C:\yt-coach\build-repo`, `checkout --detach` there; `node_modules` robocopied from the gate clone only when missing or when `package.json` changed |
| `coach-inst-<sha8>-build` | `C:\yt-coach\build-tools\rtx-installer.sh build`: `scripts\build-windows-arm64.ps1` of the build clone, `-TargetDir C:\yt-coach\tgt-inst -SkipNpmInstall -Priority BelowNormal`, the Vulkan SDK `yames-tools\VulkanSDK-1.4.313.0`, hidden; the installer `Yames_<version>_arm64-setup_<shortsha>.exe` is copied into the drop folder; the folder is listed before and after |

- **The build clone is not the gate clone.** `C:\yt-coach\build-repo` is a `git clone --no-hardlinks` of
  `C:\yt-coach\repo` (LF, longpaths, origin removed, made once), fed from the installer's own bundle. Nothing
  here takes `coach-rtx`; gates and the build are serialised by memory only (the build asks 10G of ~13).
- A prep refuses while a build runs (`C:\yt-coach\build-tools\BUILDING` names a live PID) and a build refuses
  if the build clone is not at its sha or has tracked changes.
- Until 22:00 on 2026-11-21 the flow synced the gate clone; that moved it between another leg's gates and
  five refused. Do not bring that back (progress/win1.md). The same evening showed that `rtx-gate.ps1` cannot
  check out a sha itself when HEAD has moved: its `cmd /c "git rev-parse ... "$Sha^{commit}""` returns empty
  (PowerShell 5.1 drops the quotes, cmd eats `^`); call `& git.exe` directly instead.
- Never started, no window, no Windows setting changed, `C:\Users\delgado\src\yames` never read. Outside
  `C:\yt-coach\` it adds only the installer file. Shared caches it may use like the gates do: `~\.cargo`
  (crates), `%LOCALAPPDATA%\tauri` (Tauri's NSIS tools).
- Logs: `C:\yt-coach\logs\installer\{prep,build,look}-<sha8>-<HHmmss>.log`. On FAIL the job prints the first error
  with its context, never the whole log. Progress and timings: `plans/coach/progress/win1.md`.

## Known limits (2026-11-21, rtx3)

- `C:\yt-coach\wt` is gone: rtx2's `rtx-eval.ps1 build` now builds in `C:\yt-coach\repo` (its `-Wt`
  default; not re-run by rtx3). Its logs stay in `logs\s6`.
- node_modules is the owner's lockfile's; if `package.json` changes on `coach`, `rtx-setup.ps1 npm-install`
  falls back to `npm install --no-save --no-package-lock` (delete nothing by hand: `npm ci` replaces the folder).
- **The clone must stay LF** (`core.autocrlf false`, `core.eol lf` in its config). Git for Windows' system
  default is CRLF, and then 20 vitest tests and `paths check` fail (they compare checked-in files byte for
  byte) and a vitest run rewrites three snapshot files, which blocks the next sync. `rtx-setup.ps1 eol`
  puts it back.
- **`job cancel` of a running RTX gate ends only its WSL side**: the Windows processes (node, vitest's
  workers, cargo) run on. `rtx-job.sh setup procs` lists every process naming `C:\yt-coach` and its
  children; `setup procs-stop` ends them by PID. Run it after any cancel (it takes the lock like the rest).
- Chromium is the headless shell only (`--only-shell`); a spec that needs headed Chromium fails there.
- `VULKAN_SDK` is not set machine-wide (pv1 used `yames-tools\VulkanSDK-1.4.313.0` explicitly).
