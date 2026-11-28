# fw-grid: Astra's rhythm-grid block, measured, kept in part, fixed

Branch `fw-grid` from `fixwave` ee3b999c. Leg of the fix wave of 2026-11-27. Nothing here is merged.

Commits: 0aa27dfc (the Linux measurement out of the audio callback), 0203f2df (the grid fix), bfc25e7c and
2da78c00 (what the two reads found), b2096a7b (the probe).

## For the owner, in plain words

- **One note a beat is now read as quarters on every rig measured or modelled.** Before any fix, a quarter
  note heard 65 ms or more after the click was read as sextuplets or 16ths (finding 30). Astra's version fixed
  that up to about 100 ms at 120 BPM but only 70 ms at 200 BPM, and only over a quarter click. Now it holds to
  about 86 ms at every tempo from 150 BPM up and about 100 ms below, over any click, for half notes too.
- **Astra's main idea is kept: the grid reads a guitar note where it was struck, 24.5 ms before the detector
  reports it.** It is the reason eighths, triplets, 16ths and off-beat eighths now lock on a rig that is 30 to
  55 ms behind the click, where before they locked on almost none.
- **It has a price, and nobody can remove it without knowing your rig's delay.** On a rig 60 to 85 ms behind
  the click, a few fast figures used to lock by coincidence (the delay happened to equal one whole note) and
  no longer do: 16ths from 160 BPM, sextuplets from 100 to 160 BPM, gallops from 160 BPM. The table below has
  the numbers. Slower playing on that rig is the same or better.
- **One real step back for a common exercise: a gallop (eighth and two 16ths) over a 16th click, 60 to
  160 BPM, on a rig 30 to 55 ms behind.** It used to stay unlocked, which over a 16th click is scored
  correctly; it now locks eighths and the third note of each gallop counts as an extra. The same wrong lock
  already happened on tighter rigs; the change moved it. Fix proposed below, not built.
- **The Linux-only measurement Astra put in the audio callback is gone.** The audio callback is the
  pre-Astra one again (plus the Songs clock, another leg's).
- **A lock is now dropped in one case** (finding 32): two bars of one note a beat on a coarser grid release a
  finer lock. Astra's version needed about six bars.
- **Which rig are you on?** The app already stores it: the calibration cache holds your interface's measured
  delay (`list_calibration_cache`). Under about 60 ms, everything in the table improved for you.

## What the engine compensates, and whether the shift counts anything twice

- The click's logged time (`BeatTick::ts_ns`) is "now + the output buffer + the device's reported latency".
  The device figure is read from CoreAudio; on Windows, Linux and Android it is 0 (Android adds one burst).
- The onset's stamp (`Onset::ts_ns`) is the moment the detector called the note: the attack plus aubio's delay
  (24.5 ms at 48 kHz, 26.7 at 44.1) plus the input buffer and the 5 ms poll. Nothing is taken off.
- So for a note struck exactly on the audible click, stamp minus logged click ("raw lag") is 24.5 + about 5 +
  the interface's input latency + whatever output latency the engine did not know. The probe's detector, with
  no interface at all, measures 24 ms. `score.rs` says the same (`NOMINAL_LAG_MS = 30`). The DGX's virtual rig
  measures 52 to 84 ms (tr30, the D1 logs, Astra's run 1795546899). No Windows figure exists in the repo.
- The grid inference used none of the app's corrections before Astra and uses none now except this one: the
  matcher's running calibration offset and the per-device cache are applied to scoring only. **The 24.5 ms
  shift double-counts nothing.** MIDI and injected onsets carry no shift.
- It is a floor, not the whole lag. The cached per-device offset is the whole lag, and the right next step is
  to use it in place of the shift when there is one (it already contains the 24.5 ms: instead of, never on
  top of).

## The measurement

`src-tauri/tests/grid_probe.rs` (ignored by default, asserts nothing), tables by
`scripts/grid-probe-table.py` (every cell) and `scripts/grid-probe-bands.py` (below).

    GRID_PROBE_SHIFT=delay GRID_PROBE_OUT=<file> cargo test --release --test grid_probe -- --ignored

13 rhythms x 8 tempos (60 to 200 BPM) x raw lag 0 to 120 ms in 5 ms steps, three layers: `ts` (note times
through the real refractory gate, clicks 1, 2 and 4, jitter 0 and 10 ms), `audio` (the fixtures' synth guitar
with and without 10 ms of jitter, and the native pluck recording, through the real `OnsetCore`, polled as its
thread polls it, the lock fed back into the detector), `d1` (finding 30's three session logs, shifted in
time). Run on bac9df9a (`base`), on fixwave ee3b999c (`astra`), on this branch 2da78c00 (`final`) and on
bac9df9a + coach-g30a's timing.rs change (`g30a`). Outputs: `/home/dgx-personal/projects/.fw-grid/probe-{base,head,final,g30a}.txt`.

Each cell: base / astra / final / g30a, percent of the playing scored on the right grid, `audio` layer, quarter
click, averaged over the band's lags and the three sources. Bands of raw lag: 0-25 is below any acoustic rig,
30-55 a tight rig, 60-85 a loose one (the DGX's), 90-120 past what a rig adds.

```
quarters (finding 30)
bpm  |   lag   0-25    |   lag  30-55    |   lag  60-85    |   lag  90-120
60   | 100 100 100 100 | 100 100 100 100 | 100 100 100 100 | 100 100 100 100
80   | 100 100 100 100 | 100 100 100 100 | 100 100 100 100 |  44 100 100 100
100  | 100 100 100 100 | 100 100 100 100 |  78 100 100 100 |   0  57  57 100
120  | 100 100 100 100 | 100 100 100 100 |  37 100 100 100 |   4  43  43 100
140  | 100 100 100 100 | 100 100 100 100 |  12 100 100 100 |   3  24  24 100
160  | 100 100 100 100 |  83 100 100 100 |   3  83 100 100 |   0  14  14 100
180  | 100 100 100 100 |  67 100 100 100 |   1  67 100 100 |   0   1  12 100
200  | 100 100 100 100 |  50 100 100 100 |   0  44 100 100 |   0   0   5 100

8ths
60   | 100 100 100 100 |  45 100 100  45 |   0  27  27   0 |   0   0   0   0
80   |  99 100 100  99 |  43  99  99  43 |   0  26  26   0 |   0   0   0   0
100  | 100 100 100 100 |  44 100 100  44 |   0  28  28   0 |   0   0   0   0
120  | 100 100 100 100 |  48 100 100  48 |   0  29  29   0 |   0   0   0   0
140  | 100  94  94 100 |  44 100 100  44 |   0  26  26   0 |   0   0   0   0
160  | 100 100 100 100 |  33 100 100  33 |   0  17  17   0 |   0   0   0   0
180  | 100 100 100 100 |  17 100 100  17 |   0   0   0   0 |   0   0   0   0
200  | 100 100 100 100 |  15  90  90  15 |   0   0   0   0 |   0   0   0   0

triplets
60   | 100 100 100 100 |  47 100 100  47 |   0  30  30   0 |   0   0   0   0
80   | 100 100 100 100 |  56 100 100  50 |   0  33  33   0 |   0   0   0   0
100  | 100 100 100 100 |  44 100 100  44 |   0  27  27   0 |   0   0   0   0
120  | 100 100 100 100 |  18 100 100  18 |   0   0   0   0 |   0   0   0   0
140  |  98 100 100  98 |   0  81  81   0 |   0   0   0   0 |  18   0   0  18
160  |  92  94  94  92 |   0  65  65   0 |   0   0   0   0 |  57   0   0  57
180  |  84  78  78  84 |   0  67  67   0 |   0   0   0   0 |  89  24  24  89
200  |  78  67  67  78 |   0  60  60   0 |  17   0   0  17 |  95  53  53  95

16ths
60   | 100 100 100 100 |  44 100 100  44 |   0  22  22   0 |   0   0   0   0
80   | 100 100 100 100 |  39 100 100  39 |   0  22  22   0 |   0   0   0   0
100  |  97 100 100  97 |   5  81  81   5 |   0   0   0   0 |   5   0   0   5
120  |  83 100 100  83 |   0  64  64   0 |   0   0   0   0 |  62   5   5  62
140  |  77  83  83  77 |   0  60  60   0 |   6   0   0   6 | 100  33  33 100
160  |  67  72  72  67 |   0  50  50   0 |  39   0   0  39 |  71  62  62  71
180  |  65  67  67  65 |   0  44  44   0 |  67   0   0  67 |  38  86  86  38
200  |  56  64  64  56 |   0  39  39   0 |  86  14  14  86 |   5  76  76   5

sextuplets
60   | 100 100 100 100 |  17 100 100  17 |   0   0   0   0 |   0   0   0   0
80   | 100  89  89 100 |   0  81  81   0 |   0   0   0   0 |  59   0   0  59
100  |  78  72  72  78 |   0  50  50   0 |  22   0   0  22 |  95  48  48  95
120  |  65  66  66  65 |   0  48  48   0 |  66   0   0  66 |  42  85  85  42
140  |  50  53  53  56 |   3  33  33   3 |  94  20  20  94 |   0  67  67   0
160  |  49  50  50  49 |  17  33  33  17 |  61  33  33  61 |  29  38  38  29
180  |  48  50  50  48 |  47  31  31  47 |  33  64  64  33 |  62  13  13  62
200  |  39  43  43  39 |  59  17  17  59 |   6  60  60   6 |  54  23  23  54

3-3-2
60   | 100 100 100 100 |  56 100 100  56 |   0  39  39   0 |   0   0   0   0
80   | 100 100 100 100 |  44 100 100  44 |   0  28  28   0 |   0   0   0   0
100  | 100 100 100 100 |  33 100 100  33 |   0  14  14   0 |   0   0   0   0
120  | 100 100 100 100 |  44 100 100  43 |   0  27  27   0 |   0   0   0   0
140  | 100 100 100 100 |  44 100 100  44 |   0  28  28   0 |   0   0   0   0
160  | 100 100 100 100 |  33 100 100  33 |   0  17  17   0 |   0   0   0   0
180  | 100 100 100 100 |  15  98  98  15 |   0   0   0   0 |   0   0   0   0
200  | 100 100 100 100 |  16  88  88  16 |   0   0   0   0 |   0   0   0   0

off-beat 8ths only (finding 31)
60   | 100 100 100   0 |  50 100 100   0 |   0  28  28   0 |   0   0   0   0
80   | 100 100 100   0 |  44 100 100   0 |   0  22  22   0 |   0   0   0   0
100  | 100 100 100   0 |  43 100 100   0 |   0  16  16   0 |   0   0   0   0
120  | 100 100 100   0 |  39 100 100   0 |   0  22  22   0 |   0   0   0   0
140  | 100 100 100   0 |  43 100 100   0 |   0  27  27   0 |   0   0   0   0
160  | 100 100 100   0 |  28 100 100   0 |   0  11  11   0 |   0   0   0   0
180  | 100 100 100   0 |  16  99  99   0 |   0   0   0   0 |   0   0   0   0
200  | 100 100 100   0 |  16  92  94   0 |   0   0   0   0 |   0   0   0   0

half notes
60   | 100 100 100 100 | 100 100 100 100 | 100 100 100 100 | 100 100 100 100
80   | 100 100 100 100 | 100 100 100 100 | 100 100 100 100 |  51 100 100 100
100  | 100 100 100 100 | 100 100 100 100 |  79 100 100 100 |   7  56  62 100
120  | 100 100 100 100 | 100 100 100 100 |  43 100 100 100 |  16  25  51 100
140  | 100 100 100 100 | 100 100 100 100 |  26  90 100 100 |  11  21  34 100
160  | 100 100 100 100 |  84 100 100 100 |  16  69  95 100 |   7  14  24 100
180  | 100 100 100 100 |  64 100 100 100 |  14  50 100 100 |   7  11  23 100
200  | 100 100 100 100 |  54 100 100 100 |   9  40 100 100 |   7   7  16 100

quarters, then three bars of 16ths, then quarters (finding 32)
60   |  12  27  59  15 |  15  27  59  15 |   0  66  71   0 |   0  45  45   0
100  |   8  28  60   8 |  13  26  58  13 |   0  68  71   0 |   1  38  38   0
120  |  22  32  62  18 |  23  40  63  24 |   0  68  71   0 |  15  22  21  10
160  |  19  32  59  26 |  31  36  60  32 |   9  49  64   5 |  15  15  15  10
200  |  27  34  60  38 |  32  42  61  32 |  21  24  73  11 |   1  18  16   1

gallop over a 16th click (`ts` layer; the regression)
60   |  33  17  17  33 |  88  45  45  88 | 100  96  96 100 | 100 100 100 100
80   |  29  30  30  29 |  88  42  42  88 | 100  96  96 100 |  43 100 100 100
100  |  24  28  28  24 |  88  36  36  88 |  88  96  96  98 |  21  70  70  73
120  |   6  10  10   6 |  79  12  12  79 |  52  94  94 100 |  64  32  32  76
140  |   6   3   3   6 |  77  11  11  77 |  20  86  86  71 |  99  37  37  99
160  |  22  28  28  18 |  78  19  19  87 |  55  72  72  91 |  82  76  76  90
180  |  15  18  18  15 |  55  20  20  89 |  81  50  50  89 |  52  92  92  87
200  |  25  25  25  25 |  63  40  40  82 |  97  61  61  97 |  69  86  86  86
```

Also measured: the three D1 logs lock quarters at every shift up to 93 ms of raw lag, and two of the three
at 98 (base: unlocked from 43, sextuplets from 68; g30a: unlocked from 43, never a wrong lock). Random playing false-locks about as often in every version (204,
227, 208 and 202 of 600 audio runs for base, astra, final, g30a): at equal inference phase the new rules lock
slightly less. The gallop is read as eighths at most tempos by every version over a quarter click (its notes
fit the eighth grid at 0.667, over the 0.65 bar): pre-existing. Over a quarter click and at jitter 0 the `ts`
layer's bare gate swallows off-beat eighths at some tempos; the `audio` layer is the one to trust there.

## Per commit

| Commit | Verdict | Why |
|---|---|---|
| `2822861c` late one-note-a-beat stays on quarters | **KEPT, FIXED** | The sparse rule (one note a beat, a widened quarter window, 7 in 8 to leave it) is sound and keeps off-beat figures, which g30a gives up. Wrong: the window was as wide early as late (a rig never makes a note early: a figure on the "a" read as early quarters); it stopped at 70 ms of raw lag at 200 BPM, inside the DGX rig's own range; it needed a quarter click; half notes were outside it. Now late-side only, never under 62 ms after the click unless a played position or the click itself is nearer, any click, gaps of one or two beats. Its release of a finer lock needed the whole 24-note window to be quarters (about six bars on the wrong grid): replaced by "eight notes in a row whole beats apart on a grid the lock contains", and the history restarts from them. |
| `22d2046f` sparse sextuplet off-beats at fast tempos | **KEPT, NARROWED** | The cap 6 ms short of a sixth of a beat stays. After the click it now yields to the 62 ms floor from about 150 BPM: a lone second sextuplet at 180 BPM and up reads as a late quarter, unless the click is a sextuplet click. Before the click nothing changed. |
| `63f775c9` off-beat lock with an occasional late note | **KEPT** | Unchanged (`quarter_fit > 0.0`). |
| `91e70ee4` 3-3-2 stays on eighths | **KEPT, EXTENDED** | "More than half the gaps are one beat" stays and now also counts two beats. Its unit test passed without the condition; the probe showed the condition matters through a rig (3-3-2 lost 19 to 62 cells without it), and a test now pins that. |
| `2f958e4d`, `615d9630` the 24.5 ms shift | **KEPT** (simplified) | Principled, double-counts nothing, and it is what makes ordinary rhythms lock on a 30 to 55 ms rig. It relocates the fast-tempo coincidences listed under "Traded". The attack is derived in one place (`onset::attack_ns`, `with_attack`, `emitting_attacks`); the field is a plain `Option<u64>`. |
| `5ceb93c3` Linux playback-queue measurement | **REVERTED** | Linux only, so the DGX rig stopped exercising the path Windows takes; a guess about CPAL 0.15's ALSA buffer from the first callback's size; in the audio callback; with a measured queue it switched the late-quarter rule off. Cost: a figure a sixth after the audible click on a rig with 40 ms of unknown output lag reads as 16ths, as before Astra. |
| `645b3489`, `130bc202` tests and the pluck recording | **KEPT, REWRITTEN** | The pluck recording and its test stay (the test now goes through the detector thread's emitter). The ALSA tests went with their code. The D1 rig replay stays without the measured queue, and at 140 to 200 BPM. |

Against coach-g30a (6be66621): its rule is never wrong on on-beat playing and never wrong-locks one note a
beat at any lag, but it gives up every off-beat-only figure (off-beat eighths 100 to 0 above) and does nothing
for eighths, triplets or 16ths on a real rig. Not used. One idea from it is worth a later leg: a finer lock
whose notes all sit in one position class within a rig's lag of a coarser grid point is a late coarser note
(it would close the residue of 30 for eighths below).

## The tests, and what each fails on

Mutation runs: job `yames-fw-grid-mutants` on 2da78c00 (script `/home/dgx-personal/projects/.fw-grid/mutate.py`).

| Rule removed | Test that fails |
|---|---|
| the analyzer hands the grid the stamp, not the attack | `the_grid_reads_a_guitar_note_at_its_attack_on_the_live_path` |
| `attack_ns` returns the stamp | `one_note_a_beat_heard_late_on_the_d1_rig_stays_on_quarters`, `a_recorded_pluck_on_the_beat_and_a_sixth_either_side_locks_its_own_grid` |
| the emitter drops the attack | the pluck test |
| no sparse quarter window | D1 rig, tempo sweep, `sparse_offbeats_still_lock_and_late_quarters_use_the_quarter_grid`, live path, `one_note_a_beat_d1_logs_never_lock_a_finer_grid` |
| no 62 ms floor | `one_note_a_beat_an_ordinary_lag_late_is_a_quarter_at_every_tempo`, D1 rig, lone sextuplet |
| no 7-in-8 bar | `one_note_per_beat_under_load_does_not_lock_to_sixteenths` |
| 7-in-8 bar on any sparse figure | `offbeat_eighths_can_lock_with_an_occasional_late_attack` |
| any gap counts as one note a beat | `a_three_three_two_figure_through_a_rig_is_not_one_note_a_beat` |
| cap at a fifth of a beat instead of a sixth less 6 ms | `a_lone_sextuplet_offbeat_locks_where_a_rig_cannot_explain_it` |
| the rest of the list (window symmetric, early side widened, quarter click only, one-beat gaps only, no release, release to quarters only, to any smaller divisor, on any gaps, history kept, no 16th cap, click ignored, no off-beat cap) | see "Gates" for the run's lines |

`a_repeating_three_three_two_figure_retains_its_eighth_note_grid` passes on the pre-Astra code and on every
mutation: it pins a behaviour (it failed on 63f775c9, the state it was written to repair). Four of Astra's
seven passed on pre-Astra code because they guarded his own first cut; each now has a mutation that fails it,
except that one.

`listen_demo_tests::stopping_the_input_lifts_a_gate_that_has_run_out` fails when the lib tests are run with a
filter (it needs the process to be 500 ms old) and passes in the full run. Not this leg's; seen on every tree.

## Reviews

Three independent reads, none given a conclusion: Opus (code) on 0203f2df, Fable (detection judgement) on
0203f2df with the probe tables, Opus (code) on bfc25e7c. Fixed from them: the floor was under the measured
rig's lag (52 to 62 ms); the rules needed a quarter click; half notes; the release could not go to an off-beat
grid, then could go to a grid the lock does not contain (16ths to triplets); the early side of the window; a
sextuplet click; the detector thread's emitter was untested; the history drop was untested; comments. Not
fixed, on purpose: see "Left".

## Gates (jobs `yames-fw-grid-final`, `yames-fw-grid-mutants`, `yames-fw-grid-hist`, on 2da78c00)

| Gate | Result |
|---|---|
| `cargo test --lib` | 1,356 passed, 0 failed, 4 ignored |
| `cargo test --test highbpm_fixtures` | 4 passed (played-grid, scheduled, replay goldens unchanged; the D1 logs) |
| `--test dsp_fixtures`, `audio_fixtures`, `pitch_fixtures`, `path_exercises`, `parity_midi`, `parity_store` | 1, 29 (4 ignored), 8, 12, 9 passed; 0 failed |
| `npm run detect:check` | 1,653 gated metrics: 0 worse, 0 better, 0 missing |
| 21 mutations of the grid rules | every one fails at least one test (20 in `yames-fw-grid-mutants`, the off-beat cap in `yames-fw-grid-hist`) |
| the plain 3-3-2 test on 63f775c9 | fails there, as it should |

No TypeScript was touched, so no tsc or vitest run. Not run: Playwright, the end-to-end tools journey,
anything on Windows. No baseline, model switch or prompt was touched.

The rest of the mutation list: window symmetric -> the lone-sextuplet and ahead-of-the-click tests; early
side widened -> `one_note_a_beat_well_ahead_of_the_click_is_not_widened_into_a_quarter`; quarter click only
and one-beat gaps only -> the tempo sweep (and the half-note release); no release ->
`two_bars_back_on_the_click_release_a_finer_lock_and_it_can_return`,
`two_bars_on_the_and_release_a_sixteenth_lock_to_eighths`, `half_notes_on_the_click_release_a_finer_lock`;
release to quarters only -> the "and" test; to any smaller divisor ->
`a_note_on_the_e_does_not_release_sixteenths_to_triplets`; on any gaps ->
`an_offbeat_figure_a_bar_of_quarters_and_a_bar_of_eighths_keep_their_lock`; history kept -> the two-bars
test; no 16th cap -> `at_the_fastest_click_a_note_on_the_e_is_not_a_late_quarter`; click ignored -> the
lone-sextuplet test; no off-beat cap -> `a_player_can_move_from_quarters_to_offbeats_at_a_fast_tempo`.

## Audio callback and engine lines (for the audio-engine review)

`src-tauri/src/engine.rs`, all removals, line numbers as on fixwave ee3b999c: 24-66 (`AlsaPlaybackQueue`),
6213-6214 (`acoustic_tempo`), 6686-6692 (`alsa_queue`, the first `set_rhythm_output_lead`, the
`_presentation_lead` parameter of `render`), 6740-6744 (the per-buffer `alsa_queue.lead` and
`set_rhythm_output_lead`), 8648-8660 (the timestamp read in the cpal data closure), 8682-8685 (the Android
wrapper), 9491-9508 (the ALSA test). `git diff bac9df9a fw-grid -- src-tauri/src/engine.rs` shows only the
Songs clock (`song_buffer_ns`, `song_position`). `onset.rs`'s detector thread: the `emit` closure is
`emitting_attacks(detection_delay_ns, ...)`, one subtraction per onset, no atomic load any more.

## Traded (base to final, inside raw lag 30 to 85 ms)

- 16ths over a quarter click at 160, 180, 200 BPM on a 60 to 85 ms rig: 39, 67, 86% right to 0, 0, 14%. On a
  30 to 55 ms rig the same playing went from 0 to 50, 44, 39%.
- Sextuplets at 100 to 160 BPM on a 60 to 85 ms rig: 22, 66, 94, 61% to 0, 0, 20, 33%; at 180 and 200 on a 30
  to 55 ms rig: 47, 59% to 31, 17%. Elsewhere up (30 to 55 ms rig, 60 to 160 BPM: 0 to 17% became 33 to 100%).
- Gallop over a quarter click at 160 to 200 BPM on a 60 to 85 ms rig: 39, 61, 87% to 0, 0, 13% (the gallop
  is under 35% right in every version at every other tempo and band but two).
- Gallop over a 16th click, 60 to 160 BPM, 30 to 55 ms rig: 77 to 88% to 11 to 45% (table above). Over an
  eighth click the same in a smaller measure.
- One note a beat on the second sextuplet alone, after the click, at 180 BPM and up: reads as a late quarter.
  (One note a beat on the "e" alone at 180 BPM is 22% right on a 30 to 55 ms rig, the same as Astra's version;
  base: 0%.)
- Quarters, three bars of 16ths, quarters: where base never locked the 16ths at all it was "right" for the
  quarters by standing still (about 73% in single cells); final follows there and back and is right for 58 to
  73% on average against base's 0 to 32%.
- Linux: no measured output queue (see `5ceb93c3`).

All but the 16th-click gallop are the same mechanism: before, a fine grid locked where the rig's lag happened
to be one whole grid step. No fixed shift keeps both those cells and the ones gained; a second alignment
tried as a fallback kept them and raised false locks on random playing from 34 to 51% (variant `c2`, not
kept).

## Left of findings 30, 31, 32

- **30** (a late note read as a finer grid). One note a beat or every two beats, any click: gone up to a stamp
  about 86 ms after the click from 150 BPM up (the 62 ms floor plus the delay), about 90 at 140 and about 100
  at 120 and under. Past that it is sextuplets, then 16ths, as before (a player really dragging by a 16th on
  a loose rig). **Eighths** heard 65 to 85 ms late at 180 and 200 BPM still read as sextuplets (every
  version). Notes sparser than every two beats are not covered.
- **31** (off-beat only against late). Decided by distance alone. Off-beat eighths alone: right up to about
  60 ms of raw lag at every tempo (was 40), then unlocked, then triplets. A lone "e" or a lone second
  sextuplet: right only on a tight rig, and above about 170 BPM the second sextuplet after the click is read
  as a late quarter by design. A figure on the "a" through a loose rig is unlocked or sextuplets, not
  quarters.
- **32** (a lock is never dropped). Dropped in one case: eight notes in a row, one or two beats apart, all on
  a coarser grid the lock contains (quarters, or the "and" under a 16th lock), any click. Not handled: 16ths
  to straight eighths (not one note a beat); a player who stops or noodles; the two bars before the release
  are scored on the finer grid; near the window's edge one note outside it keeps the lock.

## Left for the owner or a later leg

1. **Your word on keeping the shift.** To go back to the pre-Astra clock and keep everything else: in
   `timing.rs`, `rhythm_inference.push_onset(onset.rhythm_ts_ns.unwrap_or(onset.ts_ns))` becomes
   `push_onset(onset.ts_ns)`, and `LATE_QUARTER_FLOOR_NS` 62 becomes 86. Dense rhythms are then exactly
   pre-Astra (the "Traded" list empties, and so do the gains).
2. **Use the cached per-device lag in place of the fixed 24.5 ms when there is one.** It is the only change
   that makes 16ths lock on a 60 to 85 ms rig at ordinary tempos (0% in every version today).
3. **The gallop locks eighths** (0.667 over the 0.65 bar): prefer the finer grid when it holds every note and
   the coarser one leaves a third out. It touches the alternating 8ths/triplets fixtures, so it needs its own
   leg.
4. A guitar test at 120 and 160 BPM on the Windows interface: quarters, eighths, 16ths over a quarter click,
   and the "Tracking" chip for each.
5. The probe does not yet cover swing, tempo ramps, audio for clicks 2 and 4, or more than 8 random sequences.
6. Pre-existing, seen while here: `refit` counts its 4-refit hysteresis per loop pass, not per note (about
   20 ms); a tempo change mid-window is read against the new beat.
