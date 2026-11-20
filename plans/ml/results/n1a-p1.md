# n1a-p1 against Basic Pitch

Through the production path (`tools/ml/scripts/final_eval.sh n1a-p1`). A cell is the shipped model's
number; where the candidate's differs it reads **shipped>candidate**. Percent of notes.

## Fast bench (synthetic guitar, per technique and capture chain)

| what | kind | n | all | di | di_gain | laptop_mic | laptop_noisy | laptop_reverb | phone_agc | phone_mic |
|---|---|---|---|---|---|---|---|---|---|---|
| confirmed | bend | 63 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | bend_release | 56 | **100>98** | 100 | **100>88** | 100 | 100 | 100 | 100 | 100 |
| confirmed | chord_tone | 168 | **57>93** | **67>100** | **25>79** | **62>96** | **62>96** | **50>92** | **58>96** | **71>96** |
| confirmed | hammer | 168 | **100>98** | 100 | 100 | 100 | **100>92** | 100 | **100>96** | 100 |
| confirmed | harmonic | 112 | **97>90** | **100>94** | 100 | **100>88** | **81>75** | 100 | **100>94** | **100>81** |
| confirmed | palm_mute | 280 | **95>97** | 100 | 100 | 100 | **95>98** | 100 | **88>90** | **85>92** |
| confirmed | picked | 1897 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | picked_16ths_160_220 | 2016 | **100>98** | 100 | 100 | 100 | **100>98** | **100>92** | **100>97** | **100>96** |
| confirmed | pull | 168 | **98>88** | 100 | 100 | 100 | **88>71** | **100>79** | **100>88** | **100>79** |
| confirmed | slide_to | 28 | **75>86** | 100 | 100 | 100 | 25 | 100 | **75>100** | **25>75** |
| confirmed | sweep | 224 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | vibrato | 7 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| wrongly declined | bend | 63 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | bend_release | 56 | **0>2** | 0 | **0>12** | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | chord_tone | 168 | **6>4** | **12>0** | **21>8** | 0 | 4 | **0>4** | 4 | **0>4** |
| wrongly declined | hammer | 168 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | harmonic | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | palm_mute | 280 | 2 | 0 | 0 | 0 | **0>2** | 0 | 8 | **10>5** |
| wrongly declined | picked | 1897 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | picked_16ths_160_220 | 2016 | **0>1** | 0 | 0 | 0 | **0>1** | **0>5** | **0>2** | **0>1** |
| wrongly declined | pull | 168 | **1>3** | 0 | 0 | 0 | 4 | **0>17** | 0 | 0 |
| wrongly declined | slide_to | 28 | **4>0** | 0 | 0 | 0 | **25>0** | 0 | 0 | 0 |
| wrongly declined | sweep | 224 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | tap | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | vibrato | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note caught | all | 707 | 85 | 86 | 86 | **88>87** | **82>80** | **86>85** | **80>81** | 86 |
| left-out note caught | chord_tone | 42 | **33>24** | 33 | 33 | 17 | **50>33** | **33>17** | **33>17** | **33>17** |
| left-out note counted heard | all | 707 | **0>1** | 0 | 0 | 0 | **0>3** | 0 | **1>3** | 0 |
| left-out note counted heard | chord_tone | 42 | **2>14** | 0 | 0 | 0 | **0>50** | 0 | **17>50** | 0 |
| wrong pitch caught | all | 805 | **100>99** | **100>99** | 100 | **100>99** | **100>97** | 100 | **100>98** | **100>99** |
| a wrong pitch counted right (verifier) | all | 805 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | chord_tone | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | hammer | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | harmonic | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | palm_mute | 56 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | picked | 196 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | picked_16ths_160_220 | 406 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | pull | 28 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | slide_to | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | sweep | 49 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (verifier) | tap | 21 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| a wrong pitch counted right (final grade) | all | 798 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| dead chord tone counted heard | chord_tone | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| weak legato confirmed | hammer | 168 | **77>69** | 100 | 100 | **75>79** | **54>38** | **75>58** | **79>58** | **58>50** |
| weak legato confirmed | pull | 168 | **76>74** | 100 | 100 | 67 | **62>54** | 67 | 67 | **67>62** |
| weak legato confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |

## GuitarSet player 05 (real recordings, never trained on)

| what | kind | n | all | gs_mic_comp | gs_mic_solo | gs_pickup_comp | gs_pickup_solo |
|---|---|---|---|---|---|---|---|
| confirmed | chord_tone | 10504 | **83>84** | 82 | **74>62** | **84>86** | **77>69** |
| confirmed | picked | 6926 | **91>90** | **81>79** | **98>97** | **80>79** | **98>97** |
| wrongly declined | chord_tone | 10504 | **4>6** | **4>7** | **10>21** | **3>5** | **5>21** |
| wrongly declined | picked | 6926 | 3 | **6>7** | 1 | **5>6** | 1 |
| left-out note caught | all | 2466 | 88 | **83>84** | 85 | 88 | 95 |
| left-out note counted heard | all | 2466 | 1 | **1>0** | 1 | **1>0** | 1 |
| wrong pitch caught | all | 1144 | 98 | **98>97** | 99 | **98>97** | **98>99** |
| a wrong pitch counted right (verifier) | all | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (verifier) | picked | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (final grade) | all | 1144 | **1>0** | 0 | 1 | 0 | 1 |

## detect:check against the shipped baseline

```
1608 gated metrics against plans/detection/baselines/fast.json: 35 worse, 15 better, 0 missing
good|all|harmonic|final_right: 97.3% -> 91.1% (n=112, tolerance 2.0%)
good|all|harmonic|verifier_yes: 97.3% -> 90.2% (n=112, tolerance 2.0%)
good|all|picked_16ths_160_220|verifier_yes: 100.0% -> 97.6% (n=2016, tolerance 2.0%)
good|all|pull|final_right: 86.3% -> 82.7% (n=168, tolerance 2.0%)
good|all|pull|verifier_no: 0.6% -> 3.0% (n=168, tolerance 2.0%)
good|all|pull|verifier_yes: 98.2% -> 88.1% (n=168, tolerance 2.0%)
good|laptop_noisy|picked_16ths_160_220|verifier_yes: 100.0% -> 97.9% (n=288, tolerance 2.0%)
good|laptop_noisy|pull|verifier_yes: 87.5% -> 70.8% (n=24, tolerance 8.3%)
good|laptop_reverb|picked_16ths_160_220|final_right: 100.0% -> 93.4% (n=288, tolerance 2.0%)
good|laptop_reverb|picked_16ths_160_220|final_wrong: 0.0% -> 3.8% (n=288, tolerance 2.0%)
good|laptop_reverb|picked_16ths_160_220|verifier_no: 0.0% -> 4.5% (n=288, tolerance 2.0%)
good|laptop_reverb|picked_16ths_160_220|verifier_yes: 100.0% -> 92.4% (n=288, tolerance 2.0%)
good|laptop_reverb|pull|final_right: 91.7% -> 75.0% (n=24, tolerance 8.3%)
good|laptop_reverb|pull|verifier_no: 0.0% -> 16.7% (n=24, tolerance 8.3%)
good|laptop_reverb|pull|verifier_yes: 100.0% -> 79.2% (n=24, tolerance 8.3%)
good|laptop_reverb|slide_to|verifier_scatter_ms: 1.2 ms -> 7.7 ms (n=4, tolerance 1.0 ms)
good|phone_agc|picked_16ths_160_220|final_right: 99.0% -> 96.5% (n=288, tolerance 2.0%)
good|phone_agc|picked_16ths_160_220|verifier_yes: 100.0% -> 96.9% (n=288, tolerance 2.0%)
good|phone_agc|pull|verifier_yes: 100.0% -> 87.5% (n=24, tolerance 8.3%)
good|phone_agc|slide_to|verifier_scatter_ms: 2.5 ms -> 7.7 ms (n=4, tolerance 1.0 ms)
good|phone_mic|harmonic|final_right: 100.0% -> 81.2% (n=16, tolerance 12.5%)
good|phone_mic|harmonic|verifier_yes: 100.0% -> 81.2% (n=16, tolerance 12.5%)
good|phone_mic|picked_16ths_160_220|verifier_yes: 100.0% -> 96.2% (n=288, tolerance 2.0%)
good|phone_mic|pull|verifier_yes: 100.0% -> 79.2% (n=24, tolerance 8.3%)
good|phone_mic|slide_to|verifier_scatter_ms: 0.0 ms -> 15.3 ms (n=3, tolerance 1.0 ms)
omitted|all|chord_tone|verifier_caught: 33.3% -> 23.8% (n=42, tolerance 4.8%)
omitted|all|chord_tone|verifier_yes: 2.4% -> 14.3% (n=42, tolerance 4.8%)
omitted|all|palm_mute|verifier_caught: 40.8% -> 36.7% (n=49, tolerance 4.1%)
omitted|all|sweep|verifier_caught: 42.9% -> 37.1% (n=35, tolerance 5.7%)
omitted|laptop_noisy|all|verifier_yes: 0.0% -> 3.0% (n=101, tolerance 2.0%)
omitted|laptop_noisy|chord_tone|verifier_yes: 0.0% -> 50.0% (n=6, tolerance 33.3%)
wrong|all|harmonic|final_caught: 100.0% -> 66.7% (n=21, tolerance 9.5%)
wrong|all|harmonic|verifier_caught: 100.0% -> 66.7% (n=21, tolerance 9.5%)
wrong|laptop_noisy|all|final_caught: 95.6% -> 93.0% (n=114, tolerance 2.0%)
wrong|laptop_noisy|all|verifier_caught: 100.0% -> 97.4% (n=115, tolerance 2.0%)
```
