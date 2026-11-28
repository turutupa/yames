"""Train N1 (`tools/ml/n1.py`): `python -m tools.ml.train.n1 --run n1a --arch a`.

Loss: weighted binary cross-entropy on note and onset frames against the
labels, plus, on real recordings as they were recorded (not re-chained), the
shipped Basic Pitch's own answer as a soft target (`--anchor`), so behaviour
on real guitar does not drift from the model the verifier was tuned on.

Hard negatives (card #119, `--ring-neg`, `--restrike-pos`, `--dead-neg`): the
onset loss is weighted up where a pitch is sounding but did not start (a
string held or ringing on from the stroke before, which is also where a note
was left out), at re-strikes of a pitch that was already sounding (so the
head does not learn to go quiet on every ringing pitch), and on every pitch
around a dead string's attack (a thump with no pitch); `--octave-neg` weights
both losses where a pitch is silent while the one an octave below sounds (a
strummed string's second harmonic decoded as a note: the false "inside"
notes of the key/chord engine). `--octave-sets` keeps those two to the named (synthetic) sets. `--init <run>` starts
the head from that run's checkpoint (fine-tuning; the teacher stays Basic
Pitch).

Resumable: `--run` names a folder in `~/projects/.models/yames-ml/`; a
`ckpt.pt` there is picked up. SIGTERM saves and exits (the 7 AM rule).
Deterministic data: every window is drawn from (seed, epoch, index).
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import signal
import time

import numpy as np
import torch
import torch.nn.functional as F

from .. import n1
from .data import Windows

MODELS = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))
SETS = {"synth-v1": 0.55, "guitarset-v1": 0.25, "techs-v1": 0.20}
# Where Basic Pitch puts a frame, measured against each set's labels (its onset
# peak sits this many frames before the labelled attack): the labels are moved
# by it, so a trained head keeps the timing the verifier was tuned on. The real
# sets are later than the synthetic one because their annotations are (Basic
# Pitch learnt its timing from GuitarSet's).
SHIFT = {"synth-v1": 0.5, "synth-v3": 0.5, "synth-oct-v1": 0.5, "synth-oct-v2": 0.5, "synth-dead-v1": 0.5, "synth-dead-v1p": 0.5, "synth-dead-v2p": 0.5, "guitarset-v1": 0.9, "techs-v1": 0.8}


def keep(take, item):
    # Guitar-TECHS writes a bend as extra notes with no attack: not a label to learn onsets from
    return "bend" not in str(take.get("group", "")).lower()


def bce(logit, target, pos_weight):
    return F.binary_cross_entropy_with_logits(logit, target, pos_weight=torch.tensor(pos_weight, device=logit.device))


def scores(pred, target, th=0.4):
    p, t = pred > th, target > 0.5
    return np.array([(p & t).sum().item(), p.sum().item(), t.sum().item()], dtype=np.float64)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--arch", default="a")
    ap.add_argument("--width", type=int, default=24)
    ap.add_argument("--steps", type=int, default=12000)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--lr-new", type=float, default=1e-3)
    ap.add_argument("--note-pos", type=float, default=2.0)
    ap.add_argument("--onset-pos", type=float, default=5.0)
    ap.add_argument("--anchor", type=float, default=0.5)
    ap.add_argument("--seed", type=int, default=20261119)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--eval-every", type=int, default=1000)
    ap.add_argument("--ring-neg", type=float, default=1.0)
    ap.add_argument("--restrike-pos", type=float, default=1.0)
    ap.add_argument("--dead-neg", type=float, default=1.0)
    ap.add_argument("--octave-neg", type=float, default=1.0)
    ap.add_argument("--octave-pos", type=float, default=1.0,
                    help="note loss weight on a SOUNDING pitch whose octave below sounds too (a played octave in a chord), on the --octave-sets: the counterweight to --dead-pitch-neg")
    ap.add_argument("--dead-pitch-neg", type=float, default=1.0,
                    help="note loss weight at a dead string's fretted pitch for 0.4 s after it was struck (sets whose labels carry dead_midi, e.g. synth-dead-v1p)")
    ap.add_argument("--init", default="")
    ap.add_argument("--snapshots", action="store_true", help="also keep the head at every evaluation (snap-<step>.pt) for checkpoint selection (scripts/select_ckpt.py)")
    ap.add_argument("--ema", type=float, default=0.0, help="keep an exponential moving average of the head's weights at this decay (e.g. 0.999); the finished checkpoint's head is the average (head_raw: the last weights)")
    ap.add_argument("--sets", default="", help="name:weight,... (default: SETS)")
    ap.add_argument("--octave-attack", type=float, default=1.0,
                    help="onset loss weight on a silent pitch an octave above a labelled start (two frames either side): where a ghost onset peaks")
    ap.add_argument("--octave-sets", default="",
                    help="name[:scale],...: apply --octave-neg/--octave-attack only to windows from these sets, a scale (0..1, default 1) "
                         "moving the weight that far from 1 (default: every set at full weight). "
                         "Real recordings' labels are not exact around a chord's octaves, so weighting them there can teach the head to drop real chord tones")
    a = ap.parse_args()
    global SETS
    if a.sets:
        SETS = {k: float(v) for k, v in (kv.split(":") for kv in a.sets.split(","))}
    out = MODELS / a.run
    out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(a.seed)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    front = n1.Front().to(dev).eval()
    head = n1.Head(a.arch, a.width).to(dev)
    teacher = n1.Head("a").to(dev).eval()
    new = [p for n, p in head.named_parameters() if n.startswith("r")]
    old = [p for n, p in head.named_parameters() if not n.startswith("r")]
    opt = torch.optim.AdamW([{"params": old, "lr": a.lr}, {"params": new, "lr": a.lr_new}], weight_decay=1e-4)
    base_lrs = [g["lr"] for g in opt.param_groups]
    step = 0
    ckpt = out / "ckpt.pt"
    if a.init and not ckpt.exists():
        s0 = torch.load(str(MODELS / a.init / "ckpt.pt"), map_location=dev, weights_only=False)
        n1.init_from(head, s0["head"])
        print("init from", a.init, "step", s0["step"], flush=True)
    if ckpt.exists():
        s = torch.load(str(ckpt), map_location=dev, weights_only=False)
        head.load_state_dict(s["head"]); opt.load_state_dict(s["opt"]); step = s["step"]
        print("resumed at step", step, flush=True)
    ema = None
    if a.ema > 0:
        ema = {k: v.detach().clone().float() for k, v in head.state_dict().items()}
        if ckpt.exists() and "ema" in s:
            ema = {k: v.to(dev) for k, v in s["ema"].items()}
    json.dump({**vars(a), "sets": SETS, "shift": SHIFT, "device": dev, "torch": torch.__version__}, open(out / "config.json", "w"), indent=1)

    def save():
        tmp = out / "ckpt.tmp"
        torch.save({"head": head.state_dict(), "opt": opt.state_dict(), "step": step, "arch": a.arch, "width": a.width, "args": vars(a), **({"ema": ema} if ema is not None else {})}, str(tmp))
        os.replace(tmp, ckpt)

    stop = {"now": False}
    signal.signal(signal.SIGTERM, lambda *_: stop.update(now=True))

    cache = {}

    def loader(split, length, seed, sets=SETS):
        key = (split, tuple(sets))
        if key not in cache:
            cache[key] = Windows(sets, split, length, seed=seed, shift_frames=SHIFT, keep=keep, with_dead=True)
        ds = cache[key]
        ds.length, ds.seed = length, seed
        return torch.utils.data.DataLoader(ds, batch_size=a.batch, num_workers=a.workers, drop_last=split == "train", persistent_workers=False)

    def ring_masks(yn, yo):
        # [B, T, 88]: frames near a labelled start (two either side)
        started = (yo > 0).float()
        near = F.max_pool1d(started.transpose(1, 2), 5, 1, 2).transpose(1, 2) > 0
        ring = (yn > 0.5) & ~near  # sounding, not starting: held or ringing on
        before = F.pad(yn, (0, 0, 3, 0))[:, :-3] > 0.5  # sounding three frames earlier
        return ring, (yo >= 1) & before  # and re-strikes of a pitch already sounding

    def evaluate():
        head.eval()
        res = {}
        for name in SETS:
            agg = np.zeros(6)
            base = np.zeros(6)
            ghost = np.zeros(5)  # octave-up ghost frames: count, model onset >= 0.5, BP onset >= 0.5; real octave starts: count, model onset >= 0.5
            ring = np.zeros(7)  # ring frames: onset sum (model, BP), count, count >= 0.1; re-strikes: count > 0.4, count, peak (+-2 frames) >= 0.1
            loss = 0.0
            nb = 0
            with torch.no_grad():
                for x, yn, yo, _, _, _ in loader("val", 640, 7, {name: 1.0}):
                    x, yn, yo = x.to(dev), yn.to(dev), yo.to(dev)
                    h = front(x)
                    ln, lo = head.logits(h)
                    tn, to = teacher(h)
                    loss += (bce(ln, yn, a.note_pos) + bce(lo, yo, a.onset_pos)).item(); nb += 1
                    agg += np.concatenate([scores(torch.sigmoid(ln), yn), scores(torch.sigmoid(lo), (yo >= 1).float())])
                    m_ring, m_re = ring_masks(yn, yo)
                    po = torch.sigmoid(lo)
                    peak = F.max_pool1d(po.transpose(1, 2), 5, 1, 2).transpose(1, 2)
                    ring += np.array([po[m_ring].sum().item(), to[m_ring].sum().item(), m_ring.sum().item(), (po[m_ring] >= 0.1).sum().item(),
                                      (po[m_re] > 0.4).sum().item(), m_re.sum().item(), (peak[m_re] >= 0.1).sum().item()])
                    base += np.concatenate([scores(tn, yn), scores(to, (yo >= 1).float())])
                    g = octave_attack(yn, yo)
                    both = (yo >= 1) & (F.pad((yo >= 1).float(), (12, 0))[:, :, :-12] > 0)
                    ghost += np.array([g.sum().item(), (po[g] >= 0.5).sum().item(), (to[g] >= 0.5).sum().item(), both.sum().item(), (peak[both] >= 0.5).sum().item()])
            f = lambda v: [round(v[0] / max(1, v[1]), 3), round(v[0] / max(1, v[2]), 3)]
            res[name] = {"ring_onset": [round(ring[0] / max(1, ring[2]), 4), round(ring[1] / max(1, ring[2]), 4)], "ring_over_0.1": round(ring[3] / max(1, ring[2]), 4),
                         "ghost_onset_0.5": [round(ghost[1] / max(1, ghost[0]), 4), round(ghost[2] / max(1, ghost[0]), 4)], "octave_start_R": round(ghost[4] / max(1, ghost[3]), 3),
                         "restrike_R": round(ring[4] / max(1, ring[5]), 3), "restrike_seen_0.1": round(ring[6] / max(1, ring[5]), 3), "loss": round(loss / max(1, nb), 4), "note_PR": f(agg[:3]), "onset_PR": f(agg[3:]), "bp_note_PR": f(base[:3]), "bp_onset_PR": f(base[3:])}
        head.train()
        return res

    hard = (a.ring_neg, a.restrike_pos, a.dead_neg, a.octave_neg, a.octave_attack) != (1.0, 1.0, 1.0, 1.0, 1.0)

    def octave_ghost(yn):
        # [B, T, 88]: not sounding, while the pitch an octave below is (the
        # second harmonic of a strummed string, heard as a note of its own)
        below = F.pad(yn, (12, 0))[:, :, :-12] > 0.5
        return (yn < 0.5) & below

    def octave_attack(yn, yo):
        # [B, T, 88]: silent (not sounding, not starting), within two frames
        # of a labelled start an octave below: where a ghost onset would peak
        started = F.max_pool1d((yo >= 1).float().transpose(1, 2), 5, 1, 2).transpose(1, 2)
        below = F.pad(started, (12, 0))[:, :, :-12] > 0
        return below & (yn < 0.5) & (started <= 0)

    octave_sets = {kv.split(":")[0]: float(kv.split(":")[1]) if ":" in kv else 1.0 for kv in a.octave_sets.split(",")} if a.octave_sets else None

    def octave_on(k):
        # [B, 1, 1]: how far the octave weights apply to each window (0: not at all, 1: in full)
        if octave_sets is None:
            return torch.ones(k.shape[0], 1, 1, device=dev)
        names = cache[("train", tuple(SETS))].names  # the training Windows, built by loader() before the first batch
        return torch.tensor([octave_sets.get(names[int(i)], 0.0) for i in k], dtype=torch.float32, device=dev)[:, None, None]

    def scaled(weight, on):
        # 1 + on * (weight - 1): the octave weight where on is 1, no extra weight where it is 0
        return 1.0 + on * (weight - 1.0)

    def onset_weights(yn, yo, dead, on):
        ring, restrike = ring_masks(yn, yo)
        w = torch.ones_like(yo)
        w = torch.where(ring, torch.full_like(w, a.ring_neg), w)
        w = torch.where(restrike, torch.full_like(w, a.restrike_pos), w)
        w = torch.where((dead[:, :, :1] > 0) & (yo <= 0), torch.maximum(w, torch.full_like(w, a.dead_neg)), w)
        if a.octave_neg != 1.0:
            w = torch.where(octave_ghost(yn) & (yo <= 0), torch.maximum(w, scaled(a.octave_neg, on).expand_as(w)), w)
        if a.octave_attack != 1.0:
            w = torch.where(octave_attack(yn, yo), torch.maximum(w, scaled(a.octave_attack, on).expand_as(w)), w)
        return w

    t0 = time.time()
    log = open(out / "train.jsonl", "a")
    epoch_len = a.eval_every * a.batch
    while step < a.steps and not stop["now"]:
        run_loss = []
        for x, yn, yo, k, real, dead in loader("train", epoch_len, a.seed + step):
            if step >= a.steps or stop["now"]:
                break
            x, yn, yo, real, dead = x.to(dev), yn.to(dev), yo.to(dev), real.to(dev), dead.to(dev)
            h = front(x)
            ln, lo = head.logits(h)
            on = octave_on(k)
            if hard:
                w = onset_weights(yn, yo, dead, on)
                lo_loss = F.binary_cross_entropy_with_logits(lo, yo, weight=w, pos_weight=torch.tensor(a.onset_pos, device=dev))
            else:
                lo_loss = bce(lo, yo, a.onset_pos)
            if a.octave_neg != 1.0 or a.dead_pitch_neg != 1.0 or a.octave_pos != 1.0:
                wn = torch.where(octave_ghost(yn), scaled(a.octave_neg, on).expand_as(yn), torch.ones_like(yn))
                if a.octave_pos != 1.0:
                    played_octave = (yn > 0.5) & (F.pad(yn, (12, 0))[:, :, :-12] > 0.5)
                    wn = torch.where(played_octave, torch.maximum(wn, scaled(a.octave_pos, on).expand_as(wn)), wn)
                if a.dead_pitch_neg != 1.0:
                    wn = torch.where(dead[:, :, 1:] > 0, torch.maximum(wn, torch.full_like(wn, a.dead_pitch_neg)), wn)
                ln_loss = F.binary_cross_entropy_with_logits(ln, yn, weight=wn, pos_weight=torch.tensor(a.note_pos, device=dev))
            else:
                ln_loss = bce(ln, yn, a.note_pos)
            loss = ln_loss + lo_loss
            if a.anchor > 0 and real.sum() > 0:
                with torch.no_grad():
                    tn, to = teacher(h)
                m = real.bool()
                loss = loss + a.anchor * (F.binary_cross_entropy_with_logits(ln[m], tn[m]) + F.binary_cross_entropy_with_logits(lo[m], to[m])) * m.float().mean()
            lr_scale = min(1.0, (step + 1) / 200) * 0.5 * (1 + np.cos(np.pi * step / a.steps))
            for g, b in zip(opt.param_groups, base_lrs):
                g["lr"] = b * lr_scale
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(head.parameters(), 5.0)
            opt.step()
            if ema is not None:
                with torch.no_grad():
                    for k, v in head.state_dict().items():
                        ema[k].mul_(a.ema).add_(v.float(), alpha=1 - a.ema)
            step += 1
            run_loss.append(loss.item())
        save()
        if a.snapshots:
            torch.save({"head": {k: v.detach().cpu().clone() for k, v in head.state_dict().items()}, "step": step, "arch": a.arch, "width": a.width}, str(out / f"snap-{step}.pt"))
        rec = {"step": step, "train_loss": round(float(np.mean(run_loss)), 4) if run_loss else None, "minutes": round((time.time() - t0) / 60, 1),
               "gpu_gb": round(torch.cuda.max_memory_allocated() / 1e9, 2) if dev == "cuda" else 0, "val": evaluate()}
        log.write(json.dumps(rec) + "\n"); log.flush()
        print(json.dumps(rec), flush=True)
    save()
    if step >= a.steps and ema is not None:
        s_ = torch.load(str(ckpt), map_location="cpu", weights_only=False)
        s_["head_raw"], s_["head"] = s_["head"], {k: v.cpu() for k, v in ema.items()}
        torch.save(s_, str(ckpt))
    if step >= a.steps:
        n1.export(n1.load_head(ckpt), out / f"{a.run}.onnx", note=f"run {a.run}, step {step}")
        (out / "done").write_text(str(step))
        print("done", flush=True)
    else:
        print("stopped at step", step, "- run the same command to resume", flush=True)


if __name__ == "__main__":
    main()
