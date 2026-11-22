"""Calibrate the factory synth's soft finger (card #137) against real DI hammer-ons and pull-offs.

    python -m tools.ml.scripts.t1_finger_cal [--takes 60] [--old]

Renders legato drills as `factory.render` would (a DI chain), and prints the attack features
(`t1_di_diag.features`: level jump, HF jump, flux, rise) of hammer, pull and picked onsets, next to EG-IPT's DI.
EG-IPT DI (train split, `t1-di-diagnosis.md`): hammer jump -0.5 dB, HF +7.9 dB (p10 -3.6, p90 24.2), flux 31;
pull -1.8 dB, HF +7.2, flux 24; picked +33 dB, HF +28 (from silence).
"""
from __future__ import annotations

import argparse

import numpy as np
from scipy import signal

from .. import t1
from ..factory import chains, store, takes
from ..factory import synth as gs
from .t1_di_diag import features, med


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--takes", type=int, default=60)
    ap.add_argument("--old", action="store_true", help="the old finger (synth-v1)")
    ap.add_argument("--chain", default="di")
    a = ap.parse_args()
    F = {}
    for i in range(a.takes):
        seed = 777_000 + i
        rng = np.random.default_rng(seed)
        ex = takes.drill("legato", rng, i)
        timbre = gs.Timbre.draw(rng, soft_finger=not a.old)
        notes, labels, seconds = takes.build_take(ex, ex["tempo"]["passAtBpm"], "good", seed, timbre)
        dry = gs.render_strings(notes, seconds, seed=seed, timbre=timbre, rev=1)  # as calibrated (T1-4)
        y = chains.apply(dry, gs.SR, chains.draw(rng, a.chain))
        y = signal.resample_poly(y, 147, 320).astype(np.float32)
        for lab in labels:
            if lab["cls"] < 0 or not lab["on"]:
                continue
            s0 = int(round(lab["on"][0][0] * store.RATE)) - t1.PRE
            if s0 < 0 or s0 + t1.WINDOW > len(y):
                continue
            F.setdefault(takes.CLASSES[lab["cls"]], []).append(features(y[s0:s0 + t1.WINDOW]))
    for c, fs in F.items():
        hf = [f["hf_jump_db"] for f in fs]; j = [f["jump_db"] for f in fs]
        print(f"{c:8s} n={len(fs):4d} jump {med(j):6.1f} (p10 {np.percentile(j, 10):5.1f} p90 {np.percentile(j, 90):5.1f})  "
              f"hf {med(hf):6.1f} (p10 {np.percentile(hf, 10):5.1f} p90 {np.percentile(hf, 90):5.1f})  flux {med([f['flux'] for f in fs]):6.1f}  rise {med([f['rise_ms'] for f in fs]):4.1f}")


if __name__ == "__main__":
    main()
