"""Several evaluated runs side by side, the cells that decide, for PROGRESS.md:
`python -m tools.ml.scripts.summary n1a n1b ...` (after `final_eval.sh` of each).
"""
import json
import sys

runs = sys.argv[1:]
load = lambda d: json.load(open(f".detect-bench/{d}/results.json"))["metrics"]
fast = [load("base-bp")] + [load(f"{r}-final") for r in runs]
gs = [load("gs05-base")] + [load(f"gs05-{r}-final") for r in runs]
MIC = ("laptop_mic", "laptop_noisy", "laptop_reverb", "phone_mic", "phone_agc")


def cell(ms, key, chains=None):
    out = []
    for m in ms:
        if chains:  # the worst of these chains
            vals = [m[key.replace("|all|", f"|{c}|", 1)]["value"] for c in chains if key.replace("|all|", f"|{c}|", 1) in m]
            lower = m[key]["better"] == "lower"
            out.append(f"{100 * (max(vals) if lower else min(vals)):.0f}")
        else:
            v = 100 * m[key]["value"]
            out.append(f"{v:.1f}" if ms is gs else f"{v:.0f}")
    return " | ".join(out)


FAST = [("chord tones confirmed", "good|all|chord_tone|verifier_yes"), ("slid-to notes confirmed", "good|all|slide_to|verifier_yes"), ("palm mute confirmed", "good|all|palm_mute|verifier_yes"),
        ("palm mute wrongly declined", "good|all|palm_mute|verifier_no"), ("harmonics confirmed", "good|all|harmonic|verifier_yes"), ("pull-offs confirmed", "good|all|pull|verifier_yes"),
        ("picked confirmed", "good|all|picked|verifier_yes"), ("sixteenths 160 to 220 confirmed", "good|all|picked_16ths_160_220|verifier_yes"), ("weak hammer-ons confirmed (information only)", "weak|all|hammer|verifier_yes"),
        ("wrong pitch caught", "wrong|all|all|verifier_caught"), ("**a wrong pitch counted right** (verifier)", "wrong|all|all|verifier_yes"), ("**a wrong pitch counted right** (final grade)", "wrong|all|all|final_right"),
        ("left-out note caught", "omitted|all|all|verifier_caught"), ("left-out note counted heard", "omitted|all|all|verifier_yes"), ("left-out chord tone counted heard", "omitted|all|chord_tone|verifier_yes"),
        ("dead chord tone counted heard", "dead|all|chord_tone|verifier_yes")]
GS = [("picked confirmed", "good|all|picked|verifier_yes"), ("picked wrongly declined", "good|all|picked|verifier_no"), ("chord tones confirmed", "good|all|chord_tone|verifier_yes"),
      ("chord tones wrongly declined", "good|all|chord_tone|verifier_no"), ("left-out note caught", "omitted|all|all|verifier_caught"), ("left-out note counted heard", "omitted|all|all|verifier_yes"),
      ("wrong pitch caught", "wrong|all|all|verifier_caught"), ("**a wrong pitch counted right** (verifier)", "wrong|all|all|verifier_yes"), ("**a wrong pitch counted right** (final grade)", "wrong|all|all|final_right")]
head = "| | n | Basic Pitch | " + " | ".join(runs) + " |\n|---|---|---|" + "---|" * len(runs)
print("Fast bench, all chains pooled (%):\n\n" + head)
for label, k in FAST:
    print(f"| {label} | {fast[0][k]['n']} | {cell(fast, k)} |")
print("\nFast bench, the worst microphone chain of the five (%):\n\n" + head)
for label, k in FAST[:6] + FAST[9:11] + FAST[13:14]:
    print(f"| {label} | | {cell(fast, k, MIC)} |")
print("\nGuitarSet player 05, held out, four recordings pooled (%):\n\n" + head)
for label, k in GS:
    print(f"| {label} | {gs[0][k]['n']} | {cell(gs, k)} |")
