"""Card #141: which stage loses the legato notes the verifier does not hear.

    python -m tools.ml.scripts.t1_legato_recall <dump.jsonl> [--pair <other dump.jsonl>] [--kinds hammer,pull,slide_to]
        [--by chain|category] [--gs]

`<dump>` is `detect-bench run --dump-verdicts`. Every legato note that sounded (truth present, style good) is put in
the first bucket that explains its verdict, the verifier's own rule (`detect/verifier.rs`) replayed on its evidence:

  heard          Yes
  attack: ...    a broadband attack anchored it (the verifier keeps one only at >= 0.12 of the Take's pick):
    ringing        the pitch sounded as strongly before and its own start was weak (rise < 0.25): Unsure
    not sounding   act < 0.40 (the note model does not hear the pitch over the note)
    wrong / other  a neighbouring pitch started (Wrong), or an octave, or no pitch
  soft: ...      no attack, the pitch's own rise is the only anchor:
    not sounding   act < 0.40 after the rise
    sounded before pre >= 0.5 act (the pitch was already there just before the rise)
    weak start     rise < 0.30 and pre >= 0.20
  and for the soft ones, `fluxNear` says whether the onset detector saw anything (>= 0.12 is an attack).

`--pair`: the same notes (Take, note) in a second dump, as a transition table (first -> second).
`--gs`: GuitarSet has no technique labels; legato-LIKE notes are those whose string's previous note runs into them
(ends within 30 ms of their start) one to five semitones away, against single notes with a gap before them.
"""
from __future__ import annotations

import argparse
import collections
import json

ACT, RISE, ATTACK = 0.40, 0.30, 0.12


def bucket(r) -> str:
    if r["heard"] == "yes":
        return "heard"
    if r["attack"] and r["attack"] > 0:  # the verifier reports an attack only at >= ATTACK (0.12); 0 means none
        if r["heard"] == "wrong":
            return "attack: wrong"
        if r["act"] >= ACT and r["pre"] >= 0.7 * r["act"] and r["rise"] < 0.25:
            return "attack: ringing"
        if r["act"] < ACT and not (r["rise"] >= 0.5 and r["act"] >= 0.4 * ACT):
            return "attack: not sounding"
        return "attack: other"
    if r["act"] < ACT:
        return "soft: not sounding"
    if r["pre"] >= 0.5 * r["act"]:
        return "soft: sounded before"
    if r["rise"] < RISE and r["pre"] >= 0.5 * ACT:
        return "soft: weak start"
    return "soft: other"


def load(path, kinds, gs=False):
    rows = [json.loads(l) for l in open(path)]
    if gs:
        return gs_rows(rows)
    return [r for r in rows if r["kind"] in kinds and r["present"] and r["style"] == "good" and not r.get("fault")]


def gs_rows(rows):
    """GuitarSet: tag each note legato-like / picked-like from its truth sidecar."""
    import pathlib

    cache = {}
    out = []
    for r in rows:
        if r["style"] != "good" or not r["present"]:
            continue
        take = r["take"]
        if take not in cache:
            p = pathlib.Path.home() / "projects/.datasets/guitarset-bench" / f"{take}.truth.json"
            t = json.loads(p.read_text())["truth"]
            by = {n["noteId"]: n for n in t}
            tags = {}
            strings = collections.defaultdict(list)
            for n in t:
                strings[n["string"]].append(n)
            for ns in strings.values():
                ns.sort(key=lambda n: n["tPlayed"])
                for k, n in enumerate(ns):
                    if n.get("chordSize", 1) > 1:
                        tags[n["noteId"]] = "chord"
                        continue
                    if k == 0:
                        tags[n["noteId"]] = "picked-like"
                        continue
                    pr = ns[k - 1]
                    gap = n["tPlayed"] - (pr["tPlayed"] + pr["dur"])
                    apart = abs(round(n["midiWritten"]) - round(pr["midiWritten"]))
                    if gap <= 0.03 and 1 <= apart <= 5:
                        tags[n["noteId"]] = "legato-like"
                    elif gap >= 0.05:
                        tags[n["noteId"]] = "picked-like"
                    else:
                        tags[n["noteId"]] = "other"
            cache[take] = tags
        tag = cache[take].get(r["noteId"], "other")
        if tag in ("legato-like", "picked-like"):
            out.append({**r, "kind": tag})
    return out


def table(rows, by):
    groups = collections.defaultdict(list)
    for r in rows:
        groups[r[by]].append(r)
    names = ["heard", "attack: ringing", "attack: not sounding", "attack: wrong", "attack: other", "soft: not sounding", "soft: sounded before", "soft: weak start", "soft: other"]
    print(f"| {by} | n | " + " | ".join(names) + " | soft, flux >= 0.12 near |")
    print("|---" * (len(names) + 3) + "|")
    for g in sorted(groups) + ["all"]:
        rs = rows if g == "all" else groups[g]
        c = collections.Counter(bucket(r) for r in rs)
        soft_missed = [r for r in rs if bucket(r).startswith("soft") and bucket(r) != "heard"]
        flux = sum(1 for r in soft_missed if (r.get("fluxNear") or 0) >= ATTACK)
        cells = [f"{c[n]} ({100 * c[n] / max(1, len(rs)):.0f}%)" if n == "heard" else str(c[n]) for n in names]
        print(f"| {g} | {len(rs)} | " + " | ".join(cells) + f" | {flux} of {len(soft_missed)} |")


def medians(rows, label):
    import statistics as st

    for b in sorted({bucket(r) for r in rows}):
        rs = [r for r in rows if bucket(r) == b]
        f = lambda k: st.median([r[k] or 0 for r in rs])
        print(f"{label} {b}: n {len(rs)}, median act {f('act'):.2f} pre {f('pre'):.2f} rise {f('rise'):.2f} attack {f('attack'):.2f} fluxNear {f('fluxNear'):.2f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dump")
    ap.add_argument("--pair")
    ap.add_argument("--kinds", default="hammer,pull,slide_to")
    ap.add_argument("--by", default="chain")
    ap.add_argument("--gs", action="store_true")
    ap.add_argument("--medians", action="store_true")
    a = ap.parse_args()
    kinds = set(a.kinds.split(","))
    rows = load(a.dump, kinds, a.gs)
    if a.gs:
        for tag in ("legato-like", "picked-like"):
            print(f"\n{tag}")
            table([r for r in rows if r["kind"] == tag], a.by)
    else:
        table(rows, a.by)
        print()
        table(rows, "kind")
    if a.medians:
        medians(rows, "first")
    if a.pair:
        other = {(r["take"], r["noteId"]): r for r in load(a.pair, kinds, a.gs)}
        trans = collections.Counter()
        for r in rows:
            o = other.get((r["take"], r["noteId"]))
            if o:
                trans[(bucket(r), bucket(o))] += 1
        print("\n| first | second | notes |\n|---|---|---|")
        for (x, y), n in trans.most_common():
            if x != y:
                print(f"| {x} | {y} | {n} |")
        if a.medians:
            medians(list(other.values()), "second")


if __name__ == "__main__":
    main()
