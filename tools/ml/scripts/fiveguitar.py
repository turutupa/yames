"""Does a note model say the same thing about a performance heard three ways?

    python -m tools.ml.scripts.fiveguitar <name>=<model.onnx> ...   (the shipped model is always `bp`)

Five guitar dataset (Zenodo 4988354, CC BY 4.0): 30 performances, each recorded
at once through an interface (DI), a phone and a laptop. No note labels, so
this measures AGREEMENT, not correctness: the phone's and the laptop's note
frames (posterior over 0.4, the verifier's threshold) against the same model's
frames on the DI, and against the shipped model's frames on the DI. The
recordings are lined up by their loudness envelopes; a frame agrees within one
frame (11.6 ms) either way. "active" is the share of frame-pitch cells that are
on: a model that agrees because it says everything would show there.

This is the model alone through ONNX Runtime with Basic Pitch's own stitching
(30 frames of overlap), not the verifier: evaluation only, nothing is trained
on these files.
"""
import os
import pathlib
import sys

import librosa
import numpy as np
import onnxruntime as ort
import soundfile as sf
from scipy.ndimage import maximum_filter1d

from ..bp_torch import BP_ONNX, FRAMES, HOP, RATE, WINDOW

ROOT = pathlib.Path(os.environ.get("YAMES_DATASETS", pathlib.Path.home() / "projects/.datasets")) / "fiveguitar"
OVERLAP = 30
TH = 0.4


def notes(sess, x):
    step = WINDOW - OVERLAP * HOP
    x = np.concatenate([np.zeros(OVERLAP // 2 * HOP, np.float32), x, np.zeros(WINDOW, np.float32)])
    out = []
    name = sess.get_inputs()[0].name
    for s in range(0, len(x) - WINDOW, step):
        y = sess.run(["StatefulPartitionedCall:1"], {name: x[None, s:s + WINDOW, None]})[0][0]
        out.append(y[OVERLAP // 2:FRAMES - OVERLAP // 2])
    return np.concatenate(out)


def envelope(x):
    e = np.sqrt(np.convolve(x * x, np.ones(HOP) / HOP, "same")[::HOP])
    return np.maximum(0.0, np.diff(e, prepend=e[0]))


def lag_frames(ref, other):
    n = 1 << int(np.ceil(np.log2(len(ref) + len(other))))
    c = np.fft.irfft(np.fft.rfft(ref, n) * np.conj(np.fft.rfft(other, n)), n)
    k = int(np.argmax(c))
    return k if k < n // 2 else k - n  # other[j] lines up with ref[j + lag]


def agree(ref, other, lag):
    a0, b0 = max(0, lag), max(0, -lag)
    n = min(len(ref) - a0, len(other) - b0)
    r, o = ref[a0:a0 + n] > TH, other[b0:b0 + n] > TH
    hit_o = (o & maximum_filter1d(r, 3, axis=0)).sum()
    hit_r = (r & maximum_filter1d(o, 3, axis=0)).sum()
    p, rc = hit_o / max(1, o.sum()), hit_r / max(1, r.sum())
    return p, rc, 2 * p * rc / max(1e-9, p + rc), o.mean()


def main():
    models = {"bp": str(BP_ONNX), **dict(a.split("=", 1) for a in sys.argv[1:])}
    sess = {k: ort.InferenceSession(v) for k, v in models.items()}
    takes = sorted({f.name.rsplit("_", 1)[0] for f in ROOT.glob("*_DI.wav")})
    rows = {(m, d, ref): [] for m in models for d in ("Mobile", "Computer") for ref in ("own", "bp")}
    active = {m: [] for m in models}
    for t in takes:
        audio = {}
        for d in ("DI", "Mobile", "Computer"):
            x, sr = sf.read(str(ROOT / f"{t}_{d}.wav"), dtype="float32")
            x = x if x.ndim == 1 else x.mean(1)
            audio[d] = librosa.resample(x, orig_sr=sr, target_sr=RATE)
        lags = {d: lag_frames(envelope(audio["DI"]), envelope(audio[d])) for d in ("Mobile", "Computer")}
        post = {(m, d): notes(sess[m], audio[d]) for m in models for d in audio}
        for m in models:
            active[m].append((post[(m, "DI")] > TH).mean())
            for d in ("Mobile", "Computer"):
                rows[(m, d, "own")].append(agree(post[(m, "DI")], post[(m, d)], lags[d]))
                rows[(m, d, "bp")].append(agree(post[("bp", "DI")], post[(m, d)], lags[d]))
        print(t, lags, flush=True, file=sys.stderr)
    print(f"{len(takes)} performances. Precision / recall / F1 of the note frames against the DI's, % (mean over performances).\n")
    print("| model | device | against its own DI: P | R | F1 | against Basic Pitch's DI: P | R | F1 | active on the device | active on the DI |\n|---|---|---|---|---|---|---|---|---|---|")
    for m in models:
        for d in ("Mobile", "Computer"):
            own, bp = np.mean(rows[(m, d, "own")], 0), np.mean(rows[(m, d, "bp")], 0)
            print(f"| {m} | {'phone' if d == 'Mobile' else 'laptop'} | {100 * own[0]:.1f} | {100 * own[1]:.1f} | {100 * own[2]:.1f} | {100 * bp[0]:.1f} | {100 * bp[1]:.1f} | {100 * bp[2]:.1f} | "
                  f"{100 * own[3]:.2f} | {100 * np.mean(active[m]):.2f} |")


if __name__ == "__main__":
    main()
