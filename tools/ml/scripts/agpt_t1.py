"""T1 (technique classifier) on AG-PT-set: a second real player, acoustic steel-string through built-in pickups.

    python -m tools.ml.scripts.agpt_t1 --meta <aGPTset>/metadata --audio <dir with the WAVs> \
        --ckpt ~/projects/.models/yames-ml/t1b/ckpt.pt --out ~/projects/.models/yames-ml/t1b/agpt

AG-PT-set (Stefani & Turchet, Zenodo 10159492, CC BY 4.0): single-technique takes, every note's onset labelled
(metadata/note_labels.csv). Mapping to T1 classes: Pick Near Bridge, Pick Over the Soundhole -> picked; Palm Mute ->
palm_mute; Natural Harmonics -> harmonic. Kick, Snare-A/B, Tom (percussive body hits) are skipped. There is no slide,
pull, tap or labelled hammer-on, so legato recall cannot be measured here; what can be measured is how often a picked
note would be called legato (the verifier's false alarm).

Each take is read as data only (soundfile), mixed to mono, resampled 48 kHz -> 22,050 Hz (resample_poly 147/320), and
cut PRE samples before each labelled onset, WINDOW long.

`--hammer` adds a separate, unscored check on the Hammer-on takes (no labels): onsets from librosa.onset.onset_detect
(backtrack=True), T1's class distribution at p >= 0.9. A hammer-on gesture usually starts with a picked note, so a
share of "picked" there is expected and this is not an accuracy.

Stops early (writing what it has) if /tmp/yames-dgx-yield appears.
"""
from __future__ import annotations

import argparse
import collections
import csv
import json
import os
import pathlib
import time

import numpy as np

YIELD = pathlib.Path("/tmp/yames-dgx-yield")
TECH = {"Pick Near Bridge": "picked", "Pick Over the Soundhole": "picked", "Palm Mute": "palm_mute", "Natural Harmonics": "harmonic"}
SKIP = {"Kick", "Snare-A", "Snare-B", "Tom"}
NAMES = {"0": "DomSte (D. Stefani)", "1": "LucTur (L. Turchet)", "2": "LucFra", "3": "GiaFer", "4": "DavRos", "8": "thobor", "10": "MicRos"}
LEGATO = ("hammer", "pull", "slide", "tap")
SURE = 0.9


def read_22k(path: pathlib.Path) -> np.ndarray:
    import soundfile as sf
    from scipy.signal import resample_poly

    y, sr = sf.read(str(path), dtype="float32", always_2d=True)
    assert sr == 48000, (path, sr)
    return resample_poly(y.mean(1), 147, 320).astype(np.float32)


def windows(y: np.ndarray, onsets22: np.ndarray, pre: int, win: int) -> np.ndarray:
    tail = max(win, int(onsets22.max()) + win - len(y)) if len(onsets22) else win
    pad = np.concatenate([np.zeros(pre, np.float32), y, np.zeros(tail, np.float32)])
    return np.stack([pad[o:o + win] for o in onsets22]) if len(onsets22) else np.zeros((0, win), np.float32)


class Runner:
    def __init__(self, ckpt):
        import torch

        from tools.ml import t1

        torch.set_num_threads(6)
        self.torch, self.t1 = torch, t1
        self.dev = "cuda" if torch.cuda.is_available() else "cpu"
        self.m = t1.load(pathlib.Path(ckpt)).to(self.dev)

    def probs(self, x: np.ndarray) -> np.ndarray:
        out = []
        with self.torch.no_grad():
            for i in range(0, len(x), 512):
                out.append(self.torch.softmax(self.m(self.torch.from_numpy(x[i:i + 512]).to(self.dev)), -1).cpu().numpy())
        return np.concatenate(out) if out else np.zeros((0, 7), np.float32)


def table(conf, sure, C, title):
    c, s = np.array(conf), np.array(sure)
    n = c.sum(1)
    L = [f"### {title}: accuracy {100 * np.trace(c) / max(c.sum(), 1):.1f}%; at p >= 0.9 it answers {100 * s.sum() / max(c.sum(), 1):.0f}% "
         f"of onsets, {100 * np.trace(s) / max(s.sum(), 1):.1f}% right\n",
         "| class | n | recall | p >= 0.9: precision | claims | covers |", "|---|---|---|---|---|---|"]
    for i, k in enumerate(C):
        if n[i] or s[:, i].sum():
            L.append(f"| {k} | {n[i]} | {100 * c[i, i] / max(n[i], 1):.0f} | {100 * s[i, i] / max(s[:, i].sum(), 1):.1f} | {s[:, i].sum()} | "
                     f"{100 * s[i].sum() / max(n[i], 1):.0f} |")
    cols = [C.index(k) for k in LEGATO]
    p = C.index("picked")
    per = ", ".join(f"{k} {s[p, C.index(k)]}" for k in LEGATO)
    L.append(f"\nPicked played, called legato at p >= 0.9: {s[p, cols].sum()} of {n[p]} ({100 * s[p, cols].sum() / max(n[p], 1):.2f}%; {per}). "
             f"Picked played, called picked at p >= 0.9: {100 * s[p, p] / max(n[p], 1):.0f}%. "
             f"(No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)\n")
    L.append("Confusion (rows played, columns argmax): | played | " + " | ".join(C) + " |")
    L.append("|---|" + "---|" * len(C))
    for i, k in enumerate(C):
        if n[i]:
            L.append(f"| {k} | " + " | ".join(str(v) for v in c[i]) + " |")
    L.append("")
    return "\n".join(L)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--meta", required=True, type=pathlib.Path)
    ap.add_argument("--audio", required=True, type=pathlib.Path)
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--out", required=True, type=pathlib.Path, help="prefix: writes <out>.md and <out>.json")
    ap.add_argument("--hammer", action="store_true")
    ap.add_argument("--chain", default=None, help="put every take through this capture chain (factory/chains.py kind; seed fixed per file)")
    a = ap.parse_args()
    t0 = time.time()
    run = Runner(a.ckpt)
    C = list(run.t1.CLASSES) if hasattr(run.t1, "CLASSES") else ["picked", "hammer", "pull", "slide", "tap", "palm_mute", "harmonic"]
    K = len(C)
    wavs = {p.name: p for p in a.audio.rglob("*.wav")}
    files = {r["filename"]: r for r in csv.DictReader(open(a.meta / "files.csv", newline=""))}
    techs = {r["expressive_technique_id"]: r["name"].strip() for r in csv.DictReader(open(a.meta / "expressive_techniques.csv", newline=""))}
    by_file = collections.defaultdict(list)
    for r in csv.DictReader(open(a.meta / "note_labels.csv", newline="")):
        name = techs[r["expressive_technique_id"]]
        if name in SKIP:
            continue
        by_file[r["audio_file_path"]].append((int(r["onset_label_samples"]), TECH[name], name, r["playing_intensity"]))

    zero = lambda: np.zeros((K, K), int)
    conf, sure = collections.defaultdict(zero), collections.defaultdict(zero)
    sub = collections.defaultdict(lambda: np.zeros((2, K), int))  # [argmax, sure] per (player, technique name / intensity)
    missing, stopped = [], False
    for j, (fn, notes) in enumerate(sorted(by_file.items())):
        if YIELD.exists():
            stopped = True
            break
        if fn not in wavs:
            missing.append(fn)
            continue
        pl = files[fn]["player_id"]
        y = read_22k(wavs[fn])
        if a.chain:
            import zlib

            from tools.ml.factory import chains

            rng = np.random.default_rng((zlib.crc32(fn.encode()), chains.KINDS.index(a.chain)))
            y = chains.apply(y.astype(np.float64), 22050, chains.draw(rng, a.chain))
        on = np.array([round(s * 22050 / 48000) for s, *_ in notes])
        pr = run.probs(windows(y, on, run.t1.PRE, run.t1.WINDOW))
        am, mx = pr.argmax(1), pr.max(1)
        for (s, cls, name, inten), k, m in zip(notes, am, mx):
            t = C.index(cls)
            for key in (pl, "pooled"):
                conf[key][t, k] += 1
                if m >= SURE:
                    sure[key][t, k] += 1
                for sk in (f"{key}|{name}", f"{key}|{cls}|{inten}"):
                    sub[sk][0, k] += 1
                    if m >= SURE:
                        sub[sk][1, k] += 1
        if j % 50 == 0:
            print(f"{j}/{len(by_file)} {fn} {time.time() - t0:.0f}s", flush=True)

    hammer = {}
    if a.hammer and not stopped:
        import librosa

        hfiles = sorted(f for f in files if "hammeron" in f.lower() and f in wavs)
        hm = collections.defaultdict(lambda: {"onsets": 0, "argmax": [0] * K, "sure": [0] * K})
        for fn in hfiles:
            if YIELD.exists():
                stopped = True
                break
            y = read_22k(wavs[fn])
            on = librosa.onset.onset_detect(y=y, sr=22050, backtrack=True, units="samples")
            pr = run.probs(windows(y, np.asarray(on, int), run.t1.PRE, run.t1.WINDOW))
            for key in (files[fn]["player_id"], "pooled"):
                h = hm[key]
                h["onsets"] += len(on)
                for k, m in zip(pr.argmax(1), pr.max(1)):
                    h["argmax"][k] += 1
                    h["sure"][k] += int(m >= SURE)
        hammer = {"files": len(hfiles), "per_player": dict(hm)}

    secs = time.time() - t0
    players = sorted([k for k in conf if k != "pooled"], key=int) + ["pooled"]
    J = {"classes": C, "threshold": SURE, "ckpt": str(a.ckpt), "seconds": round(secs, 1), "stopped_early": stopped, "missing_audio": missing,
         "players": {k: NAMES.get(k, "?") for k in players if k != "pooled"},
         "conf": {k: conf[k].tolist() for k in players}, "sure": {k: sure[k].tolist() for k in players},
         "sub": {k: v.tolist() for k, v in sorted(sub.items())}, "hammer_exploratory": hammer}
    a.out.parent.mkdir(parents=True, exist_ok=True)
    json.dump(J, open(f"{a.out}.json", "w"), indent=1)

    md = ["# t1b on AG-PT-set (acoustic steel-string, built-in pickups)\n",
          "AG-PT-set, Stefani & Turchet, Zenodo 10159492 (CC BY 4.0). Domain T1 never saw: it was trained on synthetic, Guitar-TECHS "
          "electric and EG-IPT electric. Labelled onsets only; Pick Near Bridge + Pick Over the Soundhole -> picked, Palm Mute -> palm_mute, "
          "Natural Harmonics -> harmonic; percussive hits skipped. No legato is labelled in this set. "
          f"48 kHz -> 22,050 Hz (resample_poly 147/320), window {run.t1.PRE} samples before the onset. Run took {secs:.0f} s"
          + (" (STOPPED EARLY: yield file seen)" if stopped else "") + (f"; {len(missing)} labelled takes had no audio" if missing else "") + ".\n",
          "Players: " + ", ".join(f"{k} = {NAMES.get(k, '?')}" for k in players if k != "pooled") + ".\n"]
    for k in players:
        md.append(table(conf[k], sure[k], C, "Pooled, all players" if k == "pooled" else f"Player {k} ({NAMES.get(k, '?')})"))
    md.append("### Picked by pick position and every class by intensity (pooled): recall / called legato at p >= 0.9\n")
    md.append("| subset | n | recall | p >= 0.9 covers | picked called legato at p >= 0.9 |\n|---|---|---|---|---|")
    cols = [C.index(x) for x in LEGATO]
    for sk, v in sorted(sub.items()):
        if not sk.startswith("pooled|"):
            continue
        rest = sk.split("|")[1:]
        cls = TECH.get(rest[0], rest[0])
        t = C.index(cls)
        n = v[0].sum()
        leg = f"{v[1, cols].sum()} ({100 * v[1, cols].sum() / max(n, 1):.2f}%)" if cls == "picked" else "-"
        md.append(f"| {' / '.join(rest)} | {n} | {100 * v[0, t] / max(n, 1):.0f} | {100 * v[1].sum() / max(n, 1):.0f} | {leg} |")
    md.append("")
    if hammer:
        md.append("## EXPLORATORY, NOT SCORED: the Hammer-on takes\n")
        md.append("These takes have no onset labels. Onsets come from librosa.onset.onset_detect(backtrack=True) on the 22,050 Hz audio, so "
                  "they include the picked note that starts each hammer-on gesture as well as the hammered note (and any detector errors). "
                  "A share of 'picked' is therefore expected; this shows what T1 says, not whether it is right.\n")
        md.append("| player | onsets | " + " | ".join(f"{c} (p>=0.9)" for c in C) + " | answered | argmax hammer |")
        md.append("|---|---|" + "---|" * (K + 2))
        for key in sorted(hammer["per_player"], key=lambda x: (x == "pooled", int(x) if x.isdigit() else 0)):
            h = hammer["per_player"][key]
            n = max(h["onsets"], 1)
            md.append(f"| {key} {NAMES.get(key, '')} | {h['onsets']} | " + " | ".join(f"{100 * v / n:.1f}%" for v in h["sure"])
                      + f" | {100 * sum(h['sure']) / n:.0f}% | {100 * h['argmax'][C.index('hammer')] / n:.1f}% |")
        md.append(f"\n{hammer['files']} Hammer-on takes.\n")
    open(f"{a.out}.md", "w").write("\n".join(md))
    print(f"done in {secs:.0f}s -> {a.out}.md / .json" + (" (stopped early)" if stopped else ""))


if __name__ == "__main__":
    main()
