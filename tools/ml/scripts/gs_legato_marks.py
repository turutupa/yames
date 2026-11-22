"""Card #141: GuitarSet bench Takes with their legato-like notes written as hammer-ons and pull-offs, so the
verifier's legato rules can be measured on real playing (recall on `good`, wrongly heard on `wrong` and `omit`).

    python -m tools.ml.scripts.gs_legato_marks [--only 05_] [--out ~/projects/.datasets/guitarset-bench-legato]

A note is legato-like when the previous note on its string runs into it (ends within 30 ms of its start) one to five
semitones away (`t1_legato_recall --gs`): written `hammer` going up, `pull` going down, `legato: true`, and its
onset `soft` when every note of it is. The audio is GuitarSet's, unchanged (the sidecar points at it).
"""
from __future__ import annotations

import argparse
import collections
import json
import pathlib


def main():
    ap = argparse.ArgumentParser()
    home = pathlib.Path.home() / "projects/.datasets"
    ap.add_argument("--src", default=str(home / "guitarset-bench"))
    ap.add_argument("--out", default=str(home / "guitarset-bench-legato"))
    ap.add_argument("--only", default="05_")
    a = ap.parse_args()
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    marked = total = 0
    for p in sorted(pathlib.Path(a.src).glob(f"{a.only}*.truth.json")):
        m = json.loads(p.read_text())
        t = m["truth"]
        strings = collections.defaultdict(list)
        for n in t:
            strings[n["string"]].append(n)
        for ns in strings.values():
            ns.sort(key=lambda n: n["tPlayed"] if n.get("tPlayed") is not None else n["tWritten"])
            for k in range(1, len(ns)):
                n, pr = ns[k], ns[k - 1]
                if n.get("chordSize", 1) > 1 or pr.get("tPlayed") is None or n.get("tPlayed") is None:
                    continue
                gap = n["tPlayed"] - (pr["tPlayed"] + pr["dur"])
                d = round(n["midiWritten"]) - round(pr["midiWritten"])
                if gap <= 0.03 and 1 <= abs(d) <= 5:
                    n["tech"] = sorted(set(n.get("tech") or []) | {"hammer" if d > 0 else "pull"})
                    n["legato"] = True
                    marked += 1
            total += len(ns)
        by_id = {n["noteId"]: n for n in t}
        for o in m["schedule"]["onsets"]:
            o["soft"] = all(by_id[i].get("legato") for i in o["noteIds"] if i in by_id)
        m["category"] = m["category"] + "_legato"
        (out / p.name).write_text(json.dumps(m))
    print(f"{marked} of {total} notes written legato -> {out}")


if __name__ == "__main__":
    main()
