# fw-calib: the calibration cache is written from the session's steady notes, slowly, and can recover

Branch `fw-calib` from `fixwave2` 4b7f680f, worktree `../yames-fw-calib`. Leg of the fix wave, 2026-11-28
(Personal board card #151). Fable started the leg (commits 1-4) and ran out of quota before the final checks. Opus
finished it (commits 5-7): the mutation run, the gates, an independent Opus re-read, and fixes for what those found.
Nothing here is merged by this leg.

## For the owner, in plain words

- **What the cache is.** The app stores one number per instrument and input: how late your rig hears a note
  played on the click. Three things read it when a session starts: the matcher (how your first beats are judged),
  Take scoring, and the rhythm grid (fw-grid2).
- **What was wrong.** It was written from the first 16 notes the app scored in a session, which is your warm-up.
  It was rewritten every session. It was about 10 ms out as often as not, and one bad session could knock it 100 ms
  or more off. A cache more than 80 ms off could never be measured back, because the matcher could not pair a single
  note from there. MIDI sessions also wrote under the audio input's name.
- **What a player gets now:**
  - **More accurate.** After a few ordinary sessions, the stored figure is within 5 ms of your real lag for nine
    players in ten (median 1.7 ms; it was 10 to 25 ms under the old writer). Takes are scored from it, so they are
    scored a little fairer: on the sim's tight player, 98.5 against 97.0 for a cache 10 ms out.
  - **Steady.** One sloppy session, five bars and out, noodling over the click, or a session of nothing but fast
    16ths moves it about 5 ms at most.
  - **Recovers.** A real change of interface is followed within one or two sessions. After a wrong figure (two
    sessions in a row of a single off-beat note, which reads like a slower rig), every simulated player came back
    within 12 ordinary sessions, most within 1 to 3.
  - **Slow rigs.** A 95 to 150 ms rig (Bluetooth, a big buffer) now gets a right figure (within 8 ms) after two
    sessions for three players in four or more. The old writer managed none at 130 and 150 ms, 1 in 6 at 110, and half at
    95.
- **What did not change.** Scoring code, the grid, detection and the baselines. `detect:check` shows 0 worse, and
  the grid probe with a cache is byte-for-byte fw-grid2's.
- **What is left for you:**
  1. Play it on a real rig: a few sessions on the RTX and the laptop, then check the figure shown in Settings
     (instructions below). Every number above is from a simulation.
  2. **Loose players on a rig that jumped by 100 ms or more are slow to follow.** About 1 in 10 still had the old
     figure after four sessions, because the app keeps refusing their readings as too noisy. Decide whether that is
     acceptable.
  3. **The matcher's deadline** (found here, not fixed; it is the matcher's, not the cache's). On a rig 85 ms or
     more behind, a loose player's latest notes come after the matcher has stopped waiting. Those notes are scored as
     missed, and what is paired reads a few ms early (up to 18 for 1 player in 10 at 110 ms). Fixing it changes the
     live matcher, so it needs its own leg and an audio-engine review.

## Commits

| Commit | What | Verdict |
|---|---|---|
| 1851d0a1 | `lag_evidence.rs` (the session's estimate), `calibration_cache::absorb` + `SessionWriter` (across sessions), `tests/calib_sim.rs` (the simulation); the old 16-note callback removed | **KEPT**, proven by tests and the mutation run |
| 17293cbf | Review round 1 (Opus code, Fable measurement): agreement tested first; replace at once only for a large consistent disagreement; weaker evidence does less; noted figures expire; bands widen with the player's wander | **KEPT** |
| fed47b0d | Review round 2: provisional before fine-grid; wander kept across a replacement; a way back after a one-session replacement; a half-followed session gives no estimate | **FIXED** in ea4b2de5. A half-followed session giving nothing meant a cache far off, or a rig at the matcher's deadline, could be written nothing session after session (the re-read's finding 1). |
| 4ae61e92 | Final re-read: "followed" counted by beats, not notes; the kept lag weighs less than the session coming back; the click's reading of it is a return | **KEPT**, with one fix (ea4b2de5): a one-session replacement set the wander to 12 ms, and the return kept it, doubling a steady player's bands. Its weighting test had a tolerance that let the old weighting pass (dfe4cd2c). |
| ea4b2de5 | Re-read fixes: a session the matcher does not follow is read against the click; a return restores the wander; doc fixes; tests for 3 survivors; sim rows for slow rigs and "back within" | this session |
| b3b62194 | Tests for 2 more survivors (the click's stretches, the click's warm-up); the sim's "back" bar set from 600 players | this session |
| dfe4cd2c | Tests for 3 more survivors (repeated disagreement is not wander; the kept lag is not wander; the return's weight) | this session |

## How it works (final code)

**One session** (`src-tauri/src/lag_evidence.rs`). Two kinds of evidence are gathered over the whole session:

- **Matched notes** count only when all of these hold:
  - the warm-up is over (16 matched notes);
  - the note is acoustic (MIDI never writes);
  - it is clear (onset confidence of at least 0.5);
  - no other note was in the tick's window;
  - the grid scored is no finer than 180 ms, so the pairing could not have been with another tick.
- **Fine-grid notes** (100 to 180 ms steps) are kept apart. They can only keep an entry from running out.
- **Notes against the click** are every acoustic note's distance from the click before it, folded onto a step of at
  least 300 ms. They are used only when the matcher does not follow the session, meaning it paired a note in fewer
  than 70% of the beats that had one. The reading is taken from the stretches of the session that are steady, and
  only when they all agree.

An estimate is the median after outliers are dropped. Outliers are notes past 3 robust sd, and never a note nearer
than 15 ms. It is refused when any of these holds:
- fewer than 32 notes;
- spread over 20 ms;
- error of the median over 4 ms;
- less than 70% of the notes left after outliers (a mixture);
- the two halves drift by more than 12 ms;
- the figure is outside 0 to 200 ms.

With 16 to 31 notes the estimate is provisional. It is handed over as it grows (every 64 notes) and once at the end.

**Across sessions** (`calibration_cache::absorb`). Each estimate is folded into the entry the session *began* with,
so a long session counts once. "Agrees" means within 15 ms; "near" means within 25 ms. Both are widened up to twice
for a player whose sessions wander.
- **Agrees:** the entry moves by 1/(n+1), never less than 1/4 (roughly an average over the last four sessions).
- **Near:** the entry moves the same way, and the disagreement is noted.
- **Large, past near:**
  - It replaces the entry at once only with 96 notes behind it.
  - If the new figure is later than the stored one and could be a figure the player played (past the matcher's
    80 ms window, or read against the click), it waits for a second session.
  - Otherwise it is noted. A second session that agrees, within 7 days, replaces the entry.
- **After a one-session replacement**, the old figure is kept as the figure to come back to. A session that comes
  back restores it, and restores the old wander.
- **The click's reading** never moves the entry part of the way. With nothing stored, it waits for a second session.
- **Fine-grid and provisional estimates** only keep an agreeing entry fresh. A provisional estimate also fills an
  empty entry.
- Entries made only of an unconfirmed figure are not given to readers or shown in Settings.

## Evidence (all on the final code: dfe4cd2c; its non-test code is ea4b2de5's)

### Gates

| Gate | Result |
|---|---|
| `cargo test --lib` | 1460 passed, 0 failed, 5 ignored (job gates6, tree clean at dfe4cd2c) |
| highbpm_fixtures, dsp_fixtures, audio_fixtures, pitch_fixtures, path_exercises, parity_midi, parity_store | all pass (gates6) |
| `npm run detect:check` | 357 Takes, 1653 gated metrics: **0 worse**, 0 better, 0 missing |
| Grid probe, cache none / exact / +10 / -10 / +30 / +45 (`GRID_PROBE_SHIFT=delay`) | **byte-identical** to fw-grid2's `probe-t-*.txt`, all six (job probe6, on ea4b2de5) |
| `calib_sim`, 600 players | 7 passed, every bar met (gates6; tables `~/projects/.fw-calib/sim-g6.txt`) |
| tsc / vitest | not run: no TypeScript changed |

### Mutation check

Method: `~/projects/.fw-calib/mutate6.py` (the leg's `mutate.py`, brought up to the final code). It breaks one rule
at a time (76 of them: every rule in `lag_evidence`, `absorb`, `SessionWriter`, the listing, and the loop's feed in
`timing.rs`), runs the cache's tests, and restores the file.
- mut5 (on 4ae61e92) and mut6 (on ea4b2de5): 68 caught, 8 survived.
- Each survivor got a test, and each test was checked by hand to fail with its mutation:
  - the 15 ms outlier floor;
  - the spread limit over many notes;
  - stretches that must agree;
  - the click's reading taken by stretches;
  - the click's warm-up left out;
  - a repeated disagreement not counted as wander;
  - the kept lag not counted as wander;
  - the return's weight.
- mut7 re-ran all 76 on dfe4cd2c: **76 caught, 0 survived**.
- Logs: `~/projects/.fw-calib/mut{5,6,7}.log`.

### Simulation (`cargo test --release --test calib_sim`, `CALIB_SIM_PLAYERS=600`)

The real `LagEvidence`, `SessionWriter` and cache run on a model of the live matcher. The model has the same window,
the same 16-note running median seeded from the cache, and the loop's deadline. Three things are assumptions, and
the tables vary them: how much a player's lean moves from day to day, whether the warm-up is late, and session length.
"old" is the old 16-note writer on the same notes.

**Converges.** Distance of the stored figure from the player's lag after each session, in ms (day-to-day lean sd
4 ms, warm-up late):

| session | new median / p90 / max | old median / p90 / max |
|---|---|---|
| 1 | 2.9 / 7.3 / 14.4 | 9.8 / 25.4 / 248.9 |
| 3 | 1.8 / 4.6 / 13.5 | 11.3 / 26.8 / 262.5 |
| 10 | 1.3 / 3.3 / 10.4 | 9.7 / 25.7 / 280.7 |

With the warm-up like the rest of the session (the old writer at its best), the old writer is 4.3 / 10.6 at session
10. At a day-to-day lean of 8 and 12 ms the new writer beats the old one at every session.

**Never diverges.** 40 mixed sessions per player: 6 in 10 ordinary, 2 sloppy, 1 an off day or a figure between the
clicks, 1 all fast, plus two changes of rig. After three ordinary sessions in a row (4388 checks) the error was
median 1.7, p90 4.8, max 17.0 ms. No stored figure ever left 0 to 200 ms.

**Bad sessions** (600 players). "moved" is the furthest a single bad session moved anyone's figure. "back" is the
most ordinary sessions anyone took to get back within 25 ms.

| session | moved, ms | max out at +2, ms | back | old writer, max out at +2, ms |
|---|---|---|---|---|
| noodling over the click | 0.0 | 9.8 | 0 | 346.8 |
| five bars and out | 0.0 | 12.1 | 0 | 401.5 |
| 35 ms behind all session, x1 | 46.2 (replaced, then taken back) | 17.1 | 2 | 372.6 |
| only the 'e' at 150 BPM, x1 | 0.0 | 11.8 | 0 | 233.0 |
| only the 'e' at 150 BPM, x2 | 115.5 | 111.0 (9 of 600 still out) | 7 | 269.1 |
| only the 'and' at 190 BPM, x2 | 164.5 | 160.1 (16 of 600 still out) | 12 | 283.9 |

Two sessions in a row of one off-beat note read exactly like a slower rig, so they are believed. Everyone comes back.

**Slow rigs** (600 players). "Right" means within 8 ms. In brackets: the old writer.

| rig | nothing stored: right after 2 sessions | 40 ms stored, rig replaced: right after 4 sessions |
|---|---|---|
| 95 ms | 465 (282) | 466 (267) |
| 110 ms | 443 (93) | 409 (99) |
| 130 ms | 496 (2) | 529 (4) |
| 150 ms | 509 (0) | 518 (0) |

Before ea4b2de5 (4ae61e92, 150 players), nothing stored, right after 2 sessions was 103, 38, 79 and 104 of 150; now
it is 115, 106, 123 and 134 of 150. At 110 ms the misses are the matcher's deadline: signed error p10 is -18 ms. At 150 ms
the misses are loose players (spread 25 ms) whose readings against the click are refused as too noisy, or don't add
up to 96 notes, so they are still on the old figure. A trace (one session at a time) showed none stuck for good.

**Scoring** (a Take of 64 eighths on a 45 ms rig, by how far off the stored figure is; tight / medium / loose
player):

| off by | tight | medium | loose |
|---|---|---|---|
| 0 ms | 98.5 | 93.5 | 83.7 |
| 5 ms | 98.1 | 93.3 | 83.6 |
| 10 ms | 97.0 | 92.5 | 83.1 |
| 20 ms | 93.2 | 89.9 | 81.3 |
| 30 ms | 89.9 | 86.3 | 78.8 |

The scoring code is unchanged; only the figure it reads is. The new figure is nearer in every convergence table, so
a Take scores the same or better.

### The independent re-read (Opus, medium effort, given the diff and the tables, not a verdict)

| Finding | Done |
|---|---|
| 1. A cache far off can produce no estimate session after session (a half-followed session gave none) | **FIXED** (ea4b2de5): such a session is read against the click |
| 2. Rigs at 95 to 125 ms could not be calibrated; the sim kept every rig at or under 90 ms | **FIXED** (ea4b2de5) and a slow-rigs table added |
| 3. A one-session replacement set the wander to 12, and it stuck | **FIXED** (ea4b2de5) |
| 4. Doc comments the code no longer backed | **FIXED** (ea4b2de5) |
| 5. Tests that skip the "followed" gate; no bar on the worst player | the half-followed test now drives clicks; the "back" bar is on every bad-session row |
| 6. Probe evidence older than the commits | re-run on the final code: identical |

The second read, of ea4b2de5, raised three things. None was changed, for these reasons:
- **A click reading can come out earlier than the rig.** This happens when a single off-grid figure of about 215 to
  275 ms past the click (on a 300 ms fold) is played all session, and it is then replaced at once. It is rare: the
  common figures land at 0, 100, 150 and 200. It is also recovered from: a one-session replacement keeps the old
  figure, and the next ordinary session takes it back at once. Making every click reading wait a session would
  slow down every real recovery.
- **After a genuine rig change made from one session, the wander stays at 12 ms for a few sessions.** It decays as
  sessions agree.
- **"Followed" is counted from the first beat.** A matcher that walks in late now gives a reading against the
  click, not nothing.

## Lines in the analysis loop (for the relay's audio-engine review)

These lines are not in the audio callback; they run on the timing-analysis thread. `src-tauri/src/timing.rs` in
`run_analysis_loop`:
- 1050-1052: the evidence is created; the old `converged_callback_fired` and `real_offsets_seen` are gone.
- 1242: `hand_over(false)` once a pass.
- 1437-1439: `heard()` for acoustic onsets.
- 1556-1564: the pass's quarter clicks go to `tick()`.
- 1893-1897: `had_rival`, a scan of the pending onsets.
- 2003-2012: `matched()` after each pairing; the old 16-note callback was removed there.
- 2629: `hand_over(true)` after the loop.

Nothing here feeds back into the matcher or the grid.

`commands.rs` 1511 and 1575-1581: the callback locks the cache and calls `persist_to_store`. This is on the analysis
thread, as before, but a few times a session (every 64 notes) where it used to be once.

## How to check it on a rig

Play three sessions of at least two minutes on one input, quarters or eighths at 60 to 120 BPM. Settings shows the
stored figure. It should barely move after the first session. Clear it with Recalibrate; the next session writes it
again.

Scratch for all of this (scripts, logs, probe and sim outputs): `~/projects/.fw-calib/`.
