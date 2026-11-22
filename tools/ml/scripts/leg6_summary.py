"""Leg 6 summary row per run (check verdict, dead chord tones, the dead G3 activation, GuitarSet 05):
`python3 tools/ml/scripts/leg6_summary.py BP <run> ...` (dirs under .detect-bench/: <run>-final, gs05-<run>-final)."""
import json,sys,pathlib,re,os
P=pathlib.Path(os.environ.get('YAMES_PROJECTS', pathlib.Path.home()/'projects'))
B=P/'yames-mvp-ml/.detect-bench'; M=P/'.models/yames-ml'
def met(d,k):
    m=json.load(open(B/d/'results.json')); m=m.get('metrics',m); return m[k]['value'] if k in m else None
print("| run | check worse | dead heard /14 | dead G3 act (max over chains) | bench chord tones confirmed | GS05 chord declined | GS05 chord confirmed | GS05 wrong counted right |")
print("|---|---|---|---|---|---|---|---|")
for r in sys.argv[1:]:
    fast,gs=(('l5-base-bp','l5-gs05-bp') if r=='BP' else (f'{r}-final',f'gs05-{r}-final'))
    rows=[json.loads(l) for l in open(B/fast/'notes.jsonl')]
    d=[x for x in rows if x['fault']=='dead']
    yes=sum(x['verifier']=='yes' for x in d); act=max((x.get('verifierAct') or 0) for x in d if x['noteId']==3)
    if r=='BP': w='0 (baseline)'
    else:
        log=(M/r/f'{r}-final.bench.log').read_text(); g=re.search(r'(\d+) worse',log); w=g.group(1) if g else '?'
        bad=[l.split(':')[0].replace('WORSE    ','') for l in log.splitlines() if l.startswith('WORSE')]
        if bad: w+=' ('+'; '.join(bad)+')'
    f=lambda v:'' if v is None else f'{100*v:.1f}'
    print(f"| {r} | {w} | {yes} | {act:.2f} | {f(met(fast,'good|all|chord_tone|verifier_yes'))} | {f(met(gs,'good|all|chord_tone|verifier_no'))} | {f(met(gs,'good|all|chord_tone|verifier_yes'))} | {f(met(gs,'wrong|all|all|verifier_yes'))} |")
