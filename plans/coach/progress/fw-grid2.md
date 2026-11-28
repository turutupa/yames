# fw-grid2: the grid uses the rig's cached lag, the gallop locks sixteenths

Branch `fw-grid2` from `fw-grid` 2ef206f6. Leg of the fix wave, 2026-11-28. Follows `fw-grid.md` ("Left for the
owner", items 2 and 3, on the relay's decision) and the four findings of fw-grid's final read
(`/tmp/fw-grid-final-review.md`). Nothing here is merged by this leg.

## For the owner, in plain words

- **On a rig the app has measured before, eighths, triplets, 16ths, sextuplets and off-beat eighths now lock at
  every tempo, whatever the rig's delay up to 100 ms.** On the loose rig (60 to 85 ms behind the click, the DGX's)
  every earlier version read them right 0 to 39% of the time; with the stored delay it is 100%. The app has stored
  that delay all along (the calibration cache: one number per instrument and input, written after the first 16
  notes it scores in a session); until now only scoring used it.
- **Without a stored delay nothing got worse, and a gallop locks 16ths more often.** Case by case over the whole
  probe (39,075 cases), not one is scored worse than fw-grid; 1,344 are better (gallops, and a player moving from
  quarters to 16ths is followed a little sooner). A first session on a new interface is otherwise the old
  behaviour; the gain starts with the second.
- **A stored delay that is wrong does not stay.** The app drops it for the session, and goes back to the old
  behaviour, when the notes you play keep arriving well before it says they should, or when it turns plain
  quarters or eighths into something finer. What that costs is the time it takes to notice: about four bars of
  eighths, three or four of a figure the delay had pushed off every grid, six of half notes. After that it is as
  if there had been none. One case it cannot notice: a delay stored 45 ms or more too high, in a session where you play
  nothing but one note a beat on the "e" or the second sextuplet from the first note on.
- **A stored delay that is a little off still helps.** 10 ms off either way, on the loose rig: quarters,
  eighths, triplets, 16ths, 3-3-2 and off-beat eighths are still 100% at every tempo. Sextuplets are not from
  180 BPM (37 to 92%, where 10 ms is most of the room a note has). The stored figure comes from your first 16
  scored notes of a session, which are the warm-up; that is the weak point now, and it is on the scoring side,
  not touched here.
- **The gallop (an eighth and two 16ths) locks 16ths over a 16th click, and most of the time over a quarter
  click with a stored delay.** Over a 16th click the step back fw-grid reported is gone (on a 30 to 55 ms rig 11
  to 45% right became 43 to 100%, and 100% with a stored delay). Over a quarter click with a stored delay it is
  83% right (20% in fw-grid): right at 60, 80, 120, 160, 180 and 200 BPM, wrong at 100, and at 140 on one of the
  three sounds. Without a stored delay it is 37%, and close to nothing on a loose rig. What is left is not the
  grid: when eighths lock first, the detector is told to expect eighths and stops hearing the third note of each
  beat, so the grid never sees what would change its mind. That is a change to the onset detector's refractory,
  which needs the detection bench and an audio review; it is written up below and not done.
- **A finer grid is now let go when the playing goes plain.** Three bars of eighths after 16ths, with not one
  note between them, and the lock is eighths. Before, it stayed on 16ths for the rest of the session and two
  positions a beat were scored as missed.
- **Random playing false-locks as often as before.** 208 of 600 runs without a stored delay, the same 208 as
  fw-grid. With one, the count depends only on where the first note falls (see "Random playing"); on random
  playing that starts anywhere it is 514 of 2,400 against 609 without.
- **The audio callback and the engine are not touched.** Everything is in `timing.rs`, on the analysis thread.

## What the calibration cache is, and why nothing is counted twice

- **What it holds.** `calibration_cache.rs`: per `(instrument, input device name)`, the matcher's running
  calibration at the moment 16 real notes have been matched in a session (`on_calibration_converged`, once a
  session), kept 30 days. The running calibration is the median of the last 16 `stamp - tick` over matched
  notes. For a player on the click that is the rig's whole raw lag: the detector's delay (24.5 ms), the input
  buffer and poll, the interface, and the output latency the engine does not know. It also holds the player's
  own lean. It is what `fw-grid.md` called raw lag, measured by the app.
- **Where it went before.** `start_evaluation` reads it into `initial_calibration_offset_ms`; the analysis loop
  seeds the matcher's median with it (so the first beat is judged against the learned lag) and the schedule
  scorer (`with_calibration_seed`). The rhythm grid used none of it.
- **Where it goes now.** The same value also makes a `GridLag`. The grid reads an acoustic note at `stamp -
  cached lag` where it read it at `stamp - 24.5 ms`. In place of, never on top: `lag_ns` is
  `max(cached, detector delay)`.
- **Scoring.** Untouched. The matcher still compares the stamp with the tick moved by its own running
  calibration. `GridLag` is read in four places of the loop (the note pushed to the inference, the two restarts,
  the matched note's offset handed in) and written to nothing the matcher reads. MIDI and injected onsets
  (`rhythm_ts_ns` `None`) are read on their stamp as before.

## What keeps a wrong cache from costing more than none

Taking too much off is worse than taking too little: a note moved ahead of the click is what no rig does, and no
rule reads it (the late-quarter window has no early side, on purpose).

| Guard | What it is | Why |
|---|---|---|
| Lower bound | never under the detector's delay | a cache below it is the fallback |
| Upper bound | over 100 ms, negative or not a number: not used | the loosest rig measured is 84 ms; no rig is under about 30, so a cache in use is at most 70 ms too high, inside the matcher's 80 ms window, where a note on the click can still be measured |
| The matcher's notes (`disagrees_with`) | the last 48 matched `stamp - tick`; given up when there are 24, half of them within 20 ms of their median, and the median is 5 ms past half-way from the cache to the detector's delay; only when the cache is 25 ms or more over the delay; never when the notes sit over the cache | the session says the fallback is the nearer clock. Not the 16-note running calibration: a player who spreads 20 ms walks that 15 ms off within minutes (the detection review's simulation: a right cache lost in 74% of sessions at that spread; now 0 to 1%) |
| The window, a finer lock (`reads_coarser_on_a_later_clock`) | a finer grid is locked, and the same 24 notes read on the fallback's clock are quarters or eighths (or a coarser grid with notes on the click) that fit as well, four notes running | a cache too high by a step of a fine grid locks that grid, and the matcher, scoring it, measures the cache back: quarters 55 ms early at 200 BPM are sextuplets |
| The window, no lock (`fits_only_on_a_later_clock`) | nothing is locked, and on the fallback's clock the notes fit a grid seven in eight, four notes running | a figure never on the click (off-beat eighths) moved off every grid is never matched, so the matcher can say nothing |

Given up is for the session. The notes in the window move to the fallback's clock and a lock made on the cache's
is let go (`restart_on_a_later_clock`); a lock is never dropped otherwise, so one made on the wrong clock would
outlive it. The matcher's give-up happens in the middle of a scoring pass; its restart waits for the pass to end.

## The measurement

`src-tauri/tests/grid_probe.rs`, as in fw-grid, plus: `GRID_PROBE_CAL=exact` (a cache entry equal to the rig's raw
lag) or a number of ms it is wrong by; random playing that starts anywhere in the first beat (`noodle-free`, four
sequences a tempo and source); `grid_probe_trace` (one case, note by note). The cache goes through the real
`GridLag`; the matcher that feeds it is modelled in the probe (`Rig::hear`), since the matcher runs only in the
live loop. `scripts/grid-probe-compare.py` counts cases better, same and worse between two outputs.

    GRID_PROBE_CAL=exact GRID_PROBE_SHIFT=delay GRID_PROBE_OUT=<file> cargo test --release --test grid_probe -- --ignored

Outputs: `/home/dgx-personal/projects/.fw-grid2/probe-base-none.txt` (fw-grid's inference under today's probe;
its lines are fw-grid's own `probe-final.txt`, byte for byte, plus the new random sequences),
`probe-t-none.txt`, `probe-t-exact.txt`, `probe-t-10.txt`, `probe-t--10.txt`, `probe-t-30.txt`, `probe-t-45.txt`
(this branch at b9ecb370, which is the code of the final commit).

Each cell: fw-grid / this branch with no cache entry / with an exact one. Percent of the playing scored on the
right grid, `audio` layer, quarter click, averaged over the band's raw lags and the three sources. From 105 ms
the cache is over its bound and not used.

```
bpm  | lag   0-25  | lag  30-55  | lag  60-85  | lag  90-100 | lag 105-120

quarters
60   | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100
80   | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100
100  | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 |  25  25  25
120  | 100 100 100 | 100 100 100 | 100 100 100 |  94  94 100 |   4   4   4
140  | 100 100 100 | 100 100 100 | 100 100 100 |  29  29 100 |  21  21  21
160  | 100 100 100 | 100 100 100 | 100 100 100 |  33  33 100 |   0   0   0
180  | 100 100 100 | 100 100 100 | 100 100 100 |  29  29 100 |   0   0   0
200  | 100 100 100 | 100 100 100 | 100 100 100 |  11  11 100 |   0   0   0

half notes
60   | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100
80   | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100
100  | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 |  33  33  33
120  | 100 100 100 | 100 100 100 | 100 100 100 | 100 100 100 |  15  15  15
140  | 100 100 100 | 100 100 100 | 100 100 100 |  38  38 100 |  31  31  31
160  | 100 100 100 | 100 100 100 |  95  95 100 |  38  38 100 |  13  13  13
180  | 100 100 100 | 100 100 100 | 100 100 100 |  43  43 100 |   7   7   7
200  | 100 100 100 | 100 100 100 | 100 100 100 |  28  28 100 |   7   7   7

8ths
60   | 100 100 100 | 100 100 100 |  27  27 100 |   0   0 100 |   0   0   0
80   | 100 100 100 |  99 100 100 |  26  26 100 |   0   0 100 |   0   0   0
100  | 100 100 100 | 100 100 100 |  28  28 100 |   0   0 100 |   0   0   0
120  | 100 100 100 | 100 100 100 |  29  29 100 |   0   0 100 |   0   0   0
140  |  94  94  94 | 100 100 100 |  26  26 100 |   0   0 100 |   0   0   0
160  | 100 100 100 | 100 100 100 |  17  17 100 |   0   0 100 |   0   0   0
180  | 100 100 100 | 100 100 100 |   0   0 100 |   0   0 100 |   0   0   0
200  | 100 100 100 |  90  90 100 |   0   0 100 |   0   0 100 |   0   0   0

triplets
60   | 100 100 100 | 100 100 100 |  30  30 100 |   0   0 100 |   0   0   0
80   | 100 100 100 | 100 100 100 |  33  33 100 |   0   0 100 |   0   0   0
100  | 100 100 100 | 100 100 100 |  27  27 100 |   0   0 100 |   0   0   0
120  | 100 100 100 | 100 100 100 |   0   0 100 |   0   0 100 |   0   0   0
140  | 100 100 100 |  81  81 100 |   0   0 100 |   0   0 100 |   0   0   0
160  |  94  94  94 |  65  65 100 |   0   0 100 |   0   0 100 |   0   0   0
180  |  78  78  78 |  67  67 100 |   0   0 100 |   0   0 100 |  42  42  42
200  |  67  67  67 |  60  60 100 |   0   0 100 |   0   0 100 |  93  93  93

16ths
60   | 100 100 100 | 100 100 100 |  22  22 100 |   0   0 100 |   0   0   0
80   | 100 100 100 | 100 100 100 |  22  22 100 |   0   0 100 |   0   0   0
100  | 100 100 100 |  81  81 100 |   0   0 100 |   0   0 100 |   0   0   0
120  | 100 100 100 |  64  64 100 |   0   0 100 |   0   0 100 |   8   8   8
140  |  83  83  83 |  60  60 100 |   0   0 100 |   0   0 100 |  58  58  58
160  |  72  72  72 |  50  50 100 |   0   0 100 |  11  11 100 | 100 100 100
180  |  67  67  67 |  44  44 100 |   0   0 100 |  67  67 100 | 100 100 100
200  |  64  64  64 |  39  39 100 |  14  14 100 | 100 100 100 |  58  58  58

sextuplets
60   | 100 100 100 | 100 100 100 |   0   0 100 |   0   0 100 |   0   0   0
80   |  89  89  89 |  81  81 100 |   0   0 100 |   0   0 100 |   0   0   0
100  |  72  72  72 |  50  50 100 |   0   0 100 |   0   0 100 |  83  83  83
120  |  66  66  66 |  48  48 100 |   0   0 100 |  66  66 100 |  99  99  99
140  |  53  53  53 |  33  33 100 |  20  20 100 | 100 100 100 |  42  42  42
160  |  50  50  50 |  33  33 100 |  33  33 100 |  89  89 100 |   0   0   0
180  |  50  50  50 |  31  31 100 |  64  64  99 |  30  30 100 |   0   0   0
200  |  43  43  43 |  17  17 100 |  60  60 100 |   0   0 100 |  40  40  40

3-3-2
60   | 100 100 100 | 100 100 100 |  39  39 100 |   0   0 100 |   0   0   0
80   | 100 100 100 | 100 100 100 |  28  28 100 |   0   0 100 |   0   0   0
100  | 100 100 100 | 100 100 100 |  14  14 100 |   0   0 100 |   0   0   0
120  | 100 100 100 | 100 100 100 |  27  27 100 |   0   0 100 |   0   0   0
140  | 100 100 100 | 100 100 100 |  28  28 100 |   0   0 100 |   0   0   0
160  | 100 100 100 | 100 100 100 |  17  17 100 |   0   0 100 |   0   0   0
180  | 100 100 100 |  98  98 100 |   0   0 100 |   0   0 100 |   0   0   0
200  | 100 100 100 |  88  88 100 |   0   0 100 |   0   0 100 |   0   0   0

off-beat 8ths only
60   | 100 100 100 | 100 100 100 |  28  28 100 |   0   0 100 |   0   0   0
80   | 100 100 100 | 100 100 100 |  22  22 100 |   0   0 100 |   0   0   0
100  | 100 100 100 | 100 100 100 |  16  16 100 |   0   0 100 |   0   0   0
120  | 100 100 100 | 100 100 100 |  22  22 100 |   0   0 100 |   0   0   0
140  | 100 100 100 | 100 100 100 |  27  27 100 |   0   0 100 |   0   0   0
160  | 100 100 100 | 100 100 100 |  11  11 100 |   0   0 100 |   0   0   0
180  | 100 100 100 |  99  99 100 |   0   0 100 |   0   0 100 |   0   0   0
200  | 100 100 100 |  94  94 100 |   0   0 100 |   0   0 100 |   0   0   0

gallop (an eighth and two 16ths) over a quarter click
60   |   0 100 100 |   2 100 100 |  11  22 100 |   0   0 100 |   0   0   0
80   |  89 100 100 |  98 100 100 |  13  13 100 |   0   0 100 |   0   0   0
100  |   0   0   0 |   1   6   0 |   0   0   0 |   0   0   0 |   0   0   0
120  |  28  89  89 |  22  67 100 |   0   0 100 |   0   0 100 |   0   0   0
140  |   0  39  39 |   0  28  67 |   0   0  67 |   0   0  67 |  47  48  48
160  |  28  72  72 |   6  39 100 |   0   0 100 |  11  11 100 | 100 100 100
180  |  22  44  44 |  33  44 100 |   0   0 100 |  56  56 100 | 100 100 100
200  |  13  50  50 |  13  35 100 |  13  13 100 |  95  95 100 |  58  58  58

one note a beat on the "e"
60   | 100 100 100 | 100 100 100 |  39  39 100 |   0   0 100 |   0   0   0
80   | 100 100 100 |  83  83 100 |   0   0 100 |   0   0 100 |   0   0   0
100  | 100 100 100 |  35  37 100 |   0   0 100 |   0   0 100 |   0   0   0
120  |  83  83  83 |  41  41 100 |   0   0 100 |   0   0 100 |   0   0   0
140  |  79  79  79 |  22  22 100 |   0   0 100 |   0   0  74 |   0   0   0
160  |  62  62  62 |  17  28 100 |   0   0  94 |   0   0   0 |   0   0   0
180  |  43  43  43 |  22  28 100 |   0   0  77 |   0   0   0 |   0   0   0
200  |  43  43  43 |  22  22 100 |   0   0  59 |   0   0   0 |   0   0   0

one note a beat on the second sextuplet
60   | 100 100 100 | 100 100 100 |   0   0 100 |   0   0 100 |   0   0   0
80   |  78  78  78 |  74  74 100 |   0   0 100 |   0   0 100 |   0   0   0
100  |  67  67  67 |  58  58 100 |   0   0 100 |   0   0 100 |   0   0   0
120  |  28  28  28 |  39  39  86 |   0   0  69 |   0   0  72 |   0   0   0
140  |  33  33  33 |  22  22 100 |   0   0 100 |   0   0 100 |   0   0   0
160  |  17  17  17 |  22  22  98 |   0   0  98 |   0   0  98 |   0   0   0
180  |   0   0   0 |   0   0   0 |   0   0   0 |   0   0   0 |   0   0   0
200  |   0   0   0 |   0   0   0 |   0   0   0 |   0   0   0 |   0   0   0

quarters, three bars of 16ths, quarters
60   |  59  63  63 |  59  64  63 |  71  71  63 |  73  73  63 |  24  24  24
80   |  62  66  66 |  62  66  66 |  72  72  66 |  73  73  66 |  14  14  14
100  |  60  65  65 |  58  63  65 |  71  71  65 |  73  73  65 |  12  12  12
120  |  62  65  65 |  63  65  67 |  71  71  67 |  49  49  67 |   0   0   0
140  |  61  64  64 |  59  62  68 |  71  71  67 |   8   8  67 |  12  12  12
160  |  59  63  63 |  60  62  66 |  64  64  66 |   0   0  65 |  27  27  27
180  |  63  64  64 |  59  62  68 |  68  68  67 |  16  16  67 |  25  26  26
200  |  60  62  61 |  61  62  65 |  73  73  64 |  24  24  64 |  11  12  12

gallop over a 16th click (`ts` layer)
60   |  17 100 100 |  45 100 100 |  96 100 100 | 100 100 100 | 100 100 100
80   |  30 100 100 |  42 100 100 |  96 100 100 | 100 100 100 | 100 100 100
100  |  28 100 100 |  36  91 100 |  96  96 100 | 100 100 100 |  48  48  48
120  |  10  84  84 |  12  64 100 |  94  94 100 |  68  68 100 |   5   5   5
140  |   3  74  74 |  11  58 100 |  86  86 100 |   7   7 100 |  60  60  60
160  |  28  70  70 |  19  53 100 |  72  72 100 |  44  44 100 | 100 100 100
180  |  18  60  60 |  20  43 100 |  50  50 100 |  84  84 100 |  98  98  98
200  |  25  59  59 |  40  59 100 |  61  61 100 | 100 100 100 |  76  76  76
```

**No cache against fw-grid, every case** (`grid-probe-compare.py`, raw lags 0 to 120): worse 0 in every layer,
click and rhythm. Better: gallop (audio 107 of 600; `ts` click 1: 89, click 2: 53, click 4: 224 of 800), quarters
to 16ths and back (188 audio; 165 to 227 a click in `ts`), sextuplets over a 16th click (52), eighths (4 audio,
21 `ts`), one note a beat on the "e" (5 audio, 8 a click), off-beat eighths (2 a click, the wider release), 16ths
(1). The three D1 logs are unchanged.

**A cache that is wrong**, against none. Cells: none / 10 ms too high / 10 ms too low / 30 too high / 45 too high.
In the 60-85 band a cache 30 or 45 too high is partly over the 100 ms bound, and then not used.

```
bpm  |     lag  30-55      |     lag  60-85     

quarters
60   | 100 100 100 100 100 | 100 100 100 100 100
80   | 100 100 100 100 100 | 100 100 100 100 100
100  | 100 100 100 100 100 | 100 100 100 100 100
120  | 100 100 100 100 100 | 100 100 100 100 100
140  | 100 100 100 100 100 | 100 100 100 100 100
160  | 100 100 100 100 100 | 100 100 100 100 100
180  | 100 100 100 100 100 | 100 100 100 100 100
200  | 100 100 100 100 100 | 100 100 100 100 100

8ths
60   | 100 100 100 100  98 |  27 100 100  50  27
80   | 100 100 100 100 100 |  26 100 100  50  26
100  | 100 100 100 100  98 |  28 100 100  50  28
120  | 100 100 100 100 100 |  29 100 100  50  29
140  | 100 100 100 100 100 |  26 100 100  44  26
160  | 100 100 100 100  97 |  17 100 100  50  17
180  | 100 100 100 100  96 |   0 100 100  50   0
200  |  90 100 100  59  83 |   0 100 100   0   0

triplets
60   | 100 100 100 100  94 |  30 100 100  50  30
80   | 100 100 100 100  95 |  33 100 100  50  33
100  | 100 100 100 100  97 |  27 100 100  50  27
120  | 100 100 100 100  90 |   0 100 100  50   0
140  |  81 100 100  76  76 |   0 100 100   0   0
160  |  65 100 100  32  61 |   0 100 100   0   0
180  |  67 100 100  61  67 |   0 100 100   0   0
200  |  60 100 100  33  49 |   0 100 100   0   0

16ths
60   | 100 100 100 100  99 |  22 100 100  50  22
80   | 100 100 100 100  91 |  22 100 100  50  22
100  |  81 100 100  89  78 |   0 100 100  17   0
120  |  64 100 100  58  58 |   0 100 100   0   0
140  |  60 100 100  44  47 |   0 100 100   0   0
160  |  50 100 100  39  38 |   0 100 100   0   0
180  |  44 100 100  39  39 |   0 100 100   0   0
200  |  39 100 100  24  24 |  14 100 100  14  14

sextuplets
60   | 100 100 100 100  93 |   0 100 100  50   0
80   |  81 100 100  62  59 |   0 100 100   0   0
100  |  50 100 100  50  44 |   0 100 100   0   0
120  |  48 100 100  40  35 |   0 100 100   0   0
140  |  33 100 100  15  22 |  20 100 100  20  20
160  |  33 100  96  14  27 |  33 100  95  33  33
180  |  31  71  63   8  58 |  64  92  81  50  64
200  |  17  44  37   0 100 |  60  52  40  33  60

3-3-2
60   | 100 100 100 100  86 |  39 100 100  50  39
80   | 100 100 100 100  82 |  28 100 100  50  28
100  | 100 100 100 100  86 |  14 100 100  50  14
120  | 100 100 100 100  86 |  27 100 100  50  27
140  | 100 100 100 100  88 |  28 100 100  50  28
160  | 100 100 100 100  84 |  17 100 100  50  17
180  |  98 100 100 100  86 |   0 100 100  50   0
200  |  88 100 100   6  74 |   0 100 100   0   0

off-beat 8ths only
60   | 100 100 100 100 100 |  28 100 100  50  28
80   | 100 100 100 100  94 |  22 100 100  50  22
100  | 100 100 100 100  98 |  16 100 100  50  16
120  | 100 100 100 100  98 |  22 100 100  50  22
140  | 100 100 100 100  98 |  27 100 100  50  27
160  | 100 100 100 100 100 |  11 100 100  50  11
180  |  99 100 100 100  89 |   0 100 100  50   0
200  |  94 100 100  83  76 |   0 100 100   0   0

half notes
60   | 100 100 100 100 100 | 100 100 100 100 100
80   | 100 100 100 100 100 | 100 100 100 100 100
100  | 100 100 100 100 100 | 100 100 100 100 100
120  | 100 100 100 100 100 | 100 100 100 100 100
140  | 100 100 100 100 100 | 100 100 100 100 100
160  | 100 100 100 100 100 |  95 100 100  95  95
180  | 100 100 100 100  88 | 100 100 100 100 100
200  | 100 100 100 100  88 | 100 100 100 100 100
```

Cases worse than none at raw lags 30 to 100, audio, of 360 a rhythm: 10 ms high: sextuplets 14, the rest of the
eight above 0. 10 ms low: sextuplets 17, the rest 0. 30 high: eighths 8, 16ths 15, triplets 19, sextuplets 43,
3-3-2 16, off-beat eighths 4, quarters and half notes 0. 45 high: eighths 8, 16ths 19, triplets 16, sextuplets
17, 3-3-2 142, off-beat eighths 10, half notes 24, quarters 0. The means move by under 6 points; these are the
bars before the cache is given up. (Mean right at lags 30 to 100, none / exact / 10 high / 10 low: 16ths 34 /
100 / 90 / 100, eighths 47 / 100 / 87 / 100, triplets 38 / 100 / 87 / 100, sextuplets 36 / 100 / 84 / 88; the
87s are the lags 90 to 100, where a cache 10 ms high is over the bound and not used.)

### Random playing

Any lock on random playing is a false one. Runs that end on a lock:

| | fw-grid | no cache | exact cache |
|---|---|---|---|
| the probe's original sequences (first note on the first click), audio | 208 of 600 | 208 | 298 |
| the same at raw lag 25, where fw-grid's own shift is exact | 15 of 24 | 15 | 14 |
| sequences that start anywhere, audio | 609 of 2,400 | 609 | 514 |
| sequences that start anywhere, `ts` | 731 of 2,400 | 731 | 684 |

The original sequences start on the click, so on the one clock that takes the lag off exactly, every run begins
with a note on the grid, and those false-lock more: fw-grid does it at raw lag 25 to 35 (15 of 24). A right cache
puts every rig on that clock, so the same 24 sequences are counted at every lag: 298 is 14 of 24, many times
over. On sequences with no such phase there is no excess. Seen on the way, and not explained: how often
fw-grid false-locks random playing depends on the phase it reads it at (12 to 44 of 96 by raw lag), more at raw
lag 5 to 15, 10 ms early (24 to 44), than at 25 to 50 (12 to 26). A cache 10 ms too high puts every rig on that
early phase: 730 of 2,400 audio runs against 609, and fw-grid's own 24 to 37 of 96 at those lags.

## Per change

| Change | Verdict | What and why |
|---|---|---|
| The grid reads a note at the rig's cached lag (`GridLag`) | **FIXED** (fw-grid item 2) | Was: 24.5 ms off every stamp, whatever the rig. On a 60 to 85 ms rig that left notes 35 to 60 ms late: 0% on dense rhythms. Now the cached lag where there is a plausible one, the 24.5 ms as the fallback. Guards above. |
| A figure on a finer grid (in `smallest_that_fits`) | **FIXED in the grid, LEFT in the detector** (item 3) | Was: "smallest divisor that fits" took the gallop for eighths (two notes in three, 0.667 over the 0.65 bar). Now, when the grid picked holds three notes in four at most, the pick moves to the first grid at most twice as fine that holds seven in eight. Twice as fine is what keeps the alternating 8ths/triplets fixtures where they were (goldens unchanged): sextuplets, the grid that holds both, is three times the eighths. Two more conditions of the first cut (no long run on the coarser grid; not for one note a beat) went when mutation runs showed nothing needed them, and the first of them was what kept a gallop's first eight heard notes on eighths. What is left is under "Left". |
| A finer lock let go when a window has gone plain | **FIXED** (finding 32, another case of it; from the detection review) | Was: 16ths, then eighths, stayed on 16ths for good (the eighths fit the 16th grid as well as the 16ths did). Now 24 notes in a row all on one coarser grid the lock contains move the lock there. It is also what undoes the figure rule's one risk: two stray notes among a player's first eight. Probe: no case moved. |
| A release onto a grid the lock does not contain (final read, 4) | **FIXED** | Two bars of one note a beat on a coarser grid release a finer lock; since 2da78c00 only onto a divisor of the lock, which lost the rescue of off-beat eighths wrongly locked as triplets. Now also onto any coarser grid when none of the eight notes is on the locked grid. Random playing: unchanged (208, 972). |
| fw-grid.md's tables (final read, 1) | **FIXED** | Regenerated from `probe-final.txt`: one cell differed (q-16-q, 120 BPM, 90-120: 21, was 22). The "e alone at 180" trade line said 22 to 17%; it is 22, the same as Astra's. |
| `refit`'s comment on the click's subdivision (final read, 2) | **FIXED** | It said the click does not come into the late-quarter rule; a click that sounds a position inside the late floor lowers it. |
| The every-tempo test's 53/56/59 ms (final read, 3) | **FIXED** | Put back (it had been narrowed to 57 to 59); it passes. |
| `refit` | **KEPT, refactored** | The pick is now `smallest_that_fits`, so one window can be read against two clocks. No-cache output byte-identical to fw-grid before the figure rule went in (probe run `a`). |
| The probe | **EXTENDED** | `GRID_PROBE_CAL`, random playing with no preferred phase, a note-by-note trace, `grid-probe-compare.py`, `--bands` for the bands table. Its lines for the 13 original rhythms without a cache are byte-identical to fw-grid's when run on fw-grid's inference. |

## Reviews

- **Code (Opus, medium), on 90690aee, then three re-reads.** Found: the matcher's give-up cleared the lock in
  the middle of a scoring pass (the rest of that beat's invented positions were skipped and their notes came back
  as extras): now deferred, with a live test; a give-up that moves nothing still cleared the lock (MIDI sessions,
  a cache under the delay): fixed; a test that passed through a different rule than its comment named: rewritten,
  one live test per rule; an unused variable; three comments. Second re-read: the mid-pass test could not fail on
  its mutant (the give-up fell on a pass with nothing left to score): it now runs with none to three notes
  rested, and fails on the mutant. Third, on the simplified figure rule and the plain-window release: no blocker,
  nothing to fix, nits taken. No blocker at any read.
- **Detection (Fable, medium), on 46aa9f02, then three re-reads.** MUST FIX: the first give-up rule (the 16-note
  calibration more than 15 ms from the cache, either side) would drop a right cache for most human players
  within minutes, and for anyone who noodled; and dropped a cache that was too low for one lower still. Replaced
  (the table above). SHOULD FIX: off-beat eighths locked as triplets under a too-high cache stayed all session:
  the plain reading (quarters, eighths, the "and" alone) now overrules. Second read: a player leaning 15 ms ahead
  on a loose rig still lost a right cache in 19 to 74% of sessions: 24 notes and a 5 ms margin (now 0 to 12%, 1%
  at an ordinary 20 ms spread), and no give-up on a tight rig. Third read: nothing left to fix. Fourth, on the
  simplified figure rule: fine in the data (no case worse), with one case the probe lacks: eighths with two stray
  notes on 16th positions among the first eight lock 16ths for good. Fixed by the plain-window release. Its
  simulation is its own (independent Gaussian offsets), not the probe.
- Not taken up, with reasons, under "Left".

## Tests, and what fails without each rule

Mutation run: job `yames-fw-grid2-gates-mut3` on b9ecb370 (`/home/dgx-personal/projects/.fw-grid2/mutate.py`, 62 rules
each broken in turn; `cargo test --lib timing::tests onset::tests` and `--test highbpm_fixtures` after each). 60 fail
at least one test. Two did not, and are accounted for under the table.

**The cached lag (`GridLag`)**

| Rule broken | A test that fails (of how many) |
|---|---|
| analyzer ignores the cache | `a_cache_that_makes_sixteenths_of_eighths_is_overruled_and_its_lock_with_it` (2) |
| cache on top of the delay | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` (5) |
| cache under the delay used | `the_grid_takes_a_plausible_cached_lag_off_in_place_of_the_detectors_delay` |
| no upper bound | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (2) |
| never given up | `a_cache_given_up_in_the_middle_of_a_beat_costs_that_beat_nothing` (3) |
| analyzer never asks | `the_matcher_gives_up_a_cache_the_sessions_notes_sit_well_under` |
| given up without a restart | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| overruled and the lock kept | none in that run: see below |
| analyzer never asks the window | `a_cache_that_turns_quarters_into_sextuplets_is_overruled` (5) |
| overruled by any coarser fit | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` |
| restart keeps the lock | `a_restart_on_a_later_clock_moves_the_window_and_lets_the_lock_go` |
| restart moves nothing | `a_restart_on_a_later_clock_moves_the_window_and_lets_the_lock_go` (2) |
| given up when over the cache too | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| given up though nearer the cache | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| midi gets the rig lag | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` (2) |
| given up comes back | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` (2) |
| negative cache used | `the_grid_takes_a_plausible_cached_lag_off_in_place_of_the_detectors_delay` |
| overruled by an off beat reading | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` |
| no coarser reading | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (4) |
| no fits only without | `notes_on_a_grid_only_without_the_cache_overrule_it_after_a_bar_of_it` (3) |
| overruled at the first fit | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (2) |
| the count never restarts | `notes_on_a_grid_only_without_the_cache_overrule_it_after_a_bar_of_it` |
| fits at the bar of a lock | `notes_on_a_grid_only_without_the_cache_overrule_it_after_a_bar_of_it` |
| a restart of nothing | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| restart in the middle of a pass | `a_cache_given_up_in_the_middle_of_a_beat_costs_that_beat_nothing` |
| a tight rig gives its cache up | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| noodling is evidence | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |
| one note is evidence | `a_cache_given_up_in_the_middle_of_a_beat_costs_that_beat_nothing` (2) |
| the evidence never forgets | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` (2) |
| overruled by plain readings only on the click | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (2) |
| no margin past half way | `a_cached_lag_is_given_up_when_the_sessions_notes_say_it_is_too_high` |

**The figure rule**

| Rule broken | A test that fails (of how many) |
|---|---|
| no figure rule | `a_gallop_locks_sixteenths_not_the_eighths_two_thirds_of_it_sit_on` (5) |
| any coarse fit | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (17) |
| any finer fit | `a_figure_is_not_read_on_a_grid_three_times_as_fine` (7) |
| only a finer grid that contains it | `beats_and_triplet_notes_with_the_odd_and_are_triplets` |
| any finer grid | `a_figure_is_not_read_on_a_grid_three_times_as_fine` (5) |

**The releases**

| Rule broken | A test that fails (of how many) |
|---|---|
| release only to divisors | `two_bars_on_the_and_release_a_wrong_triplet_lock_to_eighths` |
| release to any smaller | `a_dragged_note_on_the_e_half_off_its_grid_does_not_release_to_triplets` (2) |
| off the lock if any is | `a_dragged_note_on_the_e_half_off_its_grid_does_not_release_to_triplets` |
| no plain release | `a_finer_lock_is_let_go_when_a_whole_window_has_gone_plain` |
| plain after eight notes | none in that run: see below |
| plain if any note is | `a_dragged_note_on_the_e_half_off_its_grid_does_not_release_to_triplets` (32) |
| plain onto any coarser grid | `a_note_on_the_e_does_not_release_sixteenths_to_triplets` |

**fw-grid's rules, as they read now**

| Rule broken | A test that fails (of how many) |
|---|---|
| late floor | `one_note_a_beat_heard_late_on_the_d1_rig_stays_on_quarters` (3) |
| no release | `half_notes_on_the_click_release_a_finer_lock` (4) |
| attack identity | `one_note_a_beat_heard_late_on_the_d1_rig_stays_on_quarters` (2) |
| cap fifth | `a_lone_sextuplet_offbeat_locks_where_a_rig_cannot_explain_it` |
| threshold any sparse | `notes_on_a_grid_only_without_the_cache_overrule_it_after_a_bar_of_it` (2) |
| any gap is sparse | `a_three_three_two_figure_through_a_rig_is_not_one_note_a_beat` |
| no sparse window | `one_note_a_beat_heard_late_on_the_d1_rig_stays_on_quarters` (5) |
| no sparse threshold | `one_note_per_beat_under_load_does_not_lock_to_sixteenths` |
| symmetric window | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (3) |
| release to quarters only | `two_bars_on_the_and_release_a_sixteenth_lock_to_eighths` (2) |
| quarter click only | `one_note_a_beat_an_ordinary_lag_late_is_a_quarter_at_every_tempo` |
| emitter drops attack | `a_recorded_pluck_on_the_beat_and_a_sixth_either_side_locks_its_own_grid` |
| no sixteenth cap | `at_the_fastest_click_a_note_on_the_e_is_not_a_late_quarter` |
| release on any gaps | `a_finer_lock_is_let_go_when_a_whole_window_has_gone_plain` (2) |
| one beat gaps only | `half_notes_on_the_click_release_a_finer_lock` (2) |
| no drain | `two_bars_back_on_the_click_release_a_finer_lock_and_it_can_return` |
| floor ignores the click | `a_lone_sextuplet_offbeat_locks_where_a_rig_cannot_explain_it` |
| no offbeat cap | `a_player_can_move_from_quarters_to_offbeats_at_a_fast_tempo` (3) |
| widened early side | `a_finer_lock_the_fallback_clock_does_not_need_overrules_the_cache` (2) |

- *Overruled and the lock kept* (the window gives the cache up, the lock made on it stays): passed, because the
  new plain-window release let the wrong lock go 24 notes later, inside the test's 40 beats. The test now runs 14
  beats (`a_cache_that_makes_sixteenths_of_eighths_is_overruled_and_its_lock_with_it`) and fails on this mutant
  (job `yames-fw-grid2-g14`).
- *Plain after eight notes* (the plain-window release without waiting for a full window): equivalent. Under a lock
  the window is shorter than 24 only at the start of a session, when the lock is the smallest grid that fits and
  no coarser one can hold every note, or right after the eight-note release, whose notes are on the grid it
  released to. Left in: it says what the rule means.
- The mid-pass test (`a_cache_given_up_in_the_middle_of_a_beat_costs_that_beat_nothing`) does not observe the
  give-up itself (the loop exports nothing that shows it); it leans on the unit test of the rule's count and on
  this run, where restarting in the middle of a pass loses two sixteenths.
- `a_repeating_three_three_two_figure_retains_its_eighth_note_grid` still passes on pre-Astra code (fw-grid's note).
- Live tests take the loop's real time: the lib suite is 20 s longer than fw-grid's.

## Gates

| Gate | Result |
|---|---|
| `cargo test --lib` | 1,381 passed, 0 failed, 4 ignored (fw-grid: 1,356), on b9ecb370 and again on the final tree |
| `--test highbpm_fixtures` | 4 passed (goldens unchanged, the alternating 8ths/triplets fixtures included) |
| `--test dsp_fixtures`, `audio_fixtures`, `pitch_fixtures`, `path_exercises`, `parity_midi`, `parity_store` | 1, 29 (4 ignored), 8, 12 passed and both parity suites; 0 failed |
| `npm run detect:check` | 1,653 gated metrics: 0 worse, 0 better, 0 missing |
| Probe, no cache against fw-grid | 0 cases worse of 39,075; random playing 208 of 600, as fw-grid |
| Merged with fixwave d1b5e152 (a619a4d2, no conflict) | `cargo test --lib` 1,413 passed, 0 failed, 5 ignored; `highbpm_fixtures` 4 passed |

Jobs `yames-fw-grid2-gates-mut3` (gates and mutants on b9ecb370; the final commit adds one assertion and one
doc line to it) and `yames-fw-grid2-runs-t`. No TypeScript was touched, so no tsc or vitest. Not run: Playwright, anything on
Windows, a guitar. No baseline, model switch or prompt was touched.

## Audio callback and engine lines

None. `engine.rs`, `onset.rs`, `commands.rs` and `calibration_cache.rs` are unchanged (`git diff fw-grid fw-grid2
--stat`: `timing.rs`, `tests/grid_probe.rs`, two scripts, two write-ups). All of it runs on the analysis
thread: `GridLag` is one subtraction a note, a 48-entry buffer sorted once a matched note, and a second reading
of the 24-note window once a pass while a cache is in use.

## Left

1. **The gallop over a quarter click: the detector's refractory.** Trace (`GRID_PROBE_TRACE="gallop 1 80 10 0
   60" GRID_PROBE_CAL=exact`, on the first cut of the figure rule): before any lock the refractory is keyed to
   the quarter click and lets through the beat and, some beats, one other note; when what was heard reads as
   eighths, eighths lock; the refractory is then three quarters of an eighth (281 ms at 80 BPM), the 16th after
   the "and" comes 187 ms after it and is blocked, every beat, for good. The figure rule never sees the third
   note. With the rule as it is now the first lock is 16ths more often and the trap is entered less (83% right
   with a right cache), not removed: 100 BPM never gets out, and without a cache on a loose rig nothing does.
   The fix is in `RefractoryGate` (let a note half the locked interval after the last one through, as the ghost
   window lets later ones through, without moving the anchor); it changes what every locked player's detector
   emits, so it needs the detection bench and the audio review.
2. **How the cache is written.** Once a session, from the first 16 matched notes (the warm-up), with the
   player's lean in it. The grid now rides on it. A better figure (written at the end of a session from its
   steadiest stretch, or averaged over sessions) would lift the "10 ms off" columns to the "exact" one. And a
   pre-existing fault on the scoring side: a cache more than 80 ms from the truth can never be corrected, because
   the matcher seeded with it matches nothing.
3. **One note a beat on the "e" or the second triplet, with a right cache, can lose it** when the rig's lag puts
   that note on the "and" without the cache (140 to 200 BPM on a 75 to 100 ms rig: 46 of 360 probe cases; it is
   then read as before this leg). So can one note a beat just before the click, read as a late quarter. The
   window cannot tell these from quarters and eighths under a wrong cache, and quarters and eighths are what
   people play.
4. **A wrong cache that is kept.** 45 ms or more too high, nothing but one note a beat on the "e" or the second
   sextuplet from the first note. Triplets at 160 to 200 BPM under a cache 30 too high can lock eighths (seen in
   8 probe cases of an earlier iteration). A cache 30 too high on a 70 ms rig is kept by design: 30 early against
   the fallback's 45 late.
5. **A finer lock under a figure that has stopped.** Let go after 24 plain notes (three bars of eighths), not
   sooner: those bars are scored on the finer grid. Eighths with a quarter or more of the notes as ghost-strummed
   16ths read as 16ths while that lasts, and are marked for the missing ones.
6. **Rigs over 100 ms** (Bluetooth out, some Android) get the fallback.
7. Random playing false-locks more or less often with the phase it is read at, in fw-grid as here ("Random
   playing"): it should not depend on it at all. Not looked into.
8. fw-grid's items 4 to 6 stand: a guitar on the Windows interface at 120 and 160 BPM (now also: play a bar of
   quarters first, then the same on the second session, and watch the "Tracking" chip on 16ths); swing, tempo
   ramps and other clicks in the audio layer of the probe; `refit`'s hysteresis counted per loop pass.
