"""Checkpoint selection on a validation split (relay call, leg 8 round 3): never the GuitarSet test player (05)
nor any bench Take. For each snapshot of a run (`--snapshots`, snap-<step>.pt from step >= --from):
  chord: on guitarset-v1's VALIDATION split, comping Takes (players other than 05), frames with three or more
         labelled notes sounding: recall of the labelled notes at p >= 0.4 (the verifier's "sounding");
  dead:  on synth-dead-v1p's validation split, the share of dead strings an octave from a sounding string whose
         pitch reads p >= 0.4 over 50-300 ms after the strike (dead_diag.py's measure).
Picks the snapshot with the highest chord - dead, writes <models>/<run>-sel/ (ckpt.pt, done, selection.json).
  python -m tools.ml.scripts.select_ckpt <run> [--from 8000] [--limit 120] [--tag sel]
Leg 8 round 3: --from 8000 picked a mid-schedule step (10000 of 16000) that was worse on every real-chord
gate; the snapshots worth choosing between are the last ones, where the cosine schedule has brought the
learning rate near zero (--from 14000 for a 16k run)."""
import argparse, json, os, pathlib
import numpy as np, torch
from .. import n1
from ..bp_torch import MIDI_LOW, RATE, WINDOW
from ..factory import store
from ..train.data import DT, frame_labels

M = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))


def windows(rd, items):
    for it in items:
        x = rd.audio[it["offset"]: it["offset"] + it["samples"]].astype(np.float32) / 32768.0
        for w0 in range(0, len(x) - WINDOW // 2, WINDOW):
            seg = np.zeros(WINDOW, np.float32); c = x[w0: w0 + WINDOW]; seg[: len(c)] = c
            yield it, w0 / RATE, seg


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("run"); ap.add_argument("--from", dest="start", type=int, default=8000)
    ap.add_argument("--limit", type=int, default=120)
    ap.add_argument("--tag", default="sel", help="the chosen snapshot goes to <run>-<tag>")
    a = ap.parse_args()
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    front = n1.Front().to(dev).eval()
    snaps = sorted((int(p.stem.split("-")[1]), p) for p in (M / a.run).glob("snap-*.pt"))
    snaps = [(s, p) for s, p in snaps if s >= a.start]
    heads = []
    for s, p in snaps:
        d = torch.load(str(p), map_location="cpu", weights_only=False)
        h = n1.Head(d["arch"], d.get("width", 24)); h.load_state_dict(d["head"]); heads.append((s, h.to(dev).eval()))
    gs = store.Reader("guitarset-v1")
    gitems = [i for i in gs.items if i["split"] == "val" and "comp" in str(gs.takes[i["take"]].get("group", ""))][: a.limit]
    assert all(gs.takes[i["take"]].get("player") != "05" for i in gitems), "the test player in the validation split"
    dd = store.Reader("synth-dead-v1p")
    ditems = [i for i in dd.items if i["split"] == "val"][: a.limit]
    hit = {s: [0, 0] for s, _ in heads}; dead = {s: [] for s, _ in heads}
    with torch.no_grad():
        for it, t0, seg in windows(gs, gitems):
            note, _, _ = frame_labels(gs.takes[it["take"]]["notes"], t0)
            chord = note.sum(1) >= 3
            if not chord.any():
                continue
            h = front(torch.from_numpy(seg)[None].to(dev))
            mask = note[chord] > 0.5
            for s, hd in heads:
                p = torch.sigmoid(hd.logits(h)[0])[0].cpu().numpy()[chord]
                hit[s][0] += int((p[mask] >= 0.4).sum()); hit[s][1] += int(mask.sum())
        for it, t0, seg in windows(dd, ditems):
            notes = dd.takes[it["take"]]["notes"]
            inside = [n for n in notes if n.get("dead_midi") is not None and t0 + 0.05 <= n["t"] and n["t"] + 0.3 <= t0 + WINDOW / RATE]
            inside = [n for n in inside if any(m.get("midi") is not None and abs(m["t"] - n["t"]) < 0.05 and m["midi"] != n["dead_midi"] and abs(m["midi"] - n["dead_midi"]) % 12 == 0 for m in notes)]
            if not inside:
                continue
            h = front(torch.from_numpy(seg)[None].to(dev))
            for s, hd in heads:
                p = torch.sigmoid(hd.logits(h)[0])[0].cpu().numpy()
                for n in inside:
                    j0, j1 = int((n["t"] + 0.05 - t0) / DT), int((n["t"] + 0.3 - t0) / DT)
                    dead[s].append(float(p[j0:j1, n["dead_midi"] - MIDI_LOW].mean()) >= 0.4)
    rows = [{"step": s, "chord_recall": hit[s][0] / max(1, hit[s][1]), "dead_heard": float(np.mean(dead[s])) if dead[s] else 0.0} for s, _ in heads]
    for r in rows:
        r["score"] = r["chord_recall"] - r["dead_heard"]
    best = max(rows, key=lambda r: r["score"])
    out = M / f"{a.run}-{a.tag}"; out.mkdir(exist_ok=True)
    d = torch.load(str(M / a.run / f"snap-{best['step']}.pt"), map_location="cpu", weights_only=False)
    torch.save({"head": d["head"], "step": d["step"], "arch": d["arch"], "width": d.get("width", 24), "args": {"selected_from": a.run}}, str(out / "ckpt.pt"))
    json.dump({"run": a.run, "chosen": best, "rows": rows, "gs_items": len(gitems), "dead_items": len(ditems)}, open(out / "selection.json", "w"), indent=1)
    (out / "done").write_text(f"selected step {best['step']}\n")
    for r in rows:
        print(f"step {r['step']:6d} chord recall {r['chord_recall']:.4f} dead heard {r['dead_heard']:.4f} score {r['score']:.4f}{'  <-' if r is best else ''}")


if __name__ == "__main__":
    main()
