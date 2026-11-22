"""Render the synthetic set: every pack Exercise and the drills, each through
several capture chains, in parallel.

    python -m tools.ml.factory.render --name synth-v1 [--variants 4] [--drills 1500] [--jobs 18] [--limit N] [--synth-rev 1|2|3]
        [--kinds stacks,gaps | --picked-legato | --legato] [--soft-finger]

`--kinds` (drill kinds only, card #130) shapes the default job list (`jobs_of`); `--picked-legato` and `--legato` are
job lists of their own and take no `--kinds`.

`--synth-rev` (default 3) is the synth revision (`synth.render_strings`, card #140); every set rendered before
synth-v3 is rev 1 and reproduces only with `--synth-rev 1` (and its packs: `YAMES_PACKS`).

Deterministic: a job's seed is `seed * 1_000_003 + its index`, and the output
order is the job order whatever the number of workers.
"""
from __future__ import annotations

import argparse
import json
import multiprocessing as mp
import time

import numpy as np
from scipy import signal

from . import chains, store, takes
from . import synth as gs

_EX = None


def picked_legato_jobs(seed: int, variants: int, n_drills: int):
    """Every pack Exercise with a hammer-on, pull-off, tap or slide, and legato / slide drills, all played picked
    (`takes.build_take` style `picked_legato`): what T1 must call picked although the tab says legato."""
    exs = takes.load_pack_exercises()
    rng = np.random.default_rng(seed)
    jobs = []
    for ei, ex in enumerate(exs):
        if not {t for n in ex["notes"] for t in n["tech"]} & {"hammer", "pull", "tap", "slide"}:
            continue
        rungs = [r["bpm"] for r in ex.get("tempo", {}).get("rungs", [])] or [90]
        for v in range(variants):
            jobs.append({"kind": "pack", "ex": ei, "bpm": float(rng.choice(rungs)), "style": "picked_legato"})
    for i in range(n_drills):
        jobs.append({"kind": "drill", "drill": str(rng.choice(["legato", "legato", "slide", "tap"])), "idx": i, "style": "picked_legato"})
    for j, job in enumerate(jobs):
        job["job"] = j
        job["seed"] = seed * 1_000_003 + j
        job["split"] = "val" if j % 20 == 7 else "train"
    return jobs


def legato_jobs(seed: int, variants: int, n_drills: int):
    """Every pack Exercise with a hammer-on, pull-off, tap or slide, and legato / tap / slide drills, played as written
    (some weak, some sloppy): with `--soft-finger`, synth-v1's legato classes again with a fingertip's attack (T1-4)."""
    exs = takes.load_pack_exercises()
    rng = np.random.default_rng(seed)
    jobs = []
    for ei, ex in enumerate(exs):
        if not {t for n in ex["notes"] for t in n["tech"]} & {"hammer", "pull", "tap", "slide"}:
            continue
        rungs = [r["bpm"] for r in ex.get("tempo", {}).get("rungs", [])] or [90]
        for v in range(variants):
            jobs.append({"kind": "pack", "ex": ei, "bpm": float(rng.choice(rungs)), "style": "good" if v == 0 else str(rng.choice(["good", "good", "weak", "sloppy"]))})
    for i in range(n_drills):
        jobs.append({"kind": "drill", "drill": str(rng.choice(["legato", "legato", "legato", "tap", "slide"])), "idx": i,
                     "style": str(rng.choice(["good", "good", "weak", "sloppy"]))})
    for j, job in enumerate(jobs):
        job["job"] = j
        job["seed"] = seed * 1_000_003 + j
        job["split"] = "val" if j % 20 == 7 else "train"
    return jobs


def jobs_of(seed: int, variants: int, n_drills: int, kinds_only=None):
    exs = takes.load_pack_exercises() if variants else []
    rng = np.random.default_rng(seed)
    jobs = []
    for ei, ex in enumerate(exs):
        techs = {t for n in ex["notes"] for t in n["tech"]}
        ticks = {}
        for n in ex["notes"]:
            ticks[n["tick"]] = ticks.get(n["tick"], 0) + 1
        chordy = sum(1 for c in ticks.values() if c >= 3) >= 2
        styles = ["good", "good", "good", "sloppy", "omit", "wrong", "ringing"]
        if techs & {"hammer", "pull", "tap"}:
            styles += ["weak", "weak"]
        if chordy:
            styles += ["dead", "dead"]
        if "bend" in techs:
            styles += ["flat"]
        rungs = [r["bpm"] for r in ex.get("tempo", {}).get("rungs", [])] or [90]
        for v in range(variants):
            jobs.append({"kind": "pack", "ex": ei, "bpm": float(rng.choice(rungs)), "style": "good" if v == 0 else str(rng.choice(styles))})
    drills = {k: v for k, v in {**takes.DRILLS, **takes.EXTRA_DRILLS}.items() if k in kinds_only} if kinds_only else takes.DRILLS
    weights = np.array(list(drills.values()), dtype=float)
    kinds = rng.choice(list(drills.keys()), size=n_drills, p=weights / weights.sum())
    for i, k in enumerate(kinds):
        style = str(rng.choice(["good", "good", "sloppy", "omit", "wrong"] + (["weak"] if k in ("legato", "tap") else []) + (["dead"] if k in ("chords", "stacks") else [])))
        jobs.append({"kind": "drill", "drill": str(k), "idx": i, "style": style})
    for j, job in enumerate(jobs):
        job["job"] = j
        job["seed"] = seed * 1_000_003 + j
        job["split"] = "val" if j % 20 == 7 else "train"
    return jobs


def run(job: dict):
    """One job; a job that cannot be rendered is reported and skipped."""
    try:
        return _run(job)
    except Exception as e:  # noqa: BLE001
        return {"failed": repr(e), "job": job}, None, None


def _run(job: dict):
    global _EX
    if _EX is None:
        _EX = takes.load_pack_exercises()
    rng = np.random.default_rng(job["seed"])
    if job["kind"] == "pack":
        ex, bpm = _EX[job["ex"]], job["bpm"]
    else:
        ex = takes.drill(job["drill"], rng, job["idx"])
        bpm = ex["tempo"]["passAtBpm"]
    timbre = gs.Timbre.draw(rng, soft_finger=job.get("soft_finger", False))
    notes, labels, seconds = takes.build_take(ex, bpm, job["style"], job["seed"], timbre)
    dry = gs.render_strings(notes, seconds, seed=job["seed"] % (1 << 31), timbre=timbre, rev=job["synth_rev"])
    kinds = [str(rng.choice(["di", "di", "di_gain"]))] + [str(k) for k in rng.choice(chains.KINDS[2:], size=2, replace=False)]
    out = []
    for k in kinds:
        p = chains.draw(rng, k)
        y = chains.apply(dry, gs.SR, p)
        y = signal.resample_poly(y, 147, 320).astype(np.float32)
        out.append((p, y))
    meta = {"source": "synth", "licence": "own (procedural string model; tabs from the app's packs)", "split": job["split"], "exercise": ex["id"], "pack": ex.get("pack"),
            "bpm": bpm, "style": job["style"], "seed": job["seed"], "synth_rev": job["synth_rev"], "seconds": round(seconds, 3), "timbre": {k: (list(v) if isinstance(v, tuple) else v) for k, v in vars(timbre).items()}}
    return meta, labels, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="synth-v1")
    ap.add_argument("--seed", type=int, default=20261119)
    ap.add_argument("--variants", type=int, default=4)
    ap.add_argument("--drills", type=int, default=1500)
    ap.add_argument("--jobs", type=int, default=16)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--kinds", default="", help="drill kinds only, comma separated (e.g. stacks,chords)")
    ap.add_argument("--picked-legato", action="store_true", help="only legato-bearing takes, played picked (T1's hard negatives)")
    ap.add_argument("--legato", action="store_true", help="only legato-bearing takes, played as written")
    ap.add_argument("--soft-finger", action="store_true", help="hammer-ons and pull-offs with a fingertip's dark attack (synth.SOFT)")
    ap.add_argument("--synth-rev", type=int, choices=(1, 2, 3), default=3,
                    help="synth.render_strings rev (card #140): 1 every set before synth-v3; 2 picks a slide's start; 3 also slides a slid-to note")
    a = ap.parse_args()
    kinds_only = [k for k in a.kinds.split(",") if k]
    if kinds_only and (a.picked_legato or a.legato):
        ap.error("--kinds shapes the default job list: not with --picked-legato or --legato")
    if a.picked_legato:
        jobs = picked_legato_jobs(a.seed, a.variants, a.drills)
    elif a.legato:
        jobs = legato_jobs(a.seed, a.variants, a.drills)
    else:
        jobs = jobs_of(a.seed, a.variants, a.drills, kinds_only)
    for job in jobs:
        if a.soft_finger:
            job["soft_finger"] = True
        job["synth_rev"] = a.synth_rev
    if a.limit:
        jobs = jobs[:: max(1, len(jobs) // a.limit)][: a.limit]
    w = store.Writer(a.name)
    t0 = time.time()
    with mp.Pool(a.jobs) as pool:
        for i, (meta, labels, out) in enumerate(pool.imap(run, jobs, chunksize=4)):
            if labels is None:
                print("FAILED", json.dumps(meta), flush=True)
                continue
            tid = w.take(meta, labels)
            for p, y in out:
                w.item(tid, y, {"split": meta["split"], "chain": p})
            if i % 200 == 0:
                print(f"{i}/{len(jobs)} takes, {w.offset / store.RATE / 3600:.2f} h, {time.time() - t0:.0f} s", flush=True)
    m = w.close({"name": a.name, "source": "synth", "licence": "own", "seed": a.seed, "picked_legato": a.picked_legato, "legato": a.legato, "soft_finger": a.soft_finger, "soft": gs.SOFT if a.soft_finger else None, "synth_rev": a.synth_rev, "variants": a.variants, "drills": a.drills, "kinds": a.kinds,
                 "renderer": "tools/ml/factory/synth.py (extended Karplus-Strong), chains.py", "packs": str(takes.PACKS)})
    print(json.dumps(m))


if __name__ == "__main__":
    main()
