#!/usr/bin/env python3
"""Two outputs of `src-tauri/tests/grid_probe.rs`, case by case.

    grid-probe-compare.py ref=path new=path [lo-hi]

For every layer, click and rhythm: how many cases the second tree scores
better, the same and worse than the first (the share of the playing on the
right grid, 0.005 apart or more), the mean of that share in each, and in how
many cases of the second a cached lag was given up. `lo-hi` keeps raw lags in
that range (ms). Then, for random playing, how many runs end on a lock (any
lock there is a false one) and the share of the time spent on one.

"Nothing got worse" is a column of -0.
"""
import re, sys
from collections import defaultdict
WANT = {"quarters": 1, "half-notes": 1, "8ths": 2, "triplets": 3, "16ths": 4, "sextuplets": 6, "3-3-2": 2,
        "offbeat-8ths": 2, "gallop": 4, "e-16ths": 4, "sixth-offbeat": 6}
LINE = re.compile(r"^(\w+) (\S+) click(\d) (\S+) bpm(\d+) jit(\d+) seed(\d+) lag(-?\d+) -> (\S+)(?: good ([\d.]+) bad ([\d.]+))?")
def load(path):
    out = {}
    for line in open(path):
        m = LINE.match(line)
        if not m: continue
        layer, src, click, rhythm, bpm, jit, seed, lag, v, good, bad = m.groups()
        good = float(good) if good else (1.0 if v == "C" else 0.0)
        bad = float(bad) if bad else (0.0 if v in "CU" else 1.0)
        right = good + (1 - good - bad) * (1.0 if WANT.get(rhythm) == int(click) else 0.0) if rhythm in WANT else good
        out[(layer, src, int(click), rhythm, int(bpm), int(jit), int(seed), int(lag))] = (v, right, "gaveup" in line)
    return out
(an, ap), (bn, bp) = [a.split("=") for a in sys.argv[1:3]]
lo, hi = (int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "0-120").split("-"))
A, B = load(ap), load(bp)
tot = defaultdict(lambda: [0, 0, 0, 0.0, 0.0, 0])
for k, (va, ra, _) in A.items():
    if k not in B or not lo <= k[7] <= hi: continue
    vb, rb, gu = B[k]
    t = tot[(k[0], k[2], k[3])]
    t[0] += rb > ra + 0.005; t[1] += abs(rb - ra) <= 0.005; t[2] += rb < ra - 0.005; t[3] += ra; t[4] += rb; t[5] += gu
print(f"{an} -> {bn}, lags {lo}-{hi}: cases better/same/worse, mean right {an} -> {bn}, cache given up")
for k in sorted(tot):
    b, s, w, ra, rb, gu = tot[k]; n = b + s + w
    print(f"{k[0]:5} click{k[1]} {k[2]:14} +{b:<4} ={s:<5} -{w:<4} {100*ra/n:5.1f} -> {100*rb/n:5.1f}   gaveup {gu}")
for name, T in ((an, A), (bn, B)):
    for layer in ("audio", "ts"):
        nood = [v for k, v in T.items() if k[3] == "noodle" and k[0] == layer and lo <= k[7] <= hi]
        print(f"noodle {layer} {name}: false locks {sum(1 for v in nood if v[0] != 'C')} of {len(nood)}; mean share of time on a false lock {100*sum(1-v[1] for v in nood)/max(1,len(nood)):.1f}%")
