"""Leg rtxh: per-language latency and decode speed of one eval run's outcomes (DGX, plain; light).

    python -I rtxh-lat.py <tokenizer.json> <label>=<outcomes.jsonl> [<label>=<outcomes.jsonl> ...]

For each run and language (the item id's prefix: en, de, fr, zh-CN, ...; "all" pooled): n,
median and p95 of `totalMs` (the turn as the frontend waits it), and the median decode speed in
tokens per second = the answer's tokens (the model's own tokenizer) / ((totalMs - promptMs) / 1000).
The outcomes carry no token count, so this is counted here; the first item after the load (cold
prefix) is listed apart and kept out of the per-language numbers.
"""
import json
import re
import sys

from tokenizers import Tokenizer

LANGS_FIRST = ["en", "de", "fr", "zh-CN"]


def q(xs, p):
    if not xs:
        return float("nan")
    xs = sorted(xs)
    i = max(0, min(len(xs) - 1, int(p * len(xs) + 0.999999) - 1))
    return xs[i]


def lang_of(item_id):
    m = re.match(r"^([a-z]{2}(?:-[A-Z]{2})?)-", item_id)
    return m.group(1) if m else "?"


def main():
    tok = Tokenizer.from_file(sys.argv[1])
    for arg in sys.argv[2:]:
        label, path = arg.split("=", 1)
        rows = [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()]
        first = rows[0] if rows else None
        per = {}
        for r in rows[1:]:
            tot = r.get("totalMs")
            if not isinstance(tot, (int, float)):
                continue
            gen_ms = tot - (r.get("promptMs") or 0)
            n_tok = len(tok.encode(r.get("text") or "", add_special_tokens=False).ids)
            tps = n_tok / (gen_ms / 1000.0) if gen_ms > 0 and n_tok > 0 else None
            for k in (lang_of(r.get("id", "")), "all"):
                d = per.setdefault(k, {"ms": [], "tps": []})
                d["ms"].append(tot)
                if tps is not None:
                    d["tps"].append(tps)
        print(f"### {label}: {len(rows)} outcomes ({path})")
        if first:
            print(f"first after the load: id {first.get('id')}, status {first.get('status')}, "
                  f"prefixCached {first.get('prefixCached')}, promptMs {first.get('promptMs')}, totalMs {first.get('totalMs')}")
        print("| lang | n | median ms | p95 ms | tok/s (median) |")
        print("|---|---|---|---|---|")
        order = LANGS_FIRST + sorted(k for k in per if k not in LANGS_FIRST and k != "all") + ["all"]
        for k in order:
            if k not in per:
                continue
            d = per[k]
            print(f"| {k} | {len(d['ms'])} | {q(d['ms'], 0.5):.0f} | {q(d['ms'], 0.95):.0f} | {q(d['tps'], 0.5):.1f} |")
        print()


if __name__ == "__main__":
    main()
