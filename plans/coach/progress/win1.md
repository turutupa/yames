# win1: the Windows ARM64 installer of `coach`, built on the RTX through jobq (2026-11-21)

Brief: OWNER-UPDATES 2026-11-21 ~20:55 item 2 (the owner tests from installers at 07:00).

## The one command (final build, from the main checkout, after the final merge)

```sh
bash plans/coach/tools/rtx/installer-rtx.sh coach        # Bash tool timeout 600000: it waits up to 8 min for the stage
#   stage still queued -> later: bash plans/coach/tools/rtx/installer-rtx.sh --build <sha8>
/home/dgx-delgado/.local/bin/job wait coach-inst-<sha8>-build --timeout 9m     # 124 = still running
bash plans/coach/tools/rtx/installer-rtx.sh --summary <sha8>
```

## What is on the RTX and where

- `C:\yt-coach\build-tools\` rtx-installer.sh / .ps1 (copied by every stage, as at the sha), `BUILDING` (pid of a
  running build, or `idle`), `staged` (the last staged sha).
- `C:\yt-coach\build-repo\` the build clone (`git clone --no-hardlinks` of `C:\yt-coach\repo`, LF, origin removed),
  detached at the staged sha; `node_modules` robocopied from the gate clone.
- `C:\yt-coach\tgt-inst\` the build's cargo target (its own; the gates' is `C:\yt-coach\target`).
- `C:\yt-coach\logs\installer\` stage-/build-<sha8>-<HHmmss>.log.
- The installer: `C:\Users\delgado\Desktop\yames-test\Yames_<version>_arm64-setup_<shortsha>.exe`.

## Jobs

| Job | What | Result |
|---|---|---|
| coach-inst-0bcb90d9-sync / -stage | first try | sync PASS; stage FAIL at once: PowerShell 5.1 parse error (`"$f:"`), fixed |
| coach-inst-a2fa04d5-sync / -stage | second try (waited 32 min behind the 5a7068ab gates) | sync PASS; stage FAIL: a `--no-checkout` clone reads as "all deleted", fixed (empty index = first checkout) |
| coach-inst-d050bd9f-sync / -stage | rehearsal | PASS; stage 0.1 min (clone made, node_modules robocopied in 4 s; C:\yt-coach\tools already equal to the repo's, rtx-gate.ps1 included) |
| coach-inst-d050bd9f-build | rehearsal, cold target `C:\yt-coach\tgt-inst` | **PASS, 6 min**: `Yames_1.3.0-local.2611212139_arm64-setup_d050bd9f.exe`, 93,605,073 bytes, SHA-256 `E0C45AD44A8B91494CEBF18E7977A2F630B380EDE69B14A2C092FFA3AB740653` |

Drop folder before: README.txt, TESTING.md, `Yames_1.3.0-beta.11_arm64_9970a23e.apk`,
`Yames_1.3.0-local.2611200616_arm64-setup_9970a23e.exe` (2026-11-20, from before any coach work). After: the same
four plus the rehearsal's installer. Nothing removed or changed.

## Next

A warm run (prints the build's key lines: features, crates compiled, anything downloaded), then the final build
from the final `coach` head by the orchestrator (command above).
