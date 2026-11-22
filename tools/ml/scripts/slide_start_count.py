"""Card #140: the notes a factory set's synth rev 1 rendered against their label, and a check that a later rev
changes only those.

    python -m tools.ml.scripts.slide_start_count [--sets synth-v1,...] [--check 20] [--rev 3]

Rebuilds every job's notes (no audio) for the recipes below and counts, on a string still ringing:
  slide starts   a note with its own `slide` mark and no `slide_from` (rev 1: a hammer-on; labelled picked)
  slid-to picks  a note with `slide_from` and no `slide` mark of its own (rev 1 and 2: a pick; labelled slide)
`--check N` renders N affected jobs in rev 1 and `--rev`, each string apart (`render_strings(per_string=)`), and
reports the largest sample difference on the strings with no affected note, and on the affected strings before
their first affected note (0 means nothing else moved), and that the affected notes did change.
For synth-v1 set YAMES_PACKS to the packs it was rendered from (`git archive eb1a5e7128 src/paths/packs`).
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


def affected(notes):
    starts, slid = [], []
    by = {}
    for n in notes:
        if n.present:
            by.setdefault(n.string, []).append(n)
    for mine in by.values():
        mine.sort(key=lambda x: x.t)
        for k, n in enumerate(mine):
            prev = k > 0 and (mine[k - 1].ring or mine[k - 1].t + mine[k - 1].dur >= n.t - 0.03)
            tech = set(n.tech)
            if not prev:
                continue
            if "slide" in tech and n.slide_from is None and not tech & {"hammer", "pull", "tap"}:
                starts.append(n)
            if n.slide_from is not None and "slide" not in tech:
                slid.append(n)
    return starts, slid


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
    ap.add_argument("--rev", type=int, default=3)
    ap.add_argument("--sets", default=",".join(RECIPES))
    a = ap.parse_args()
    exs = takes.load_pack_exercises()
    for name in a.sets.split(","):
        fn, seed, variants, drills, soft = RECIPES[name]
        jobs = fn(seed, variants, drills)
        hit_jobs, n_start, n_slid, checked, worst, moved = 0, 0, 0, 0, 0.0, 0
        for job in jobs:
            job["soft_finger"] = soft
            try:
                notes, labels, seconds, timbre = build(job, exs)
            except Exception:  # noqa: BLE001  (render.run skips these jobs too)
                continue
            starts, slid = affected(notes)
            if a.rev < 3:
                slid = []
            hit = starts + slid
            if not hit:
                continue
            hit_jobs += 1
            n_start += len(starts)
            n_slid += len(slid)
            if checked < a.check:
                checked += 1
                s = job["seed"] % (1 << 31)
                p1, p2 = {}, {}
                gs.render_strings(notes, seconds, seed=s, timbre=timbre, rev=1, per_string=p1)
                gs.render_strings(notes, seconds, seed=s, timbre=timbre, rev=a.rev, per_string=p2)
                first = {}
                for n in hit:
                    first[n.string] = min(first.get(n.string, 1e9), n.t)
                for st in p1:
                    i0 = len(p1[st]) if st not in first else int(round(first[st] * gs.SR))
                    if st == 0:  # the clicks: a later pick's click is new, everything before the first hit the same
                        i0 = int(round(min(first.values()) * gs.SR))
                    worst = max(worst, float(np.max(np.abs(p1[st][:i0] - p2[st][:i0]))) if i0 else 0.0)
                    if st in first and np.max(np.abs(p1[st] - p2[st])) > 0:
                        moved += 1
        print(f"{name}: {len(jobs)} jobs, {hit_jobs} affected, {n_start} slide starts (labelled picked), {n_slid} slid-to notes rendered "
              f"as picks (labelled slide)" + (f"; rev 1 vs {a.rev} on {checked} jobs: largest change on other strings or before the first "
                                                 f"affected note {worst:.2e}, affected strings that changed {moved}" if checked else ""), flush=True)


if __name__ == "__main__":
    main()
