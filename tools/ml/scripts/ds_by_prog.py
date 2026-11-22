"""Dead-string suite, dead notes counted heard per progression and kind, one row per model:
`python3 tools/ml/scripts/ds_by_prog.py BP=ds-bp n1i-s2=ds-octoff-n1i-s2 ...` (dirs under .detect-bench/).
Progression 2 (`ds2_`) plays each shape clean, then with the dead string, so the dead string cuts its own ring;
progressions 0 and 1 strike it dead from a damped string. Also: median verifier activation on the dead notes."""
import json, os, pathlib, statistics, sys

B = pathlib.Path(os.environ.get('YAMES_PROJECTS', pathlib.Path.home() / 'projects')) / 'yames-mvp-ml/.detect-bench'

cols = [(p, k) for p in ('ds0', 'ds1', 'ds2') for k in ('chord_tone_octave', 'chord_tone_plain')]
print('| model | ' + ' | '.join(f'{p} {k[11:]} heard' for p, k in cols) + ' | median act on dead notes |')
print('|---|' + '---|' * (len(cols) + 1))
for a in sys.argv[1:]:
    label, d = a.split('=', 1) if '=' in a else (a, f'ds-{a}')
    rows = [json.loads(l) for l in open(B / d / 'notes.jsonl')]
    dead = [r for r in rows if r['fault'] == 'dead']
    cells = []
    for p, k in cols:
        sel = [r for r in dead if r['take'].startswith(p + '_') and r['kind'] == k]
        y = sum(r['verifier'] == 'yes' for r in sel)
        cells.append(f'{y}/{len(sel)}')
    acts = [r.get('verifierAct') or 0 for r in dead]
    print(f'| {label} | ' + ' | '.join(cells) + f' | {statistics.median(acts):.2f} |')
