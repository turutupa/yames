"""A six-string plucked-string synth with playing techniques, for TRAINING data.

Ported from the research prototype (`prototypes/bench/guitar_synth.py`), with
a `Timbre` drawn per Take so no two guitars are alike. It is deliberately not
the bench's Rust synth (`detect-bench/synth.rs`).


Synthetic means synthetic: this is an extended Karplus-Strong model, not a
guitar. It exists so that every technique Yames writes in a tab (picked,
hammer-on, pull-off, tap, slide, bend, vibrato, palm mute, dead note, strum,
ringing sweep) has audio with exact ground truth, through capture chains that
roughly stand for a DI, a high-gain DI, a laptop microphone and a phone
microphone. It says what a detector does on signals built to be hard in the
ways those techniques are hard; it says nothing final about a real rig.

Model, per string: a delay line whose length follows a per-sample f0 curve
(fractional read), a one-pole loop low-pass and a per-sample loop gain.
  * pick          a filtered noise burst one period long, plus a 2 ms click
  * hammer / tap  no burst: the delay length jumps to the new fret, the loop
                  loses a little energy and a small low thump is added
  * pull-off      the length jumps down and a weak pluck is added
  * slide         the f0 curve steps through the frets in between
  * bend/vibrato  the f0 curve moves continuously
  * palm mute     heavy loop loss and a darker loop filter
  * dead note     a pick on a string that is damped at once
A string holds one note at a time; a new note on a string replaces the old
one, and notes on different strings overlap for as long as each is held (or
past that when `ring` is set), as on the instrument.
"""
from __future__ import annotations

import dataclasses
import math
from typing import Dict, List, Optional, Sequence

import numpy as np
from numba import njit
from scipy import signal

SR = 48_000
STANDARD_TUNING = [64, 59, 55, 50, 45, 40]  # string 1..6, as the packs write it


def midi_hz(m: float) -> float:
    return 440.0 * 2.0 ** ((m - 69.0) / 12.0)


@dataclasses.dataclass
class Note:
    """One written note as it is actually played."""

    t: float  # seconds, when the note starts to sound
    dur: float  # seconds it is held
    string: int  # 1..6
    midi: float
    tech: Sequence[str] = ()
    vel: float = 1.0  # pick strength, 0..1
    legato_strength: float = 0.35  # level of a hammer/pull/tap against a pick
    bend: float = 0.0  # semitones the note is bent up to
    bend_ms: float = 180.0
    release: bool = False  # the bend comes back down
    prebend: bool = False  # starts bent and is let down
    slide_from: Optional[float] = None  # midi the slide starts from
    slide_ms: float = 70.0
    vibrato_cents: float = 0.0
    ring: bool = False  # not damped at the end of `dur`
    # bookkeeping for ground truth
    onset_id: int = -1
    note_id: int = -1
    written_midi: Optional[float] = None  # what the score asked for
    present: bool = True  # False: written but not played


@dataclasses.dataclass
class Timbre:
    """One guitar, one set of strings, one pick, as far as this model goes."""

    sustain: float = 1.0  # exponent on the loop loss: >1 dies sooner
    bright: float = 0.0  # added to the loop low-pass coefficient (darker when positive)
    pick_cutoff: float = 1.0  # scale of the pick burst's cutoff
    pick_pos: float = 0.0  # 0: none; else the comb of a pick at this share of the string
    click: float = 0.12  # level of the pick's click
    detune_cents: float = 0.0  # the whole guitar
    string_cents: Sequence[float] = (0, 0, 0, 0, 0, 0)
    # the soft finger (card #137, `render --soft-finger`): a hammer-on and a pull-off excite the string through a
    # fingertip, not a pick, so their bursts are dark (2nd-order low-pass at these Hz) and `finger_level` of the old
    # model's. 0: the old model (synth-v1, whose DI hammer-ons are as bright as its picks; results/t1-di-diagnosis.md)
    finger_cut: float = 0.0
    finger_drive_cut: float = 0.0
    pull_cut: float = 0.0
    finger_level: float = 1.0

    @staticmethod
    def draw(rng: np.random.Generator, soft_finger: bool = False) -> "Timbre":
        t = Timbre._draw(rng)
        if soft_finger:  # drawn after the old ones, so the rest of a take's timbre is what it always was
            t.finger_cut = float(rng.uniform(*SOFT["finger_cut"]))
            t.finger_drive_cut = float(rng.uniform(*SOFT["finger_drive_cut"]))
            t.pull_cut = float(rng.uniform(*SOFT["pull_cut"]))
            t.finger_level = float(rng.uniform(*SOFT["finger_level"]))
        return t

    @staticmethod
    def _draw(rng: np.random.Generator) -> "Timbre":
        return Timbre(
            sustain=float(rng.uniform(0.6, 2.2)),
            bright=float(rng.uniform(-0.2, 0.3)),
            pick_cutoff=float(rng.uniform(0.5, 1.8)),
            pick_pos=float(rng.choice([0.0, rng.uniform(0.08, 0.3)])),
            click=float(rng.uniform(0.0, 0.25)),
            detune_cents=float(rng.normal(0, 6)),
            string_cents=tuple(float(v) for v in rng.normal(0, 3, 6)),
        )


# the soft finger's ranges (calibrated against EG-IPT's DI hammer-ons and pull-offs: `scripts/t1_finger_cal.py`)
# (medians on a DI: hammer jump -0.8 dB, HF +9.7 dB, flux 37; EG-IPT -0.5, +7.9, 31; the old finger +3.2, +27.3, 87)
SOFT = {"finger_cut": (150.0, 400.0), "finger_drive_cut": (250.0, 700.0), "pull_cut": (300.0, 800.0), "finger_level": (0.2, 0.5)}


def _dark_burst(rng: np.random.Generator, n: int, cutoff_hz: float) -> np.ndarray:
    """A noise burst through a 2nd-order low-pass: a fingertip, not a pick."""
    x = rng.uniform(-1.0, 1.0, n)
    if n > 8:
        b, a = signal.butter(2, min(0.99, cutoff_hz / (SR / 2)))
        x = signal.lfilter(b, a, x)
    x -= x.mean()
    return x / (np.max(np.abs(x)) + 1e-9)


@njit(cache=True)
def _string_loop(f0: np.ndarray, exc: np.ndarray, gain: np.ndarray, lp: np.ndarray, sr: int) -> np.ndarray:
    n = f0.shape[0]
    size = 2048
    buf = np.zeros(size)
    out = np.zeros(n)
    w = 0
    y_lp = 0.0
    for i in range(n):
        f = f0[i]
        if f <= 0.0:
            y = exc[i]
            y_lp = 0.0
        else:
            d = sr / f - 0.5  # the loop filter costs about half a sample
            if d < 2.0:
                d = 2.0
            if d > size - 4:
                d = size - 4
            di = int(d)
            frac = d - di
            r0 = (w - di) % size
            r1 = (w - di - 1) % size
            x = buf[r0] * (1.0 - frac) + buf[r1] * frac
            a = lp[i]
            y_lp = (1.0 - a) * x + a * y_lp
            y = exc[i] + gain[i] * y_lp
        buf[w] = y
        w = (w + 1) % size
        out[i] = y
    return out


def _burst(rng: np.random.Generator, n: int, cutoff_hz: float) -> np.ndarray:
    x = rng.uniform(-1.0, 1.0, n)
    if n > 8:
        b, a = signal.butter(1, min(0.99, cutoff_hz / (SR / 2)))
        x = signal.lfilter(b, a, x)
    x -= x.mean()
    peak = np.max(np.abs(x)) + 1e-9
    return x / peak


def render_strings(notes: Sequence[Note], seconds: float, seed: int = 1, timbre: Optional[Timbre] = None, *, rev: int,
                   per_string: Optional[Dict[int, np.ndarray]] = None) -> np.ndarray:
    """The dry sum of the six strings, mono, float64.

    `rev` (card #140): 1 is the synth every set before synth-v3 was rendered with. In 1, a note written as the START
    of a slide whose string still rings took the legato branch (its own `slide` mark counted) and sounded like a
    hammer-on, while its label says picked; 2 picks it. And in 1 and 2 a slid-TO note (`slide_from`) took the slide
    branch only with a `slide` mark of its own, which `takes.build_take` does not give it, so 94 to 97% of the
    synthetic `slide` labels were rendered as picks; 3 slides them (`slide_from` decides, as the label's `slid`
    does). A note whose start differs from rev 1 still draws rev 1's random numbers from the Take's generator (and
    drops them) and takes its own noise from its own generator: every other string and every earlier note is the
    same sample (later notes on its string ring on from a different state).
    """
    rng = np.random.default_rng(seed)
    tb = timbre or Timbre()
    n = int(seconds * SR)
    mix = np.zeros(n)
    click = np.zeros(n)
    for s in range(1, 7):
        mine = sorted((x for x in notes if x.string == s and x.present), key=lambda x: x.t)
        if not mine:
            continue
        f0 = np.zeros(n)
        exc = np.zeros(n)
        gain = np.full(n, 0.0)
        lp = np.full(n, 0.35)
        for k, note in enumerate(mine):
            i0 = max(0, int(round(note.t * SR)))
            if i0 >= n:
                continue
            nxt = mine[k + 1].t if k + 1 < len(mine) else seconds
            held_end = min(note.t + note.dur, nxt)
            sound_end = nxt if note.ring else held_end
            i_held = min(n, int(round(held_end * SR)))
            i_end = min(n, int(round(sound_end * SR)))
            i_next = min(n, int(round(nxt * SR)))
            tech = set(note.tech)
            f_note = midi_hz(note.midi + (tb.detune_cents + tb.string_cents[s - 1]) / 100.0)

            # --- pitch curve over the life of the note
            span = np.arange(i_next - i0) / SR
            cents = np.zeros(i_next - i0)
            if note.bend > 0:
                rise = np.clip(span / (note.bend_ms / 1000.0), 0.0, 1.0)
                shape = 0.5 - 0.5 * np.cos(np.pi * rise)
                if note.prebend:
                    cents += note.bend * 100.0 * (1.0 - shape)
                elif note.release:
                    half = max(1e-3, (held_end - note.t) / 2.0)
                    up = np.clip(span / (note.bend_ms / 1000.0), 0.0, 1.0)
                    down = np.clip((span - half) / (note.bend_ms / 1000.0), 0.0, 1.0)
                    cents += note.bend * 100.0 * ((0.5 - 0.5 * np.cos(np.pi * up)) - (0.5 - 0.5 * np.cos(np.pi * down)))
                else:
                    cents += note.bend * 100.0 * shape
            if note.vibrato_cents > 0:
                depth = np.clip((span - 0.12) / 0.15, 0.0, 1.0)
                cents += note.vibrato_cents * depth * np.sin(2 * np.pi * 5.5 * span)
            if note.slide_from is not None:
                steps = int(round(note.midi - note.slide_from))
                if steps != 0:
                    frac = np.clip(span / (note.slide_ms / 1000.0), 0.0, 1.0)
                    # fret by fret: the pitch moves in semitone steps
                    pos = np.floor(frac * abs(steps) + 1e-9)
                    pos = np.minimum(pos, abs(steps))
                    cents += -100.0 * np.sign(steps) * (abs(steps) - pos)
            f0[i0:i_next] = f_note * 2.0 ** (cents / 1200.0)

            # --- loop gain and brightness
            sustain = 0.9985 if note.midi < 52 else 0.998 if note.midi < 64 else 0.9972
            bright = 0.30
            if "palmMute" in tech:
                sustain, bright = 0.972, 0.72
            if "dead" in tech:
                sustain, bright = 0.90, 0.80
            if "harmonic" in tech:
                sustain, bright = 0.9992, 0.55
            sustain = sustain ** tb.sustain
            bright = float(np.clip(bright + tb.bright, 0.05, 0.9))
            gain[i0:i_end] = sustain
            lp[i0:i_next] = bright
            if i_end < i_next:
                # the finger comes off or the hand damps: gone in about 15 ms
                gain[i_end:i_next] = 0.90
            if i_held < i_end:
                pass  # ringing on past its written length

            # --- how the note starts
            period = max(2, int(round(SR / f_note)))
            previous_sounding = k > 0 and (mine[k - 1].ring or mine[k - 1].t + mine[k - 1].dur >= note.t - 0.03)
            finger = bool(tech & {"hammer", "pull", "tap"})
            from_nowhere = bool(tech & {"hammer", "tap"}) and not previous_sounding

            def branch_of(r: int) -> str:
                """How the note starts in rev `r` (see `render_strings`)."""
                if r <= 1:
                    leg = bool(tech & {"hammer", "pull", "tap", "slide"}) and previous_sounding
                elif r == 2:  # not a slide's start
                    leg = (finger or ("slide" in tech and note.slide_from is not None)) and previous_sounding
                else:  # and a slid-to note is legato whether or not it carries a slide mark of its own
                    leg = (finger or note.slide_from is not None) and previous_sounding
                if leg and note.slide_from is not None and (r >= 3 or "slide" in tech):
                    return "slide"
                return "legato" if leg else "nowhere" if from_nowhere else "pick"

            branch = branch_of(rev)
            legato = branch in ("slide", "legato")
            take_rng = rng
            old = branch_of(1)
            if old != branch:
                # rev 1's draws for this note, dropped; this note's noise from its own generator
                room = i_next - i0
                if old == "slide":
                    rng.uniform(-1, 1, min(room, int(note.slide_ms / 1000.0 * SR)))
                elif old == "legato":
                    if "pull" not in tech:
                        rng.uniform(-1, 1, min(int((0.006 if tb.finger_cut > 0 else 0.004) * SR), room))
                    rng.uniform(-1, 1, min(period, room))
                elif old == "nowhere":
                    rng.uniform(-1, 1, min(period, room))
                else:
                    rng.uniform(-1, 1, min(period, room))
                    rng.uniform(-1, 1, min(int(0.002 * SR), n - i0))
                rng = np.random.default_rng([seed, 140, s, k])
            if branch == "slide":
                # the string keeps sounding; a little friction, a little loss
                m = min(i_next - i0, int(note.slide_ms / 1000.0 * SR))
                gain[i0:i0 + m] = min(sustain, 0.994)
                exc[i0:i0 + m] += 0.01 * note.vel * rng.uniform(-1, 1, m)
            elif legato:
                strength = note.legato_strength * note.vel
                keep = int(min(period * 2, i_next - i0))
                # the string loses energy when its length changes under a finger
                gain[i0:i0 + keep] = sustain * (0.80 if "pull" not in tech else 0.72)
                soft = tb.finger_cut > 0
                if soft:
                    strength *= tb.finger_level
                if "pull" in tech:
                    m = min(period, i_next - i0)
                    exc[i0:i0 + m] += 0.5 * strength * (_dark_burst(rng, m, tb.pull_cut) if soft else _burst(rng, m, 2500.0))[:m]
                elif soft:
                    m = min(int(0.006 * SR), i_next - i0)
                    exc[i0:i0 + m] += 0.9 * strength * _dark_burst(rng, m, tb.finger_cut) * np.hanning(m)
                    m2 = min(period, i_next - i0)
                    exc[i0:i0 + m2] += 0.35 * strength * _dark_burst(rng, m2, tb.finger_drive_cut)[:m2]
                else:
                    m = min(int(0.004 * SR), i_next - i0)
                    thump = _burst(rng, m, 900.0) * np.hanning(m)
                    exc[i0:i0 + m] += 0.9 * strength * thump
                    # the finger landing also drives the new length directly
                    m2 = min(period, i_next - i0)
                    exc[i0:i0 + m2] += 0.35 * strength * _burst(rng, m2, 1800.0)[:m2]
            elif from_nowhere:
                strength = max(0.25, note.legato_strength) * note.vel
                m = min(period, i_next - i0)
                exc[i0:i0 + m] += 0.8 * strength * _burst(rng, m, 1500.0)[:m]
                gain[i0:i0 + 1] = 0.0
            else:
                # picked: the old note on this string stops, a burst starts the new
                cutoff = (1800.0 if "palmMute" in tech else 4200.0) * tb.pick_cutoff
                if "harmonic" in tech:
                    cutoff = 2500.0
                m = min(period, i_next - i0)
                burst = note.vel * _burst(rng, m, cutoff)[:m]
                exc[i0:i0 + m] += burst
                if tb.pick_pos > 0 and not ("harmonic" in tech):
                    # a pick at a share of the string notches the harmonics there
                    lag = max(1, int(period * tb.pick_pos))
                    m2 = min(m, i_next - i0 - lag)
                    if m2 > 0:
                        exc[i0 + lag:i0 + lag + m2] -= 0.8 * burst[:m2]
                gain[i0:i0 + 1] = 0.0  # the pick stops the string for an instant
                c = min(int(0.002 * SR), n - i0)
                click[i0:i0 + c] += tb.click * note.vel * rng.uniform(-1, 1, c) * np.linspace(1.0, 0.0, c)
            rng = take_rng
        y = _string_loop(f0, exc, gain, lp, SR)
        if per_string is not None:  # a check's view (`scripts/slide_start_count.py`): each string alone, clicks apart
            per_string[s] = y
        mix += y
    if per_string is not None:
        per_string[0] = click
    return mix + click
