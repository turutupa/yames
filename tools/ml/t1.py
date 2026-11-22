"""T1: the technique classifier. One onset in, "how was it started" out.

    audio [B, 4096] at 22,050 Hz: 46 ms before the onset to 140 ms after
      --front (fixed: a 512-point spectrum every 128 samples as a convolution,
               48 mel bands, log, level taken out)--> [B, 1, 29, 48]
      --CNN (about 100k weights)--> 7 logits, `factory.takes.CLASSES`:
        picked, hammer, pull, slide, tap, palm_mute, harmonic

It is a verifier, not a transcriber: the Exercise says how a note should start
and the app asks "was it?". It answers only above a high threshold
(`train/t1.py` reports precision and how often it answers at 0.9).

The front end is made of Conv, MatMul and Log only, so the whole model exports
to one ONNX file tract can load (`export`).
"""
from __future__ import annotations

import pathlib

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from .factory.takes import CLASSES

RATE = 22_050
PRE = 1014  # samples before the onset (46 ms)
WINDOW = 4096
N_FFT, HOP, MELS = 512, 128, 48
FRAMES = (WINDOW - N_FFT) // HOP + 1  # 29
F_MIN, F_MAX = 70.0, 9000.0


def _mel_matrix() -> np.ndarray:
    hz2mel = lambda f: 2595.0 * np.log10(1.0 + f / 700.0)
    mel2hz = lambda m: 700.0 * (10.0 ** (m / 2595.0) - 1.0)
    edges = mel2hz(np.linspace(hz2mel(F_MIN), hz2mel(F_MAX), MELS + 2))
    bins = np.arange(N_FFT // 2 + 1) * RATE / N_FFT
    fb = np.zeros((MELS, N_FFT // 2 + 1), np.float32)
    for m in range(MELS):
        lo, mid, hi = edges[m:m + 3]
        fb[m] = np.clip(np.minimum((bins - lo) / (mid - lo), (hi - bins) / (hi - mid)), 0.0, None)
        if fb[m].sum() == 0:  # a band narrower than a bin: give it the nearest one
            fb[m, int(np.argmin(np.abs(bins - mid)))] = 1.0
        fb[m] /= fb[m].sum()
    return fb


class Front(nn.Module):
    """audio [B, 4096] -> log mel [B, 1, 29, 48], its loudest cell at 0."""

    def __init__(self):
        super().__init__()
        n = np.arange(N_FFT)
        win = 0.5 - 0.5 * np.cos(2 * np.pi * n / N_FFT)
        k = np.arange(N_FFT // 2 + 1)[:, None]
        self.register_buffer("cos", torch.tensor((np.cos(2 * np.pi * k * n / N_FFT) * win)[:, None, :], dtype=torch.float32))
        self.register_buffer("sin", torch.tensor((np.sin(2 * np.pi * k * n / N_FFT) * win)[:, None, :], dtype=torch.float32))
        self.register_buffer("mel", torch.tensor(_mel_matrix().T.copy()))

    def forward(self, audio):
        x = audio.unsqueeze(1)
        power = F.conv1d(x, self.cos, stride=HOP) ** 2 + F.conv1d(x, self.sin, stride=HOP) ** 2  # [B, 257, 29]
        mel = torch.matmul(power.transpose(1, 2), self.mel)  # [B, 29, 48]
        db = torch.log(mel + 1e-7)
        db = db - db.amax(dim=(1, 2), keepdim=True)  # the level is not the technique
        return torch.clamp(db, min=-11.5).unsqueeze(1) / 11.5 + 1.0  # 0..1 over 100 dB


class Net(nn.Module):
    def __init__(self, width: int = 40):
        super().__init__()
        w = width

        def block(i, o):
            return nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU())

        self.b1 = block(1, w // 2)
        self.b2 = block(w // 2, w)
        self.b3 = block(w, 2 * w)
        self.b4 = block(2 * w, 2 * w)
        self.drop = nn.Dropout(0.2)
        self.fc = nn.Linear(4 * w, len(CLASSES))

    def forward(self, mel):
        x = F.max_pool2d(self.b1(mel), 2)   # 14 x 24
        x = F.max_pool2d(self.b2(x), 2)     # 7 x 12
        x = self.b4(self.b3(x))
        x = torch.cat([x.mean(dim=(2, 3)), x.amax(dim=(2, 3))], 1)
        return self.fc(self.drop(x))


class T1(nn.Module):
    def __init__(self, width: int = 40):
        super().__init__()
        self.front, self.net = Front(), Net(width)

    def forward(self, audio):
        return self.net(self.front(audio))


def load(ckpt: pathlib.Path) -> T1:
    s = torch.load(str(ckpt), map_location="cpu", weights_only=False)
    m = T1(s.get("width", 40))
    m.net.load_state_dict(s["net"])
    return m.eval()


class _ForExport(nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, audio):  # [1, 4096] -> class probabilities [1, 7]
        return torch.softmax(self.m(audio), -1)


def export(model: T1, path: pathlib.Path):
    import warnings

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        torch.onnx.export(_ForExport(model.cpu().eval()).eval(), torch.randn(1, WINDOW) * 0.05, str(path), input_names=["audio"], output_names=["technique"],
                          opset_version=15, dynamo=False, do_constant_folding=True)


if __name__ == "__main__":
    import sys
    import onnxruntime as ort

    m = load(pathlib.Path(sys.argv[1])) if len(sys.argv) > 1 else T1().eval()
    print("weights", sum(p.numel() for p in m.net.parameters()), "frames", FRAMES, "mels", MELS)
    out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/t1-init.onnx")
    export(m, out)
    x = (np.random.RandomState(0).randn(1, WINDOW) * 0.05).astype(np.float32)
    got = ort.InferenceSession(str(out)).run(None, {"audio": x})[0]
    print("export vs torch:", float(np.abs(got - torch.softmax(m(torch.from_numpy(x)), -1).detach().numpy()).max()), "bytes", out.stat().st_size)
