# flaky (session 15, item e): the flaky live-path test, and the e2e probe's GPU leg without sudo

Branch `coach-flaky`, from `coach` bac25048. Worktree `/home/dgx-delgado/yames-coach-flaky`.

## Part 1: `timing::tests::every_sixteenth_reaches_the_scorer_on_the_live_path`

### The failure (job `coach-r2b-rust`, 2026-11-22 18:14)

    panicked at src/timing.rs:6424:9:
    the live loop threw away 1 of 32 settled sixteenths at (quarter, slot) [(10, 0)]
    test result: FAILED. 1323 passed; 1 failed; 4 ignored; ... finished in 257.07s

Only slot 0 of quarter 10 was lost: the note ON the click's tick. Slots 1 to 3
(the invented sixteenths) of the same quarter were matched, so the grid was
locked on 4 and this is not finding 30's false grid lock.

### Cause (23:50, by reading): in the TEST, a race the helper's ordering does not close

The test is not a pure function. `play_live` drives the real analysis thread
(`TimingAnalyzer::start`, a 5 ms `thread::sleep` loop) from the test thread.
Its whole timeline is anchored in the past, so every tick's deadline
(`ts + window + 30 ms`, `timing.rs` 1446-1454) is already met: a tick is
scored on the very pass that drains it. The real-time hold that protects the
product (an on-beat onset reaches the loop 20 to 40 ms after its tick, and
the tick is held until then) is defeated on purpose by the test's backdating.

The helper relies on "onsets first, ticks second: the loop drains the onset
log before the beat log inside one iteration". But the loop takes those two
logs under two separate locks (`onset_log` 1370-1424, then `beat_log`
1429-1432). If the test thread runs in the gap between them (the loop thread
preempted there, which a busy machine makes likely, or the test thread
simply running on another core in those microseconds), it puts quarter q's
four onsets AND its tick in place after the onset drain and before the beat
drain. That pass then scores tick q against an empty `pending_onsets`; the
note on it is unmatched. The next pass takes the four onsets, and the three
invented positions (released a pass later) match theirs. Exactly the
signature seen: one note lost, slot 0, nothing else.

Nothing else in the path is non-deterministic in a way that can lose slot 0:
no unordered map (the scored grid is a `Vec` sorted by `ts_ns`, 1566-1570),
no static or env var the test reads (the analyzer, its logs and telemetry
are per instance), float arithmetic is the same every run (fixed inputs).
The other wall-clock dependency, the 20 ms pause before the next quarter, is
harmless: a quarter's invented ticks are released the pass after its tick and
sorted with whatever real tick that pass holds, so a late pass cannot put
them behind `last_processed_ts_ns` (and a loss there would be slots 1 to 3,
not slot 0).

`free_play_live` (4313) and the settings-change close test (around 6127,
whose comment already describes this gap but believes the order closes it)
publish the same way and have the same race.

g30 (`/home/dgx-delgado/yames-coach-g30`, 892ab1a6) changes only the
inference (`divisor_is_evidenced`, `grid_position`) and adds tests near 4609:
it does not touch the loop's drains or these helpers and does not remove
this race.

### Fix (test code only, `#[cfg(test)] mod tests`)

`wait_for_onsets_taken(&analyzer)`: after logging a quarter's onsets, the
test waits until the analyzer's onset log is empty before it publishes the
tick. The loop moves the whole log into `pending_onsets` under the lock, so an
empty log means the notes are pending before any later beat drain. Used in
`play_live`, `free_play_live` and the settings-change test. A starved loop
now makes these tests slower, never red.

`a_note_that_reaches_the_loop_after_its_past_tick_is_lost` forces the
interleaving (tick first, wait for it to be scored, then its note) and shows
the note is never matched: the failure made certain, and why the helper waits.
It passes before and after the fix alike: it shows the mechanism, not the fix.
There is no test that fails on the old helper every time (the race needs the
loop thread to be preempted in a gap of microseconds); the old failure was
seen once in the job `coach-r2b-rust`, and the evidence below is the fixed
helper passing under load.

### Evidence

Job `coach-flaky-loop2` (2026-11-23 00:00 to 00:39; `/tmp/coach-flaky/loop.sh`,
counts in `/tmp/coach-flaky/loop/counts.txt`; the lib test binary built once
through `scripts/rust-test.mjs --lib --no-run`, then run directly):

| batch | runs | passed | load (1 min) at start, end |
|---|---|---|---|
| the forced interleaving (`a_note_that_reaches_the_loop_after_its_past_tick_is_lost`) | 1 | 1 (the note is lost, as the cause says) | 56.8 |
| the test alone | 50 | 50 | 56.8, 5.2 |
| `timing::tests::` (the module) | 20 | 20 | 5.2, 11.7 |
| the whole lib suite, default threads | 3 | 3 | 11.7, 23.6 |
| the whole lib suite, `--test-threads=64` | 2 | 1 | 23.6, 27.7 |

The one failed suite run is `findings::tests::ten_thousand_onsets_in_under_five_milliseconds`,
a wall-clock budget test (5 ms) under 64 threads on a load of 28: not this
item, not touched, named here. The test of this item passed in all 75 runs
that included it.

Verdict: cause found and fixed, in the test (`#[cfg(test)]` only).
The product code is not at fault: in the app a tick is held until 30 ms
plus the matching window after it, which is what lets a note that reaches
the loop after its tick still be scored; only the test's backdated timeline
removes that hold.

## Part 2: `tests/e2e/probe.sh`'s GPU leg without sudo (00:40)

### What the DGX has, looked at (read-only, and one job)

- No X server running: `/tmp/.X11-unix` holds X90, X91 (dgx-personal) and
  X92 (this account), all stale (no Xorg / Xvfb / Xwayland / compositor in
  `ps`; `xdpyinfo` fails on each).
- `/dev/tty0` `root:tty` 0620; `/dev/dri/card0` `root:video` 0660;
  `/dev/dri/renderD128` `root:render` 0660; the ACLs hold no user (no seat).
  The account is in adm, sudo, audio, dip, plugdev, users, lpadmin: not tty,
  video or render. `/dev/nvidia*` are 0666.
- Xorg 1.21.1.11 with no setuid wrapper (`Xorg.wrap` and
  `/etc/X11/Xwrapper.config` absent), the NVIDIA Xorg driver present
  (`/usr/lib/aarch64-linux-gnu/nvidia/xorg/nvidia_drv.so`), modesetting only
  otherwise. No weston, cage, sway, mutter, labwc or gamescope; Xwayland is
  installed but needs a compositor.
- Job `coach-flaky-xtry` (00:39, load 24.9; `/tmp/coach-flaky/xtry.sh`):
  Xorg on the GPU as this account, `-keeptty -novtswitch -sharevts`, the
  config `env.mjs` writes: `Fatal server error: parse_vt_settings: Cannot
  open /dev/tty0 (Permission denied)` (and `systemd-logind: failed to get
  session`). Past that it would still need card0 (video). No frame interval
  measured: nothing drew.

Result: on the DGX tonight nothing rootless reaches the GPU. Skipped unless a
GPU display is already up; the one-time setup a human would do (a root
`yames-gpu-x.service` on :50, `usermod -aG render`) is written, exact lines,
in `tests/e2e/README.md`, "The GPU leg", untried.

### The change

- `probe.sh` exports `YAMES_E2E_NO_SUDO=1` for both legs (the Xvfb leg
  called `sudo -n true` too, through `canSudo`); the script calls sudo
  nowhere, and passes `--no-sudo` to the GPU leg as well. The GPU leg takes, in order: `YAMES_E2E_GPU_DISPLAY`; an X server
  up whose socket is this user's or root's and whose GL vendor is NVIDIA;
  `--gpu` (Xorg as this user) only when `/dev/tty0` is writable and the KMS
  node read-write; else one line: `GPU part skipped: no X server on the
  NVIDIA GPU is up for dgx-delgado, and starting one without root needs:
  write access to /dev/tty0 (group tty); read-write on /dev/dri/card0 (group
  video)` (the line it prints here, checked with `/tmp/coach-flaky/gpucheck.sh`).
- The summary labels a GPU row `NOT a GPU run: page frames N ms apart` when
  the page's median frame is over 25 ms or unknown (checked on fake results:
  43.1 ms is labelled so, 16.6 ms is `GPU`).
- `env.mjs` `startNvidiaX`: with sudo off it starts `Xorg` as the user
  (`-keeptty`, no `vtN`) and stops it by its own PID, instead of throwing.
- README: "The GPU leg", and the `--gpu` / `--no-sudo` lines.

Not run: the full e2e probe (not a gate tonight; it takes the audio device).
