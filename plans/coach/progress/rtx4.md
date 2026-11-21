# Leg rtx4: the owed quiet-machine click-jitter probe runs, on the RTX

Branch `coach-rtx4` from `coach` 140ff78b. Tooling and measurements only, no app code.
Why the RTX: the DGX has not been quiet for a day (owner: "the quiet-machine runs, when uptime < 8 or on the RTX").

## Tooling

- `plans/coach/tools/rtx/rtx-probe.sh` (RTX WSL) + `rtx-probe.ps1` (RTX Windows): `build <sha>` makes a second
  checkout `C:\yt-coach\probe-wt` (a `git worktree` of the coach's clone; `C:\yt-coach\repo` is never moved),
  builds `click-jitter-probe` in release with no feature (BelowNormal, target `C:\yt-coach\target`) into
  `C:\yt-coach\bin\click-jitter-probe-<sha8>.exe`; `run <sha> <label> <flags>` waits for the CPU to average
  under 25 % over 10 s (six looks, 20 s apart, else SKIP, exit 3), runs 60 s at `--volume 0` at Normal
  priority, reads the CPU again for 10 s, prints the summary and the exit code.
- `plans/coach/tools/rtx/probe-rtx.sh` (DGX): submits those jobs one at a time (`--lock coach-rtx`) and waits.

## Status

WIP: scripts written, build next.
