"""EG-IPT's hammer-on, pull-off and slide gestures as bench Takes (card #141): the verifier's legato recall on real
audio. One Take a gesture and capture (the DI, the amplifier's dynamic mic, the room mic), from the factory's
`egipt-v1` store (22,050 Hz, the mics already on the DI's clock): two written notes, the picked note at its attack and
the legato note where the factory found the pitch change (`factory.real.run_egipt`), on one string.

    python -m tools.ml.scripts.egipt_bench_set [--out ~/projects/.datasets/egipt-bench] [--every 1]

Then `detect-bench run --dir <out> --dump-verdicts <file>`. Gestures whose event was not found are left out.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import wave

import numpy as np

from tools.ml.factory import store

CAPTURE = {"real_di": "di", "real_amp_mic": "dyn", "real_room_mic": "room"}
TECH = {"hammer": "hammer", "pull": "pull", "slide": "slide"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(pathlib.Path.home() / "projects/.datasets/egipt-bench"))
    ap.add_argument("--every", type=int, default=1)
    a = ap.parse_args()
    src = store.ROOT / "egipt-v1"
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    takes = {}
    for line in open(src / "takes.jsonl"):
        t = json.loads(line)
        if t["group"] in TECH and len(t["notes"]) == 2:
            takes[t["take"]] = t
    audio = np.memmap(src / "audio.i16", dtype=np.int16, mode="r")
    # The store's label of the legato note's pitch is the median over the 50 ms where the pitch change was found,
    # which still holds the glide from the first note: it reads a semitone short on about one gesture in five (693 of 3,527).
    # A gesture whose pitch does not settle within two semitones of the label is left out (95 of 1,078 pull-offs,
    # 11 of 1,079 hammer-ons, no slides): the pull-off figure is of the ones that settle.
    # Read it again from the DI over 100 to 350 ms after the change (yin), as the settled pitch.
    import librosa

    settled, n_moved = {}, 0
    for line in open(src / "items.jsonl"):
        it = json.loads(line)
        t = takes.get(it["take"])
        if t is None or it["chain"]["kind"] != "real_di":
            continue
        l = t["notes"][1]
        y = np.asarray(audio[it["offset"]:it["offset"] + it["samples"]], dtype=np.float32) / 32768.0
        seg = y[int((l["t"] + 0.10) * store.RATE):int((l["t"] + 0.35) * store.RATE)]
        if len(seg) < 2048:
            continue
        f0 = librosa.yin(seg, fmin=70, fmax=1500, sr=store.RATE, frame_length=1024, hop_length=128)
        m = int(round(69 + 12 * np.log2(float(np.median(f0)) / 440.0)))
        if abs(m - l["midi"]) <= 2 and m != t["notes"][0]["midi"]:
            n_moved += m != l["midi"]
            settled[it["take"]] = m
    print(f"legato pitch re-read on the DI: {n_moved} of {len(settled)} moved")
    n = 0
    for line in open(src / "items.jsonl"):
        it = json.loads(line)
        t = takes.get(it["take"])
        if t is None or it["take"] % a.every:
            continue
        if it["take"] not in settled:
            continue
        cap = CAPTURE[it["chain"]["kind"]]
        name = f"{t['group']}__{cap}__{t['take']:05d}"
        y = np.asarray(audio[it["offset"]:it["offset"] + it["samples"]])
        with wave.open(str(out / f"{name}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(store.RATE)
            w.writeframes(y.tobytes())
        p, l = t["notes"]
        l = {**l, "midi": settled[it["take"]]}
        seconds = it["samples"] / store.RATE
        truth = [
            {"noteId": 0, "onsetId": 0, "beat": p["t"], "tWritten": p["t"], "tPlayed": p["t"], "dur": l["t"] - p["t"], "string": 3,
             "midiWritten": p["midi"], "midiPlayed": p["midi"], "tech": [], "legato": False, "chordSize": 1},
            {"noteId": 1, "onsetId": 1, "beat": l["t"], "tWritten": l["t"], "tPlayed": l["t"], "dur": max(0.1, min(l["end"], seconds) - l["t"]), "string": 3,
             "midiWritten": l["midi"], "midiPlayed": l["midi"], "tech": [TECH[t["group"]]], "legato": True, "chordSize": 1},
        ]
        meta = {"name": name, "category": f"egipt_{t['group']}", "style": "good", "chain": f"egipt_{cap}", "pack": "eg-ipt", "exercise": t["name"],
                "title": t["name"], "bpm": 60.0, "beatsPerBar": 4, "leadS": 0.0, "seconds": seconds, "flags": [], "audio": f"{name}.wav", "truth": truth,
                "schedule": {"onsets": [{"id": 0, "beat": p["t"], "noteIds": [0], "soft": False, "accent": False},
                                        {"id": 1, "beat": l["t"], "noteIds": [1], "soft": t["group"] != "slide", "accent": False}],
                             "lengthBeats": seconds, "loops": False}}
        (out / f"{name}.truth.json").write_text(json.dumps(meta))
        n += 1
    print(f"{n} Takes -> {out}")


if __name__ == "__main__":
    main()
