# T1: the DI experiment (card #131, 2026-11-21 night)

The question: a picked note inside a legato line is caught 0 of 12 on the bench's `di` and `di_gain` chains (t1d),
against 17 to 67% through the mics. The window lands -11 ms (di) and -6 ms (di_gain) from the true attack; the
trainer's jitter is +-12 ms. Two suspects: the window offset, and the clean DI timbre (the factory's mix is mostly
mics, and t1c/t1d put 60% of examples through a chain on top).

## 1. Window shift (bench only, `detect-bench run --tech-shift-ms di=N,di_gain=N`), t1d

Picked caught at p >= 0.9 (`tech|<chain>|all|picked_caught`), legato as written called picked (`called_picked`),
and the median window offset on picked_legato notes after the shift. Mic chains are not shifted and do not move.

| chain | t1d | +5 ms | +10 ms | +15 ms |
|---|---|---|---|---|
| di | 0/12; offset -11.2 ms | 1/12; -6.2 | 1/12; -1.2 | 0/12; +3.8 |
| di_gain | 0/12; offset -6.1 ms | 0/12; -1.1 | 0/12; +3.9 | 0/12; +8.9 |
| good legato called picked, all chains | 0/354 | 0/354 | 0/354 | 0/354 |

**The offset is not the cause.** Centring the window on the attack (+10 ms on di) moves one note of twelve; on
di_gain no shift moves any.

## 2. t1e: t1d's recipe, +-20 ms jitter and a quarter of examples clean DI

`train/t1.py --jitter 0.020 --clean-di 0.25 --init t1d`, otherwise t1d's arguments (`config.json` `t1e`; 20,000
steps, 14.5 min on the GB10, not resumed). `--clean-di`: that share of examples is drawn from a DI recording of its
class and set (synth `di`/`di_gain`, EG-IPT and Guitar-TECHS `real_di`) and put through no chain.
Checkpoint: `~/projects/.models/yames-ml/t1e/` (`t1e.nnef.tar`, fnv1a eabc8a55c5eafab2).

### The bench, every chain (fast, `tech|` cells)

| chain | t1d: picked caught | t1e: picked caught | t1d: good called picked | t1e: good called picked |
|---|---|---|---|---|
| all | 22/84 (26%) | 25/84 (30%) | 0/354 | 0/354 |
| di | 0/12 | 1/12 (8%) | 0/52 | 0/52 |
| di_gain | 0/12 | 0/12 | 0/52 | 0/52 |
| laptop_mic | 8/12 (67%) | 9/12 (75%) | 0/52 | 0/52 |
| laptop_noisy | 6/12 (50%) | 6/12 (50%) | 0/46 | 0/46 |
| laptop_reverb | 2/12 (17%) | 3/12 (25%) | 0/52 | 0/52 |
| phone_agc | 3/12 (25%) | 3/12 (25%) | 0/51 | 0/51 |
| phone_mic | 3/12 (25%) | 3/12 (25%) | 0/49 | 0/49 |

Good legato answered (as written): 87% (t1d) to 86% (t1e); di_gain 90 to 85%. Picked called legato: 0/84 both.

### The gates t1d passed (`scripts/t1_gates.py t1d t1e`, p >= 0.9)

| gate | t1d | t1e |
|---|---|---|
| legato called picked, EG-IPT neck as recorded + DI through 6 chains (10,764) | 2 | **0** |
| picked called legato, AG-PT-set as recorded (14,884; gate <= 0.05%) | 0.013% | **0.007%** |
| the same through phone AGC / noisy laptop | 0.027 / 0.148% | 0.020 / 0.121% |

Also moved: legato answered on the EG-IPT neck drops 4 to 7 points (64 to 60% as recorded, 38 to 33% via phone);
AG-PT picked caught as recorded 54 to 49%; synth-pl (legato played picked) caught 34 to 37%, di 38 to 41%.

### detect:check

Flag off: 1,704 gated, 0 worse / 0 better (trivially: t1e changes nothing off). t1e on against `fast.json`: 0 worse.
t1e on against a t1d baseline (`.detect-bench/t1d-base.json`, 1,784 gated with the tech| cells): `FAILED the
technique model is t1e..., the baseline's t1d...` and exit 1, as the R2 fix intends (80 tech| cells skipped, not
counted).

## Verdict

**t1e is not accepted.** It passes both gates (better than t1d on each), keeps 0 of 354 wrong picked calls, and is
0 worse with the flag off. But the bar was to improve picked-caught on di/di_gain, and it moves one note of 24 (di
1/12, di_gain 0/12): inside the noise, and paid for with 4 to 7 points of legato coverage on real audio. t1d stays
the flag candidate.

Neither the window offset nor more clean DI in the mix explains the bench's DI cells. What is left: the bench
synth's DI timbre itself (never trained on, by rule) against the factory's; or the claim on a DI is plainly harder
(a clean DI keeps the previous note's ringing at full level under the picked attack, which a mic's room and AGC
soften). Next cheap step: dump p(picked) for the 24 DI picked_legato notes (near 0.9 or nowhere near?) before any
further training.
