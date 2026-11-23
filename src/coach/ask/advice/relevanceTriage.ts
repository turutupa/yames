/**
 * The triage entry's own check (leg adv15a). The triage entry
 * (`fretting.handsOrInstrument`) is the card for a buzz or a dead note that may
 * be the hands or the instrument, so the main check's rule "no when the
 * question blames or asks about the instrument" (`RELEVANCE_PREFIX`) said no
 * to the very questions it exists for (progress/adv14.md: nothing for 83 and
 * 97 of 177 symptom questions on the development sets). This prefix is used
 * only when the entry to check is the triage entry; every other entry keeps
 * `RELEVANCE_PREFIX`, byte for byte.
 *
 * Same request shape as the main check: mode `choice`, the yes / no grammar,
 * no catalogue version, the same deadline. The yes side is a description (a
 * note or a string that buzzes, rattles, sounds dead ...), whoever the player
 * blames; tuning, electronics, gear, strings, plain how-tos and everything that
 * is not about an instrument are a no.
 *
 * Every example's question is taken from a development set (`en-2` to
 * `en-10`) and none is a copy or a near copy of a question in `en-11` to
 * `en-14` (a test says so, by the rule `relevance.test.ts` uses).
 */
import type { AdviceId } from "./advice";
import { TRIAGE_ID } from "./lookup";

/** The entry this prefix checks: the lookup's `TRIAGE_ID` itself (review adv15a finding 6: no second literal). */
export const TRIAGE_CHECK_ID: AdviceId = TRIAGE_ID;

export const RELEVANCE_TRIAGE_PREFIX = `TASK: A guitar or bass player typed a question. The app found its help entry on telling a fault in the playing from a fault in the instrument, shown by its heading. Decide whether the player describes the kind of sound that entry is about.

Reply yes when the player describes a fretted, plucked or open note or string that buzzes, rattles, sounds dead, thuds, chokes, dies too quickly or will not ring, whatever they think the cause is: their hands, the frets, the neck, the action or the guitar.

Reply no when:
- the question is about tuning or pitch: strings going sharp or flat, notes out of tune, intonation;
- the question is about electronics or gear: crackle, hum, a volume or tone knob, a pickup, a cable, a jack, an amp;
- the question is about broken, old or new strings, which strings to buy, or how to change them;
- the question is not about a guitar or bass at all, even when it shares words with the heading;
- the question asks how to play something and describes no bad sound.

Reply with one word: yes or no.

EXAMPLES
Entry: Whether a buzz or dead note is the hands or instrument
Question: notes buzz unless i press like crazy
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: why does my guitar go flat after a few songs
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: neck seems bowed, buzz in the middle frets
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: my amp makes a loud buzz when i touch the strings
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: some strings go dead when i strum a chord
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: how do i get that dead percussive thud between notes
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: my truss rod might be off, lots of fret buzz
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: snapped a string mid song, how do i change it fast
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: strings buzz on every fret even with light pressure, should i file the frets down
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: 12th fret harmonic doesn't match the fretted note
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: frets buzz because the neck has too much relief
Answer: yes

Entry: Whether a buzz or dead note is the hands or instrument
Question: my output jack crackles and cuts out
Answer: no

Entry: Whether a buzz or dead note is the hands or instrument
Question: best way to grow tomatoes
Answer: no`;
