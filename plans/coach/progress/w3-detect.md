# w3-detect: slow rigs keep their late notes (#158); the gallop window is parked (#150)

Leg of wave 3, 2026-12-09 to 12-11. Two cards, two branches, independent.

- **#158, branch `w3-detect-lag`** (from `wave3`, merged with wave3 c102c7c8 at b8cbb652): ready for the relay to merge.
  Touches `src-tauri/src/timing.rs`, `src-tauri/tests/live_lag_sim.rs` (new), `src-tauri/tests/calib_sim.rs`. No shared
  file besides `timing.rs`.
- **#150, branch `w3-detect`**: NOT to be merged. Parked by the relay; findings on card #150 and at the end of this file.

## For the owner, in plain words (#158)

- **What was wrong.** The app scored each click 110 ms or so after it, wherever the rig was. On a rig that hears you
  late (a big buffer, Bluetooth), a note played a little late had not arrived yet, so it was marked missed.
- **What it does now.** On a rig with a stored delay over 45 ms, the app waits for your note that much longer
  before it judges the click (delay minus 45 ms, at most 105 ms more). Nothing else waits: the rhythm grid, a
  Take's lights and what the detector is told run when they always did.
- **Who gains.** Rigs of 60 to 100 ms with a right stored delay: lost notes go from 1 to 22% of what was played
  to about 1%; loose players gain most. Rigs of 110 to 150 ms go from 3 to 43% of notes scored to 72 to 84%.
- **Who pays, and what.**
  1. Every rig stored over 45 ms sees each verdict later by (delay - 45) ms: +15 ms at 60, +30 at 75, +55 at 100,
     +105 at 150. Rigs stored at 45 ms or under, sessions with nothing stored and MIDI sessions are exactly as
     before.
  2. A stored delay that is 40 to 65 ms too high (you changed interface or went from Bluetooth to wired; or the
     session after one played far behind the click) makes verdicts 10 to 65 ms later, and on fast sixteenths and
     swing a note can be credited to the click before it (worst cell: sixteenths at 140 BPM, 22 of 32 notes).
     The app lowers the wait once it has 16 good notes, but that works on quarters and eighths, not on fast
     sixteenths. The relay accepted this trade: the calibration work (fw-calib) keeps such a figure rare and
     short-lived. Card #191 is the follow-up.
  3. Rigs of 110 to 150 ms now also show a miss on positions nobody played, 8 to 43 for every 100 notes. That is
     the rhythm grid ignoring a stored delay over 100 ms (an older limit), now visible because the notes pair. A
     110 ms rig is still far better off than before (wrong verdicts overall fall), but it is not fixed. Card #192.
  4. The last 15 ms of the "late" window is not waited for (so a fast rig is never delayed): a very loose player
     loses about 1 note in 250 more than on a 30 ms rig.
  5. The stored delay now follows a late-leaning session a little more than it did (the old cut-off was hiding
     your latest notes from it): after one session played 20 ms behind, the figure is up to 24 ms out for one
     player in ten (was 11), and comes back within 1 to 3 sessions.
- **Not changed:** the first session on a slow rig (nothing stored yet) is as poor as before; the second is
  where the gain starts. Detection, the baselines and the audio callback are untouched.
- **Everything above is a simulation** driving the real matcher in real time. It needs your ear on a slow rig:
  Bluetooth headphones out, three sessions, watch whether late notes are still marked missed and whether the
  verdict lights feel late.

## How it works (final code, `timing.rs`, analysis thread only)

- `stored_lag_extra_wait_ns`: `clamp(stored - 45, 0, 105)` ms. No figure, NaN, negative: 0. Over 150: 105.
- A tick is released at `tick + window + 30 ms`, as in wave3. At release: `update_reference`/refit, the
  `TempoContext` publication, invented ticks, the schedule beat map and `settle`. The tick then waits in a
  second queue (`awaiting_match`, FIFO) until `release + extra` and is paired with the grid state captured at its
  release (on-the-grid, window, onset cap, lock).
- The wait is on only while a strict majority of the last 8 onsets heard are acoustic (a MIDI session, a MIDI
  instrument the microphone also hears, one bleed onset: off).
- Once the 16-note running calibration is made of real acoustic matches, `min(stored, running + 20)` replaces
  `stored` (only ever lowers).
- A close (stop/Listen-off, settings change, demo) first pairs everything waiting, in a pass of its own with no
  sleep; ticks stamped before the close pair at their release, as wave3. Close flags are taken once a pass.
  A close arriving with `stop()` is handled before the loop exits.
- The active-to-resting debounce subtracts each note's own wait, so a slow rig rests on the tick a fast one does.
- With extra = 0 the queue is empty at the top of every pass and the sequence of operations is wave3's (checked
  by two independent reads against `wave3:src-tauri/src/timing.rs`).

## Measurements

`src-tauri/tests/live_lag_sim.rs` (`live_lag_table`, ignored by default) drives the real `analysis_loop` in real
time: notes reach it when they would in life. Five players (tight sd 8 ms, ordinary 15, loose 25, loose 30
leaning 10 late, rushing), 16 patterns (the click's own grid, and quarter clicks with eighths, sixteenths and
swung eighths played), lags 30 to 150, stored exact / +-10 / +-40 / stale / none, notes arriving 0 / 10 / 20 ms
after their stamp. wave3 was run twice: the difference is the noise (at most +-2 notes a group on fast rigs;
single cells flip grid and move 20 to 36 on slow ones). Raw: `~/projects/.w3-detect/lag/r3-table-*.tsv`,
tables `r3-compare.md`, definitions `compare3.py`.

Per rig, arrival 0, 3,840 notes a group, wave3 -> after. "Own" = paired with the note's own tick; "other" = with
another tick; "phantom" = a miss shown where nobody played (360 a group is the swung patterns' rest, by design).

| lag | stored | own | other | missed in window | phantom | verdict p50 ms | extra ms |
|---|---|---|---|---|---|---|---|
| 30 | exact | 3775 -> 3775 | 21 -> 21 | 3 -> 3 | 360 -> 360 | 113 -> 113 | 0 |
| 30 | +40 | 3388 -> 3386 | 68 -> 85 | 3 -> 1 | 256 -> 245 | 113 -> 124 | 25 |
| 45 | exact | 3762 -> 3763 | 21 -> 21 | 16 -> 15 | 356 -> 357 | 114 -> 114 | 0 |
| 45 | +40 | 3264 -> 3255 | 34 -> 103 | 18 -> 2 | 239 -> 206 | 113 -> 140 | 40 |
| 60 | exact | 3729 -> 3760 | 23 -> 23 | 49 -> 18 | 356 -> 356 | 114 -> 128 | 15 |
| 60 | +40 | 2827 -> 2870 | 20 -> 85 | 53 -> 1 | 127 -> 79 | 114 -> 156 | 55 |
| 75 | exact | 3615 -> 3762 | 20 -> 21 | 164 -> 17 | 346 -> 356 | 114 -> 143 | 30 |
| 75 | +40 | 2491 -> 2604 | 95 -> 152 | 152 -> 28 | 140 -> 145 | 114 -> 171 | 70 |
| 85 | exact | 3473 -> 3763 | 3 -> 21 | 329 -> 16 | 334 -> 357 | 115 -> 153 | 40 |
| 85 | +40 | 2204 -> 2435 | 30 -> 213 | 442 -> 181 | 115 -> 130 | 115 -> 181 | 80 |
| 100 | exact | 2944 -> 3790 | 3 -> 3 | 849 -> 16 | 280 -> 356 | 121 -> 168 | 55 |
| 100 | +40 | 1662 -> 2371 | 0 -> 338 | 1156 -> 400 | 162 -> 405 | 118 -> 196 | 95 |
| 110 | exact | 1650 -> 2768 | 28 -> 48 | 1177 -> 63 | 525 -> 829 | 126 -> 179 | 65 |
| 110 | +40 | 1151 -> 2504 | 2 -> 180 | 1572 -> 222 | 87 -> 597 | 123 -> 207 | 105 |
| 130 | exact | 543 -> 3008 | 21 -> 31 | 2531 -> 78 | 248 -> 1601 | 138 -> 199 | 85 |
| 150 | exact | 100 -> 3218 | 3 -> 64 | 3174 -> 48 | 56 -> 1874 | 157 -> 219 | 105 |
| 45 | stale 110 | 2897 -> 2857 | 56 -> 272 | | | +35 (to +65 on fine grids) | 65 |

Rows with nothing stored, and every row stored at 45 or under, run identical code and are inside the noise
(e.g. 85/none own 1791 -> 1780, 110/none 542 -> 529).

- **Where the stale / +40 losses sit** (stored 110 on a 45 ms rig, own -> own, other -> other, of 192 or 240):
  quarter click with sixteenths at 140: 32 -> 10, 3 -> 106; at 110: 53 -> 44, 17 -> 54; sixteenth click at 100:
  126 -> 113, 17 -> 50. The other eleven patterns are within +-2. The lowering rule fires on about 60% of ticks
  on quarters and eighths and on 3 to 8% on those fine grids.
- **The slack** (exact figure, notes missed inside the window, arrival 0 / +10 / +20): 30 ms rig 3 / 7 / 25;
  45 to 100 ms rigs 15-18 / 38-42 / 85-91 of 3,840. The 45 ms rig equals wave3 (16 / 42 / 85). Almost all of it
  is the player leaning late.
- **Pairing with the release pass's grid** (round 3) has no measured effect on wrong-tick pairings: with and
  without it are count-identical in 317 of 320 "+40" cells. It is kept because it is what wave3 did.
- **The calibration simulation** (`tests/calib_sim.rs`, wait modelled; `r2-calib-before/after.txt`): steady state
  better (forty mixed sessions: median error 1.7 -> 1.4 ms, over 10 ms 11 -> 5 of 1,186; a 40 ms rig replaced by
  a 95 ms one right after four sessions for 149 of 150 players, was 118). Off days worse: one session 20 ms
  behind, p90 error 10.8 -> 23.6; one session 35 ms behind, players moved over 25 ms 101 -> 143 of 150. No
  runaway. Not modelled there: wrong-tick pairings.

## Per change

| Change | Verdict | Evidence |
|---|---|---|
| The pairing's wait follows the stored lag, `clamp(stored - 45, 0, 105)` | **FIXED** (#158) | Table above; `a_slow_rig_with_a_stored_lag_keeps_its_late_notes` and `an_early_note_waits_for_its_tick_on_the_slowest_rig` fail on wave3 (0 of 10 paired, job `yames-w3-detect-lag-wave3t3`) |
| Fast rig, nothing stored, MIDI: unchanged | **KEPT** | `a_rig_stored_at_45_ms_or_under_is_paired_exactly_as_before`, `a_fast_rig_is_released_when_it_always_was`; rows 30/45 identical |
| Only the pairing waits (release, grid, beat map, detector publication at the old time) | **FIXED** (round 2, from the audio review of round 1) | `what_needs_no_note_runs_at_the_release`, `the_detector_is_told_the_grid_at_the_release`, `a_takes_live_verdicts_follow_the_release` |
| Closes keep their ticks; close with the stop; flags taken once | **FIXED** (rounds 2 and 3) | `a_close_keeps_the_ticks_waiting_to_be_paired`, `a_settings_change_...`, `a_listen_demo_...`, `a_close_with_the_stop_is_not_lost`, `a_tick_logged_before_a_close_pairs_at_its_release`, `the_stop_flushes_both_queues` |
| A stale-high figure stops delaying | **FIXED in part** | `a_stale_stored_lag_stops_delaying_a_rig_that_has_become_fast`, `the_running_calibration_only_lowers_the_wait`; does not fire on fast fine grids (card #191) |
| The wait needs a majority of acoustic onsets | **FIXED** (round 3) | `midi_notes_never_lower_the_wait`, the bleed, MIDI-with-twin and late-entrance tests |
| Bound and garbage input | **KEPT** | `the_wait_is_bounded_at_a_150_ms_lag`, `a_garbage_stored_lag_adds_nothing` |

## Reviews

Reviewers were given the diff and the tables, not a conclusion.

- **Round 1** (wait on the whole release, `stored - 30`). Code (Opus): no error in the wait; closes lose ticks;
  the simulation counted any pairing. Detection (Fable): a fast rig was delayed for nothing (-> 15 ms slack);
  invented ticks and arrival delay unmeasured. Audio-engine (Fable): beat map, detector publication and Take
  lights were delayed too (-> only the pairing waits).
- **Round 2.** Code: MUST, a close arriving with the stop was lost (segment and grade); merged closes; pairing
  read later grid state; a clean-run check that passed starved runs. Detection: the phantom-miss column was not a
  measurement (regenerated); wrong-tick pairings under a too-high figure. Audio-engine: analysis thread only
  confirmed; ticks logged before a close; the flag race.
- **Round 3.** Code: no MUST; flag race still open, the first four notes of a late entrance unprotected, MIDI
  with an audible twin (all three fixed in ccdc6c37). Detection: the data supports the accepted trade for lost
  pairings, with the three additions recorded above (wrong-tick pairings under any too-high figure, later
  verdicts, phantom misses over 100 ms). Audio-engine: no MUST; thread and locks confirmed again for the final
  tree; the list of what a slow rig times differently is below.
- **Narrow re-read of ccdc6c37** (Opus): both fixes sound. One nit left: when the microphone's twin of a MIDI
  note is heard before the MIDI note, the wait flickers on during the first seven onsets of the session (a few
  early ticks paired late, nothing lost); the comment at `timing.rs` ~1190 says "half, not more" without that
  condition.

## What a slow rig times differently (for the relay)

Applies when the stored lag is over 45 ms and most recent onsets are acoustic. Later by the extra wait: per-beat
feedback events and telemetry rows; segment start and end times (duration unchanged); activity transitions and
the activity-gap / grid-discontinuity closes; the running calibration, lag evidence, `GridLag::disagrees_with`
and the spurious-onset prune. Around a close, the last ticks are paired with what has arrived (wave3's result
for them, not the improved one). The adaptive tempo ramp reads a score one tick staler at sixteenths at 120 BPM
(at most 6 points), three at sextuplets at 300. Not moved: the release, refit, the detector's interval,
invented ticks, the beat map, `settle`, live Take verdicts, everything on stop.

## Lines in the analysis loop (for the audio-engine reading)

All in `analysis_loop` (thread spawned by `TimingAnalyzer::start`) and pure helpers; no change in `engine.rs`,
`audio_input.rs`, `onset.rs`, `commands.rs`; no new shared state, atomic or lock. Under the `onset_log` guard:
one pop and push on an 8-entry deque of bools. `git diff wave3...w3-detect-lag -- src-tauri/src/timing.rs`.

## Gates (merged tree 49bb3b69, job `yames-w3-detect-lag-gates5`, machine load 60 to 90)

| Gate | Result |
|---|---|
| `cargo test --lib` | 1,489 passed, 2 failed under load: `synth::...the_renderer_thread_fills_the_ring...` and `timing::...restart_within_session_does_not_drop_post_resume_beats` (runs with nothing stored: code path identical to wave3). Both pass 3 of 3 run alone. The wave3 baseline run had 6 such load failures |
| `highbpm_fixtures`, `dsp_fixtures`, `audio_fixtures`, `pitch_fixtures`, `path_exercises`, `parity_midi`, `parity_store` | 4, 1, 29 (4 ignored), 8, 12, 9, 7 passed; 0 failed |
| `npm run detect:check` | 1,653 gated metrics: 0 worse, 0 better, 0 missing |
| `live_lag_sim` always-on tests | pass on the branch; on wave3 the slow-rig ones fail (`yames-w3-detect-lag-wave3t3`) |
| Rule breaks against the final tests | round-1/2 rules caught earlier (table in `~/projects/.w3-detect/lag/breaks/`); the rerun on the final tests is jobs `yames-w3-detect-lag-brk1..4`, queued when this was written |

No baseline, model switch or prompt was touched. Not run: vitest/tsc (no TypeScript touched), Playwright, Windows,
a guitar.

## Left

1. **Card #191**: lower a stale-high figure sooner, bound the wait by the scored step, measure wrong-tick pairs'
   effect on the stored figure.
2. **Card #192**: the grid's 100 ms bound on a stored lag (phantom misses on 110 to 150 ms rigs).
3. The first session on a slow rig (nothing stored): unchanged; at 110 ms and over most pairings are with the
   wrong tick. After one session the figure is right for 37 of 150 players at 110 ms, none at 130 and 150.
4. Release on arrival (score a tick as soon as its note is in and 30 ms have passed, else at the full wait):
   would make verdicts earlier for everyone; its own leg.
5. The MIDI-twin comment nit above; no test targets the close-flag window (a few instructions wide).
6. Unmeasured: real audio on a slow rig, how late after its stamp a note really arrives on a big buffer, tempos
   above 140 BPM sixteenths, rests, a harder rusher, Takes with a score on a slow rig.

## #150, the gallop over a quarter click: parked, branch `w3-detect` not merged

Built: a "half-interval window" in `RefractoryGate` (`onset.rs`, detector thread): under an eighths lock, a
candidate half an interval after the last note is let out as a Ghost when it recurs at one place in the beat
(3 of the last 8 intervals, at most one elsewhere) and looks like a fresh attack (flux rise, level). The probe
showed 0 original-rhythm cases worse with and without a cache, random-playing false locks identical (208 of 600
audio, 972 of 2,400 ts without a cache), gates green, `detect:check` 0 worse.

Why it is parked (the relay's call, on round 3's measurements): an eighths player with an attack-like sound
recurring at one place in the beat (a fast swell; a pick scrape, which passes the evidence 64% of the time on
the pluck) goes from 15-32% to 76-86% locked on sixteenths with a cache: ordinary playing made worse. And the
gain on real audio is tiny: +0.02 notes a minute on GuitarSet at true tempo; the probe's quarter-click gains
(100 BPM 75 -> 97%, 180 BPM 75 -> 88% with a cache) rest on one note sequence per tempo; a high-gain DI passes
the evidence for about 7% of real notes.

Variants and their cost, the open direction (a spectral-breadth discriminator in `onset_flux.rs`, measured on
recordings at true tempo) and what is reusable on the branch (the probe's candidate trace, the one-place-tail
rhythms, two scripts) are on card #150. Scratch: `~/projects/.w3-detect/`.
