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
    ap.add_argument("--skipped", action="store_true", help="also `__skipleg` Takes: hammer-ons and pull-offs written but not played")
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
            # by the written time: an omitted note (no tPlayed) is placed, and marked, as it is written
            at = lambda n: n["tPlayed"] if n.get("tPlayed") is not None else n["tWritten"]
            ns.sort(key=at)
            for k in range(1, len(ns)):
                n, pr = ns[k], ns[k - 1]
                if n.get("chordSize", 1) > 1:
                    continue
                gap = at(n) - (at(pr) + pr["dur"])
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
    if a.skipped:
        skipped(pathlib.Path(a.src), out, a.only)


def skipped(src, out, only):
    """From each `good` Take: a hammer-on (or a pull-off, every other one) written two semitones from a single note
    that rings for 0.3 s or more, halfway through it, with nothing else written within 150 ms, and not played: the
    string rings on at the old pitch, the written one never sounds. What the verifier must not call heard."""
    n_all = 0
    for p in sorted(src.glob(f"{only}*__good.truth.json")):
        m = json.loads(p.read_text())
        t = m["truth"]
        times = sorted(n["tWritten"] for n in t)
        nid = max(n["noteId"] for n in t) + 1
        oid = max(o["id"] for o in m["schedule"]["onsets"]) + 1
        add, k = [], 0
        for n in t:
            if n.get("chordSize", 1) > 1 or n.get("tPlayed") is None or n["dur"] < 0.3 or not n.get("string"):
                continue
            at = n["tPlayed"] + n["dur"] / 2
            if any(abs(x - at) < 0.15 for x in times) or any(abs(x["tWritten"] - at) < 0.15 for x in add):
                continue
            up = k % 2 == 0
            k += 1
            add.append({"tPlayed": None, "dur": min(0.15, n["dur"] / 2), "string": n["string"], "midiWritten": round(n["midiWritten"]) + (2 if up else -2),
                        "midiPlayed": None, "tech": ["hammer" if up else "pull"], "legato": True, "bend": 0.0, "bendWritten": 0.0, "fault": "omitted",
                        "noteId": nid, "onsetId": oid, "beat": at, "tWritten": at, "chordSize": 1})
            m["schedule"]["onsets"].append({"id": oid, "beat": at, "noteIds": [nid], "soft": True, "accent": False})
            nid += 1
            oid += 1
        if not add:
            continue
        m["truth"] = sorted(t + add, key=lambda x: x["tWritten"])
        m["schedule"]["onsets"].sort(key=lambda o: o["beat"])
        m["style"] = "omit"
        m["name"] = m["name"].replace("__good", "__skipleg")
        m["category"] = m["category"] + "_legato"
        (out / f"{m['name']}.truth.json").write_text(json.dumps(m))
        n_all += len(add)
    print(f"{n_all} skipped hammer-ons and pull-offs written -> {out}")


if __name__ == "__main__":
    main()
