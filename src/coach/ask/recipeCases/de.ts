import type { RecipeCases } from "./types";

/**
 * German: "h" is B and "b" is B flat, so a line holding a bare "b" is not read; "fis", "cis", "gis", "dis",
 * "ais", "as", "ges" are names that are no other word. "es" and "des" are left out (the pronoun, the article).
 * "ab" is "from" in a line and A flat as a letter pair: it is a key only right before a scale.
 */
export const CASES: RecipeCases = {
  language: "de",
  lines: [
    ["mach mir a moll pentatonik achtel im 5. bund", { root: "A", scale: "minorPentatonic", subdivision: 2, position: 5 }],
    ["erstelle ein c dur arpeggio 2 takte", { root: "C", chord: "maj", shape: "arpeggio", bars: 2 }],
    ["mach e moll pentatonik drei töne pro saite", { root: "E", scale: "minorPentatonic", shape: "threePerString" }],
    ["erstelle eine g dur box übung", { root: "G", scale: "major", shape: "box" }],
    ["mach eine chromatische übung", { shape: "chromatic" }],
    ["mach fis moll pentatonik sechzehntel", { root: "F#", scale: "minorPentatonic", subdivision: 4 }],
    ["mach h moll pentatonik achtel", { root: "B", scale: "minorPentatonic", subdivision: 2 }],
    ["mach a moll achteltriolen im 7. bund", { root: "A", scale: "naturalMinor", subdivision: 3, position: 7 }],
    ["a moll pentatonik achtel ab 5. bund", { root: "A", scale: "minorPentatonic", subdivision: 2, position: 5 }],
    ["mach ab dem 5. bund a moll pentatonik achtel", { root: "A", scale: "minorPentatonic", subdivision: 2, position: 5 }],
    ["erstelle d dorisch 4 takte", { root: "D", scale: "dorian", bars: 4 }],
    ["mach as dur viertel", { root: "Ab", scale: "major", subdivision: 1 }],
    ["mach c dur achtel ab 5. bund", { root: "C", scale: "major", subdivision: 2, position: 5 }],
    ["mach c# moll pentatonik achtel", { root: "C#", scale: "minorPentatonic", subdivision: 2 }],
    // The adjective as well as the noun (pol3c, review rules1d L3).
    ["mach mir eine übung in a moll pentatonisch", { root: "A", scale: "minorPentatonic" }],
    ["erstelle a moll 7 arpeggio", { root: "A", chord: "m7", shape: "arpeggio" }],
    // "1 takt" is the count form for one bar (review t2dc, L1; pol3a).
    ["mach a moll pentatonik achtel 1 takt", { root: "A", scale: "minorPentatonic", subdivision: 2, bars: 1 }],
    // Bars after "ab dem 5. bund" are still a count (review t2dc, L5).
    ["mach a moll ab dem 5. bund achtel 4 takte", { root: "A", scale: "naturalMinor", subdivision: 2, position: 5, bars: 4 }],
  ],
  none: [
    "was ist a moll pentatonik",
    "a moll pentatonik",
    "a moll pentatonik box im 5. bund",
    "zeig mir a moll pentatonik",
    "mach b moll pentatonik achtel",
    "mach c dur pentatonik achtel in b",
    "mach c dur pentatonik achtel im 20. bund",
    "mach a moll pentatonik 12 takte",
    "mach es dur achtel",
    "mach des dur achtel",
    // Hyphenated keys are one word and not read (review t2d, L6): a miss, never a wrong key.
    "mach eine a-moll pentatonik übung",
    "mach h-moll achtel",
    "mach es-dur achtel",
    "mach b-dur achtel",
    // A tempo has no place in a recipe (review t2d, Q6).
    "mach a moll pentatonik achtel auf 90",
    "mach a moll pentatonik achtel mit 90 bpm",
    // A bar's place is not a count of bars (review t2d, L1).
    "mach a moll pentatonik achtel ab dem 4. takt",
    "mach a moll pentatonik achtel ab 4 takte",
    "mach a moll pentatonik achtel 4. takt",
    "mach a moll pentatonik achtel 4 takt",
    // A count equal to an ordinal fret is refused (review t2dc, L2): the ordinals are kept by number, not
    // by place. A miss, never a wrong count; pinned so it is deliberate (pol3a).
    "mach a moll pentatonik 4 takte im 4. bund",
  ],
  yours: ["erstelle a moll pentatonik achtel aufnahme"],
};
