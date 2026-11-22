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

## Next

The rehearsal from coach-win1's head.
