"""Does a note model hear a dead string where it was trained to? On a rendered set whose dead strings carry
`dead_midi` (factory labels since leg 8), the note probability at the dead pitch 50-300 ms after the strum:
mean and share over 0.4 (the verifier's "sounding"), for Basic Pitch (the teacher head) and each run.
  python -m tools.ml.scripts.dead_diag <set> <run>... [--split val] [--octave-only]"""
import argparse, pathlib, os
import numpy as np, torch
from .. import n1
from ..bp_torch import MIDI_LOW, RATE, WINDOW
from ..factory import store
from ..train.data import DT

M = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("set"); ap.add_argument("runs", nargs="*")
    ap.add_argument("--split", default="val"); ap.add_argument("--limit", type=int, default=150)
    a = ap.parse_args()
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    front = n1.Front().to(dev).eval()
    heads = {"BP": n1.Head("a").to(dev).eval()}
    for r in a.runs:
        heads[r] = n1.load_head(M / r / "ckpt.pt").to(dev).eval()
    rd = store.Reader(a.set)
    items = [i for i in rd.items if i["split"] == a.split][: a.limit]
    acc = {k: {"oct": [], "other": []} for k in heads}
    for it in items:
        notes = rd.takes[it["take"]]["notes"]
        deads = [n for n in notes if n.get("dead_midi") is not None]
        if not deads:
            continue
        x = rd.audio[it["offset"]: it["offset"] + it["samples"]].astype(np.float32) / 32768.0
        for w0 in range(0, len(x), WINDOW):
            seg = np.zeros(WINDOW, np.float32); chunk = x[w0: w0 + WINDOW]; seg[: len(chunk)] = chunk
            t0 = w0 / RATE
            inside = [n for n in deads if t0 + 0.05 <= n["t"] and n["t"] + 0.3 <= t0 + WINDOW / RATE]
            if not inside:
                continue
            with torch.no_grad():
                h = front(torch.from_numpy(seg)[None].to(dev))
                probs = {k: torch.sigmoid(hd.logits(h)[0])[0].cpu().numpy() for k, hd in heads.items()}
            for n in inside:
                same = [m for m in notes if abs(m["t"] - n["t"]) < 0.05 and m.get("midi") is not None]
                octave = any(abs(m["midi"] - n["dead_midi"]) % 12 == 0 and m["midi"] != n["dead_midi"] for m in same)
                j0, j1 = int((n["t"] + 0.05 - t0) / DT), int((n["t"] + 0.3 - t0) / DT)
                c = n["dead_midi"] - MIDI_LOW
                for k, p in probs.items():
                    acc[k]["oct" if octave else "other"].append(float(p[j0:j1, c].mean()))
    print(f"set {a.set} split {a.split}, items {len(items)}")
    print("| model | dead octave strings: mean p / share >= 0.4 (n) | other dead strings: mean p / share >= 0.4 (n) |\n|---|---|---|")
    for k, d in acc.items():
        f = lambda v: f"{np.mean(v):.2f} / {100 * np.mean(np.array(v) >= 0.4):.0f}% ({len(v)})" if v else "-"
        print(f"| {k} | {f(d['oct'])} | {f(d['other'])} |")


if __name__ == "__main__":
    main()
