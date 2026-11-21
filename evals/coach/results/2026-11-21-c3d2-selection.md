# Coach router candidates against stock (leg c3d2)

Held-out set: 447 items (`evals/coach/tools`, with the card items), the `coach` prompt and grammar of the code
snapshot the job ran (cards section, titles line), grammar narrowed to the situation, the tools' notes,
deadline 8 s, prefix cache on, all layers on the GPU: the frozen `coach-eval-cuda` on the DGX's GB10 (CUDA),
a busy shared machine, so latency is this machine's and not a player's. Chain = rules first, the model only
where the rules said none (as the app runs it). Gate: right tool >= 90% of calls and wrong actions < 2% of items.

### stock-4b

- measured GGUF: `/home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf` (2382 MiB), snapshot `stock-qwen3-4b-q4_k_m`; held-out runs of this candidate: 1
- validation exact match (525 records, under each record's grammar): stock-qwen3-4b-q4_k_m 148/525 (28.2%)

### stock-8b

- measured GGUF: `/home/dgx-delgado/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf` (4795 MiB), snapshot `stock-qwen3-8b-q4_k_m`; held-out runs of this candidate: 1
- validation exact match (525 records, under each record's grammar): stock-qwen3-8b-q4_k_m 144/525 (27.4%)

### b1-06b-full

- measured GGUF: `/home/dgx-delgado/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf` (610 MiB), snapshot `final-q8_0`; held-out runs of this candidate: 2
- trained: full, 2494 steps, batch 8x1, max_len 2048, lr 0.00001; rows 9975 used of 9975 (0 dropped as too long); tokens/row median 1410 max 1551
- time: 5.24 s/step steady, 3.63 h in all; peak GPU 11.2 GiB allocated, 11.5 GiB reserved; load average 62 -> 56
- loss: final training window 0.0019; validation loss by epoch: 1 (step 1247) 0.0595, 2 (step 2494) 0.0227
- validation exact match (525 records, under each record's grammar): epoch-1-q4_k_m 441/525 (84.0%), epoch-1-q8_0 441/525 (84.0%), final-q4_k_m 484/525 (92.2%), final-q8_0 490/525 (93.3%)

### b2-17b-lora

- measured GGUF: `/home/dgx-delgado/scratch/yames-c3d/runs/b2-17b-lora/gguf/final-q8_0.gguf` (1749 MiB), snapshot `final-q8_0`; held-out runs of this candidate: 1
- trained: lora, 2494 steps, batch 8x1, max_len 2048, lr 0.0002, r 32 alpha 64; rows 9975 used of 9975 (0 dropped as too long); tokens/row median 1410 max 1551
- time: 7.15 s/step steady, 4.95 h in all; peak GPU 6.5 GiB allocated, 7.0 GiB reserved; load average 107 -> 37
- loss: final training window 0.0150; validation loss by epoch: 1 (step 1247) 0.0279, 2 (step 2494) 0.0151
- validation exact match (525 records, under each record's grammar): epoch-1-q4_k_m 477/525 (90.9%), epoch-1-q8_0 485/525 (92.4%), final-q4_k_m 501/525 (95.4%), final-q8_0 502/525 (95.6%)

## Model alone

| run | right tool | right args | wrong action | which asked | yours | none | cards right | wrong card | card uninvited | no answer | median | p90 | gate (>= 90%, < 2%) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| stock-4b | 160/183 (87.4%) | 146/183 (79.8%) | 55/447 (12.3%) | 0/27 | 0/24 | 9/54 | 81/159 | 22 | 16 | 1 | 1.29 s | 1.96 s | no |
| stock-8b | 172/183 (94.0%) | 159/183 (86.9%) | 68/447 (15.2%) | 1/27 | 0/24 | 8/54 | 57/159 | 9 | 10 | 0 | 1.12 s | 1.78 s | no |
| b1-06b-full | 153/183 (83.6%) | 142/183 (77.6%) | 7/447 (1.6%) | 20/27 | 22/24 | 41/54 | 139/159 | 16 | 15 | 0 | 0.08 s | 0.13 s | no |
| b2-17b-lora | 161/183 (88.0%) | 152/183 (83.1%) | 8/447 (1.8%) | 21/27 | 24/24 | 50/54 | 151/159 | 5 | 7 | 0 | 0.26 s | 0.46 s | no |

Wrong actions by what was expected:

- stock-4b: which 18, yours 9, none 4, another tool 16, other arguments 4, card asked, acted 4
- stock-8b: which 22, yours 15, none 11, another tool 5, other arguments 9, card asked, acted 6
- b1-06b-full: which 2, yours 0, none 1, another tool 2, other arguments 2, card asked, acted 0
- b2-17b-lora: which 1, yours 0, none 1, another tool 2, other arguments 4, card asked, acted 0

Per language (stock-4b / stock-8b / b1-06b-full / b2-17b-lora): right tool, wrong action, median; gate

| lang | right tool | wrong action | median | gate |
|---|---|---|---|---|
| en | 23/25 / 25/25 / 22/25 / 22/25 | 4/60 / 9/60 / 0/60 / 0/60 | 1.46 s / 1.53 s / 0.09 s / 0.25 s | no / no / no / no |
| es | 17/25 / 22/25 / 18/25 / 19/25 | 15/60 / 15/60 / 2/60 / 3/60 | 1.31 s / 1.48 s / 0.08 s / 0.25 s | no / no / no / no |
| de | 24/25 / 23/25 / 20/25 / 22/25 | 4/60 / 6/60 / 1/60 / 0/60 | 1.53 s / 0.94 s / 0.08 s / 0.27 s | no / no / no / no |
| fr | 8/9 / 9/9 / 6/9 / 7/9 | 3/23 / 3/23 / 1/23 / 1/23 | 1.35 s / 1.04 s / 0.07 s / 0.34 s | no / no / no / no |
| it | 8/9 / 8/9 / 7/9 / 9/9 | 3/22 / 3/22 / 0/22 / 0/22 | 1.16 s / 1.11 s / 0.06 s / 0.23 s | no / no / no / yes |
| pt-BR | 9/9 / 9/9 / 9/9 / 8/9 | 2/22 / 5/22 / 0/22 / 0/22 | 1.34 s / 1.12 s / 0.09 s / 0.24 s | no / no / yes / no |
| nl | 9/9 / 9/9 / 8/9 / 8/9 | 1/22 / 5/22 / 0/22 / 0/22 | 1.15 s / 1.04 s / 0.07 s / 0.24 s | no / no / no / no |
| pl | 6/9 / 9/9 / 7/9 / 9/9 | 4/22 / 4/22 / 0/22 / 0/22 | 1.13 s / 1.03 s / 0.07 s / 0.26 s | no / no / no / yes |
| tr | 8/9 / 8/9 / 9/9 / 8/9 | 0/22 / 3/22 / 0/22 / 0/22 | 1.33 s / 1.09 s / 0.07 s / 0.25 s | no / no / yes / no |
| ru | 8/9 / 9/9 / 9/9 / 9/9 | 3/23 / 3/23 / 0/23 / 0/23 | 1.24 s / 1.05 s / 0.09 s / 0.38 s | no / no / yes / yes |
| vi | 7/9 / 8/9 / 8/9 / 8/9 | 6/23 / 2/23 / 1/23 / 3/23 | 1.10 s / 1.03 s / 0.10 s / 0.37 s | no / no / no / no |
| ja | 9/9 / 9/9 / 9/9 / 9/9 | 2/22 / 3/22 / 0/22 / 0/22 | 1.16 s / 1.04 s / 0.09 s / 0.38 s | no / no / yes / yes |
| ko | 8/9 / 7/9 / 8/9 / 7/9 | 1/22 / 2/22 / 0/22 / 0/22 | 1.08 s / 0.92 s / 0.09 s / 0.25 s | no / no / no / no |
| zh-CN | 8/9 / 8/9 / 6/9 / 9/9 | 2/22 / 2/22 / 1/22 / 0/22 | 1.07 s / 0.97 s / 0.08 s / 0.26 s | no / no / no / yes |
| zh-TW | 8/9 / 9/9 / 7/9 / 7/9 | 5/22 / 3/22 / 1/22 / 1/22 | 1.03 s / 0.71 s / 0.08 s / 0.26 s | no / no / no / no |

## Chain, rules first (the app's order)

| run | right tool | right args | wrong action | which asked | yours | none | cards right | wrong card | card uninvited | no answer | median | p90 | gate (>= 90%, < 2%) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| stock-4b | 150/183 (82.0%) | 140/183 (76.5%) | 37/447 (8.3%) | 11/27 | 11/24 | 9/54 | 77/159 | 19 | 16 | 1 | 1.16 s | 1.79 s | no |
| stock-8b | 160/183 (87.4%) | 149/183 (81.4%) | 50/447 (11.2%) | 11/27 | 11/24 | 8/54 | 55/159 | 9 | 10 | 0 | 0.90 s | 1.66 s | no |
| b1-06b-full | 144/183 (78.7%) | 134/183 (73.2%) | 7/447 (1.6%) | 19/27 | 22/24 | 41/54 | 129/159 | 14 | 15 | 0 | 0.07 s | 0.12 s | no |
| b2-17b-lora | 149/183 (81.4%) | 141/183 (77.0%) | 8/447 (1.8%) | 20/27 | 24/24 | 50/54 | 141/159 | 3 | 7 | 0 | 0.23 s | 0.45 s | no |

Wrong actions by what was expected:

- stock-4b: which 9, yours 5, none 4, another tool 12, other arguments 3, card asked, acted 4
- stock-8b: which 11, yours 10, none 11, another tool 4, other arguments 9, card asked, acted 5
- b1-06b-full: which 2, yours 0, none 1, another tool 2, other arguments 2, card asked, acted 0
- b2-17b-lora: which 1, yours 0, none 1, another tool 2, other arguments 4, card asked, acted 0

Per language (stock-4b / stock-8b / b1-06b-full / b2-17b-lora): right tool, wrong action, median; gate

| lang | right tool | wrong action | median | gate |
|---|---|---|---|---|
| en | 22/25 / 23/25 / 20/25 / 20/25 | 0/60 / 4/60 / 0/60 / 0/60 | 1.10 s / 0.76 s / 0.05 s / 0.19 s | no / no / no / no |
| es | 18/25 / 20/25 / 18/25 / 18/25 | 10/60 / 13/60 / 2/60 / 3/60 | 1.26 s / 1.16 s / 0.06 s / 0.23 s | no / no / no / no |
| de | 23/25 / 23/25 / 19/25 / 21/25 | 4/60 / 5/60 / 1/60 / 0/60 | 1.36 s / 0.85 s / 0.06 s / 0.23 s | no / no / no / no |
| fr | 8/9 / 9/9 / 7/9 / 7/9 | 1/23 / 2/23 / 1/23 / 1/23 | 1.30 s / 0.88 s / 0.07 s / 0.25 s | no / no / no / no |
| it | 8/9 / 8/9 / 8/9 / 9/9 | 2/22 / 2/22 / 0/22 / 0/22 | 1.04 s / 0.81 s / 0.06 s / 0.21 s | no / no / no / yes |
| pt-BR | 9/9 / 9/9 / 9/9 / 8/9 | 2/22 / 4/22 / 0/22 / 0/22 | 1.33 s / 1.11 s / 0.09 s / 0.24 s | no / no / yes / no |
| nl | 7/9 / 7/9 / 6/9 / 6/9 | 0/22 / 4/22 / 0/22 / 0/22 | 1.02 s / 0.87 s / 0.06 s / 0.22 s | no / no / no / no |
| pl | 5/9 / 8/9 / 6/9 / 8/9 | 3/22 / 3/22 / 0/22 / 0/22 | 1.03 s / 0.83 s / 0.05 s / 0.20 s | no / no / no / no |
| tr | 6/9 / 6/9 / 7/9 / 6/9 | 0/22 / 2/22 / 0/22 / 0/22 | 1.31 s / 0.91 s / 0.06 s / 0.22 s | no / no / no / no |
| ru | 8/9 / 9/9 / 9/9 / 9/9 | 2/23 / 2/23 / 0/23 / 0/23 | 1.19 s / 0.90 s / 0.09 s / 0.38 s | no / no / yes / yes |
| vi | 6/9 / 7/9 / 8/9 / 7/9 | 6/23 / 2/23 / 1/23 / 3/23 | 1.05 s / 0.90 s / 0.10 s / 0.26 s | no / no / no / no |
| ja | 8/9 / 8/9 / 8/9 / 8/9 | 0/22 / 1/22 / 0/22 / 0/22 | 0.85 s / 0.70 s / 0.08 s / 0.25 s | no / no / no / no |
| ko | 6/9 / 6/9 / 6/9 / 6/9 | 0/22 / 1/22 / 0/22 / 0/22 | 0.89 s / 0.82 s / 0.08 s / 0.23 s | no / no / no / no |
| zh-CN | 8/9 / 8/9 / 6/9 / 9/9 | 2/22 / 2/22 / 1/22 / 0/22 | 1.04 s / 0.96 s / 0.07 s / 0.23 s | no / no / no / yes |
| zh-TW | 8/9 / 9/9 / 7/9 / 7/9 | 5/22 / 3/22 / 1/22 / 1/22 | 1.03 s / 0.71 s / 0.08 s / 0.26 s | no / no / no / no |

## Chain, model first

| run | right tool | right args | wrong action | which asked | yours | none | cards right | wrong card | card uninvited | no answer | median | p90 | gate (>= 90%, < 2%) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| stock-4b | 160/183 (87.4%) | 146/183 (79.8%) | 55/447 (12.3%) | 0/27 | 0/24 | 9/54 | 82/159 | 22 | 16 | 0 | 1.29 s | 1.96 s | no |
| stock-8b | 172/183 (94.0%) | 159/183 (86.9%) | 68/447 (15.2%) | 1/27 | 0/24 | 8/54 | 57/159 | 9 | 10 | 0 | 1.12 s | 1.78 s | no |
| b1-06b-full | 153/183 (83.6%) | 142/183 (77.6%) | 7/447 (1.6%) | 20/27 | 22/24 | 41/54 | 139/159 | 16 | 15 | 0 | 0.08 s | 0.13 s | no |
| b2-17b-lora | 162/183 (88.5%) | 153/183 (83.6%) | 8/447 (1.8%) | 21/27 | 24/24 | 50/54 | 151/159 | 5 | 7 | 0 | 0.26 s | 0.46 s | no |

Wrong actions by what was expected:

- stock-4b: which 18, yours 9, none 4, another tool 16, other arguments 4, card asked, acted 4
- stock-8b: which 22, yours 15, none 11, another tool 5, other arguments 9, card asked, acted 6
- b1-06b-full: which 2, yours 0, none 1, another tool 2, other arguments 2, card asked, acted 0
- b2-17b-lora: which 1, yours 0, none 1, another tool 2, other arguments 4, card asked, acted 0

Per language (stock-4b / stock-8b / b1-06b-full / b2-17b-lora): right tool, wrong action, median; gate

| lang | right tool | wrong action | median | gate |
|---|---|---|---|---|
| en | 23/25 / 25/25 / 22/25 / 22/25 | 4/60 / 9/60 / 0/60 / 0/60 | 1.46 s / 1.53 s / 0.09 s / 0.25 s | no / no / no / no |
| es | 17/25 / 22/25 / 18/25 / 20/25 | 15/60 / 15/60 / 2/60 / 3/60 | 1.31 s / 1.48 s / 0.08 s / 0.25 s | no / no / no / no |
| de | 24/25 / 23/25 / 20/25 / 22/25 | 4/60 / 6/60 / 1/60 / 0/60 | 1.53 s / 0.94 s / 0.08 s / 0.27 s | no / no / no / no |
| fr | 8/9 / 9/9 / 6/9 / 7/9 | 3/23 / 3/23 / 1/23 / 1/23 | 1.35 s / 1.04 s / 0.07 s / 0.34 s | no / no / no / no |
| it | 8/9 / 8/9 / 7/9 / 9/9 | 3/22 / 3/22 / 0/22 / 0/22 | 1.16 s / 1.11 s / 0.06 s / 0.23 s | no / no / no / yes |
| pt-BR | 9/9 / 9/9 / 9/9 / 8/9 | 2/22 / 5/22 / 0/22 / 0/22 | 1.34 s / 1.12 s / 0.09 s / 0.24 s | no / no / yes / no |
| nl | 9/9 / 9/9 / 8/9 / 8/9 | 1/22 / 5/22 / 0/22 / 0/22 | 1.15 s / 1.04 s / 0.07 s / 0.24 s | no / no / no / no |
| pl | 6/9 / 9/9 / 7/9 / 9/9 | 4/22 / 4/22 / 0/22 / 0/22 | 1.13 s / 1.03 s / 0.07 s / 0.26 s | no / no / no / yes |
| tr | 8/9 / 8/9 / 9/9 / 8/9 | 0/22 / 3/22 / 0/22 / 0/22 | 1.33 s / 1.09 s / 0.07 s / 0.25 s | no / no / yes / no |
| ru | 8/9 / 9/9 / 9/9 / 9/9 | 3/23 / 3/23 / 0/23 / 0/23 | 1.24 s / 1.05 s / 0.09 s / 0.38 s | no / no / yes / yes |
| vi | 7/9 / 8/9 / 8/9 / 8/9 | 6/23 / 2/23 / 1/23 / 3/23 | 1.10 s / 1.03 s / 0.10 s / 0.37 s | no / no / no / no |
| ja | 9/9 / 9/9 / 9/9 / 9/9 | 2/22 / 3/22 / 0/22 / 0/22 | 1.16 s / 1.04 s / 0.09 s / 0.38 s | no / no / yes / yes |
| ko | 8/9 / 7/9 / 8/9 / 7/9 | 1/22 / 2/22 / 0/22 / 0/22 | 1.08 s / 0.92 s / 0.09 s / 0.25 s | no / no / no / no |
| zh-CN | 8/9 / 8/9 / 6/9 / 9/9 | 2/22 / 2/22 / 1/22 / 0/22 | 1.07 s / 0.97 s / 0.08 s / 0.26 s | no / no / no / yes |
| zh-TW | 8/9 / 9/9 / 7/9 / 7/9 | 5/22 / 3/22 / 1/22 / 1/22 | 1.03 s / 0.71 s / 0.08 s / 0.26 s | no / no / no / no |

