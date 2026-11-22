# n1a against Basic Pitch

Through the production path (`tools/ml/scripts/final_eval.sh n1a`). A cell is the shipped model's
number; where the candidate's differs it reads **shipped>candidate**. Percent of notes.

## Fast bench (synthetic guitar, per technique and capture chain)

| what | kind | n | all | di | di_gain | laptop_mic | laptop_noisy | laptop_reverb | phone_agc | phone_mic |
|---|---|---|---|---|---|---|---|---|---|---|
| confirmed | bend | 63 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | bend_release | 56 | **100>98** | 100 | **100>88** | 100 | 100 | 100 | 100 | 100 |
| confirmed | chord_tone | 168 | **57>96** | **67>100** | **25>92** | **62>100** | **62>96** | **50>96** | **58>96** | **71>96** |
| confirmed | hammer | 168 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | harmonic | 112 | 97 | **100>94** | 100 | 100 | **81>88** | 100 | 100 | 100 |
| confirmed | palm_mute | 280 | **95>99** | 100 | 100 | 100 | **95>100** | 100 | **88>95** | **85>98** |
| confirmed | picked | 1897 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | picked_16ths_160_220 | 2016 | **100>99** | 100 | 100 | 100 | **100>99** | **100>98** | 100 | **100>99** |
| confirmed | pull | 168 | **98>95** | 100 | 100 | 100 | **88>83** | **100>92** | 100 | **100>92** |
| confirmed | slide_to | 28 | **75>100** | 100 | 100 | 100 | **25>100** | 100 | **75>100** | **25>100** |
| confirmed | sweep | 224 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | vibrato | 7 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| wrongly declined | bend | 63 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | bend_release | 56 | **0>2** | 0 | **0>12** | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | chord_tone | 168 | **6>2** | **12>0** | **21>0** | 0 | 4 | **0>4** | 4 | 0 |
| wrongly declined | hammer | 168 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | harmonic | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | palm_mute | 280 | **2>1** | 0 | 0 | 0 | 0 | 0 | **8>5** | **10>2** |
| wrongly declined | picked | 1897 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | picked_16ths_160_220 | 2016 | **0>1** | 0 | 0 | 0 | **0>1** | **0>2** | 0 | **0>1** |
| wrongly declined | pull | 168 | 1 | 0 | 0 | 0 | **4>0** | **0>8** | 0 | 0 |
| wrongly declined | slide_to | 28 | **4>0** | 0 | 0 | 0 | **25>0** | 0 | 0 | 0 |
| wrongly declined | sweep | 224 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | tap | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | vibrato | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note caught | all | 707 | **85>84** | 86 | 86 | **88>85** | **82>78** | **86>85** | **80>82** | **86>84** |
| left-out note caught | chord_tone | 42 | **33>24** | 33 | 33 | 17 | **50>33** | **33>17** | **33>17** | **33>17** |
| left-out note counted heard | all | 707 | **0>1** | 0 | 0 | 0 | **0>4** | 0 | **1>5** | **0>1** |
| left-out note counted heard | chord_tone | 42 | **2>24** | 0 | 0 | 0 | **0>67** | 0 | **17>83** | **0>17** |
| wrong pitch caught | all | 805 | **100>99** | **100>99** | 100 | **100>99** | **100>99** | 100 | **100>99** | **100>99** |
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
| dead chord tone counted heard | chord_tone | 14 | **0>7** | **0>50** | 0 | 0 | 0 | 0 | 0 | 0 |
| weak legato confirmed | hammer | 168 | **77>83** | 100 | 100 | **75>92** | **54>58** | **75>83** | **79>83** | **58>62** |
| weak legato confirmed | pull | 168 | 76 | 100 | 100 | 67 | **62>67** | 67 | 67 | 67 |
| weak legato confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |

## GuitarSet player 05 (real recordings, never trained on)

| what | kind | n | all | gs_mic_comp | gs_mic_solo | gs_pickup_comp | gs_pickup_solo |
|---|---|---|---|---|---|---|---|
| confirmed | chord_tone | 10504 | **83>88** | **82>88** | **74>62** | **84>89** | **77>69** |
| confirmed | picked | 6926 | 91 | **81>80** | **98>97** | **80>79** | **98>97** |
| wrongly declined | chord_tone | 10504 | **4>5** | **4>5** | **10>21** | **3>4** | **5>21** |
| wrongly declined | picked | 6926 | 3 | 6 | 1 | **5>6** | 1 |
| left-out note caught | all | 2466 | **88>90** | **83>87** | **85>88** | **88>90** | 95 |
| left-out note counted heard | all | 2466 | 1 | **1>0** | 1 | **1>0** | 1 |
| wrong pitch caught | all | 1144 | 98 | **98>97** | 99 | **98>97** | **98>99** |
| a wrong pitch counted right (verifier) | all | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (verifier) | picked | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (final grade) | all | 1144 | 1 | 0 | 1 | 0 | 1 |

## detect:check against the shipped baseline

```
1608 gated metrics against plans/detection/baselines/fast.json: 20 worse, 25 better, 0 missing
good|all|pull|verifier_yes: 98.2% -> 95.2% (n=168, tolerance 2.0%)
good|laptop_noisy|slide_to|verifier_scatter_ms: 0.0 ms -> 2.1 ms (n=4, tolerance 1.0 ms)
good|laptop_reverb|pull|final_right: 91.7% -> 83.3% (n=24, tolerance 8.3%)
good|laptop_reverb|slide_to|verifier_scatter_ms: 1.2 ms -> 8.9 ms (n=4, tolerance 1.0 ms)
good|phone_mic|slide_to|verifier_scatter_ms: 0.0 ms -> 2.1 ms (n=4, tolerance 1.0 ms)
omitted|all|chord_tone|verifier_caught: 33.3% -> 23.8% (n=42, tolerance 4.8%)
omitted|all|chord_tone|verifier_yes: 2.4% -> 23.8% (n=42, tolerance 4.8%)
omitted|all|palm_mute|verifier_caught: 40.8% -> 36.7% (n=49, tolerance 4.1%)
omitted|all|sweep|verifier_caught: 42.9% -> 11.4% (n=35, tolerance 5.7%)
omitted|laptop_mic|all|verifier_caught: 88.1% -> 85.1% (n=101, tolerance 2.0%)
omitted|laptop_mic|sweep|verifier_caught: 60.0% -> 0.0% (n=5, tolerance 40.0%)
omitted|laptop_noisy|all|verifier_caught: 82.2% -> 78.2% (n=101, tolerance 2.0%)
omitted|laptop_noisy|all|verifier_yes: 0.0% -> 4.0% (n=101, tolerance 2.0%)
omitted|laptop_noisy|chord_tone|verifier_yes: 0.0% -> 66.7% (n=6, tolerance 33.3%)
omitted|laptop_noisy|sweep|verifier_caught: 60.0% -> 0.0% (n=5, tolerance 40.0%)
omitted|phone_agc|all|verifier_yes: 1.0% -> 5.0% (n=101, tolerance 2.0%)
omitted|phone_agc|chord_tone|verifier_yes: 16.7% -> 83.3% (n=6, tolerance 33.3%)
omitted|phone_mic|sweep|verifier_caught: 100.0% -> 40.0% (n=5, tolerance 40.0%)
wrong|all|harmonic|final_caught: 100.0% -> 76.2% (n=21, tolerance 9.5%)
wrong|all|harmonic|verifier_caught: 100.0% -> 76.2% (n=21, tolerance 9.5%)
```
