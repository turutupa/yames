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

## Build

`coach-rtx4-probe-build-140ff78b` (third try): PASS, 1.3 min; `C:\yt-coach\probe-wt` added at 140ff78b,
`C:\yt-coach\repo` not moved; binary `C:\yt-coach\bin\click-jitter-probe-140ff78b.exe`, sha256 `2F71C09B...98BB4F4`.
The first two tries failed on the script, not the code: `cmd /c "git -C \"...\""` lost its quoting under
PowerShell 5.1 (`cannot change to ' C:\yt-coach\repo'`), then a helper named `Git` shadowed `git.exe` and called
itself. Both fixed (git.exe called directly, helper renamed `GitOut`).

## Runs (2026-11-21, RTX, Windows 11 ARM64, 140ff78b, no LLM in the build)

Every run: `--seconds 60 --volume 0`, 48 kHz, 480 frames/callback (10 ms), default output device, no Windows
setting changed, the probe at Normal priority (checked). CPU = `\Processor(_Total)\% Processor Time`, 10 s
average, before (gate < 25 %, never had to wait) and after. One job each, `--lock coach-rtx`, nothing else of the
coach's on the RTX meanwhile. The `--hear-take` runs measure only the spans the click plays (about 27 s, 2700
callbacks, of the 60 s; the stopped gaps between spans are not counted), so their p99 rests on fewer pairs.

| run | pass | p50 ms | p99 ms | max ms | max gap ms | dropouts | missed | allocs / frees | dropped | other hard | exit | CPU before / after |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline `--no-llm` | 1 | 0.107 | 1.185 | 7.16 | 17.1 | 0 | 0 | 0 / 0 | 0 | - | 1 (p99) | 3.0 / 3.9 % |
| hear `--hear-take` | 1 | 0.095 | **0.949** | 3.85 | 13.0 | 0 | 0 | 0 / 0 | 0 | starts as fresh PASS (0 of 8) | 0 | 3.6 / 2.9 % |
| hear-song `--hear-take --song-loop --song-take` | 1 | 0.089 | 1.197 | 4.75 | 14.7 | 0 | 0 | 0 / 0 | 0 | silent seeks 0 of 16; starts as fresh PASS (not gated under a song) | 1 (p99) | 3.3 / 4.3 % |
| jam `--jam-swap --jam-move --jam-take` | 1 | 0.078 | 1.088 | 6.16 | 16.0 | 0 | 0 | 0 / 0 | 0 | - | 1 (p99) | 2.9 / 3.3 % |
| song `--song-loop --song-take` | 1 | 0.083 | 1.026 | 2.23 | 12.2 | 0 | 0 | 0 / 0 | 0 | silent seeks 0 | 1 (p99) | 3.3 / 3.2 % |
| baseline `--no-llm` | 2 | 0.111 | 1.068 | 5.41 | 15.4 | 0 | 0 | 0 / 0 | 0 | - | 1 (p99) | 3.0 / 7.5 % |
| hear | 2 | 0.093 | 1.039 | 2.40 | 12.4 | 0 | 0 | 0 / 0 | 0 | starts as fresh PASS (0 of 8) | 1 (p99) | 5.1 / 3.4 % |
| hear-song | 2 | 0.104 | 1.084 | 4.39 | 14.4 | 0 | 0 | 0 / 0 | 0 | silent seeks 0; starts as fresh PASS | 1 (p99) | 3.4 / 3.2 % |
| jam | 2 | 0.088 | 1.112 | 4.76 | 14.8 | 0 | 0 | 0 / 0 | 0 | - | 1 (p99) | 3.2 / 4.8 % |
| song | 2 | 0.076 | 1.134 | 5.69 | 15.5 | 0 | 0 | 0 / 0 | 0 | silent seeks 0 | 1 (p99) | 5.5 / 4.8 % |

Every exit 1 is the p99 line alone; the probe's other gate lines are PASS in all ten.

## Reading

- **The hard gates, which this machine can decide: all PASS, in all ten runs.** Missed beats 0, callback
  allocations 0 and frees 0, dropped notifications 0; silent seeks 0 in the four song runs; "starts as fresh"
  0 wrong in all four hear-back runs. No dropout over two buffers anywhere (longest gap 17.1 ms, the baseline's).
- **p99 is advisory here, because the baseline itself misses 1 ms**: 1.185 and 1.068 ms (pv1 read 1.190 and
  1.104 on the same machine; the relay's finding that cpal's WASAPI callback is not MMCSS-registered, being
  fixed on `win-mmcss`, not touched here). Beside the baseline of the same pass:
  pass 1 (baseline 1.185): hear 0.949, hear-song 1.197, jam 1.088, song 1.026;
  pass 2 (baseline 1.068): hear 1.039, hear-song 1.084, jam 1.112, song 1.134.
  Every run lies within about 0.07 ms of its pass's baseline (the largest excess, song in pass 2, +0.066 ms;
  hear-song in pass 1 +0.012), and the order changes between passes (hear the lowest in both, the rest
  swap). That is the spread of the idle path, not a cost the hear-back adds: nothing here says the hear-back,
  the jam or the song paths move the click's p99, and nothing can say it under 1 ms until the baseline does.
- p50 0.08 to 0.11 ms everywhere; max 2.2 to 7.2 ms, the two largest in the baselines.

## Left on the RTX

`C:\yt-coach\probe-wt` (worktree of the clone at 140ff78b; the next build checks out its sha there),
`C:\yt-coach\bin\click-jitter-probe-140ff78b.exe`, logs in `C:\yt-coach\logs\probe\`, and whatever Takes the
probe left in `C:\yt-coach\tmp\probe\` (its temp folder; a few MB each, not looked at). No job cancelled, so no
orphan processes. Nothing written outside `C:\yt-coach\`.

## Repeat

`bash plans/coach/tools/rtx/probe-rtx.sh build <sha8> && bash plans/coach/tools/rtx/probe-rtx.sh runs <sha8> p1`
(README, "The click-jitter probe's quiet-machine runs").
