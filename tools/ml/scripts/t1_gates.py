"""T1's verifier gates, side by side for several runs (from each run's `eval.json` and AG-PT `agpt*.json`):
`python -m tools.ml.scripts.t1_gates t1b t1c`.

Per cell (a set and a capture chain), at the verifier's threshold p >= 0.9:
- legato called picked: hammer, pull, slide and tap onsets the model calls picked (the false accusation; gate ~0);
- legato answered: share of legato onsets it calls hammer, pull, slide or tap (the coverage that rises with t1c);
- picked caught: share of picked onsets it calls picked (what it can say "that was picked" about);
- picked called legato: picked onsets it calls legato (on AG-PT-set: gate <= 0.05%).
`via_<kind>` cells are the DI recordings of that split put through that chain with fixed seeds (`train.t1 --eval`).
Then palm mute, slide and harmonic per class: recall, and at p >= 0.9 precision and coverage.
"""
import json
import os
import pathlib
import sys

import numpy as np

MODELS = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))
C = ["picked", "hammer", "pull", "slide", "tap", "palm_mute", "harmonic"]
LEG = [1, 2, 3, 4]
KINDS = ("laptop_mic", "phone_mic", "phone_agc", "laptop_noisy", "laptop_reverb", "bt")
CELLS = ([("heldout", "egipt-v1|all", "EG-IPT neck (held out), as recorded")] + [("heldout", f"egipt-v1|via_{k}", f"EG-IPT neck DI via {k}") for k in KINDS]
         + [("val", "synth-v1|phone_mic", "synthetic val, phone mic"), ("val", "synth-v1|laptop_noisy", "synthetic val, noisy laptop"),
            ("val", "synth-v1|phone_agc", "synthetic val, phone AGC"), ("val", "synth-v1|bt", "synthetic val, Bluetooth")]
         + [("val", f"synth-v1|via_{k}", f"synthetic val DI via {k}") for k in KINDS]
         + [("val", "techs-v1|all", "Guitar-TECHS val (real)")]
         + [("val", "synth-pl-v1|all", "synthetic val, legato played picked (all chains)")]
         + [("val", f"synth-pl-v1|{k}", f"synthetic val, legato played picked, {k}") for k in ("di", "phone_mic", "phone_agc", "laptop_noisy", "bt")])


def pct(k, n, d=1):
    return f"{100 * k / n:.{d}f}% ({k}/{n})" if n else "-"


def gates(c, s):
    n = c.sum(1)
    nl = n[LEG].sum()
    return [pct(s[LEG, 0].sum(), nl, 2), pct(s[LEG][:, LEG].sum(), nl, 0), pct(s[0, 0], n[0], 0), pct(s[0, LEG].sum(), n[0], 2)]


def main(runs):
    ev = {r: json.load(open(MODELS / r / "eval.json")) for r in runs}
    print("| cell | run | legato called picked | legato answered | picked caught | picked called legato |\n|---|---|---|---|---|---|")
    for split, key, label in CELLS:
        for r in runs:
            e = ev[r].get(split, {})
            if key not in e.get("conf", {}):
                continue
            c, s = np.array(e["conf"][key]), np.array(e["sure"].get(key, np.zeros((7, 7))))
            print(f"| {label} | {r} | " + " | ".join(gates(c, s)) + " |")
    for r in runs:
        for f in sorted((MODELS / r).glob("agpt*.json")):
            j = json.load(open(f))
            conf, sure = j.get("conf", {}), j.get("sure", {})
            if "pooled" in conf:
                c, s = np.array(conf["pooled"]), np.array(sure["pooled"])
                print(f"| AG-PT-set {f.stem[4:].strip('-') or 'as recorded'} (7 players) | {r} | - | - | {pct(s[0, 0], c[0].sum(), 0)} | {pct(s[0, LEG].sum(), c[0].sum(), 3)} |")
    print("\nPer class (recall; at p >= 0.9 precision and coverage):\n")
    print("| cell | run | palm mute | slide | harmonic |\n|---|---|---|---|---|")
    for split, key, label in CELLS:
        for r in runs:
            e = ev[r].get(split, {})
            if key not in e.get("conf", {}):
                continue
            c, s = np.array(e["conf"][key]), np.array(e["sure"].get(key, np.zeros((7, 7))))
            cell = []
            for i in (5, 3, 6):
                n = c[i].sum()
                cell.append("-" if not n else f"{100 * c[i, i] / n:.0f} / {100 * s[i, i] / max(s[:, i].sum(), 1):.1f} / {100 * s[i].sum() / n:.0f} (n={n})")
            if any(x != "-" for x in cell):
                print(f"| {label} | {r} | " + " | ".join(cell) + " |")


if __name__ == "__main__":
    main(sys.argv[1:])
