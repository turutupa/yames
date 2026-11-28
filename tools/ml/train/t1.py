"""Train T1 (`tools/ml/t1.py`): `python -m tools.ml.train.t1 --run t1`.

One example is one labelled onset: 46 ms before it to 140 ms after, from any
recording of its take, with the onset time moved by up to 12 ms either way
(the app will ask at the time its own detector heard, not at the label;
`--jitter`, t1e: 20 ms).
Classes are drawn evenly; a class that has real recordings (Guitar-TECHS:
picked, palm mute, harmonic; EG-IPT: all but tap) takes `--real` of its
examples from them, the sets in turn. `--sets` names the sets to train on
(the evaluation always reads all three).

An onset is left out when another one of a DIFFERENT class starts within
40 ms of it (the window would hold two answers), and when it is a dead note.

Resumable and stoppable like `train/n1.py`. `--eval` prints the confusion
tables of the saved checkpoint (validation takes; held out: EG-IPT's neck pickup)
and writes them to `<run>/eval.json`.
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

from .. import t1
from ..factory import chains, store
from ..factory.takes import CLASSES

MODELS = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))
SETS = ("synth-v1", "techs-v1", "egipt-v1")  # the first is synthetic, the rest real recordings
# evaluated when present: synthetic legato played picked (`factory.render --picked-legato`); in training it is drawn
# like a real set (from `--real` of a class's examples), so its picked notes are a steady share of the picked class
if (store.ROOT / "synth-pl-v1" / "manifest.json").exists():
    SETS = SETS + ("synth-pl-v1",)
# and synthetic legato with the soft finger (`factory.render --legato --soft-finger`, T1-4)
if (store.ROOT / "synth-lg-v2" / "manifest.json").exists():
    SETS = SETS + ("synth-lg-v2",)
NEAR = 0.040
JITTER = 0.012
# capture-chain augmentation (t1c): a recording that went straight in (a DI) may be put through any microphone-like
# chain; one that is already a microphone only through those that go on top of one (`chains.MIC_SAFE`)
AUG_KINDS = ("laptop_mic", "phone_mic", "phone_agc", "laptop_noisy", "laptop_reverb", "bt")
DI_KINDS = ("di", "di_gain", "real_di")
CTX = int(0.5 * store.RATE)  # audio before the window the chain runs over (room tail, AGC settling)


def onsets(reader: store.Reader, split: str):
    """(item index, onset second, class) for every usable onset of `split`."""
    by_take = {}
    for tid, take in enumerate(reader.takes):
        if take["split"] != split:
            continue
        ev = sorted((n["on"][0][0], n["cls"]) for n in take["notes"] if n.get("on") and n.get("cls") is not None and n["cls"] >= 0)
        ts = np.array([e[0] for e in ev])
        keep = []
        for k, (t, c) in enumerate(ev):
            lo, hi = np.searchsorted(ts, t - NEAR), np.searchsorted(ts, t + NEAR)
            if all(ev[j][1] == c for j in range(lo, hi)):
                keep.append((t, c))
        by_take[tid] = keep
    out = []
    for i, it in enumerate(reader.items):
        for t, c in by_take.get(it["take"], ()):
            if t * store.RATE + t1.WINDOW < it["samples"]:
                out.append((i, t, c))
    return out


class Onsets(torch.utils.data.Dataset):
    def __init__(self, split: str, length: int, seed: int, real: float = 0.3, balanced: bool = True, sets=SETS, aug: float = 0.0, through: str | None = None,
                 jitter: float = JITTER, clean_di: float = 0.0, drop: dict | None = None):
        """`aug`: share of training examples put through a random capture chain (on top of the one they were
        recorded through). `through`: evaluation only, every row from a DI recording, put through that chain kind
        with a seed fixed per row (rows from other recordings are dropped). `jitter`: the onset is moved up to this
        many seconds either way. `clean_di` (t1e): share of training examples drawn from a DI recording of their
        class and set, when it has one, and left as recorded (no chain on top). `drop` (T1-4): {set: classes} left out of
        that set (synth-v1's hammer-ons, pull-offs and taps, whose DI attack is as bright as a pick's); `set@di` only
        from its DI recordings (which are then never put through a chain either: its microphone items stay)."""
        self.aug, self.through, self.jitter, self.clean_di = aug, through, jitter, clean_di
        self.sets = tuple(sets)
        self.readers = [store.Reader(s) for s in self.sets]
        self.rows = []  # (set, item, t, cls)
        for k, r in enumerate(self.readers):
            gone = (drop or {}).get(self.sets[k], ())
            gone_di = (drop or {}).get(self.sets[k] + "@di", ())
            self.rows += [(k, i, t, c) for i, t, c in onsets(r, split) if (through is None or r.items[i]["chain"].get("kind") in DI_KINDS) and c not in gone
                          and not (c in gone_di and r.items[i]["chain"].get("kind") in DI_KINDS)]
        cls = np.array([r[3] for r in self.rows])
        src = np.array([r[0] for r in self.rows])
        self.pool = {(c, k): np.flatnonzero((cls == c) & (src == k)) for c in range(len(CLASSES)) for k in range(len(self.sets))}
        di = np.array([self.readers[r[0]].items[r[1]]["chain"].get("kind") in DI_KINDS for r in self.rows], bool)
        self.di_pool = {(c, k): np.flatnonzero((cls == c) & (src == k) & di) for c in range(len(CLASSES)) for k in range(len(self.sets))}
        self.length, self.seed, self.real, self.balanced = length, seed, real, balanced
        self.drop_any = bool(drop)

    def __len__(self):
        return self.length if self.balanced else len(self.rows)

    def chain(self, row):
        if self.through:
            return "via_" + self.through
        return self.readers[row[0]].items[row[1]]["chain"].get("kind", "?")

    def window(self, row, shift: float, gain: float, rng=None, clean: bool = False):
        k, i, t, c = row
        r = self.readers[k]
        it = r.items[i]
        s0 = int(round((t + shift) * store.RATE)) - t1.PRE
        kinds = []
        if self.through:
            rng = np.random.default_rng((k, i, int(round(t * 1000)), AUG_KINDS.index(self.through)))
            kinds = [self.through]
        elif rng is not None and not clean and rng.random() < self.aug:
            kind = it["chain"].get("kind", "?")
            kinds = [str(rng.choice(AUG_KINDS if kind in DI_KINDS else chains.MIC_SAFE))]
            if rng.random() < 0.25:  # a second one on top: a phone's AGC in a reverberant room, a headset in noise
                kinds.append(str(rng.choice(chains.MIC_SAFE)))
        pre = CTX if kinds else 0
        a, b = max(0, s0 - pre), min(it["samples"], s0 + t1.WINDOW)
        x = np.zeros(t1.WINDOW + pre, np.float32)
        if b > a:
            x[a - s0 + pre:b - s0 + pre] = r.audio[it["offset"] + a:it["offset"] + b].astype(np.float32) / 32768.0
        if kinds and np.any(x):
            y = x.astype(np.float64)
            for kind in kinds:
                y = chains.apply(y, store.RATE, chains.draw(rng, kind))
            x = y[pre:].astype(np.float32)
        return torch.from_numpy(np.ascontiguousarray(x[-t1.WINDOW:]) * gain), c

    def __getitem__(self, idx):
        if not self.balanced:
            return self.window(self.rows[idx], 0.0, 1.0)
        rng = np.random.default_rng((self.seed, idx))
        c = int(rng.integers(len(CLASSES)))
        if self.drop_any and not any(len(self.pool[(c, k)]) for k in range(len(self.sets))):
            c = int(rng.choice([x for x in range(len(CLASSES)) if any(len(self.pool[(x, k)]) for k in range(len(self.sets)))]))
        real = [k for k in range(1, len(self.sets)) if len(self.pool[(c, k)])]
        k = int(rng.choice(real)) if real and (rng.random() < self.real or not len(self.pool[(c, 0)])) else 0
        # the draw for `clean_di` only when asked, so a run without it sees the windows it always did
        clean = self.clean_di > 0 and len(self.di_pool[(c, k)]) > 0 and rng.random() < self.clean_di
        row = self.rows[int(rng.choice(self.di_pool[(c, k)] if clean else self.pool[(c, k)]))]
        return self.window(row, float(rng.uniform(-self.jitter, self.jitter)), float(rng.uniform(0.25, 1.0)), rng, clean)


def confusion(model, ds, dev, batch=512, workers=6, limit=None):
    """rows: true class; columns: answer. Also per chain, and at a 0.9 threshold."""
    n = len(CLASSES)
    idx = np.arange(len(ds.rows))
    if limit and len(idx) > limit:
        idx = np.random.default_rng(7).choice(idx, limit, replace=False)
    sub = torch.utils.data.Subset(ds, idx.tolist())
    conf, sure = {}, {}
    k = 0
    with torch.no_grad():
        for x, y in torch.utils.data.DataLoader(sub, batch_size=batch, num_workers=workers):
            p = torch.softmax(model(x.to(dev)), -1).cpu().numpy()
            for j in range(len(y)):
                row = ds.rows[idx[k]]; k += 1
                key = ds.sets[row[0]] + "|" + ds.chain(row)
                for kk in (key, ds.sets[row[0]] + "|all"):
                    conf.setdefault(kk, np.zeros((n, n), int))[int(y[j]), int(p[j].argmax())] += 1
                    if p[j].max() >= 0.9:
                        sure.setdefault(kk, np.zeros((n, n), int))[int(y[j]), int(p[j].argmax())] += 1
    return {"conf": {k: v.tolist() for k, v in conf.items()}, "sure": {k: v.tolist() for k, v in sure.items()}}


def table(res, key):
    """Markdown: recall, precision, and at 0.9 how often it answers and how often that answer is right."""
    c, s = np.array(res["conf"][key]), np.array(res["sure"].get(key, np.zeros((len(CLASSES),) * 2)))
    lines = [f"`{key}`: {int(c.sum())} onsets, {100 * np.trace(c) / max(1, c.sum()):.1f}% right", "",
             "| played | n | recall | precision | answers at 0.9 | right when it answers | most often taken for |", "|---|---|---|---|---|---|---|"]
    for i, name in enumerate(CLASSES):
        if c[i].sum() == 0:
            continue
        off = c[i].copy(); off[i] = 0
        other = f"{CLASSES[int(off.argmax())]} ({100 * off.max() / c[i].sum():.0f}%)" if off.max() else "-"
        said = s[:, i].sum()
        lines.append(f"| {name} | {c[i].sum()} | {100 * c[i, i] / c[i].sum():.0f}% | {100 * c[i, i] / max(1, c[:, i].sum()):.0f}% | {100 * s[i].sum() / c[i].sum():.0f}% | "
                     f"{100 * s[i, i] / max(1, s[i].sum()):.0f}% | {other} |")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--width", type=int, default=40)
    ap.add_argument("--steps", type=int, default=20000)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--real", type=float, default=0.3)
    ap.add_argument("--sets", default=",".join(SETS))
    ap.add_argument("--seed", type=int, default=20261119)
    ap.add_argument("--workers", type=int, default=7)
    ap.add_argument("--eval-every", type=int, default=2000)
    ap.add_argument("--eval", action="store_true")
    ap.add_argument("--aug", type=float, default=0.0, help="share of training examples put through a random capture chain")
    ap.add_argument("--init", default=None, help="start from this run's weights (not its optimiser)")
    ap.add_argument("--jitter", type=float, default=JITTER, help="seconds the onset is moved either way (t1e: 0.020)")
    ap.add_argument("--drop", default="", help="set:class+class,... left out of training, e.g. synth-v1:hammer+pull+tap (T1-4)")
    ap.add_argument("--clean-di", type=float, default=0.0, help="share of examples drawn from a DI recording and left clean (t1e)")
    a = ap.parse_args()
    out = MODELS / a.run
    out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(a.seed)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    model = t1.T1(a.width).to(dev)
    opt = torch.optim.AdamW(model.net.parameters(), lr=a.lr, weight_decay=1e-3)
    step = 0
    ckpt = out / "ckpt.pt"
    if ckpt.exists():
        s = torch.load(str(ckpt), map_location=dev, weights_only=False)
        model.net.load_state_dict(s["net"]); opt.load_state_dict(s["opt"]); step = s["step"]
        if not a.eval:
            print("resumed at step", step, flush=True)
    elif a.init and not a.eval:
        s = torch.load(str(MODELS / a.init / "ckpt.pt"), map_location=dev, weights_only=False)
        model.net.load_state_dict(s["net"])
        print("initialised from", a.init, "step", s["step"], flush=True)

    if a.eval:
        model.eval()
        res = {}
        for split in ("val", "heldout"):
            ds = Onsets(split, 0, 0, balanced=False)
            if ds.rows:
                res[split] = confusion(model, ds, dev, workers=a.workers, limit=60000)
            # the same held-out and validation recordings, each DI put through every microphone-like chain
            # (fixed seeds, the same for every run): real legato through a phone
            for kind in AUG_KINDS:
                ds = Onsets(split, 0, 0, balanced=False, sets=("synth-v1", "egipt-v1") if split == "val" else ("egipt-v1",), through=kind)
                if ds.rows:
                    got = confusion(model, ds, dev, workers=a.workers, limit=20000)
                    for part in ("conf", "sure"):
                        res[split][part].update({key: v for key, v in got[part].items() if not key.endswith("|all")})
        json.dump({"step": step, "classes": CLASSES, **res}, open(out / "eval.json", "w"))
        for split in res:
            for key in sorted(res[split]["conf"]):
                print(f"\n### {split}: " + table(res[split], key))
        return

    json.dump({**vars(a), "device": dev, "torch": torch.__version__}, open(out / "config.json", "w"), indent=1)

    def save():
        tmp = out / "ckpt.tmp"
        torch.save({"net": model.net.state_dict(), "opt": opt.state_dict(), "step": step, "width": a.width, "args": vars(a)}, str(tmp))
        os.replace(tmp, ckpt)

    stop = {"now": False}
    signal.signal(signal.SIGTERM, lambda *_: stop.update(now=True))
    train = Onsets("train", a.eval_every * a.batch, a.seed, real=a.real, sets=a.sets.split(","), aug=a.aug, jitter=a.jitter, clean_di=a.clean_di,
                   drop={d.split(":")[0]: {CLASSES.index(c) for c in d.split(":")[1].split("+")} for d in a.drop.split(",") if d})
    val = Onsets("val", 0, 0, balanced=False)
    t0 = time.time()
    log = open(out / "train.jsonl", "a")
    while step < a.steps and not stop["now"]:
        train.seed = a.seed + step
        model.train()
        losses = []
        for x, y in torch.utils.data.DataLoader(train, batch_size=a.batch, num_workers=a.workers, drop_last=True):
            if step >= a.steps or stop["now"]:
                break
            x, y = x.to(dev), y.to(dev)
            for g in opt.param_groups:
                g["lr"] = a.lr * min(1.0, (step + 1) / 300) * 0.5 * (1 + np.cos(np.pi * step / a.steps))
            loss = F.cross_entropy(model(x), y, label_smoothing=0.05)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            step += 1
            losses.append(loss.item())
        save()
        model.eval()
        res = confusion(model, val, dev, workers=a.workers, limit=20000)
        acc = {k: round(float(np.trace(np.array(v)) / max(1, np.sum(v))), 4) for k, v in res["conf"].items() if k.endswith("|all")}
        recall = {k: [round(float(np.array(v)[i, i] / max(1, np.sum(v[i]))), 3) for i in range(len(CLASSES))] for k, v in res["conf"].items() if k.endswith("|all")}
        rec = {"step": step, "train_loss": round(float(np.mean(losses)), 4) if losses else None, "minutes": round((time.time() - t0) / 60, 1), "val_acc": acc, "val_recall": recall}
        log.write(json.dumps(rec) + "\n"); log.flush()
        print(json.dumps(rec), flush=True)
    save()
    if step >= a.steps:
        t1.export(t1.load(ckpt), out / f"{a.run}.onnx")
        (out / "done").write_text(str(step))
        print("done", flush=True)
    else:
        print("stopped at step", step, "- run the same command to resume", flush=True)


if __name__ == "__main__":
    main()
