#!/usr/bin/env python3
"""Rhythm x tempo x lag band, one number a tree: the share of the playing
scored on the right grid (percent), averaged over the band's lags and the
layer's sources.

    grid-probe-bands.py label=path [label=path ...] [--layer audio|ts] [--click N] [--bands 0-25,30-55,...]

Bands of raw lag, ms: 0-25 (below any acoustic rig), 30-55 (a tight rig),
60-85 (a loose one; the DGX's virtual rig measured 52 to 84), 90-120 (past
what a rig adds: the player is late).
"""
import re, sys
from collections import defaultdict

WANT = {"quarters": 1, "half-notes": 1, "8ths": 2, "triplets": 3, "16ths": 4, "sextuplets": 6, "3-3-2": 2,
        "offbeat-8ths": 2, "gallop": 4, "e-16ths": 4, "sixth-offbeat": 6}
BANDS = [(0, 25), (30, 55), (60, 85), (90, 120)]
LINE = re.compile(r"^(\w+) (\S+) click(\d) (\S+) bpm(\d+) jit(\d+) seed(\d+) lag(-?\d+) -> (\S+)(?: good ([\d.]+) bad ([\d.]+))?")

def load(path, layer, click):
    acc = defaultdict(list)
    for line in open(path):
        m = LINE.match(line)
        if not m or m[1] != layer or int(m[3]) != click:
            continue
        rhythm, bpm, lag, v = m[4], int(m[5]), int(m[8]), m[9]
        good = float(m[10]) if m[10] else (1.0 if v == "C" else 0.0)
        bad = float(m[11]) if m[11] else (0.0 if v in "CU" else 1.0)
        right = good + (1 - good - bad) * (1.0 if WANT.get(rhythm) == click else 0.0) if rhythm in WANT else good
        for b in BANDS:
            if b[0] <= lag <= b[1]:
                acc[(rhythm, bpm, b)].append(right)
    return {k: 100 * sum(v) / len(v) for k, v in acc.items()}

def main():
    global BANDS
    if "--bands" in sys.argv:
        BANDS = [tuple(int(x) for x in b.split("-")) for b in sys.argv[sys.argv.index("--bands") + 1].split(",")]
    args = [a for a in sys.argv[1:] if "=" in a]
    layer = sys.argv[sys.argv.index("--layer") + 1] if "--layer" in sys.argv else "audio"
    click = int(sys.argv[sys.argv.index("--click") + 1]) if "--click" in sys.argv else 1
    trees = [(a.split("=")[0], load(a.split("=")[1], layer, click)) for a in args]
    rhythms = sorted({k[0] for _, t in trees for k in t})
    tempos = sorted({k[1] for _, t in trees for k in t})
    print(f"layer {layer}, click {click}; each cell: " + " / ".join(n for n, _ in trees) + " (percent of the playing on the right grid)")
    for r in rhythms:
        print(f"\n{r}")
        print("bpm  | " + " | ".join(f"lag {b[0]:>3}-{b[1]:<3}".center(4 * len(trees) - 1) for b in BANDS))
        for bpm in tempos:
            cells = []
            for b in BANDS:
                vals = [t.get((r, bpm, b)) for _, t in trees]
                cells.append(" ".join("  -" if v is None else f"{v:3.0f}" for v in vals))
            print(f"{bpm:<4} | " + " | ".join(cells))

main()
