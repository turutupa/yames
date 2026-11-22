# Proposal: is the bench synth's hammer-on a fair precision bar for T1? (card #137, 2026-11-21)

**Status: reviewed once (findings below, all addressed in this version); an owner decision. Nothing in the bench's
default audio, truth or gating has changed.** The experiment is behind a bench-only flag
(`detect-bench run --bench-finger soft`, off by default; off, the audio is byte-identical and detect:check is 0 worse
/ 0 better).

## The observation

`tech|*|all|called_picked` (good legato that T1 calls picked; t1d 0 of 354) is gated "Lower". The bench synth
(`src-tauri/src/bin/detect-bench/synth.rs`) builds a hammer-on and a pull-off from noise bursts at 0.45 of a pick
through one-pole low-passes (900 / 1800 / 2500 Hz). Medians at the attack, level jump / HF jump / flux
(`t1_di_diag.py`; distributions are wide, so medians only point):

| | DI | laptop_mic |
|---|---|---|
| bench good legato, `legato` (90 bpm) | -0.1 / +15.8 / 64 | -1.2 / +9.1 / 55 |
| bench good legato, `legato_fast` | +1.2 / +26.2 / 109 | +1.0 / +9.6 / 61 |
| bench good legato, `tapping` | +6.8 / +49.5 / 214 | +6.4 / +19.6 / 105 |
| bench picked notes (picked Takes) | +9.8 / +49.4 / 173 | +8.7 / +28.0 / 129 |
| EG-IPT hammer-ons, real DI (p10 / p90 of the HF jump: -3.6 / +24.2) | -0.5 / +8.5 / 31 | |

The 90 bpm hammer-ons sit inside the real range; the fast ones are near its top; the tapping notes are as bright and
loud as the bench's picks (a real tap is percussive too, so that row is the least clear). A model taught hammer-ons
like EG-IPT's (t1f, t1i) catches the bench's DI picks, makes no more false calls on EG-IPT than t1d, and calls 25 to
31 of the bench's 354 hammer-ons picked (26 of t1f's 31 in `legato_fast`).

## The experiment

`--bench-finger soft`: in the synth's legato branch only, the thump, the drive and a pull-off's pluck go through a
2nd-order low-pass (250 / 450 / 500 Hz, near the factory's `SOFT` mid values 275 / 475 / 550) at 0.35 of the level;
the same number of random draws, so all other notes render as before (the first version drew more for the thump and
shifted the noise of later notes; fixed, numbers below re-run). Fast bench, legato-bearing categories, p >= 0.9:

| model | normal bench: picked caught / good called picked | soft bench: picked caught / good called picked (max p) |
|---|---|---|
| t1d | 22/84 (DI 0/24) / 0/354 | 22/84 (DI 0/24) / 0/280 (0.72) |
| t1f | 60/84 (DI 15/24) / 31/354 | 57/84 (DI 14/24) / 0/280 (0.56) |
| t1i | 61/84 (DI 16/24) / 25/354 | 56/84 (DI 13/24) / 0/280 (0.57) |
| t1j | 38/84 (DI 8/24) / 0/354 | 35/84 (DI 7/24) / 0/280 (0.83) |

## What the review found that limits this evidence

1. **Circularity.** The soft bench's hammer-on is the same generator design as synth-lg-v2, which t1f/t1i/t1j were
   trained on. Their 0/280 is partly in-distribution by construction; t1d was not trained on it. The soft bench is
   no longer an independent test of precision.
2. **The only real precision check is EG-IPT**: one dataset, one player family, and no real taps; it is also the
   calibration target. It cannot show that a model which calls the bench's bright fast hammer-ons picked is right
   on a real guitar's fast or tapped legato. The owner corpus (card #85) is the missing check.
3. **The verifier hears fewer soft hammer-ons**: 280 of the 354 good legato notes reach T1 on the soft bench (21%
   lost). If soft is the realistic case, that is a verifier finding in its own right, not a side effect.
4. **A slide-start quirk** in both synths (bench `synth.rs` legato branch, factory `synth.py`): a note written as the
   start of a slide whose string still rings sounds like a hammer-on, while its truth (bench) and label (factory:
   picked) say picked. It is why the slides Takes' audio moves under the flag; in the factory it is a small dose of
   label noise in the picked class. Separate fix, separate re-baseline.

## Options

- **Keep the bar as it is** (no change). t1j is the candidate under it (`t1f.md`).
- **A: add soft-finger Takes as extra cells** (`techsoft|`). Not small: `SOFT_FINGER` is process-wide, so the Takes
  need a per-Take finger in `Source::Synth` and their own names; they must stay out of every non-tech cell and of
  `techniqueRanTakes`; `check` skips only `tech|` keys for a missing or different model (`eval.rs`), so the guard
  needs extending; which `picked_caught` is gated must be said; and `--bench-finger soft --update-baseline` must be
  refused. And because of (1) it would measure T1 on its own training family.
- **B: make the soft finger the bench's hammer-on.** Every legato, slides and tapping cell moves, both baselines
  need re-making, and the verifier's 21% loss becomes a regression to own.

**Recommendation: neither A nor B now.** Keep the bar, ship t1j as the flag candidate, and decide on the bench's
hammer-on when the owner corpus gives real fast and tapped legato to check precision against. If that recording
shows real hammer-ons far darker than the bench's, B (with the slide-start fix) is the honest bench.

## Asked of the owner

Agree to "neither now, revisit with the owner corpus", or pick A or B.
