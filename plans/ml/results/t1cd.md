# t1c and t1d against t1b: the verifier's gates (T1-2, card #117)

`python -m tools.ml.scripts.t1_gates t1b t1c t1d`. All at p >= 0.9. `via_<kind>`: the DI recordings of the split through that capture chain, fixed seeds, the same for every run. AG-PT-set: second-player acoustic set, never trained on; `phone_agc` / `laptop_noisy`: every take through that chain (fixed seed per file). "legato played picked": `synth-pl-v1` validation (legato Exercises and drills played picked; t1d trains on its train split).

| cell | run | legato called picked | legato answered | picked caught | picked called legato |
|---|---|---|---|---|---|
| EG-IPT neck (held out), as recorded | t1b | 0.00% (0/3588) | 66% (2373/3588) | 94% (4178/4464) | 0.00% (0/4464) |
| EG-IPT neck (held out), as recorded | t1c | 0.03% (1/3588) | 64% (2295/3588) | 94% (4176/4464) | 0.00% (0/4464) |
| EG-IPT neck (held out), as recorded | t1d | 0.03% (1/3588) | 64% (2311/3588) | 92% (4119/4464) | 0.00% (0/4464) |
| EG-IPT neck DI via laptop_mic | t1b | 0.08% (1/1196) | 45% (533/1196) | 86% (1274/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_mic | t1c | 0.00% (0/1196) | 54% (649/1196) | 93% (1389/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_mic | t1d | 0.00% (0/1196) | 56% (664/1196) | 92% (1376/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via phone_mic | t1b | 0.00% (0/1196) | 22% (269/1196) | 26% (391/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via phone_mic | t1c | 0.00% (0/1196) | 35% (415/1196) | 87% (1294/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via phone_mic | t1d | 0.08% (1/1196) | 38% (449/1196) | 85% (1259/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via phone_agc | t1b | 0.00% (0/1196) | 22% (259/1196) | 0% (0/1488) | 0.07% (1/1488) |
| EG-IPT neck DI via phone_agc | t1c | 0.00% (0/1196) | 34% (407/1196) | 78% (1161/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via phone_agc | t1d | 0.00% (0/1196) | 37% (448/1196) | 76% (1136/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_noisy | t1b | 0.00% (0/1196) | 16% (193/1196) | 1% (15/1488) | 0.27% (4/1488) |
| EG-IPT neck DI via laptop_noisy | t1c | 0.00% (0/1196) | 24% (292/1196) | 69% (1028/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_noisy | t1d | 0.00% (0/1196) | 28% (331/1196) | 64% (959/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_reverb | t1b | 0.00% (0/1196) | 33% (390/1196) | 78% (1161/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_reverb | t1c | 0.00% (0/1196) | 37% (437/1196) | 84% (1243/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via laptop_reverb | t1d | 0.00% (0/1196) | 40% (481/1196) | 82% (1213/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via bt | t1b | 0.00% (0/1196) | 21% (252/1196) | 0% (2/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via bt | t1c | 0.00% (0/1196) | 36% (430/1196) | 82% (1222/1488) | 0.00% (0/1488) |
| EG-IPT neck DI via bt | t1d | 0.00% (0/1196) | 39% (466/1196) | 81% (1212/1488) | 0.00% (0/1488) |
| synthetic val, phone mic | t1b | 0.00% (0/688) | 33% (229/688) | 52% (2089/3998) | 0.45% (18/3998) |
| synthetic val, phone mic | t1c | 0.00% (0/688) | 28% (190/688) | 54% (2170/3998) | 0.33% (13/3998) |
| synthetic val, phone mic | t1d | 0.00% (0/688) | 27% (185/688) | 57% (2289/3998) | 0.23% (9/3998) |
| synthetic val, noisy laptop | t1b | 0.00% (0/779) | 24% (187/779) | 44% (1433/3245) | 0.25% (8/3245) |
| synthetic val, noisy laptop | t1c | 0.00% (0/779) | 22% (172/779) | 44% (1440/3245) | 0.12% (4/3245) |
| synthetic val, noisy laptop | t1d | 0.00% (0/779) | 23% (179/779) | 50% (1608/3245) | 0.03% (1/3245) |
| synthetic val, phone AGC | t1b | 0.00% (0/645) | 49% (315/645) | 49% (1674/3408) | 0.38% (13/3408) |
| synthetic val, phone AGC | t1c | 0.00% (0/645) | 44% (287/645) | 50% (1711/3408) | 0.18% (6/3408) |
| synthetic val, phone AGC | t1d | 0.00% (0/645) | 46% (295/645) | 56% (1910/3408) | 0.09% (3/3408) |
| synthetic val, Bluetooth | t1b | 0.00% (0/1098) | 52% (566/1098) | 38% (1559/4062) | 1.38% (56/4062) |
| synthetic val, Bluetooth | t1c | 0.00% (0/1098) | 51% (562/1098) | 40% (1634/4062) | 1.21% (49/4062) |
| synthetic val, Bluetooth | t1d | 0.00% (0/1098) | 50% (547/1098) | 45% (1819/4062) | 0.59% (24/4062) |
| synthetic val DI via laptop_mic | t1b | 0.13% (3/2330) | 48% (1119/2330) | 53% (6116/11473) | 0.40% (46/11473) |
| synthetic val DI via laptop_mic | t1c | 0.09% (2/2330) | 49% (1132/2330) | 51% (5860/11473) | 0.59% (68/11473) |
| synthetic val DI via laptop_mic | t1d | 0.04% (1/2330) | 47% (1100/2330) | 56% (6398/11473) | 0.36% (41/11473) |
| synthetic val DI via phone_mic | t1b | 0.04% (1/2330) | 42% (975/2330) | 39% (4501/11473) | 1.02% (117/11473) |
| synthetic val DI via phone_mic | t1c | 0.04% (1/2330) | 41% (956/2330) | 41% (4719/11473) | 0.94% (108/11473) |
| synthetic val DI via phone_mic | t1d | 0.04% (1/2330) | 40% (938/2330) | 45% (5112/11473) | 0.51% (58/11473) |
| synthetic val DI via phone_agc | t1b | 0.09% (2/2330) | 43% (1013/2330) | 34% (3881/11473) | 1.03% (118/11473) |
| synthetic val DI via phone_agc | t1c | 0.00% (0/2330) | 43% (991/2330) | 39% (4498/11473) | 0.98% (113/11473) |
| synthetic val DI via phone_agc | t1d | 0.00% (0/2330) | 41% (949/2330) | 44% (5037/11473) | 0.57% (65/11473) |
| synthetic val DI via laptop_noisy | t1b | 0.00% (0/2330) | 41% (966/2330) | 32% (3708/11473) | 1.80% (206/11473) |
| synthetic val DI via laptop_noisy | t1c | 0.00% (0/2330) | 38% (890/2330) | 35% (4025/11473) | 1.27% (146/11473) |
| synthetic val DI via laptop_noisy | t1d | 0.00% (0/2330) | 38% (890/2330) | 39% (4460/11473) | 0.74% (85/11473) |
| synthetic val DI via laptop_reverb | t1b | 0.13% (3/2330) | 28% (657/2330) | 43% (4972/11473) | 0.31% (35/11473) |
| synthetic val DI via laptop_reverb | t1c | 0.13% (3/2330) | 30% (705/2330) | 42% (4800/11473) | 0.44% (51/11473) |
| synthetic val DI via laptop_reverb | t1d | 0.26% (6/2330) | 30% (691/2330) | 47% (5360/11473) | 0.33% (38/11473) |
| synthetic val DI via bt | t1b | 0.09% (2/2330) | 46% (1083/2330) | 28% (3245/11473) | 1.28% (147/11473) |
| synthetic val DI via bt | t1c | 0.00% (0/2330) | 47% (1098/2330) | 32% (3705/11473) | 1.29% (148/11473) |
| synthetic val DI via bt | t1d | 0.04% (1/2330) | 45% (1060/2330) | 36% (4163/11473) | 0.71% (81/11473) |
| Guitar-TECHS val (real) | t1b | - | - | 77% (1240/1606) | 0.12% (2/1606) |
| Guitar-TECHS val (real) | t1c | - | - | 81% (1295/1606) | 0.12% (2/1606) |
| Guitar-TECHS val (real) | t1d | - | - | 79% (1262/1606) | 0.12% (2/1606) |
| synthetic val, legato played picked (all chains) | t1b | - | - | 27% (3593/13273) | 5.17% (686/13273) |
| synthetic val, legato played picked (all chains) | t1c | - | - | 24% (3220/13273) | 5.30% (703/13273) |
| synthetic val, legato played picked (all chains) | t1d | - | - | 34% (4474/13273) | 2.43% (323/13273) |
| synthetic val, legato played picked, di | t1b | - | - | 34% (933/2774) | 5.05% (140/2774) |
| synthetic val, legato played picked, di | t1c | - | - | 28% (789/2774) | 5.30% (147/2774) |
| synthetic val, legato played picked, di | t1d | - | - | 38% (1050/2774) | 2.05% (57/2774) |
| synthetic val, legato played picked, phone_mic | t1b | - | - | 33% (355/1092) | 5.95% (65/1092) |
| synthetic val, legato played picked, phone_mic | t1c | - | - | 32% (345/1092) | 5.22% (57/1092) |
| synthetic val, legato played picked, phone_mic | t1d | - | - | 40% (440/1092) | 2.29% (25/1092) |
| synthetic val, legato played picked, phone_agc | t1b | - | - | 19% (263/1365) | 9.60% (131/1365) |
| synthetic val, legato played picked, phone_agc | t1c | - | - | 20% (268/1365) | 10.26% (140/1365) |
| synthetic val, legato played picked, phone_agc | t1d | - | - | 27% (366/1365) | 5.64% (77/1365) |
| synthetic val, legato played picked, laptop_noisy | t1b | - | - | 20% (336/1678) | 4.35% (73/1678) |
| synthetic val, legato played picked, laptop_noisy | t1c | - | - | 18% (297/1678) | 3.52% (59/1678) |
| synthetic val, legato played picked, laptop_noisy | t1d | - | - | 27% (454/1678) | 1.79% (30/1678) |
| synthetic val, legato played picked, bt | t1b | - | - | 14% (200/1391) | 3.16% (44/1391) |
| synthetic val, legato played picked, bt | t1c | - | - | 16% (228/1391) | 2.66% (37/1391) |
| synthetic val, legato played picked, bt | t1d | - | - | 25% (353/1391) | 0.72% (10/1391) |
| AG-PT-set laptop_noisy (7 players) | t1b | - | - | 1% (200/14884) | 4.078% (607/14884) |
| AG-PT-set phone_agc (7 players) | t1b | - | - | 1% (189/14884) | 0.894% (133/14884) |
| AG-PT-set as recorded (7 players) | t1b | - | - | 45% (6758/14884) | 0.013% (2/14884) |
| AG-PT-set laptop_noisy (7 players) | t1c | - | - | 21% (3092/14884) | 0.101% (15/14884) |
| AG-PT-set phone_agc (7 players) | t1c | - | - | 32% (4801/14884) | 0.007% (1/14884) |
| AG-PT-set as recorded (7 players) | t1c | - | - | 58% (8620/14884) | 0.007% (1/14884) |
| AG-PT-set laptop_noisy (7 players) | t1d | - | - | 20% (2961/14884) | 0.148% (22/14884) |
| AG-PT-set phone_agc (7 players) | t1d | - | - | 30% (4479/14884) | 0.027% (4/14884) |
| AG-PT-set as recorded (7 players) | t1d | - | - | 54% (8030/14884) | 0.013% (2/14884) |

Per class (recall; at p >= 0.9 precision and coverage):

| cell | run | palm mute | slide | harmonic |
|---|---|---|---|---|
| EG-IPT neck (held out), as recorded | t1b | 100 / 100.0 / 88 (n=414) | 95 / 99.7 / 63 (n=1476) | 93 / 100.0 / 60 (n=144) |
| EG-IPT neck (held out), as recorded | t1c | 99 / 100.0 / 89 (n=414) | 92 / 99.9 / 58 (n=1476) | 97 / 100.0 / 55 (n=144) |
| EG-IPT neck (held out), as recorded | t1d | 99 / 100.0 / 88 (n=414) | 92 / 99.9 / 58 (n=1476) | 97 / 100.0 / 57 (n=144) |
| EG-IPT neck DI via laptop_mic | t1b | 93 / 100.0 / 55 (n=138) | 98 / 92.4 / 70 (n=492) | 79 / 100.0 / 21 (n=48) |
| EG-IPT neck DI via laptop_mic | t1c | 99 / 100.0 / 95 (n=138) | 95 / 99.2 / 53 (n=492) | 100 / 100.0 / 75 (n=48) |
| EG-IPT neck DI via laptop_mic | t1d | 100 / 100.0 / 93 (n=138) | 94 / 99.6 / 54 (n=492) | 100 / 100.0 / 75 (n=48) |
| EG-IPT neck DI via phone_mic | t1b | 63 / 66.7 / 4 (n=138) | 82 / 85.8 / 32 (n=492) | 17 / 0.0 / 6 (n=48) |
| EG-IPT neck DI via phone_mic | t1c | 96 / 100.0 / 76 (n=138) | 85 / 100.0 / 32 (n=492) | 96 / 100.0 / 58 (n=48) |
| EG-IPT neck DI via phone_mic | t1d | 96 / 100.0 / 75 (n=138) | 86 / 99.4 / 34 (n=492) | 98 / 100.0 / 65 (n=48) |
| EG-IPT neck DI via phone_agc | t1b | 61 / 20.0 / 2 (n=138) | 82 / 81.4 / 29 (n=492) | 38 / 33.3 / 8 (n=48) |
| EG-IPT neck DI via phone_agc | t1c | 93 / 100.0 / 59 (n=138) | 87 / 99.2 / 26 (n=492) | 92 / 100.0 / 56 (n=48) |
| EG-IPT neck DI via phone_agc | t1d | 91 / 100.0 / 58 (n=138) | 89 / 99.3 / 30 (n=492) | 96 / 100.0 / 58 (n=48) |
| EG-IPT neck DI via laptop_noisy | t1b | 43 / 0.0 / 0 (n=138) | 69 / 82.3 / 12 (n=492) | 12 / 0.0 / 0 (n=48) |
| EG-IPT neck DI via laptop_noisy | t1c | 92 / 100.0 / 57 (n=138) | 78 / 98.2 / 11 (n=492) | 92 / 100.0 / 54 (n=48) |
| EG-IPT neck DI via laptop_noisy | t1d | 91 / 100.0 / 54 (n=138) | 80 / 98.6 / 15 (n=492) | 92 / 100.0 / 58 (n=48) |
| EG-IPT neck DI via laptop_reverb | t1b | 78 / 96.2 / 18 (n=138) | 97 / 88.6 / 59 (n=492) | 38 / 0.0 / 2 (n=48) |
| EG-IPT neck DI via laptop_reverb | t1c | 100 / 100.0 / 76 (n=138) | 90 / 96.0 / 35 (n=492) | 100 / 100.0 / 58 (n=48) |
| EG-IPT neck DI via laptop_reverb | t1d | 100 / 100.0 / 73 (n=138) | 90 / 96.5 / 39 (n=492) | 98 / 100.0 / 58 (n=48) |
| EG-IPT neck DI via bt | t1b | 76 / 53.8 / 5 (n=138) | 84 / 91.5 / 31 (n=492) | 33 / 0.0 / 6 (n=48) |
| EG-IPT neck DI via bt | t1c | 99 / 100.0 / 75 (n=138) | 85 / 100.0 / 29 (n=492) | 94 / 100.0 / 65 (n=48) |
| EG-IPT neck DI via bt | t1d | 99 / 100.0 / 73 (n=138) | 88 / 98.1 / 33 (n=492) | 94 / 100.0 / 67 (n=48) |
| synthetic val, phone mic | t1b | 98 / 100.0 / 62 (n=134) | 96 / 93.6 / 80 (n=55) | 94 / 85.7 / 64 (n=86) |
| synthetic val, phone mic | t1c | 98 / 100.0 / 58 (n=134) | 98 / 97.6 / 75 (n=55) | 95 / 81.0 / 60 (n=86) |
| synthetic val, phone mic | t1d | 98 / 100.0 / 60 (n=134) | 100 / 97.4 / 69 (n=55) | 94 / 88.3 / 63 (n=86) |
| synthetic val, noisy laptop | t1b | 91 / 97.3 / 43 (n=246) | 96 / 100.0 / 83 (n=24) | 67 / 100.0 / 22 (n=69) |
| synthetic val, noisy laptop | t1c | 93 / 98.2 / 46 (n=246) | 96 / 100.0 / 83 (n=24) | 74 / 83.3 / 23 (n=69) |
| synthetic val, noisy laptop | t1d | 93 / 99.1 / 43 (n=246) | 96 / 100.0 / 83 (n=24) | 75 / 93.8 / 25 (n=69) |
| synthetic val, phone AGC | t1b | 96 / 99.4 / 74 (n=226) | 92 / 100.0 / 72 (n=25) | 94 / 96.9 / 56 (n=112) |
| synthetic val, phone AGC | t1c | 97 / 100.0 / 75 (n=226) | 92 / 100.0 / 68 (n=25) | 96 / 98.6 / 65 (n=112) |
| synthetic val, phone AGC | t1d | 97 / 100.0 / 72 (n=226) | 92 / 100.0 / 76 (n=25) | 96 / 98.6 / 62 (n=112) |
| synthetic val, Bluetooth | t1b | 97 / 99.4 / 78 (n=231) | 100 / 96.9 / 78 (n=40) | 100 / 63.0 / 81 (n=21) |
| synthetic val, Bluetooth | t1c | 97 / 100.0 / 75 (n=231) | 100 / 100.0 / 75 (n=40) | 100 / 54.5 / 86 (n=21) |
| synthetic val, Bluetooth | t1d | 98 / 100.0 / 75 (n=231) | 100 / 100.0 / 70 (n=40) | 100 / 54.5 / 86 (n=21) |
| synthetic val DI via laptop_mic | t1b | 94 / 99.6 / 73 (n=743) | 100 / 97.0 / 81 (n=121) | 94 / 79.8 / 61 (n=173) |
| synthetic val DI via laptop_mic | t1c | 96 / 99.6 / 70 (n=743) | 98 / 98.9 / 76 (n=121) | 94 / 83.1 / 63 (n=173) |
| synthetic val DI via laptop_mic | t1d | 96 / 99.4 / 71 (n=743) | 98 / 100.0 / 76 (n=121) | 95 / 87.3 / 68 (n=173) |
| synthetic val DI via phone_mic | t1b | 93 / 99.2 / 69 (n=743) | 98 / 95.5 / 70 (n=121) | 88 / 67.8 / 48 (n=173) |
| synthetic val DI via phone_mic | t1c | 95 / 98.6 / 69 (n=743) | 96 / 96.4 / 67 (n=121) | 92 / 73.4 / 53 (n=173) |
| synthetic val DI via phone_mic | t1d | 96 / 99.2 / 69 (n=743) | 96 / 95.3 / 68 (n=121) | 91 / 77.3 / 58 (n=173) |
| synthetic val DI via phone_agc | t1b | 91 / 98.9 / 63 (n=743) | 98 / 90.0 / 74 (n=121) | 88 / 81.2 / 46 (n=173) |
| synthetic val DI via phone_agc | t1c | 93 / 99.8 / 60 (n=743) | 96 / 95.6 / 72 (n=121) | 93 / 80.7 / 54 (n=173) |
| synthetic val DI via phone_agc | t1d | 93 / 99.6 / 60 (n=743) | 96 / 94.5 / 71 (n=121) | 92 / 83.5 / 54 (n=173) |
| synthetic val DI via laptop_noisy | t1b | 93 / 99.0 / 69 (n=743) | 98 / 96.8 / 75 (n=121) | 86 / 63.8 / 40 (n=173) |
| synthetic val DI via laptop_noisy | t1c | 95 / 99.0 / 68 (n=743) | 98 / 100.0 / 63 (n=121) | 91 / 65.9 / 50 (n=173) |
| synthetic val DI via laptop_noisy | t1d | 95 / 99.6 / 68 (n=743) | 96 / 100.0 / 65 (n=121) | 91 / 64.9 / 50 (n=173) |
| synthetic val DI via laptop_reverb | t1b | 83 / 99.5 / 53 (n=743) | 98 / 85.7 / 55 (n=121) | 89 / 77.7 / 50 (n=173) |
| synthetic val DI via laptop_reverb | t1c | 89 / 99.5 / 55 (n=743) | 96 / 95.8 / 57 (n=121) | 92 / 78.8 / 54 (n=173) |
| synthetic val DI via laptop_reverb | t1d | 90 / 99.5 / 56 (n=743) | 95 / 92.1 / 58 (n=121) | 95 / 75.6 / 52 (n=173) |
| synthetic val DI via bt | t1b | 93 / 95.9 / 70 (n=743) | 98 / 92.3 / 79 (n=121) | 92 / 73.1 / 45 (n=173) |
| synthetic val DI via bt | t1c | 96 / 97.7 / 69 (n=743) | 98 / 96.7 / 74 (n=121) | 92 / 69.4 / 51 (n=173) |
| synthetic val DI via bt | t1d | 96 / 97.9 / 69 (n=743) | 98 / 97.8 / 74 (n=121) | 91 / 72.6 / 53 (n=173) |
| Guitar-TECHS val (real) | t1b | 62 / 100.0 / 35 (n=266) | - | - |
| Guitar-TECHS val (real) | t1c | 67 / 100.0 / 42 (n=266) | - | - |
| Guitar-TECHS val (real) | t1d | 67 / 100.0 / 40 (n=266) | - | - |
