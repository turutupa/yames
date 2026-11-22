# T1: why a picked note inside a legato line is not caught on a DI (card #137, 2026-11-21)

The cell: `tech|di|all|picked_caught` 0 of 12 and `tech|di_gain|all|picked_caught` 0 of 12 (t1d; t1e 1 and 0),
against 17 to 67% through the mic chains. Ruled out before this: the window offset (`t1e.md` section 1) and too
little clean DI in the mix (t1e).

Tools: `detect-bench run --dump-tech <file>` (bench only: each note of the legato, slides and picked Takes with the
window `check_techniques` cuts, and the window at the true attack); `tools/ml/scripts/t1_di_diag.py` (the models'
7-class answers on those windows in torch, and the attack features: level jump in dB 0-20 ms after the attack
against 25-2 ms before, the same above 2.5 kHz, the largest positive spectral flux in the model's own log-mel
within 10 ms, the 10-90% rise of the envelope). Torch reproduces the bench's answers (t1d: 22 of 84, di 0, di_gain
0, laptop_mic 8; the same cells as `t1-bench.md`).

## 1. p(picked) on the 12 notes: near 0.9, not far

| chain | t1d median p(picked) | t1d max | t1e median | t1e max | caught at p >= 0.5 / 0.7 / 0.8 (t1d) | good legato, max p(picked) |
|---|---|---|---|---|---|---|
| di | 0.69 | 0.82 | 0.76 | 0.92 | 10 / 5 / 2 of 12 | 0.53 (one slid-to note) |
| di_gain | 0.41 | 0.73 | 0.45 | 0.87 | 4 / 2 / 0 | 0.18 |
| laptop_mic | 0.91 | 0.96 | 0.93 | 0.97 | 12 / 11 / 11 | 0.38 |
| phone_agc | 0.78 | 0.96 | 0.75 | 0.95 | 10 / 8 / 4 | 0.05 |
| all chains | 0.78 | 0.99 | 0.81 | 0.98 | 68 / 52 / 38 of 84 | 0.53 |

The 7-class mean on the DI picked notes (t1d): picked 0.65, **hammer 0.29**, the rest under 0.02 (di_gain: picked
0.45, hammer 0.37, pull 0.10). The model is not lost: it hesitates between picked and hammer, and only there.

## 2. The listening proxy: the bench's DI picked notes are plainly picked

Medians at the true attack. AUC: how well the feature alone tells the 12 picked notes from the good legato notes
(hammer, pull, slid-to) of the legato and slides Takes on the same chain (not paired note for note; the paired rows
are in the script's `pairs`; 1.0 is perfect; with 12 against 12 the difference between 0.98 and 1.00 means little).
The HF jump is taken over a Hann-tapered 20 ms window, so it reads mostly 3 to 17 ms after the attack and
under-reads the pick's 2 ms click; the flux peak is searched within about 16 ms of the attack.

| chain | picked_legato: jump / HF jump / flux | as written: jump / HF jump / flux | AUC jump / HF / flux |
|---|---|---|---|
| di | +9.1 dB / +35.3 dB / 121 | -0.4 / +18.2 / 57 | 1.00 / 0.98 / 1.00 |
| di_gain | -0.1 / +13.1 / 53 | -0.5 / +2.2 / 34 | 0.65 / 0.92 / 0.99 |
| laptop_mic | +6.8 / +26.8 / 105 | -0.6 / +5.3 / 51 | 1.00 / 1.00 / 1.00 |
| phone_agc | +5.1 / +16.7 / 73 | -0.9 / +1.9 / 33 | 0.99 / 1.00 / 1.00 |
| all | +5.9 / +19.6 / 78 | -0.7 / +4.1 / 34 | 0.96 / 0.93 / 0.97 |

On the DI the picked attack is the strongest of any chain. On di_gain the drive (tanh x22) flattens the level jump,
but the HF jump and the flux still separate the two.

## 3. The bench truth is fair

`cases.rs::build_take` renders a Take once and puts the same dry audio through each chain (seed per Take, not per
chain), so the 12 DI notes are the very performances laptop_mic catches 8 of. A `picked_legato` note is the synth's
ordinary pick (`synth.rs`: a burst at full velocity, the 2 ms click; the string not cleared), the same branch as every
note of the `picked` Takes, with no softer velocity. Section 2 shows them distinct from the hammer-ons on every
chain. No truth change is needed.

## 4. The cause: the factory's hammer-ons on a DI sound like picks

The same features on training windows (onset as labelled, no jitter, 600 a cell):

| training onsets | DI: jump / HF jump / flux | mic chains: jump / HF jump / flux | t1d caught (p >= 0.9) |
|---|---|---|---|
| EG-IPT hammer (real; the "mic" column is EG-IPT's own amp and room recordings) | -0.5 / +8.5 / 31 | -0.4 / +8.0 / 27 | 0 |
| EG-IPT pull (real) | -1.8 / +7.2 / 24 | | |
| EG-IPT picked (real, mostly from silence) | +34 / +29 / 93 | +33 / +26 / 84 | 95% DI, 91% mic |
| synth-v1 hammer | **+5.1 / +27.8 / 108** | +4.5 / +5.0 / 48 | 0 |
| synth-v1 pull | **+0.9 / +29.7 / 140** | +1.5 / +4.6 / 43 | 0 |
| synth-pl-v1 picked (legato played picked) | +6.9 / +31.3 / 131 | +7.3 / +13.9 / 67 | 38% DI, 42% mic |
| bench picked_legato (section 2) | +9.1 / +35.3 / 121 | | 0 |

The factory synth's hammer-on (`factory/synth.py`: a 4 ms noise thump through a one-pole low-pass at 900 Hz, plus
a period of noise at 1800 Hz) and pull-off (a period of noise at 2500 Hz) are, on a DI, as bright as its picks: an
HF jump of +28 to +30 dB (medians), where a real DI hammer-on has +8 (p10 -3.6, p90 +24). Through a microphone the room and the noise floor hide
that HF and the two separate. So t1d learned that on a clean DI a bright, louder attack on a ringing string is
often a hammer, and it hedges on exactly the notes the bench asks about. Even inside its own family it catches only
38% of synth-pl's DI picks. More clean DI (t1e) only showed it more of the same contradiction; the window offset was
never the problem.

## 5. What this rules in and out

- **Per-chain or lower thresholds**: on the bench a DI threshold of 0.7 would catch 5 of 12 with no good legato
  called picked on the DI (at 0.5, 10 of 12 but one slid-to note at 0.53 is called picked), but the app does not
  know its chain, and a global 0.7 to 0.8 needs the real-audio gate
  re-measured below 0.9 (EG-IPT legato called picked was 2 of 10,764 at 0.9). It treats the symptom: the model's
  hesitation is learned from contradictory data.
- **An attack-feature input**: the log-mel already carries the jump and the flux (the AUCs are on features of the
  same window). The model has the information; it was taught that it does not decide.
- **The bench**: fair (section 3).
- **The training data** (chosen): give the factory's hammer-on, pull-off and tap a fingertip's attack, calibrated
  against EG-IPT's DI (`render --legato --soft-finger`, `synth.SOFT`, `scripts/t1_finger_cal.py`), and train with
  that set in place of synth-v1's legato classes. Result: `t1f.md`.

Found on the way (review, `t1-bench-finger.md`): in both synths a note written as the START of a slide, whose string
still rings, takes the legato branch (its own `slide` tag counts; `slide_from` is not required) and sounds like a
hammer-on, while its truth (bench) or label (factory: class picked) says picked. A small dose of label noise in the
factory's picked class (about 131 such notes against 19,578 legato notes in a quarter of synth-lg-v2's jobs).
