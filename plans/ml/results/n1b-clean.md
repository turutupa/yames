# n1b-clean against Basic Pitch

Through the production path (`tools/ml/scripts/final_eval.sh n1b-clean`). A cell is the shipped model's
number; where the candidate's differs it reads **shipped>candidate**. Percent of notes.

## Fast bench (synthetic guitar, per technique and capture chain)

| what | kind | n | all | di | di_gain | laptop_mic | laptop_noisy | laptop_reverb | phone_agc | phone_mic |
|---|---|---|---|---|---|---|---|---|---|---|
| confirmed | bend | 63 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | bend_release | 56 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | chord_tone | 168 | **57>99** | **67>100** | **25>100** | **62>100** | **62>100** | **50>100** | **58>96** | **71>100** |
| confirmed | hammer | 168 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | harmonic | 112 | **97>98** | 100 | 100 | 100 | **81>88** | 100 | 100 | 100 |
| confirmed | palm_mute | 280 | **95>100** | 100 | 100 | 100 | **95>100** | 100 | **88>100** | **85>100** |
| confirmed | picked | 1897 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | picked_16ths_160_220 | 2016 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| confirmed | pull | 168 | **98>99** | 100 | 100 | 100 | **88>100** | **100>96** | 100 | 100 |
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
| wrongly declined | pull | 168 | 1 | 0 | 0 | 0 | **4>0** | **0>4** | 0 | 0 |
| wrongly declined | slide_to | 28 | **4>0** | 0 | 0 | 0 | **25>0** | 0 | 0 | 0 |
| wrongly declined | sweep | 224 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | tap | 112 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| wrongly declined | vibrato | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note caught | all | 707 | **85>82** | **86>83** | **86>84** | **88>84** | **82>76** | **86>84** | **80>79** | **86>82** |
| left-out note caught | chord_tone | 42 | **33>2** | **33>0** | **33>0** | **17>0** | **50>17** | **33>0** | **33>0** | **33>0** |
| left-out note counted heard | all | 707 | **0>2** | 0 | 0 | 0 | **0>5** | 0 | **1>7** | **0>1** |
| left-out note counted heard | chord_tone | 42 | **2>26** | 0 | 0 | 0 | **0>83** | 0 | **17>83** | **0>17** |
| wrong pitch caught | all | 805 | 100 | 100 | 100 | 100 | **100>99** | 100 | 100 | 100 |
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
| dead chord tone counted heard | chord_tone | 14 | **0>21** | **0>50** | 0 | 0 | 0 | **0>50** | 0 | **0>50** |
| weak legato confirmed | hammer | 168 | **77>92** | 100 | 100 | **75>100** | **54>79** | **75>92** | **79>92** | **58>83** |
| weak legato confirmed | pull | 168 | **76>80** | 100 | 100 | **67>88** | **62>67** | 67 | **67>71** | 67 |
| weak legato confirmed | tap | 112 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |

## GuitarSet player 05 (real recordings, never trained on)

| what | kind | n | all | gs_mic_comp | gs_mic_solo | gs_pickup_comp | gs_pickup_solo |
|---|---|---|---|---|---|---|---|
| confirmed | chord_tone | 10504 | **83>89** | **82>88** | **74>69** | **84>90** | **77>72** |
| confirmed | picked | 6926 | 91 | 81 | 98 | 80 | 98 |
| wrongly declined | chord_tone | 10504 | 4 | 4 | **10>15** | 3 | **5>10** |
| wrongly declined | picked | 6926 | 3 | **6>5** | 1 | 5 | 1 |
| left-out note caught | all | 2466 | **88>90** | **83>88** | **85>88** | **88>91** | **95>96** |
| left-out note counted heard | all | 2466 | 1 | **1>0** | 1 | 1 | 1 |
| wrong pitch caught | all | 1144 | **98>99** | 98 | 99 | **98>99** | **98>99** |
| a wrong pitch counted right (verifier) | all | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (verifier) | picked | 1144 | 1 | **1>0** | 1 | **1>0** | 1 |
| a wrong pitch counted right (final grade) | all | 1144 | 1 | 0 | 1 | 0 | 1 |

## detect:check against the shipped baseline

```
1608 gated metrics against plans/detection/baselines/fast.json: 19 worse, 28 better, 0 missing
dead|all|chord_tone|verifier_yes: 0.0% -> 21.4% (n=14, tolerance 14.3%)
good|laptop_noisy|slide_to|verifier_scatter_ms: 0.0 ms -> 1.2 ms (n=4, tolerance 1.0 ms)
good|laptop_reverb|slide_to|verifier_scatter_ms: 1.2 ms -> 7.3 ms (n=4, tolerance 1.0 ms)
good|phone_agc|slide_to|verifier_scatter_ms: 2.5 ms -> 9.8 ms (n=4, tolerance 1.0 ms)
good|phone_mic|slide_to|verifier_scatter_ms: 0.0 ms -> 1.2 ms (n=4, tolerance 1.0 ms)
omitted|all|all|verifier_caught: 85.0% -> 81.9% (n=707, tolerance 2.0%)
omitted|all|chord_tone|verifier_caught: 33.3% -> 2.4% (n=42, tolerance 4.8%)
omitted|all|chord_tone|verifier_yes: 2.4% -> 26.2% (n=42, tolerance 4.8%)
omitted|all|sweep|verifier_caught: 42.9% -> 5.7% (n=35, tolerance 5.7%)
omitted|di|all|verifier_caught: 86.1% -> 83.2% (n=101, tolerance 2.0%)
omitted|laptop_mic|all|verifier_caught: 88.1% -> 84.2% (n=101, tolerance 2.0%)
omitted|laptop_mic|sweep|verifier_caught: 60.0% -> 0.0% (n=5, tolerance 40.0%)
omitted|laptop_noisy|all|verifier_caught: 82.2% -> 76.2% (n=101, tolerance 2.0%)
omitted|laptop_noisy|all|verifier_yes: 0.0% -> 5.0% (n=101, tolerance 2.0%)
omitted|laptop_noisy|chord_tone|verifier_yes: 0.0% -> 83.3% (n=6, tolerance 33.3%)
omitted|phone_agc|all|verifier_yes: 1.0% -> 6.9% (n=101, tolerance 2.0%)
omitted|phone_agc|chord_tone|verifier_yes: 16.7% -> 83.3% (n=6, tolerance 33.3%)
omitted|phone_mic|all|verifier_caught: 86.1% -> 82.2% (n=101, tolerance 2.0%)
omitted|phone_mic|sweep|verifier_caught: 100.0% -> 20.0% (n=5, tolerance 40.0%)
```
