"""The dead-string suite, one row per model (`detect-bench run --suite dead-strings`, MEASURE.md):
`python3 tools/ml/scripts/ds_summary.py BP=ds-bp n1i-s2=ds-n1i-s2 ...` (dirs under .detect-bench/)."""
import json, os, pathlib, sys

B = pathlib.Path(os.environ.get('YAMES_PROJECTS', pathlib.Path.home() / 'projects')) / 'yames-mvp-ml/.detect-bench'


def row(label, d):
    m = json.load(open(B / d / 'results.json'))['metrics']
    def f(k):
        x = m.get(k)
        return '' if x is None else f"{100 * x['value']:.1f}"
    def n(k):
        x = m.get(k)
        return '' if x is None else round(x['value'] * x['n'])
    cells = [f"{n('dead|all|chord_tone_octave|verifier_yes')} ({f('dead|all|chord_tone_octave|verifier_yes')})",
             f"{n('dead|all|chord_tone_plain|verifier_yes')} ({f('dead|all|chord_tone_plain|verifier_yes')})",
             f('dead|all|chord_tone_any|verifier_caught'),
             f('good|all|chord_tone_octave|verifier_yes'), f('good|all|chord_tone_octave|verifier_no'),
             f('good|all|chord_tone_plain|verifier_yes'), f('good|all|chord_tone_plain|verifier_no')]
    return f"| {label} | " + ' | '.join(cells) + ' |'


print("| model | dead octave tone heard /154 (%) | dead plain tone heard /56 (%) | dead called not sounded % | clean octave tone confirmed % | clean octave tone declined % | clean plain tone confirmed % | clean plain tone declined % |")
print("|---|---|---|---|---|---|---|---|")
for a in sys.argv[1:]:
    label, d = a.split('=', 1) if '=' in a else (a, f'ds-{a}')
    print(row(label, d))
