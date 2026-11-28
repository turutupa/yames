"""The octave-onset rule v2, simulated from `probe` runs (YAMES_VERIFY_OCTAVE_ONSET=probe records each chord
tone's [own onset, octave partner below, 19/31 partner below]; the rule only turns a `yes` into `unsure`, so its
effect on verdicts is exact; Take passes are not, confirm a chosen setting with a real run).
  python3 tools/ml/scripts/oct_sim.py <model>...   (reads .detect-bench/{op-<m>,gs05-op-<m>,ds-op-<m>}/notes.jsonl)
Prints, per setting: fast-bench chord-tone confirmed cells that would fall past the check's tolerance against
fast-synth2.json, fast dead heard /14, GS05 chord tones confirmed (and those with an octave partner below), suite
dead octave / plain heard and clean octave confirmed."""
import json, pathlib, sys

B = pathlib.Path.home() / 'projects/yames-mvp-ml/.detect-bench'
BASE = json.load(open(pathlib.Path.home() / 'projects/yames-mvp-ml/plans/detection/baselines/fast-synth2.json'))['metrics']
SETTINGS = [None] + [dict(own=o, ratio=r, partner=p, nineteen=n) for n in (False, True) for p in (0.5, 0.3)
                     for o, r in ((0.25, None), (0.4, None), (0.5, None), (None, 0.3), (None, 0.5), (0.25, 0.5), (None, 0.7))]


def fires(row, s):
    o = row.get('verifierOctave')
    if s is None or o is None or row['verifier'] != 'yes':
        return False
    own, octv, fifth = o
    partner = max(octv, fifth) if s['nineteen'] else octv
    need = max(s['own'] or 0.0, (s['ratio'] or 0.0) * partner)
    return partner >= s['partner'] and own < need


def rows(d):
    return [json.loads(l) for l in open(B / d / 'notes.jsonl')]


def name(s):
    if s is None:
        return 'off'
    return ','.join([f"own={s['own']}" if s['own'] else '', f"ratio={s['ratio']}" if s['ratio'] else '', f"partner={s['partner']}", 'nineteen' if s['nineteen'] else '']).strip(',').replace(',,', ',')


def tol(n):
    return max(2.0 / max(n, 1), 0.02)


print("| model | setting | fast chord cells worse | fast dead heard /14 | GS05 chord confirmed | GS05 octave-partner chord confirmed (n) | suite dead octave heard /154 | suite dead plain heard /56 | suite clean octave confirmed |")
print("|---|---|---|---|---|---|---|---|---|")
for m in sys.argv[1:]:
    fast, gs, ds = rows(f'op-{m}'), rows(f'gs05-op-{m}'), rows(f'ds-op-{m}')
    for s in SETTINGS:
        yes = lambda r: r['verifier'] == 'yes' and not fires(r, s)
        good = [r for r in fast if r['style'] == 'good' and r['fault'] is None and r['present'] and r['kind'] == 'chord_tone']
        worse = []
        for chain in sorted({r['chain'] for r in good}) + ['all']:
            g = [r for r in good if chain == 'all' or r['chain'] == chain]
            v = sum(map(yes, g)) / len(g)
            b = BASE.get(f'good|{chain}|chord_tone|verifier_yes')
            if b and b['value'] - v > tol(min(b['n'], len(g))) + 1e-9:
                worse.append(chain)
        dead = sum(yes(r) for r in fast if r['fault'] == 'dead')
        gg = [r for r in gs if r['style'] == 'good' and r['fault'] is None and r['present'] and r['kind'] == 'chord_tone']
        gp = [r for r in gg if r.get('verifierOctave') and r['verifierOctave'][1] >= 0]
        dd = [r for r in ds if r['fault'] == 'dead']
        dg = [r for r in ds if r['style'] == 'good' and r['kind'] == 'chord_tone_octave' and r['present']]
        pc = lambda xs: f"{100 * sum(map(yes, xs)) / max(len(xs), 1):.1f}"
        print(f"| {m} | {name(s)} | {len(worse)}{' (' + ', '.join(worse) + ')' if worse else ''} | {dead} | {pc(gg)} | {pc(gp)} ({len(gp)}) | "
              f"{sum(yes(r) for r in dd if r['kind'] == 'chord_tone_octave')} | {sum(yes(r) for r in dd if r['kind'] == 'chord_tone_plain')} | {pc(dg)} |")
