"""T1 DI diagnosis (card #137): why the bench's picked notes inside legato lines are not caught on `di`/`di_gain`.

    python -m tools.ml.scripts.t1_di_diag --dump /tmp/t1dx/t1d-leg.jsonl,/tmp/t1dx/t1d-sl.jsonl[,..] \
        [--ckpt t1d,t1e] [--train 3000] [--out plans/ml/results/t1-di-diagnosis.data.json]

`--dump` is what `detect-bench run --dump-tech` writes: each note of the legato, slides and picked Takes with the
technique window as the verifier cuts it (`window`) and the window at the true attack (`truthWindow`).

For every model, every chain: p(picked) and the 7-class mean for the picked_legato notes and for the same notes
played as written (the `good` Take of the same Exercise and chain). Attack features at the true attack, the
listening proxy: level jump (dB, 0-20 ms after against 25-2 ms before), the same above 2.5 kHz, the largest
positive spectral flux in the model's own log-mel within 10 ms of the attack, and the envelope's 10-90% rise time.
Also the same features on training windows (synth-pl-v1 picked, synth-v1 hammer/pull; DI items and mic items).
"""
from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
import torch

from .. import t1
from ..factory.takes import CLASSES

MODELS = pathlib.Path.home() / "projects/.models/yames-ml"
R = t1.RATE
O = t1.PRE


def _band(x, lo, hi):
    X = np.fft.rfft(x * np.hanning(len(x)))
    f = np.fft.rfftfreq(len(x), 1 / R)
    return float(np.sum(np.abs(X[(f >= lo) & (f < hi)]) ** 2)) + 1e-12


def features(w: np.ndarray) -> dict:
    w = np.asarray(w, np.float64)
    pre = w[O - int(0.025 * R):O - int(0.002 * R)]
    post = w[O:O + int(0.020 * R)]
    db = lambda a, b: 10 * np.log10((np.mean(b ** 2) + 1e-12) / (np.mean(a ** 2) + 1e-12))
    jump = db(pre, post)
    hf = 10 * np.log10(_band(post, 2500, 11000) * len(pre) / (_band(pre, 2500, 11000) * len(post)))
    # the model's own front: log mel, frames of 128 samples; positive flux summed over bands
    with torch.no_grad():
        m = FRONT(torch.tensor(w, dtype=torch.float32)[None])[0, 0].numpy() * 11.5  # [29, 48] in natural-log units
    flux = np.clip(np.diff(m, axis=0), 0, None).sum(1)  # [28], between frame k and k+1
    centre = lambda k: (k * t1.HOP + t1.N_FFT / 2)
    near = [k for k in range(len(flux)) if abs(centre(k + 1) - O) <= 0.010 * R + t1.HOP]
    fl = float(flux[near].max()) if near else 0.0
    # envelope rise: |x| smoothed 1 ms, from the attack, 10% to 90% of the way from the pre level to the 30 ms peak
    env = np.convolve(np.abs(w), np.ones(int(0.001 * R)) / int(0.001 * R), mode="same")
    base = float(np.median(env[O - int(0.010 * R):O - int(0.002 * R)]))
    seg = env[O - int(0.002 * R):O + int(0.030 * R)]
    top = float(seg.max())
    rise = np.nan
    if top > base * 1.05:
        a = np.argmax(seg >= base + 0.1 * (top - base)); b = np.argmax(seg >= base + 0.9 * (top - base))
        rise = (b - a) / R * 1000
    return {"jump_db": jump, "hf_jump_db": hf, "flux": fl, "rise_ms": rise}


FRONT = t1.Front().eval()


def probs(model, wins):
    if not len(wins):
        return np.zeros((0, 7))
    with torch.no_grad():
        return torch.softmax(model(torch.tensor(np.array(wins), dtype=torch.float32)), -1).numpy()


def med(a):
    a = np.asarray([v for v in a if v == v])
    return float(np.median(a)) if len(a) else float("nan")


def auc(pos, neg):
    """P(a picked note's feature > a legato one's): 1.0 means fully separable on that feature alone."""
    pos, neg = np.asarray([v for v in pos if v == v]), np.asarray([v for v in neg if v == v])
    if not len(pos) or not len(neg):
        return float("nan")
    return float(((pos[:, None] > neg[None, :]).mean() + 0.5 * (pos[:, None] == neg[None, :]).mean()))


def train_windows(n: int):
    from ..train.t1 import Onsets, DI_KINDS
    out = []
    for sets, want, label in ((("synth-pl-v1",), 0, "synth-pl picked"), (("synth-v1",), 1, "synth hammer"), (("synth-v1",), 2, "synth pull"),
                              (("egipt-v1",), 0, "EG-IPT picked"), (("egipt-v1",), 1, "EG-IPT hammer")):
        ds = Onsets("train", 0, 0, balanced=False, sets=sets)
        rng = np.random.default_rng(5)
        for di in (True, False):
            rows = [r for r in ds.rows if r[3] == want and (ds.readers[r[0]].items[r[1]]["chain"].get("kind") in DI_KINDS) == di]
            if not rows:
                continue
            pick = rng.choice(len(rows), min(n, len(rows)), replace=False)
            for j in pick:
                row = rows[int(j)]
                w, _ = ds.window(row, 0.0, 1.0)
                out.append({"src": label, "di": di, "chain": ds.chain(row), "window": w.numpy()})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dump", required=True)
    ap.add_argument("--ckpt", default="t1d,t1e")
    ap.add_argument("--train", type=int, default=1500)
    ap.add_argument("--out", default="plans/ml/results/t1-di-diagnosis.data.json")
    a = ap.parse_args()
    rows = []
    seen = set()
    for p in a.dump.split(","):
        for l in open(p):
            r = json.loads(l)
            if (r["take"], r["noteId"]) not in seen:  # `--only legato` also runs the slides' picked_legato Takes
                seen.add((r["take"], r["noteId"])); rows.append(r)
    # the same note through a good Take: keyed by exercise index, category, chain, note id
    key = lambda r: (r["take"].split("_")[0], r["category"], r["chain"], r["noteId"])
    good = {key(r): r for r in rows if r["style"] == "good"}
    leg = [r for r in rows if r["kind"] in ("hammer", "pull", "slide_to") and r["verifier"] == "yes" and r["window"] is not None]
    pl = [r for r in leg if r["fault"] == "pickedLegato"]
    gd = [r for r in leg if r["style"] == "good" and r["fault"] is None]
    pk = [r for r in rows if r["kind"] == "picked" and r["style"] == "good" and r["truthWindow"] is not None and r["category"] == "picked"]
    models = {n: t1.load(MODELS / n / "ckpt.pt") for n in a.ckpt.split(",")}
    res = {"models": {}, "features": {}, "pairs": [], "train": {}}
    chains = sorted({r["chain"] for r in leg})
    for name, m in models.items():
        P = probs(m, [r["window"] for r in pl]); G = probs(m, [r["window"] for r in gd])
        Pt = probs(m, [r["truthWindow"] for r in pl])
        for r, p, pt in zip(pl, P, Pt):
            r.setdefault("p", {})[name] = p.tolist(); r.setdefault("p_truth", {})[name] = pt.tolist()
        for r, p in zip(gd, G):
            r.setdefault("p", {})[name] = p.tolist()
        per = {}
        for c in chains + ["all"]:
            sel = [i for i, r in enumerate(pl) if c in ("all", r["chain"])]
            sg = [i for i, r in enumerate(gd) if c in ("all", r["chain"])]
            pp = P[sel, 0]; ppt = Pt[sel, 0]
            per[c] = {"n": len(sel), "caught_0.9": int((pp >= 0.9).sum()), "p_picked_median": float(np.median(pp)), "p_picked_max": float(pp.max()),
                      "p_picked": sorted(round(float(v), 3) for v in pp), "p_picked_at_truth": sorted(round(float(v), 3) for v in ppt),
                      "caught_at_truth_0.9": int((ppt >= 0.9).sum()),
                      "mean_dist_pl": [round(float(v), 3) for v in P[sel].mean(0)], "mean_dist_good": [round(float(v), 3) for v in G[sg].mean(0)],
                      "good_p_picked_max": float(G[sg, 0].max()) if sg else None, "good_p_picked_p99": float(np.quantile(G[sg, 0], 0.99)) if sg else None,
                      "good_n": len(sg),
                      # what a threshold would have to be for this chain: caught at t, good called picked at t
                      "sweep": {t: [int((pp >= t).sum()), int((G[sg, 0] >= t).sum())] for t in (0.3, 0.5, 0.7, 0.8, 0.9)}}
            # bench's own answers (the model in the dump's run) as a check
        res["models"][name] = per
    # attack features at the true attack
    def feats(rs, w="truthWindow"):
        return [features(np.array(r[w])) for r in rs if r[w] is not None]
    groups = {"picked_legato (played picked)": pl, "good legato (as written)": gd, "picked (picked Takes)": pk}
    for g, rs in groups.items():
        for c in chains + ["all"]:
            sub = [r for r in rs if c in ("all", r["chain"])]
            F = feats(sub)
            res["features"][f"{g}|{c}"] = {"n": len(F), **{k: med([f[k] for f in F]) for k in ("jump_db", "hf_jump_db", "flux", "rise_ms")}}
            if g.startswith("picked_legato"):
                Fg = feats([r for r in gd if c in ("all", r["chain"])])
                res["features"][f"auc|{c}"] = {k: auc([f[k] for f in F], [f[k] for f in Fg]) for k in ("jump_db", "hf_jump_db", "flux")}
                res["features"][f"auc|{c}"]["rise_ms"] = auc([-f["rise_ms"] for f in Fg], [-f["rise_ms"] for f in F])  # faster rise for picked
    # pairs: each picked_legato note against the same note played as written
    for r in pl:
        g = good.get(key(r))
        fr = features(np.array(r["truthWindow"]))
        fg = features(np.array(g["truthWindow"])) if g and g["truthWindow"] is not None else None
        res["pairs"].append({"take": r["take"], "chain": r["chain"], "kind": r["kind"], "noteId": r["noteId"], "p": {k: round(v[0], 3) for k, v in r["p"].items()},
                             "p_dist": {k: [round(x, 3) for x in v] for k, v in r["p"].items()},
                             "bench_played_picked": r["playedPicked"], "how": r["how"], "offset_ms": round((r["windowT"] - r["tPlayed"]) * 1000, 1),
                             "feat": {k: round(v, 2) for k, v in fr.items()}, "feat_as_written": {k: round(v, 2) for k, v in fg.items()} if fg else None,
                             "p_as_written": {k: round(float(probs(m, [g["window"]])[0, 0]), 3) for k, m in models.items()} if g and g["window"] is not None else None})
    if a.train:
        tw = train_windows(a.train)
        for name, m in models.items():
            P = probs(m, [x["window"] for x in tw])
            for x, p in zip(tw, P):
                x.setdefault("p", {})[name] = float(p[0])
        for src in sorted({x["src"] for x in tw}):
            for di in (True, False):
                sub = [x for x in tw if x["src"] == src and x["di"] == di]
                if not sub:
                    continue
                F = [features(x["window"]) for x in sub]
                res["train"][f"{src}|{'di' if di else 'mic'}"] = {"n": len(sub), **{k: med([f[k] for f in F]) for k in ("jump_db", "hf_jump_db", "flux", "rise_ms")},
                                                                  **{f"caught_{n}": float(np.mean([x["p"][n] >= 0.9 for x in sub])) for n in models},
                                                                  **{f"p_med_{n}": med([x["p"][n] for x in sub]) for n in models}}
    pathlib.Path(a.out).write_text(json.dumps(res, indent=1))
    # a short print
    for name, per in res["models"].items():
        print(f"\n## {name}")
        for c, v in per.items():
            print(f"{c:14s} n={v['n']:3d} caught={v['caught_0.9']:2d} (at truth {v['caught_at_truth_0.9']}) med p={v['p_picked_median']:.3f} max={v['p_picked_max']:.3f} "
                  f"good max={v['good_p_picked_max']:.3f} sweep={v['sweep']}")
            print(f"{'':14s} pl dist {v['mean_dist_pl']}  good dist {v['mean_dist_good']}")
    print("\n## features (median)")
    for k, v in res["features"].items():
        print(k, {kk: round(vv, 2) if isinstance(vv, float) else vv for kk, vv in v.items()})
    print("\n## train")
    for k, v in res["train"].items():
        print(k, {kk: round(vv, 3) if isinstance(vv, float) else vv for kk, vv in v.items()})


if __name__ == "__main__":
    main()
