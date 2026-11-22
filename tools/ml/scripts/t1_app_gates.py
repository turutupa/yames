"""T1's real-audio gates as the app answers (`detect/technique.rs::answer`), not per class:
`python -m tools.ml.scripts.t1_app_gates t1d t1f ...`.

`t1_gates.py` reads `eval.json`, whose "sure" table counts a class only when that one class reaches 0.9, so a slide
the model splits between slide and hammer is "not answered" there although the app, which sums hammer, pull, slide
and tap, answers it legato. This runs each model over EG-IPT's held-out neck pickup (as recorded, and its DI through
the six chains, seeds fixed as in `train.t1 --eval`) and counts what the app would say: legato called picked
(p(picked) >= t), legato answered (the four legato classes together >= 0.9), and for picked onsets, caught and
called legato. Thresholds `--t 0.9[,0.8,...]` apply to p(picked) only.
"""
from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
import torch

from .. import t1
from ..train.t1 import AUG_KINDS, MODELS, Onsets

LEG = [1, 2, 3, 4]


def windows(ds):
    xs, ys = [], []
    for x, y in torch.utils.data.DataLoader(ds, batch_size=512, num_workers=6):
        xs.append(x.numpy()); ys.append(y.numpy())
    return np.concatenate(xs), np.concatenate(ys)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("runs", nargs="+")
    ap.add_argument("--t", default="0.9")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    ts = [float(v) for v in a.t.split(",")]
    cells = {"as recorded": Onsets("heldout", 0, 0, balanced=False, sets=("egipt-v1",))}
    for k in AUG_KINDS:
        cells[f"DI via {k}"] = Onsets("heldout", 0, 0, balanced=False, sets=("egipt-v1",), through=k)
    data = {name: windows(ds) for name, ds in cells.items()}
    res = {}
    for run in a.runs:
        m = t1.load(MODELS / run / "ckpt.pt")
        res[run] = {}
        for name, (x, y) in data.items():
            with torch.no_grad():
                p = np.concatenate([torch.softmax(m(torch.from_numpy(x[i:i + 512])), -1).numpy() for i in range(0, len(x), 512)])
            leg, pk = np.isin(y, LEG), y == 0
            lsum = p[:, LEG].sum(1)
            row = {"legato_n": int(leg.sum()), "picked_n": int(pk.sum()), "legato_answered": int((leg & (lsum >= 0.9) & (p[:, 0] < 0.9)).sum())}
            for t in ts:
                row[f"legato_called_picked@{t}"] = int((leg & (p[:, 0] >= t)).sum())
                row[f"picked_caught@{t}"] = int((pk & (p[:, 0] >= t)).sum())
            row["picked_called_legato"] = int((pk & (lsum >= 0.9)).sum())
            res[run][name] = row
    if a.out:
        pathlib.Path(a.out).write_text(json.dumps(res, indent=1))
    t0 = ts[0]
    print(f"| cell | run | legato called picked (p >= {t0}) | legato answered (sum >= 0.9) | picked caught | picked called legato |")
    print("|---|---|---|---|---|---|")
    for name in data:
        for run in a.runs:
            r = res[run][name]
            print(f"| EG-IPT neck {name} | {run} | {r[f'legato_called_picked@{t0}']}/{r['legato_n']} | {100 * r['legato_answered'] / r['legato_n']:.1f}% | "
                  f"{100 * r[f'picked_caught@{t0}'] / r['picked_n']:.0f}% | {r['picked_called_legato']}/{r['picked_n']} |")
    for run in a.runs:
        tot = {k: sum(res[run][n][k] for n in data) for k in res[run]["as recorded"]}
        print(f"{run}: all cells: legato called picked " + ", ".join(f"@{t} {tot[f'legato_called_picked@{t}']}" for t in ts)
              + f" of {tot['legato_n']}; legato answered {100 * tot['legato_answered'] / tot['legato_n']:.1f}%")


if __name__ == "__main__":
    main()
