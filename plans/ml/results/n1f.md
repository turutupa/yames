# n1f, n1g, n1h against Basic Pitch and n1b-clean (leg 5, 2026-11-20)

All rows measured with the merged revamp verifier (3deffd59c9) the same evening: BP `.detect-bench/l5-base-bp` + `l5-gs05-bp`, n1b-clean `l5-n1b-clean-check` + `l5-gs05-n1bc`, the rest `<run>-final` + `gs05-<run>-final`.

| | n | BP | n1b-clean | n1f | n1g | n1h |
|---|---|---|---|---|---|---|
| left-out note caught | 707 | 86 | 92 | 92 | 92 | 92 |
| left-out chord tone caught | 42 | 38 | 45 | 52 | 50 | 43 |
| left-out sweep note caught | 35 | 51 | 83 | 80 | 80 | 74 |
| left-out palm-muted note caught | 49 | 41 | 92 | 92 | 90 | 94 |
| **left-out note counted heard** | 707 | 0 | 0 | 0 | 0 | 0 |
| **left-out chord tone counted heard** | 42 | 0 | 0 | 0 | 0 | 0 |
| **dead chord tone counted heard** | 14 | 0 | 0 | 0 | 21 | 7 |
| chord tones confirmed | 168 | 57 | 99 | 94 | 98 | 94 |
| slid-to notes confirmed | 28 | 75 | 100 | 100 | 100 | 100 |
| picked confirmed | 1897 | 100 | 100 | 100 | 100 | 100 |
| **a wrong pitch counted right** (verifier) | 805 | 0 | 0 | 0 | 0 | 0 |
| **a wrong pitch counted right** (final grade) | 798 | 0 | 0 | 0 | 0 | 0 |
| key/chord engine, DI strummed, inside precision | 350/423/442/461 | 98.9 | 96.5 | 100.0 | 100.0 | 100.0 |

GuitarSet player 05, held out, pooled (%):

| | n | BP | n1b-clean | n1f | n1g | n1h |
|---|---|---|---|---|---|---|
| picked confirmed | 6926 | 91.0 | 90.9 | 90.8 | 90.8 | 90.9 |
| picked wrongly declined | 6926 | 2.5 | 2.6 | 2.6 | 2.6 | 2.5 |
| chord tones confirmed | 10504 | 82.7 | 88.3 | 87.8 | 88.8 | 87.5 |
| chord tones wrongly declined | 10504 | 3.9 | 3.7 | 4.5 | 3.6 | 4.1 |
| left-out note caught | 2466 | 87.6 | 90.5 | 90.3 | 90.2 | 90.0 |
| **left-out note counted heard** | 2466 | 0.9 | 0.7 | 0.6 | 0.6 | 0.6 |
| **a wrong pitch counted right** (verifier) | 1144 | 1.0 | 0.5 | 0.4 | 0.4 | 0.6 |


GuitarSet player 05, chord tones wrongly declined per chain (%): BP / n1b-clean / n1f

| chain | n | BP | n1b-clean | n1f |
|---|---|---|---|---|
| all | 10504 | 3.9 | 3.7 | 4.5 |
| mic, comping | 5213 | 4.3 | 4.2 | 5.1 |
| pickup, comping | 5213 | 3.4 | 3.1 | 3.7 |
| mic, solo | 39 | 10.3 | 15.4 | 15.4 |
| pickup, solo | 39 | 5.1 | 10.3 | 12.8 |

detect:check (1653 gated, 51 timing cells advisory): n1b-clean 1 worse (the octave-ghost cell), n1f 0 worse / 72 better, n1g 2 worse (dead chord tone counted heard 0 to 21%, n=14; pooled slide timing 16.6 to 18.5 ms, n=21), n1h 0 worse / 70 better (dead chord tone 0 to 7%, inside tolerance).
