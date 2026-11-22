"""The octave-onset rule (YAMES_VERIFY_OCTAVE_ONSET), one row per level x model, from the dev log and the bench dirs:
`python3 tools/ml/scripts/oct_summary.py <dev log> TAG...` (TAG e.g. octoff-BP, oct0.25-n1i-s2; dirs .detect-bench/{TAG,gs05-TAG,ds-TAG})."""
import json, pathlib, re, sys

B = pathlib.Path.home() / 'projects/yames-mvp-ml/.detect-bench'
log = open(sys.argv[1]).read()
worse = {}
for sec in log.split('== ')[1:]:
    tag = sec.split('\n')[0].strip()
    w = re.findall(r'(\d+) gated metrics against \S+/(fast|dead-strings)\.json.*?: (\d+) worse', sec)
    bad = [l.split(':')[0].replace('WORSE    ', '') for l in sec.splitlines() if l.startswith('WORSE')]
    worse[tag] = ({k: int(c) for _, k, c in w}, bad)


def m(d):
    return json.load(open(B / d / 'results.json'))['metrics']


def pct(mm, k):
    x = mm.get(k)
    return '' if x is None else f"{100 * x['value']:.1f}"


def cnt(mm, k):
    x = mm.get(k)
    return '' if x is None else str(round(x['value'] * x['n']))


print("| level | model | fast check worse | fast dead heard /14 | GS05 chord declined | GS05 chord confirmed | suite check worse (vs BP) | suite dead octave heard /154 | suite dead plain heard /56 | suite clean octave confirmed | suite clean octave declined | suite clean plain confirmed |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|")
for tag in sys.argv[2:]:
    lv, model = tag[3:].split('-', 1)
    f, g, s = m(tag), m(f'gs05-{tag}'), m(f'ds-{tag}')
    w, bad = worse.get(tag, ({}, []))
    fw = str(w.get('fast', '?')) + (' (' + '; '.join(b for b in bad if not b.startswith(('dead|all|chord_tone_', 'good|all|chord_tone_', 'dead|', 'good|')) or '|chord_tone|' in b) + ')' if w.get('fast') else '')
    print(f"| {lv} | {model} | {fw} | {cnt(f, 'dead|all|chord_tone|verifier_yes')} | {pct(g, 'good|all|chord_tone|verifier_no')} | {pct(g, 'good|all|chord_tone|verifier_yes')} | {w.get('dead-strings', '?')} | "
          f"{cnt(s, 'dead|all|chord_tone_octave|verifier_yes')} | {cnt(s, 'dead|all|chord_tone_plain|verifier_yes')} | {pct(s, 'good|all|chord_tone_octave|verifier_yes')} | {pct(s, 'good|all|chord_tone_octave|verifier_no')} | {pct(s, 'good|all|chord_tone_plain|verifier_yes')} |")
