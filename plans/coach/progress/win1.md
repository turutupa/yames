# win1: the Windows ARM64 installer of `coach`, built on the RTX through jobq (2026-11-21)

Brief: OWNER-UPDATES 2026-11-21 ~20:55 item 2 (the owner tests from installers at 07:00).

## The one command (final build, from the main checkout, after coach-win1 is merged into coach)

```sh
bash plans/coach/tools/rtx/installer-rtx.sh coach        # returns at once: submits tools, prep, build
/home/dgx-delgado/.local/bin/job wait coach-inst-<sha8>-build --timeout 9m     # 124 = still running / queued
bash plans/coach/tools/rtx/installer-rtx.sh --summary <sha8>
```

Needs nothing beside itself: the build clone, its node_modules and the target already exist on the RTX. A re-run
of the same sha needs `TAG=2` (job names are unique). The build asks 10G of the RTX's ~13: it waits while a
gate holds the memory, and gates wait for it.

## Design (since 22:00, after the orchestrator's correction)

All three jobs take only the lock `coach-rtx-build`, and none writes the gate clone `C:\yt-coach\repo`:

1. `coach-inst-<sha8>-tools`: a plain `scp.exe -B` (cwd `C:\yt-coach`) of rtx-installer.sh/.ps1, as `git show`
   wrote them at the sha into `~/scratch/yt-coach/rtx/inst-<sha8>/`, into `C:\yt-coach\build-tools\`. Under the
   same lock as the build, so it never overwrites a running script.
2. `coach-inst-<sha8>-prep`: scp of the bundle to `C:\yt-coach\bundles\build.bundle` (its own file), `git fetch`
   into the build clone, `checkout --detach` there; node_modules copied from the gate clone only when missing or
   when package.json changed (a read). The gate clone's HEAD and status are printed before and after
   (`git --no-optional-locks`, read-only).
3. `coach-inst-<sha8>-build`: `scripts\build-windows-arm64.ps1` of the build clone (see below).

The first design (until 21:55) ran a `rtx-job.sh sync` of the branch into the gate clone and a `stage` from it,
under `coach-rtx`. Its second sync (a090ae1d) moved the gate clone between the combined head's gates, and five of
them (e3776508 build, rust-lib, layout-1..3/4) refused. Dropped; `C:\yt-coach\tools\` is no longer refreshed
by this flow (its stages found all four files already equal to the repo's, rtx-gate.ps1 included).

**Why the gates could not check e3776508 out themselves** (look job `coach-inst-8a84c0c2-look`, 22:02): the gate
clone was clean and had the commit (`git rev-parse` directly: e3776508ab46...), but `rtx-gate.ps1` asks
`cmd /c "git rev-parse --verify --quiet `"$Sha^{commit}`" 2>nul"`, which returns EMPTY: PowerShell 5.1 drops the
inner quotes, and cmd then eats `^` as its escape character. So a gate's own checkout never works when HEAD has
moved; it only passes when HEAD is already its sha. Fix (not made here; rtx-gate.ps1 is the orchestrator's):
`$full = "$(& git.exe rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()` (as rtx-probe.ps1 does).

## What is on the RTX and where

- `C:\yt-coach\build-tools\` rtx-installer.sh / .ps1, `BUILDING` (pid of a running build, or `idle`), `staged`.
- `C:\yt-coach\bundles\build.bundle` the installer's bundle (the gates' is `sync.bundle`).
- `C:\yt-coach\build-repo\` the build clone (`git clone --no-hardlinks --no-checkout` of `C:\yt-coach\repo`, LF,
  longpaths, origin removed), detached at the last prepared sha; `node_modules` robocopied from the gate clone.
- `C:\yt-coach\tgt-inst\` the build's cargo target (its own; the gates' is `C:\yt-coach\target`).
- `C:\yt-coach\logs\installer\` {stage,prep,build,look}-<sha8>-<HHmmss>.log.
- The installer: `C:\Users\delgado\Desktop\yames-test\Yames_<version>_arm64-setup_<shortsha>.exe`.

## Jobs

| Job | What | Result |
|---|---|---|
| coach-inst-0bcb90d9-sync / -stage | first design, first try | sync PASS; stage FAIL at once: PowerShell 5.1 parse error (`"$f:"`), fixed |
| coach-inst-a2fa04d5-sync / -stage | second try (waited 32 min behind the 5a7068ab gates) | sync PASS; stage FAIL: a `--no-checkout` clone reads as "all deleted", fixed |
| coach-inst-d050bd9f-sync / -stage | rehearsal | PASS; stage 0.1 min (clone made, node_modules robocopied in 4 s) |
| coach-inst-d050bd9f-build | rehearsal, cold target `C:\yt-coach\tgt-inst` | **PASS, 6 min**: `Yames_1.3.0-local.2611212139_arm64-setup_d050bd9f.exe`, 93,605,073 bytes, SHA-256 `E0C45AD44A8B91494CEBF18E7977A2F630B380EDE69B14A2C092FFA3AB740653` |
| coach-inst-a090ae1d-sync / -stage | intended warm run | sync PASS but it moved the gate clone (see above); stage PASS; its build was never submitted. Left the gate clone at a090ae1d; the orchestrator re-synced (53aa0574, clean at 22:02) |
| coach-inst-8a84c0c2-tools-look / -look | new flow, read-only look | PASS (finding above) |
| coach-inst-8a84c0c2-tools / -prep | new flow | PASS; gate clone 53aa0574 clean before and after |
| coach-inst-8a84c0c2-build | new flow, warm (queued 24 min for memory behind gates) | **PASS, 3.1 min** (cargo 1m17s, 1 crate recompiled, makensis, nothing downloaded; features coach-llm-vulkan,detect-tract; clang-cl 23.1.5, cmake 4.4.4, Vulkan SDK 1.4.313.0): `Yames_1.3.0-local.2611212227_arm64-setup_8a84c0c2.exe`, 93,613,558 bytes, SHA-256 `79B9AC2D08A67D5E402412AD39C8F3F2541E28284DCDA89823FF3E16EA5A2E46`. Gate clone before 53aa0574 clean, after eff48d39 clean: the orchestrator's own `coach-rtx-eff48d39-sync` ran beside the build (coach-rtx); nothing of this flow wrote it |

Drop folder before the rehearsal: README.txt, TESTING.md, `Yames_1.3.0-beta.11_arm64_9970a23e.apk`,
`Yames_1.3.0-local.2611200616_arm64-setup_9970a23e.exe` (2026-11-20, from before any coach work). After: the same
four plus the rehearsal's installer. Nothing removed or changed.

## Next

The final build from the final `coach` head by the orchestrator (command above).
