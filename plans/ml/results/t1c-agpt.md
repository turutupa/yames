# t1b on AG-PT-set (acoustic steel-string, built-in pickups)

AG-PT-set, Stefani & Turchet, Zenodo 10159492 (CC BY 4.0). Domain T1 never saw: it was trained on synthetic, Guitar-TECHS electric and EG-IPT electric. Labelled onsets only; Pick Near Bridge + Pick Over the Soundhole -> picked, Palm Mute -> palm_mute, Natural Harmonics -> harmonic; percussive hits skipped. No legato is labelled in this set. 48 kHz -> 22,050 Hz (resample_poly 147/320), window 1014 samples before the onset. Run took 22 s.

Players: 0 = DomSte (D. Stefani), 1 = LucTur (L. Turchet), 2 = LucFra, 3 = GiaFer, 4 = DavRos, 8 = thobor, 10 = MicRos.

### Player 0 (DomSte (D. Stefani)): accuracy 88.1%; at p >= 0.9 it answers 41% of onsets, 96.7% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2071 | 96 | 96.4 | 1254 | 58 |
| palm_mute | 1173 | 74 | 99.0 | 105 | 13 |
| harmonic | 162 | 93 | 100.0 | 41 | 25 |

Picked played, called legato at p >= 0.9: 0 of 2071 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 58%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1987 | 0 | 0 | 0 | 0 | 49 | 35 |
| palm_mute | 121 | 0 | 0 | 0 | 0 | 865 | 187 |
| harmonic | 5 | 1 | 1 | 0 | 0 | 5 | 150 |

### Player 1 (LucTur (L. Turchet)): accuracy 92.2%; at p >= 0.9 it answers 53% of onsets, 99.6% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 4095 | 97 | 99.7 | 2942 | 72 |
| hammer | 0 | 0 | 0.0 | 1 | 0 |
| palm_mute | 2044 | 86 | 99.5 | 394 | 19 |
| harmonic | 532 | 75 | 99.0 | 207 | 40 |

Picked played, called legato at p >= 0.9: 0 of 4095 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 72%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 3986 | 6 | 7 | 0 | 0 | 61 | 35 |
| palm_mute | 37 | 0 | 0 | 0 | 0 | 1761 | 246 |
| harmonic | 82 | 16 | 0 | 0 | 0 | 33 | 401 |

### Player 2 (LucFra): accuracy 74.5%; at p >= 0.9 it answers 35% of onsets, 85.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 92 | 84.6 | 1123 | 42 |
| hammer | 0 | 0 | 0.0 | 1 | 0 |
| palm_mute | 1137 | 38 | 100.0 | 31 | 18 |
| harmonic | 162 | 93 | 96.6 | 88 | 52 |

Picked played, called legato at p >= 0.9: 1 of 2268 (0.04%; hammer 1, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 42%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2079 | 38 | 5 | 1 | 0 | 78 | 67 |
| palm_mute | 617 | 6 | 0 | 0 | 5 | 428 | 81 |
| harmonic | 8 | 3 | 0 | 0 | 0 | 0 | 151 |

### Player 3 (GiaFer): accuracy 92.2%; at p >= 0.9 it answers 52% of onsets, 99.8% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2268 | 95 | 99.8 | 1516 | 67 |
| palm_mute | 1134 | 91 | 100.0 | 314 | 28 |
| harmonic | 162 | 64 | 100.0 | 15 | 11 |

Picked played, called legato at p >= 0.9: 0 of 2268 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 67%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2155 | 0 | 0 | 0 | 0 | 89 | 24 |
| palm_mute | 9 | 0 | 0 | 0 | 0 | 1028 | 97 |
| harmonic | 54 | 2 | 0 | 0 | 0 | 2 | 104 |

### Player 4 (DavRos): accuracy 86.5%; at p >= 0.9 it answers 30% of onsets, 97.2% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 2358 | 90 | 97.1 | 951 | 39 |
| palm_mute | 1188 | 79 | 100.0 | 111 | 12 |
| harmonic | 162 | 90 | 92.3 | 39 | 22 |

Picked played, called legato at p >= 0.9: 0 of 2358 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 39%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 2122 | 6 | 3 | 0 | 0 | 94 | 133 |
| palm_mute | 209 | 3 | 0 | 0 | 1 | 940 | 35 |
| harmonic | 10 | 7 | 0 | 0 | 0 | 0 | 145 |

### Player 8 (thobor): accuracy 86.5%; at p >= 0.9 it answers 47% of onsets, 98.9% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 96 | 76 | 100.0 | 36 | 39 |
| palm_mute | 48 | 98 | 95.2 | 21 | 42 |
| harmonic | 48 | 96 | 100.0 | 33 | 69 |

Picked played, called legato at p >= 0.9: 0 of 96 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 38%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 73 | 0 | 0 | 0 | 0 | 16 | 7 |
| palm_mute | 0 | 0 | 0 | 0 | 0 | 47 | 1 |
| harmonic | 2 | 0 | 0 | 0 | 0 | 0 | 46 |

### Player 10 (MicRos): accuracy 86.7%; at p >= 0.9 it answers 44% of onsets, 99.0% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 1728 | 94 | 98.5 | 1071 | 61 |
| palm_mute | 864 | 67 | 100.0 | 54 | 8 |
| harmonic | 864 | 92 | 100.0 | 409 | 47 |

Picked played, called legato at p >= 0.9: 0 of 1728 (0.00%; hammer 0, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 61%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 1618 | 0 | 0 | 0 | 0 | 82 | 28 |
| palm_mute | 243 | 0 | 0 | 0 | 0 | 582 | 39 |
| harmonic | 66 | 0 | 0 | 0 | 0 | 1 | 797 |

### Pooled, all players: accuracy 87.4%; at p >= 0.9 it answers 44% of onsets, 97.3% right

| class | n | recall | p >= 0.9: precision | claims | covers |
|---|---|---|---|---|---|
| picked | 14884 | 94 | 96.9 | 8893 | 58 |
| hammer | 0 | 0 | 0.0 | 2 | 0 |
| palm_mute | 7588 | 74 | 99.6 | 1030 | 17 |
| harmonic | 2092 | 86 | 99.0 | 832 | 40 |

Picked played, called legato at p >= 0.9: 1 of 14884 (0.01%; hammer 1, pull 0, slide 0, tap 0). Picked played, called picked at p >= 0.9: 58%. (No legato was played, so 'legato played, called picked' cannot be measured; precision is only over the classes present.)

Confusion (rows played, columns argmax): | played | picked | hammer | pull | slide | tap | palm_mute | harmonic |
|---|---|---|---|---|---|---|---|
| picked | 14020 | 50 | 15 | 1 | 0 | 469 | 329 |
| palm_mute | 1236 | 9 | 0 | 0 | 6 | 5651 | 686 |
| harmonic | 227 | 29 | 1 | 0 | 0 | 41 | 1794 |

### Picked by pick position and every class by intensity (pooled): recall / called legato at p >= 0.9

| subset | n | recall | p >= 0.9 covers | picked called legato at p >= 0.9 |
|---|---|---|---|---|
| Natural Harmonics | 2092 | 86 | 40 | - |
| Palm Mute | 7588 | 74 | 17 | - |
| Pick Near Bridge | 7227 | 92 | 46 | 1 (0.01%) |
| Pick Over the Soundhole | 7657 | 96 | 69 | 0 (0.00%) |
| harmonic / forte | 666 | 89 | 43 | - |
| harmonic / mezzoforte | 762 | 91 | 45 | - |
| harmonic / piano | 664 | 76 | 31 | - |
| palm_mute / forte | 2517 | 69 | 14 | - |
| palm_mute / mezzoforte | 2547 | 76 | 18 | - |
| palm_mute / piano | 2524 | 78 | 19 | - |
| picked / forte | 4903 | 92 | 49 | 0 (0.00%) |
| picked / mezzoforte | 5094 | 94 | 58 | 0 (0.00%) |
| picked / piano | 4887 | 97 | 67 | 1 (0.02%) |
