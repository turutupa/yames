"""Average the head weights of several finished runs of one recipe (same init, same arch): a "model soup".
  python -m tools.ml.scripts.soup <out run> <run> <run> ...   (writes <models>/<out>/ckpt.pt and done)"""
import json, os, pathlib, sys
import torch

M = pathlib.Path(os.environ.get("YAMES_ML_MODELS", pathlib.Path.home() / "projects/.models/yames-ml"))
out, runs = sys.argv[1], sys.argv[2:]
ss = [torch.load(str(M / r / "ckpt.pt"), map_location="cpu", weights_only=False) for r in runs]
assert len({(s["arch"], s.get("width", 24)) for s in ss}) == 1, "one arch and width"
head = {k: sum(s["head"][k].float() for s in ss) / len(ss) for k in ss[0]["head"]}
(M / out).mkdir(parents=True, exist_ok=True)
torch.save({"head": head, "step": ss[0]["step"], "arch": ss[0]["arch"], "width": ss[0].get("width", 24), "args": {"soup": runs}}, str(M / out / "ckpt.pt"))
json.dump({"soup": runs}, open(M / out / "config.json", "w"), indent=1)
(M / out / "done").write_text("soup\n")
print("soup of", runs, "->", out)
