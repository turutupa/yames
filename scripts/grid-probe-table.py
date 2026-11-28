#!/usr/bin/env python3
"""Tables from `src-tauri/tests/grid_probe.rs` outputs.

    grid-probe-table.py label=path [label=path ...] [--band 30-75] [--full]

Each cell is one letter a tree, in the order given:
  C right grid locked, never a wrong one     c right at the end, wrong on the way
  U nothing locked (scored on the click)     1..6 that wrong grid at the end
`right` is the share of the quarters (after three bars) scored on the right
grid, locked or by the click's fallback. The summary compares the first tree
with each other one, inside and outside the band of raw lags a rig really has.
"""
import re, sys
from collections import defaultdict

WANT = {"quarters": 1, "half-notes": 1, "8ths": 2, "triplets": 3, "16ths": 4, "sextuplets": 6,
        "3-3-2": 2, "offbeat-8ths": 2, "gallop": 4, "e-16ths": 4, "sixth-offbeat": 6}
LINE = re.compile(r"^(\w+) (\S+) click(\d) (\S+) bpm(\d+) jit(\d+) seed(\d+) lag(-?\d+) -> (\S+)(?: good ([\d.]+) bad ([\d.]+))?")

def load(path):
    cells = defaultdict(list)
    for line in open(path):
        m = LINE.match(line)
        if not m:
            continue
        layer, src, click, rhythm, bpm, jit, _seed, lag, v, good, bad = m.groups()
        good = float(good) if good else (1.0 if v == "C" else 0.0)
        bad = float(bad) if bad else (0.0 if v in "CU" else 1.0)
        if rhythm in WANT:
            fallback = {1: 1, 2: 2, 3: 3, 4: 4, 6: 6}.get(int(click), 1)
            right = good + (1 - good - bad) * (1.0 if fallback == WANT[rhythm] else 0.0)
        else:
            right = good
        cells[(layer, src, int(click), rhythm, int(jit), int(bpm), int(lag))].append((v, right))
    out = {}
    rank = lambda v: {"C": 3, "c": 2, "U": 1}.get(v, 0)
    for k, vs in cells.items():
        worst = min(vs, key=lambda x: (rank(x[0]), x[1]))
        out[k] = (worst[0], sum(r for _, r in vs) / len(vs))
    return out

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    band = (30, 75)
    full = "--full" in sys.argv
    for i, a in enumerate(sys.argv):
        if a == "--band":
            lo, hi = sys.argv[i + 1].split("-")
            band = (int(lo), int(hi))
            args.remove(sys.argv[i + 1])
    trees = [(a.split("=")[0], load(a.split("=")[1])) for a in args]
    keys = sorted(set().union(*[set(t.keys()) for _, t in trees]))
    groups = defaultdict(lambda: defaultdict(dict))
    for (layer, src, click, rhythm, jit, bpm, lag) in keys:
        groups[(layer, src, click, rhythm, jit)][bpm][lag] = [
            t.get((layer, src, click, rhythm, jit, bpm, lag), ("?", 0.0)) for _, t in trees]
    print("trees:", " / ".join(n for n, _ in trees), f"   band of real rigs: raw lag {band[0]} to {band[1]} ms\n")
    summary = []
    for g in sorted(groups):
        layer, src, click, rhythm, jit = g
        rows = groups[g]
        lags = sorted(set(l for r in rows.values() for l in r))
        shown = lags if full else [l for l in lags if l % 10 == 0]
        print(f"## {layer} {src} click {click} · {rhythm} · jitter {jit} ms")
        print("bpm  | " + " ".join(f"{l:>{len(trees)}}" for l in shown))
        for bpm in sorted(rows):
            print(f"{bpm:<4} | " + " ".join("".join(c[0] for c in rows[bpm].get(l, [("?", 0)] * len(trees))) for l in shown))
        print()
        for ti in range(1, len(trees)):
            for name, inside in (("in band", True), ("out of band", False)):
                better = worse = same = 0
                worst = []
                for bpm in rows:
                    for lag, cs in rows[bpm].items():
                        if (band[0] <= lag <= band[1]) != inside:
                            continue
                        d = cs[ti][1] - cs[0][1]
                        letter_worse = cs[0][0] == "C" and cs[ti][0] != "C"
                        letter_better = cs[ti][0] == "C" and cs[0][0] != "C"
                        if d < -0.05 or (letter_worse and d <= 0.05):
                            worse += 1
                            worst.append(f"{bpm}@{lag}:{cs[0][0]}>{cs[ti][0]}")
                        elif d > 0.05 or letter_better:
                            better += 1
                        else:
                            same += 1
                summary.append((g, trees[ti][0], name, better, same, worse, worst))
    print("# Summary against", trees[0][0])
    for g, tree, name, better, same, worse, worst in summary:
        layer, src, click, rhythm, jit = g
        tail = ("  WORSE: " + " ".join(sorted(worst)[:14]) + (" ..." if len(worst) > 14 else "")) if worse else ""
        print(f"{layer:5} {src:5} click{click} {rhythm:13} jit{jit:<2} {tree:8} {name:11} better {better:3} same {same:3} worse {worse:3}{tail}")

main()
