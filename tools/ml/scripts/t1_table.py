"""T1's per-class tables from `<run>/eval.json` (after `train.t1 --eval`), for plans/ml/results/:
`python -m tools.ml.scripts.t1_table t1 t1b`.

Per class: recall (argmax), and at the verifier's threshold (p >= 0.9) the
precision of what it claims and the share of that class it says anything
about. The last table is the verifier's question: of the notes really played
legato (hammer, pull, slide, tap), how many it would call "picked" with
p >= 0.9, and the reverse.
"""
import json
import os
import pathlib
import sys

import numpy as np

MODELS = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))
CELLS = (("heldout", "egipt-v1|all", "EG-IPT neck pickup (held out), DI + amp + room"), ("heldout", "egipt-v1|real_room_mic", "EG-IPT neck pickup, room mic"),
         ("val", "techs-v1|all", "Guitar-TECHS validation (real, picked and palm mute only)"), ("val", "synth-v1|all", "synthetic validation, all chains"),
         ("val", "synth-v1|phone_mic", "synthetic validation, phone mic"), ("val", "synth-v1|laptop_noisy", "synthetic validation, noisy laptop"))

for run in sys.argv[1:]:
    e = json.load(open(MODELS / run / "eval.json"))
    C = e["classes"]
    print(f"## {run} (step {e['step']})\n")
    for split, key, label in CELLS:
        if key not in e[split]["conf"]:
            continue
        c, s = np.array(e[split]["conf"][key]), np.array(e[split]["sure"][key])
        n = c.sum(1)
        print(f"### {label}: accuracy {100 * np.trace(c) / c.sum():.1f}%; at p >= 0.9 it answers {100 * s.sum() / c.sum():.0f}% of onsets, {100 * np.trace(s) / max(s.sum(), 1):.1f}% right\n")
        print("| class | n | recall | p >= 0.9: precision | claims | covers |\n|---|---|---|---|---|---|")
        for i, k in enumerate(C):
            if n[i]:
                print(f"| {k} | {n[i]} | {100 * c[i, i] / n[i]:.0f} | {100 * s[i, i] / max(s[:, i].sum(), 1):.1f} | {s[:, i].sum()} | {100 * s[i].sum() / n[i]:.0f} |")
        cols = [C.index(k) for k in ("hammer", "pull", "slide", "tap")]
        legato = [i for i in cols if n[i]]
        if legato:
            nl = n[legato].sum()
            print(f"\nLegato played, called picked at p >= 0.9: {s[legato, 0].sum()} of {nl} ({100 * s[legato, 0].sum() / nl:.2f}%). "
                  f"Picked played, called legato at p >= 0.9: {s[0, cols].sum()} of {n[0]} ({100 * s[0, cols].sum() / max(n[0], 1):.2f}%). "
                  f"Picked played, called picked at p >= 0.9: {100 * s[0, 0] / max(n[0], 1):.0f}%.")
        print()
