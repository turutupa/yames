# n1b-p1 against Basic Pitch

Through the production path (`tools/ml/scripts/final_eval.sh n1b-p1`). A cell is the shipped model's
number; where the candidate's differs it reads **shipped>candidate**. Percent of notes.

## Fast bench (synthetic guitar, per technique and capture chain)

| what | kind | n | all | di | di_gain | laptop_mic | laptop_noisy | laptop_reverb | phone_agc | phone_mic |
|---|---|---|---|---|---|---|---|---|---|---|
| confirmed | bend | 63 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | bend_release | 56 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | chord_tone | 168 | **57>99** | **67>100** | **25>96** | **62>100** | **62>100** | **50>100** | **58>100** | **71>100** |
| confirmed | hammer | 168 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | harmonic | 112 | **97>96** | 100 | 100 | 100 | 81 | 100 | **100>94** | 100 |
| confirmed | palm_mute | 280 | **95>100** | 100 | 100 | 100 | **95>100** | 100 | **88>100** | **85>100** |
| confirmed | picked | 1897 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | picked_16ths_160_220 | 2016 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | pull | 168 | 98 | 100 | 100 | 100 | **88>92** | **100>92** | 100 | 100 |
| confirmed | slide_to | 28 | **75>100** | 100 | 100 | 100 | **25>100** | 100 | **75>100** | **25>100** |
| confirmed | sweep | 224 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | vibrato | 7 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| wrongly declined | bend | 63 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | bend_release | 56 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | chord_tone | 168 | **6>0** | **12>0** | **21>0** | 0 | **4>0** | 0 | **4>0** | 0 |
| wrongly declined | hammer | 168 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | harmonic | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | palm_mute | 280 | **2>0** | 0 | 0 | 0 | 0 | 0 | **8>0** | **10>0** |
| wrongly declined | picked | 1897 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | picked_16ths_160_220 | 2016 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | pull | 168 | 1 | 0 | 0 | 0 | **4>0** | **0>8** | 0 | 0 |
| wrongly declined | slide_to | 28 | **4>0** | 0 | 0 | 0 | **25>0** | 0 | 0 | 0 |
| wrongly declined | sweep | 224 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | tap | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | vibrato | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note caught | all | 707 | **85>84** | **86>83** | **86>84** | **88>84** | **82>79** | **86>84** | **80>85** | **86>85** |
| left-out note caught | chord_tone | 42 | **33>5** | **33>0** | **33>0** | **17>0** | **50>17** | **33>0** | **33>17** | **33>0** |
| left-out note counted heard | all | 707 | **0>2** | 0 | 0 | 0 | **0>4** | 0 | **1>6** | **0>2** |
| left-out note counted heard | chord_tone | 42 | **2>26** | 0 | 0 | 0 | **0>67** | 0 | **17>83** | **0>33** |
| wrong pitch caught | all | 805 | 100 | 100 | 100 | **100>99** | **100>99** | 100 | **100>99** | 100 |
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
| dead chord tone counted heard | chord_tone | 14 | **0>29** | **0>50** | 0 | **0>50** | 0 | **0>50** | 0 | **0>50** |
| weak legato confirmed | hammer | 168 | **77>90** | 100 | 100 | **75>100** | **54>71** | **75>88** | **79>88** | **58>83** |
| weak legato confirmed | pull | 168 | **76>78** | 100 | 100 | **67>79** | **62>67** | 67 | 67 | 67 |
| weak legato confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |

## GuitarSet player 05 (real recordings, never trained on)

| what | kind | n | all | gs_mic_comp | gs_mic_solo | gs_pickup_comp | gs_pickup_solo |
|---|---|---|---|---|---|---|---|
| confirmed | chord_tone | 10504 | **83>84** | **82>83** | **74>69** | **84>86** | **77>69** |
| confirmed | picked | 6926 | **91>90** | **81>79** | **98>97** | **80>79** | **98>97** |
| wrongly declined | chord_tone | 10504 | **4>5** | **4>6** | **10>13** | **3>5** | **5>13** |
| wrongly declined | picked | 6926 | 3 | **6>7** | 1 | **5>6** | 1 |
| left-out note caught | all | 2466 | 88 | **83>85** | **85>86** | 88 | 95 |
| left-out note counted heard | all | 2466 | 1 | **1>0** | 1 | 1 | 1 |
| wrong pitch caught | all | 1144 | 98 | **98>97** | 99 | 98 | **98>99** |
| a wrong pitch counted right (verifier) | all | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (verifier) | picked | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (final grade) | all | 1144 | **1>0** | 0 | 1 | 0 | 1 |

## detect:check against the shipped baseline

```
1608 gated metrics against plans/detection/baselines/fast.json: 19 worse, 31 better, 0 missing
dead|all|chord_tone|verifier_yes: 0.0% -> 28.6% (n=14, tolerance 14.3%)
good|laptop_noisy|slide_to|verifier_scatter_ms: 0.0 ms -> 1.2 ms (n=4, tolerance 1.0 ms)
good|laptop_reverb|pull|final_right: 91.7% -> 83.3% (n=24, tolerance 8.3%)
good|laptop_reverb|slide_to|verifier_scatter_ms: 1.2 ms -> 7.3 ms (n=4, tolerance 1.0 ms)
good|phone_mic|slide_to|verifier_scatter_ms: 0.0 ms -> 7.7 ms (n=4, tolerance 1.0 ms)
omitted|all|chord_tone|verifier_caught: 33.3% -> 4.8% (n=42, tolerance 4.8%)
omitted|all|chord_tone|verifier_yes: 2.4% -> 26.2% (n=42, tolerance 4.8%)
omitted|all|sweep|verifier_caught: 42.9% -> 14.3% (n=35, tolerance 5.7%)
omitted|di|all|verifier_caught: 86.1% -> 83.2% (n=101, tolerance 2.0%)
omitted|laptop_mic|all|verifier_caught: 88.1% -> 84.2% (n=101, tolerance 2.0%)
omitted|laptop_mic|sweep|verifier_caught: 60.0% -> 0.0% (n=5, tolerance 40.0%)
omitted|laptop_noisy|all|verifier_caught: 82.2% -> 79.2% (n=101, tolerance 2.0%)
omitted|laptop_noisy|all|verifier_yes: 0.0% -> 4.0% (n=101, tolerance 2.0%)
omitted|laptop_noisy|chord_tone|verifier_yes: 0.0% -> 66.7% (n=6, tolerance 33.3%)
omitted|phone_agc|all|verifier_yes: 1.0% -> 5.9% (n=101, tolerance 2.0%)
omitted|phone_agc|chord_tone|verifier_yes: 16.7% -> 83.3% (n=6, tolerance 33.3%)
omitted|phone_mic|sweep|verifier_caught: 100.0% -> 40.0% (n=5, tolerance 40.0%)
wrong|all|harmonic|final_caught: 100.0% -> 85.7% (n=21, tolerance 9.5%)
wrong|all|harmonic|verifier_caught: 100.0% -> 85.7% (n=21, tolerance 9.5%)
```
