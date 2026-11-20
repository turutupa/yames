# Five guitar: one performance through an interface, a phone and a laptop

`python -m tools.ml.scripts.fiveguitar n1a=~/projects/.models/yames-ml/n1a/n1a-final.onnx n1b=~/projects/.models/yames-ml/n1b/n1b-final.onnx n1b-clean=~/projects/.models/yames-ml/n1b-clean/n1b-clean-final.onnx` (what it measures and what it does not: the script's header). Agreement, not correctness: there are no note labels.

30 performances. Precision / recall / F1 of the note frames against the DI's, % (mean over performances).

| model | device | against its own DI: P | R | F1 | against Basic Pitch's DI: P | R | F1 | active on the device | active on the DI |
|---|---|---|---|---|---|---|---|---|---|
| bp | phone | 91.2 | 83.3 | 86.9 | 91.2 | 83.3 | 86.9 | 2.46 | 2.66 |
| bp | laptop | 89.9 | 83.3 | 86.2 | 89.9 | 83.3 | 86.2 | 2.47 | 2.66 |
| n1a | phone | 93.9 | 84.3 | 88.7 | 86.5 | 88.0 | 87.1 | 2.80 | 3.07 |
| n1a | laptop | 92.8 | 84.1 | 88.0 | 84.9 | 87.4 | 85.9 | 2.79 | 3.07 |
| n1b | phone | 93.0 | 89.8 | 91.3 | 85.1 | 88.4 | 86.5 | 2.86 | 2.90 |
| n1b | laptop | 93.4 | 89.0 | 91.1 | 85.5 | 87.6 | 86.3 | 2.78 | 2.90 |
| n1b-clean | phone | 93.7 | 89.2 | 91.3 | 86.2 | 87.9 | 86.9 | 2.81 | 2.88 |
| n1b-clean | laptop | 94.1 | 88.5 | 91.1 | 86.4 | 87.1 | 86.6 | 2.73 | 2.88 |
