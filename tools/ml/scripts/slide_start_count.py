"""Card #140: how many notes in a factory set are a slide's START on a still-ringing string (rev 1 of the synth
rendered them as hammer-ons while their label says picked), and a check that rev 2 changes only those notes.

    python -m tools.ml.scripts.slide_start_count [--check 20]

Rebuilds every job's notes (no audio) for the recipes below; `--check N` renders N affected jobs both ways and
reports the largest sample difference before the first slide start (0 means nothing else moved).
"""
from __future__ import annotations

import argparse

import numpy as np

from tools.ml.factory import render, synth as gs, takes

RECIPES = {  # name: (jobs function, seed, variants, drills, soft finger)
    "synth-v1": (render.jobs_of, 20261119, 4, 1500, False),
    "synth-pl-v1": (render.picked_legato_jobs, 20261120, 3, 400, False),
    "synth-lg-v2": (render.legato_jobs, 20261121, 3, 1200, True),
}


def slide_starts(notes):
    out = []
    by = {}
    for n in notes:
        if n.present:
            by.setdefault(n.string, []).append(n)
    for mine in by.values():
        mine.sort(key=lambda x: x.t)
        for k, n in enumerate(mine):
            prev = k > 0 and (mine[k - 1].ring or mine[k - 1].t + mine[k - 1].dur >= n.t - 0.03)
            tech = set(n.tech)
            if prev and "slide" in tech and n.slide_from is None and not tech & {"hammer", "pull", "tap"}:
                out.append(n)
    return out


def build(job, exs):
    rng = np.random.default_rng(job["seed"])
    if job["kind"] == "pack":
        ex, bpm = exs[job["ex"]], job["bpm"]
    else:
        ex = takes.drill(job["drill"], rng, job["idx"])
        bpm = ex["tempo"]["passAtBpm"]
    timbre = gs.Timbre.draw(rng, soft_finger=job.get("soft_finger", False))
    notes, labels, seconds = takes.build_take(ex, bpm, job["style"], job["seed"], timbre)
    return notes, labels, seconds, timbre


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", type=int, default=0)
    ap.add_argument("--sets", default=",".join(RECIPES))
    a = ap.parse_args()
    exs = takes.load_pack_exercises()
    for name in a.sets.split(","):
        fn, seed, variants, drills, soft = RECIPES[name]
        jobs = fn(seed, variants, drills)
        hit_jobs, hits, legato_notes, picked_notes, checked, worst = 0, 0, 0, 0, 0, 0.0
        for job in jobs:
            job["soft_finger"] = soft
            try:
                notes, labels, seconds, timbre = build(job, exs)
            except Exception:  # noqa: BLE001  (render.run skips these jobs too)
                continue
            ss = slide_starts(notes)
            legato_notes += sum(1 for l in labels if l.get("legato"))
            picked_notes += sum(1 for l in labels if l.get("cls") == 0)
            if ss:
                hit_jobs += 1
                hits += len(ss)
                if checked < a.check:
                    checked += 1
                    s = job["seed"] % (1 << 31)
                    y1 = gs.render_strings(notes, seconds, seed=s, timbre=timbre, rev=1)
                    y2 = gs.render_strings(notes, seconds, seed=s, timbre=timbre, rev=2)
                    # each string separately: before its first slide start the string must not move
                    for st in {n.string for n in ss}:
                        t0 = min(n.t for n in ss if n.string == st)
                        only = [gs.Note(**{**vars(n), "present": n.present and n.string == st}) for n in notes]
                        z1 = gs.render_strings(only, seconds, seed=s, timbre=timbre, rev=1)
                        z2 = gs.render_strings(only, seconds, seed=s, timbre=timbre, rev=2)
                        i0 = int(round(t0 * gs.SR))
                        worst = max(worst, float(np.max(np.abs(z1[:i0] - z2[:i0]))) if i0 else 0.0)
                    others = [gs.Note(**{**vars(n), "present": n.present and n.string not in {m.string for m in ss}}) for n in notes]
                    if any(n.present for n in others):
                        d = np.max(np.abs(gs.render_strings(others, seconds, seed=s, timbre=timbre, rev=1) - gs.render_strings(others, seconds, seed=s, timbre=timbre, rev=2)))
                        worst = max(worst, float(d))
                    assert np.max(np.abs(y1 - y2)) > 0
        print(f"{name}: {len(jobs)} jobs, {hit_jobs} with a slide start ({100 * hit_jobs / len(jobs):.1f}%), {hits} slide-start notes "
              f"(labelled picked) against {picked_notes} picked and {legato_notes} legato labels"
              + (f"; rev 1 vs 2 on {checked} jobs: largest change elsewhere {worst:.2e}" if checked else ""), flush=True)


if __name__ == "__main__":
    main()
