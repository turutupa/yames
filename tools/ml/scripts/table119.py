"""The card #119 before/after table from bench runs (fast bench and GuitarSet
player 05), one column per run: `python -m tools.ml.scripts.table119 <label>=<fast dir>,<gs05 dir> ...`
(dirs under `.detect-bench/`)."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3] / ".detect-bench"
FAST = [
    ("left-out note caught", "omitted|all|all|verifier_caught"),
    ("left-out chord tone caught", "omitted|all|chord_tone|verifier_caught"),
    ("left-out sweep note caught", "omitted|all|sweep|verifier_caught"),
    ("left-out palm-muted note caught", "omitted|all|palm_mute|verifier_caught"),
    ("**left-out note counted heard**", "omitted|all|all|verifier_yes"),
    ("**left-out chord tone counted heard**", "omitted|all|chord_tone|verifier_yes"),
    ("**dead chord tone counted heard**", "dead|all|chord_tone|verifier_yes"),
    ("chord tones confirmed", "good|all|chord_tone|verifier_yes"),
    ("slid-to notes confirmed", "good|all|slide_to|verifier_yes"),
    ("picked confirmed", "good|all|picked|verifier_yes"),
    ("**a wrong pitch counted right** (verifier)", "wrong|all|all|verifier_yes"),
    ("**a wrong pitch counted right** (final grade)", "wrong|all|all|final_right"),
    ("key/chord engine, DI strummed, inside precision", "harmony|di|strummed|inside_precision"),
]
GS = [
    ("picked confirmed", "good|all|picked|verifier_yes"),
    ("picked wrongly declined", "good|all|picked|verifier_no"),
    ("chord tones confirmed", "good|all|chord_tone|verifier_yes"),
    ("chord tones wrongly declined", "good|all|chord_tone|verifier_no"),
    ("left-out note caught", "omitted|all|all|verifier_caught"),
    ("**left-out note counted heard**", "omitted|all|all|verifier_yes"),
    ("**a wrong pitch counted right** (verifier)", "wrong|all|all|verifier_yes"),
]


def load(d):
    return json.load(open(ROOT / d / "results.json"))["metrics"] if d else {}


cols = []
for arg in sys.argv[1:]:
    label, dirs = arg.split("=", 1)
    f, g = (dirs.split(",") + [""])[:2]
    cols.append((label, load(f), load(g)))
for title, rows, idx in (("Fast bench, all chains pooled (%)", FAST, 1), ("GuitarSet player 05, held out, pooled (%)", GS, 2)):
    print(f"{title}:\n\n| | n | " + " | ".join(c[0] for c in cols) + " |\n|---|---|" + "---|" * len(cols))
    for name, key in rows:
        n = "/".join(sorted({str(c[idx][key]["n"]) for c in cols if key in c[idx]}, key=int))
        cells = []
        for c in cols:
            v = c[idx].get(key)
            cells.append("" if v is None else (f"{100 * v['value']:.1f}" if idx == 2 else f"{100 * v['value']:.0f}" if "precision" not in key else f"{100 * v['value']:.1f}"))
        print(f"| {name} | {n} | " + " | ".join(cells) + " |")
    print()
