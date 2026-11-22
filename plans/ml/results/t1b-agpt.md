# t1b on AG-PT-set (acoustic steel-string, built-in pickups)

AG-PT-set, Stefani & Turchet, Zenodo 10159492 (CC BY 4.0). Domain T1 never saw: it was trained on synthetic, Guitar-TECHS electric and EG-IPT electric. Labelled onsets only; Pick Near Bridge + Pick Over the Soundhole -> picked, Palm Mute -> palm_mute, Natural Harmonics -> harmonic; percussive hits skipped. No legato is labelled in this set. 48 kHz -> 22,050 Hz (resample_poly 147/320), window 1014 samples before the onset. Run took 91 s.

Players: 0 = DomSte (D. Stefani), 1 = LucTur (L. Turchet), 2 = LucFra, 3 = GiaFer, 4 = DavRos, 8 = thobor, 10 = MicRos.

### Player 0 (DomSte (D. Stefani)): accuracy 79.7%; at p >= 0.9 it answers 34% of onsets, 95.7% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2071 | 92 | 95.6 | 1001 | 46 |
| palm_mute | 1173 | 56 | 100.0 | 64 | 9 |
| harmonic | 162 | 96 | 93.5 | 77 | 44 |

Picked played, called legato at p >= 0.9: 0 of 2071 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 46%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1908 | 8 | 0 | 0 | 0 | 77 | 78 |
| palm_mute | 141 | 0 | 0 | 0 | 0 | 652 | 380 |
| harmonic | 1 | 2 | 1 | 0 | 2 | 1 | 155 |

### Player 1 (LucTur (L. Turchet)): accuracy 87.8%; at p >= 0.9 it answers 41% of onsets, 97.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 4095 | 94 | 100.0 | 2089 | 51 |
| hammer | 0 | 0 | 0.0 | 3 | 0 |
| palm_mute | 2044 | 78 | 98.9 | 364 | 20 |
| harmonic | 532 | 78 | 81.9 | 287 | 45 |

Picked played, called legato at p >= 0.9: 0 of 4095 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 51%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 3853 | 44 | 13 | 0 | 2 | 81 | 102 |
| palm_mute | 46 | 1 | 0 | 0 | 0 | 1585 | 412 |
| harmonic | 26 | 41 | 1 | 0 | 0 | 48 | 416 |

### Player 2 (LucFra): accuracy 70.8%; at p >= 0.9 it answers 29% of onsets, 91.0% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 85 | 89.6 | 835 | 33 |
| hammer | 0 | 0 | 0.0 | 1 | 0 |
| slide | 0 | 0 | 0.0 | 1 | 0 |
| palm_mute | 1137 | 39 | 100.0 | 82 | 15 |
| harmonic | 162 | 97 | 96.4 | 112 | 67 |

Picked played, called legato at p >= 0.9: 2 of 2268 (0.09%; hammer 1, pull 0, slide 1, tap 0). Picked played, called picked at p >= 0.9: 33%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1927 | 105 | 5 | 1 | 2 | 92 | 136 |
| palm_mute | 516 | 34 | 0 | 0 | 4 | 440 | 143 |
| harmonic | 2 | 3 | 0 | 0 | 0 | 0 | 157 |

### Player 3 (GiaFer): accuracy 88.5%; at p >= 0.9 it answers 41% of onsets, 99.3% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 93 | 99.9 | 1228 | 54 |
| palm_mute | 1134 | 81 | 99.5 | 186 | 17 |
| harmonic | 162 | 71 | 85.5 | 55 | 30 |

Picked played, called legato at p >= 0.9: 0 of 2268 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 54%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2117 | 10 | 0 | 0 | 0 | 88 | 53 |
| palm_mute | 27 | 1 | 0 | 0 | 1 | 921 | 184 |
| harmonic | 34 | 7 | 0 | 0 | 0 | 6 | 115 |

### Player 4 (DavRos): accuracy 75.2%; at p >= 0.9 it answers 25% of onsets, 93.5% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2358 | 74 | 96.7 | 666 | 29 |
| palm_mute | 1188 | 77 | 97.9 | 144 | 14 |
| harmonic | 162 | 88 | 70.6 | 119 | 52 |

Picked played, called legato at p >= 0.9: 0 of 2358 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 27%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1736 | 37 | 8 | 0 | 0 | 193 | 384 |
| palm_mute | 166 | 28 | 0 | 0 | 0 | 910 | 84 |
| harmonic | 9 | 10 | 0 | 0 | 0 | 0 | 143 |

### Player 8 (thobor): accuracy 86.5%; at p >= 0.9 it answers 44% of onsets, 100.0% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 96 | 73 | 100.0 | 34 | 35 |
| palm_mute | 48 | 100 | 100.0 | 15 | 31 |
| harmonic | 48 | 100 | 100.0 | 36 | 75 |

Picked played, called legato at p >= 0.9: 0 of 96 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 35%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 70 | 0 | 0 | 0 | 0 | 15 | 11 |
| palm_mute | 0 | 0 | 0 | 0 | 0 | 48 | 0 |
| harmonic | 0 | 0 | 0 | 0 | 0 | 0 | 48 |

### Player 10 (MicRos): accuracy 86.0%; at p >= 0.9 it answers 52% of onsets, 98.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 1728 | 92 | 98.3 | 1078 | 61 |
| palm_mute | 864 | 62 | 100.0 | 83 | 12 |
| harmonic | 864 | 97 | 99.5 | 620 | 71 |

Picked played, called legato at p >= 0.9: 0 of 1728 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 61%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1596 | 0 | 0 | 0 | 0 | 68 | 64 |
| palm_mute | 222 | 0 | 0 | 0 | 0 | 535 | 107 |
| harmonic | 21 | 0 | 0 | 0 | 0 | 2 | 841 |

### Pooled, all players: accuracy 82.1%; at p >= 0.9 it answers 37% of onsets, 96.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 14884 | 89 | 97.5 | 6931 | 46 |
| hammer | 0 | 0 | 0.0 | 4 | 0 |
| slide | 0 | 0 | 0.0 | 1 | 0 |
| palm_mute | 7588 | 67 | 99.1 | 938 | 15 |
| harmonic | 2092 | 90 | 91.8 | 1306 | 58 |

Picked played, called legato at p >= 0.9: 2 of 14884 (0.01%; hammer 1, pull 0, slide 1, tap 0). Picked played, called picked at p >= 0.9: 45%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 13207 | 204 | 26 | 1 | 4 | 614 | 828 |
| palm_mute | 1118 | 64 | 0 | 0 | 5 | 5091 | 1310 |
| harmonic | 93 | 63 | 2 | 0 | 2 | 57 | 1875 |

### Picked by pick position and every class by intensity (pooled): recall / called legato at p >= 0.9

| subset | n | recall | p >= 0.9 covers | picked called legato at p >= 0.9 |
|---|---|---|---|---|
| Natural Harmonics | 2092 | 90 | 58 | - |
| Palm Mute | 7588 | 67 | 15 | - |
| Pick Near Bridge | 7227 | 82 | 30 | 2 (0.03%) |
| Pick Over the Soundhole | 7657 | 95 | 61 | 0 (0.00%) |
| harmonic / forte | 666 | 89 | 59 | - |
| harmonic / mezzoforte | 762 | 94 | 62 | - |
| harmonic / piano | 664 | 85 | 51 | - |
| palm_mute / forte | 2517 | 62 | 12 | - |
| palm_mute / mezzoforte | 2547 | 69 | 18 | - |
| palm_mute / piano | 2524 | 70 | 16 | - |
| picked / forte | 4903 | 86 | 39 | 1 (0.02%) |
| picked / mezzoforte | 5094 | 89 | 50 | 1 (0.02%) |
| picked / piano | 4887 | 91 | 48 | 0 (0.00%) |

## EXPLORATORY, NOT SCORED: the Hammer-on takes

These takes have no onset labels. Onsets come from librosa.onset.onset_detect(backtrack=True) on the 22,050 Hz audio, so they include the picked note that starts each hammer-on gesture as well as the hammered note (and any detector errors). A share of 'picked' is therefore expected; this shows what T1 says, not whether it is right.

| player | onsets | picked (p>=0.9) | hammer (p>=0.9) | pull (p>=0.9) | slide (p>=0.9) | tap (p>=0.9) | palm_mute (p>=0.9) | harmonic (p>=0.9) | answered | argmax hammer |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 DomSte (D. Stefani) | 2442 | 15.9% | 1.8% | 1.1% | 0.3% | 0.0% | 0.1% | 0.0% | 19% | 23.7% |
| 2 LucFra | 3312 | 17.8% | 4.3% | 0.4% | 0.2% | 0.0% | 0.2% | 0.0% | 23% | 23.9% |
| 3 GiaFer | 2935 | 19.0% | 6.1% | 0.1% | 0.3% | 0.0% | 0.3% | 0.1% | 26% | 24.1% |
| 4 DavRos | 2147 | 16.5% | 2.5% | 0.1% | 0.9% | 0.0% | 0.1% | 0.0% | 20% | 24.7% |
| pooled  | 10836 | 17.5% | 3.9% | 0.4% | 0.4% | 0.0% | 0.2% | 0.0% | 22% | 24.1% |

74 Hammer-on takes.
