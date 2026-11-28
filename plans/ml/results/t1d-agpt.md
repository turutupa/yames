# t1b on AG-PT-set (acoustic steel-string, built-in pickups)

AG-PT-set, Stefani & Turchet, Zenodo 10159492 (CC BY 4.0). Domain T1 never saw: it was trained on synthetic, Guitar-TECHS electric and EG-IPT electric. Labelled onsets only; Pick Near Bridge + Pick Over the Soundhole -> picked, Palm Mute -> palm_mute, Natural Harmonics -> harmonic; percussive hits skipped. No legato is labelled in this set. 48 kHz -> 22,050 Hz (resample_poly 147/320), window 1014 samples before the onset. Run took 22 s.

Players: 0 = DomSte (D. Stefani), 1 = LucTur (L. Turchet), 2 = LucFra, 3 = GiaFer, 4 = DavRos, 8 = thobor, 10 = MicRos.

### Player 0 (DomSte (D. Stefani)): accuracy 86.8%; at p >= 0.9 it answers 42% of onsets, 96.9% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2071 | 96 | 96.5 | 1244 | 58 |
| palm_mute | 1173 | 71 | 99.4 | 156 | 17 |
| harmonic | 162 | 88 | 100.0 | 35 | 22 |

Picked played, called legato at p >= 0.9: 0 of 2071 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 58%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1980 | 0 | 0 | 0 | 0 | 58 | 33 |
| palm_mute | 126 | 0 | 0 | 0 | 0 | 833 | 214 |
| harmonic | 5 | 4 | 2 | 0 | 1 | 7 | 143 |

### Player 1 (LucTur (L. Turchet)): accuracy 91.6%; at p >= 0.9 it answers 50% of onsets, 99.6% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 4095 | 96 | 99.9 | 2701 | 66 |
| hammer | 0 | 0 | 0.0 | 1 | 0 |
| palm_mute | 2044 | 87 | 99.0 | 484 | 24 |
| harmonic | 532 | 75 | 97.7 | 177 | 34 |

Picked played, called legato at p >= 0.9: 0 of 4095 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 66%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 3942 | 11 | 10 | 0 | 3 | 94 | 35 |
| palm_mute | 33 | 0 | 0 | 0 | 0 | 1769 | 242 |
| harmonic | 81 | 16 | 1 | 0 | 0 | 37 | 397 |

### Player 2 (LucFra): accuracy 73.5%; at p >= 0.9 it answers 31% of onsets, 85.5% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 89 | 84.5 | 1016 | 38 |
| hammer | 0 | 0 | 0.0 | 2 | 0 |
| palm_mute | 1137 | 40 | 100.0 | 33 | 17 |
| harmonic | 162 | 93 | 95.6 | 68 | 40 |

Picked played, called legato at p >= 0.9: 2 of 2268 (0.09%; hammer 2, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 38%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2020 | 63 | 4 | 1 | 2 | 102 | 76 |
| palm_mute | 596 | 10 | 0 | 0 | 4 | 451 | 76 |
| harmonic | 6 | 4 | 1 | 0 | 0 | 0 | 151 |

### Player 3 (GiaFer): accuracy 91.5%; at p >= 0.9 it answers 51% of onsets, 99.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 94 | 99.8 | 1425 | 63 |
| palm_mute | 1134 | 91 | 100.0 | 369 | 33 |
| harmonic | 162 | 64 | 100.0 | 12 | 9 |

Picked played, called legato at p >= 0.9: 0 of 2268 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 63%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2124 | 0 | 0 | 0 | 0 | 114 | 30 |
| palm_mute | 10 | 0 | 0 | 0 | 0 | 1035 | 89 |
| harmonic | 49 | 4 | 0 | 0 | 3 | 3 | 103 |

### Player 4 (DavRos): accuracy 85.0%; at p >= 0.9 it answers 27% of onsets, 97.5% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2358 | 88 | 97.2 | 857 | 35 |
| palm_mute | 1188 | 79 | 100.0 | 109 | 11 |
| harmonic | 162 | 91 | 97.1 | 35 | 21 |

Picked played, called legato at p >= 0.9: 0 of 2358 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 35%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2069 | 13 | 0 | 0 | 0 | 134 | 142 |
| palm_mute | 213 | 2 | 0 | 0 | 0 | 935 | 38 |
| harmonic | 9 | 6 | 0 | 0 | 0 | 0 | 147 |

### Player 8 (thobor): accuracy 87.0%; at p >= 0.9 it answers 45% of onsets, 98.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 96 | 76 | 100.0 | 35 | 38 |
| palm_mute | 48 | 100 | 95.8 | 24 | 48 |
| harmonic | 48 | 96 | 100.0 | 27 | 56 |

Picked played, called legato at p >= 0.9: 0 of 96 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 36%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 73 | 0 | 0 | 0 | 0 | 17 | 6 |
| palm_mute | 0 | 0 | 0 | 0 | 0 | 48 | 0 |
| harmonic | 2 | 0 | 0 | 0 | 0 | 0 | 46 |

### Player 10 (MicRos): accuracy 87.2%; at p >= 0.9 it answers 42% of onsets, 99.3% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 1728 | 93 | 99.0 | 993 | 57 |
| palm_mute | 864 | 70 | 100.0 | 57 | 8 |
| harmonic | 864 | 93 | 100.0 | 412 | 48 |

Picked played, called legato at p >= 0.9: 0 of 1728 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 57%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1603 | 0 | 0 | 0 | 0 | 95 | 30 |
| palm_mute | 216 | 0 | 0 | 0 | 0 | 606 | 42 |
| harmonic | 57 | 0 | 0 | 0 | 0 | 1 | 806 |

### Pooled, all players: accuracy 86.6%; at p >= 0.9 it answers 42% of onsets, 97.5% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 14884 | 93 | 97.1 | 8271 | 54 |
| hammer | 0 | 0 | 0.0 | 3 | 0 |
| palm_mute | 7588 | 75 | 99.4 | 1232 | 19 |
| harmonic | 2092 | 86 | 99.0 | 766 | 37 |

Picked played, called legato at p >= 0.9: 2 of 14884 (0.01%; hammer 2, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 54%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 13811 | 87 | 14 | 1 | 5 | 614 | 352 |
| palm_mute | 1194 | 12 | 0 | 0 | 4 | 5677 | 701 |
| harmonic | 209 | 34 | 4 | 0 | 4 | 48 | 1793 |

### Picked by pick position and every class by intensity (pooled): recall / called legato at p >= 0.9

| subset | n | recall | p >= 0.9 covers | picked called legato at p >= 0.9 |
|---|---|---|---|---|
| Natural Harmonics | 2092 | 86 | 37 | - |
| Palm Mute | 7588 | 75 | 19 | - |
| Pick Near Bridge | 7227 | 90 | 42 | 2 (0.03%) |
| Pick Over the Soundhole | 7657 | 96 | 65 | 0 (0.00%) |
| harmonic / forte | 666 | 88 | 39 | - |
| harmonic / mezzoforte | 762 | 92 | 43 | - |
| harmonic / piano | 664 | 76 | 27 | - |
| palm_mute / forte | 2517 | 71 | 17 | - |
| palm_mute / mezzoforte | 2547 | 76 | 21 | - |
| palm_mute / piano | 2524 | 78 | 20 | - |
| picked / forte | 4903 | 90 | 46 | 0 (0.00%) |
| picked / mezzoforte | 5094 | 93 | 54 | 1 (0.02%) |
| picked / piano | 4887 | 96 | 62 | 1 (0.02%) |
