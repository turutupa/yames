# Why the verifier hears fewer soft hammer-ons (card #141, 2026-11-21)

**Status: diagnosed; a small rule behind `YAMES_VERIFY_SOFT_RISE` (off by default) measured; reviewed (section 4);
not recommended for default.**

`t1-bench-finger.md` found that with a fingertip's hammer-on (`detect-bench run --bench-finger soft`) only 280 of
the 354 good legato notes reach T1 (the verifier's Yes). This asks which stage drops them, and whether real audio
shows the same.

## Tools

- `detect-bench run --dump-verdicts <jsonl>`: every note's raw verifier verdict (`act`: the note model's "sounding"
  over the note; `pre`: the same just before; `rise`: the pitch's "just started" peak; `attack`: the broadband attack
  the verifier anchored on, against the Take's typical pick; `how`) next to its truth, and the strongest flux peak
  within 30 ms of the true attack on the verifier's scale (`fluxNear`).
- `tools/ml/scripts/t1_legato_recall.py`: replays the verifier's rule (`detect/verifier.rs`) on that evidence and
  puts each unheard note in the first bucket that explains it; `--pair` for transitions between two runs; `--gs`
  tags GuitarSet's legato-like notes (the string's previous note runs into it, within 30 ms, 1 to 5 semitones away).
- Real legato: `tools/ml/scripts/egipt_bench_set.py` (EG-IPT hammer-on, pull-off and slide gestures as two-note bench
  Takes, DI, amp mic and room mic, 10,581 Takes; the store's legato pitch re-read from the settled DI pitch, see
  below); `tools/ml/scripts/gs_legato_marks.py` (GuitarSet player 05 with the legato-like notes written as hammer-ons
  and pull-offs, so the rule can be measured on real playing, `wrong` and `omit` styles included).

## 1. The stage: the note model's "sounding" output, on quick quiet notes through a microphone

Fast bench (bench synth 1), Basic Pitch, good hammer-ons and pull-offs (336; the 354 also count 18 slid-to notes,
which the soft finger does not touch):

| | heard | attack path: not sounding | attack path: wrong | soft path: not sounding | other |
|---|---|---|---|---|---|
| normal finger | 333 (99%) | 2 | 0 | 1 | 0 |
| soft finger | 266 (79%) | 21 | 3 | 46 | 0 |

- **Where**: 67 of the 70 lost are in `legato_fast` through the five microphone chains (heard 117 to 53 of 120; DI
  and DI-gain lose none; the 90 bpm `legato` Takes 40 to 37 of 40). 23 of them become **No** (the verifier says the
  note was not played), 41 Unsure, 3 Wrong.
- **Not the onset detector.** Hammer-ons are meant to take the soft path (no broadband attack). The verifier's own
  attack picking finds none for 46 of them (as designed), and 21 more anchor on a weak attack (0.13 of a pick).
  The live detector misses more soft hammer-ons too (`softAbsent` 51 to 200 of 336), but `softAbsent` is not graded,
  and the verifier does not read it.
- **The note model's "sounding" output.** On every lost note `act` is low: median 0.21 (soft path) and 0.13 (attack
  path) against the 0.40 threshold, while its own "just started" is moderate (median 0.49 and 0.39) and nothing
  sounded before (`pre` 0.12). The soft hammer-on at 0.35 of the level, 0.1 to 0.2 s long, through room and noise,
  does not lift Basic Pitch's sustained output inside the note's window (it takes about 100 ms to move). Hammer-on
  `act` through the mic chains: `legato` 0.71 normal / 0.64 soft; `legato_fast` 0.53 normal / **0.30** soft.
- **The rule** only applies the threshold. The buckets test `act` first, so "sounded before" reads 0, but 27 of the
  46 soft-path notes would also fail `pre < act/2`: `pre` sits at about 0.11, the microphone chains' noise floor in
  the note model's output, against an `act` of 0.2. The root is still the low "sounding"; that floor is the second
  reason (and why the rescue below needs `act` of 0.16 or more to help).

## 2. Real audio

| set | notes | heard | main loss |
|---|---|---|---|
| EG-IPT hammer-ons (DI, amp mic, room mic) | 3,204 | **3,201 (99.9%)** | |
| EG-IPT pull-offs (that settle; see below) | 2,949 | 2,898 (98.3%) | Wrong 40 (a neighbour semitone), not sounding 11 |
| EG-IPT slid-to notes | 4,428 | 4,268 (96.4%) | Wrong 126 (the passing frets) |
| EG-IPT by capture: DI / amp / room | 3,527 each | 99.1% / 99.1% / 95.7% | room mic: not sounding 39, wrong 113 |
| GuitarSet 05 solo, legato-like (mic + pickup) | 966 | 931 (96.4%) | soft path not sounding 15, sounded before 10 |
| GuitarSet 05 solo, picked-like (for scale) | 2,464 | 2,420 (98.2%) | |
| GuitarSet 05 comp, legato-like | 122 | 56 (46%) | soft path not sounding 37, attack path wrong 21 (n small; strummed context) |

- EG-IPT is one slow gesture a file (the legato note half a second after the pick), and every one of its legato notes
  is anchored on an attack (with two notes a Take, the "typical pick" scale is small). It says the verifier hears
  real hammer-ons and pull-offs; it cannot speak for fast legato.
- GuitarSet's solos have real fast legato. Legato-like notes are heard 96.4% against 98.2% for single picked notes.
  But 786 of the 1,088 legato-like notes have an attack (the heuristic also picks connected picked notes), so the fair
  comparison is the soft path: **GuitarSet solo hears 218 of 243 soft-path notes (89.7%)**, comp 21 of 59, against the
  soft bench's 36 of 82 (and the normal bench has almost no soft-path notes to compare). Real fast legato does lose
  about a tenth on the soft path, by the same failure (`act` median 0.19, `rise` 0.31).
- **So the 21% is mostly the soft bench** (in direction; real soft-path legato loses about 10%): its `legato_fast` hammer-on at 0.35 of the level (calibrated on the
  attack's brightness against EG-IPT, `t1_finger_cal.py`, not on its sustained level) is quieter, for the note model,
  than real fast legato. The bench's own normal finger (99%) is closer to what GuitarSet shows.
- On the way: the factory's EG-IPT labels read the legato note's pitch a semitone short on one gesture in five (the
  median over the 50 ms where the change was found still holds the glide; 693 of 3,527 gestures; it made 1,395 of the
  first run's EG-IPT notes "wrong"). The bench set re-reads the settled pitch 100 to 350 ms after the change, and leaves out a gesture whose
  pitch does not settle within two semitones of the label: 95 of 1,078 pull-offs (9%), 11 of 1,079 hammer-ons, no
  slides. The pull-off figure is of the ones that settle, likely not the hardest. The
  egipt-v1 store's labels (used by T1, which reads the class, not the pitch) are unchanged; any pitch user of that
  store has this error.

## 3. The proposal (behind a flag, off by default)

`YAMES_VERIFY_SOFT_RISE=<rise>` (`detect/verifier.rs`, `soft_rise_rescue`, read once a process): on the soft path, a
note **written** as a hammer-on or pull-off (`Expected::legato`, set from the score's kind), not a chord tone,
unbent, that the rule left short of Yes, is heard when its own "just started" is at least `<rise>` (0.3 to 0.9),
its "sounding" at least 0.4 of the threshold (0.16), it did not sound before (`pre` under half of `act`) and no
neighbour semitone (+-1, +-2) started harder in its window. It is the attack path's existing "the written pitch
started here" (`rise >= 0.5`, `act >= 0.4 x 0.40`) carried to the soft path for legato-written notes only. Unit test
`the_soft_rise_rescue_hears_a_quiet_hammer_on_written_legato` (off, on, under the bar, not legato, a rival).

| | flag off | 0.4 | 0.5 |
|---|---|---|---|
| detect:check, bench synth 1 (`fast.json`, 1,704 gated) | 0 worse / 0 better | 0 / 0 | 0 / 0 |
| detect:check, bench synth 2 (`fast-synth2.json`) | 0 / 0 | 0 / 0 | 0 / 0 |
| soft bench, good hammer-ons + pull-offs heard | 266 of 336 (79.2%) | **285 (84.8%)** | 282 (83.9%) |
| soft bench, flips | | 29, all Unsure to Yes on played notes (19 good, 10 `weak`) | 25, the same kind |
| GuitarSet 05 as written (no legato marks) | | 0 metrics moved | 0 moved |
| EG-IPT legato set | | 0 moved | 0 moved |
| GuitarSet 05 with legato marks: good legato-written heard | 987 of 1,088 (90.7%) | 993 (91.3%) | 992 |
| GuitarSet 05 with legato marks: a wrong note heard | | **0** (the 17 flips are 6 distinct notes played as written, counted in the good, omit and wrong copies) | 0 |
| GuitarSet 05, 1,028 hammer-ons and pull-offs written two semitones from a ringing note and not played (`gs_legato_marks --skipped`) | Yes 2, No 984, Wrong 38, Unsure 4 | **the same** | the same |
| GuitarSet 05 with legato marks: timing scatter | | `gs_pickup_comp|pull` 16.9 to 21.9 ms (n 12); others within 0.1 ms | |

How much the safety rows prove (review): the fast bench's normal finger sends only 2 of 336 hammer-ons down the soft
path, and the bench never omits a legato note, so detect:check says little about this rule; EG-IPT's legato is all
attack-anchored, so "0 moved" there was certain. The real tests are GuitarSet's: 238 wrong notes written legato (70 on
the soft path, 1 passing `act` and `pre`; the neighbour check is what rejects a note 1 or 2 semitones off) and the
1,028 skipped ones. Not measured: a botched hammer-on that half sounds, and wrong notes 3 or more semitones away.

What it does and does not do: it is safe on everything measured (no gated cell worse, no wrongly heard note on real
or synthetic audio), but it recovers a quarter of the soft bench's loss and 0.6 points of real legato. It leaves the
23 notes the soft bench calls **No** (their `act` is under 0.2), the 21 attack-path ones, and the cause itself (the
note model's slow, low "sounding" on quiet short notes) untouched.

**Recommendation: keep it off.** (The review agrees.) The neighbour check is strict (`rise >= rival`, no floor):
the note hammered from sits at +-1 or 2 semitones, and on GuitarSet it blocked about 4 of the notes that passed
everything else; recall, not safety. It is a rule tuned where the evidence is a synthetic level of doubtful realism.
The real gains are inside noise. The honest next steps are:
1. measure fast legato from a second real player (owner corpus, card #85), which decides whether the soft bench's
   `legato_fast` is realistic;
2. if it is, the fix belongs to the note model (N1: soft, fast legato in its training, where "sounding" is the
   output that lags), not the rule;
3. the factory soft finger's level could be calibrated on the sustained level as well as the attack.

## 4. Review (independent, fresh agent, 2026-11-21)

Verdict: the rule code is correct and changes nothing with the variable unset (or out of range); keeping it off is
right; the stage diagnosis holds; the write-up overstated the safety evidence and how little real audio loses. Every
number spot-checked matched the dumps. Findings and what was done:

1. OK: off is off; bounds, chords, bends, hammer/pull only; `verify` / `verify_with` consistent.
2. NIT: the unit test could not catch the `act`, `pre`, chord or bend checks going. Added: act 0.10 stays No, a note
   sounding before and a chord tone stay short of Yes.
3. NIT: the bench did not record the flag. Added `about.verifySoftRise`.
4. RISK: the strict neighbour check costs recall (above). No change while off.
5. OK: `bucket()` replays the rule; the dump's pass-0 mapping and `fluxNear` scale are right.
6. NIT: "no bucket is the rule's own" came from the order of the buckets. Corrected (section 1).
7, 8. RISK: the fast bench and EG-IPT could not show a false Yes from this rule; the EG-IPT pull-off figure leaves out
   9% that do not settle. Said (sections 2 and 3).
9. BUG (measurement): `gs_legato_marks.py` never marked an omitted note legato (GuitarSet's `omit` decoys sit in gaps,
   so none is legato-like). The marking now goes by the written time, and `--skipped` writes 1,028 skipped hammer-ons
   and pull-offs on real audio: the flag changes none (table).
10. RISK: the wrong-note evidence was about 6 notes. Said; the skipped set adds 1,028.
11. RISK: "real audio does not show the loss" compared all legato-like notes; on the soft path GuitarSet solo loses
    about 10%. Corrected (section 2).

**A better small fix, from the review**: the harm a player sees is the 23 soft-bench notes called **No** ("you
skipped it") that were played; Unsure is never a miss. For a note written hammer/pull on the soft path, No could
become Unsure when its own rise is 0.3 or more (12 of the 23). It can never give credit. Not built: it needs the
measurement gaps closed first (a botched hammer-on in the bench; the skipped set above is the real-audio half of it).

## Reproduce

```sh
B=detect-bench   # release, --features detect-tract
$B run --fast --notes --out <o>/synth --dump-verdicts <o>/synth.jsonl
$B run --fast --notes --bench-finger soft --out <o>/soft --dump-verdicts <o>/soft.jsonl
python -m tools.ml.scripts.egipt_bench_set && $B run --dir ~/projects/.datasets/egipt-bench --dump-verdicts <o>/egipt.jsonl
$B run --dir ~/projects/.datasets/guitarset-bench --only 05_ --dump-verdicts <o>/gs.jsonl
python -m tools.ml.scripts.gs_legato_marks --skipped && $B run --dir ~/projects/.datasets/guitarset-bench-legato --dump-verdicts <o>/gsl.jsonl
python -m tools.ml.scripts.t1_legato_recall <o>/synth.jsonl --pair <o>/soft.jsonl --kinds hammer,pull --medians
python -m tools.ml.scripts.t1_legato_recall <o>/gs.jsonl --gs
YAMES_VERIFY_SOFT_RISE=0.4 $B run ...   # the proposal
```
Runs of 2026-11-21: `/tmp/t1-5/d141/`, `/tmp/t1-5/r141/`.
