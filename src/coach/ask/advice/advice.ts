/**
 * The authored general-advice set (leg adv1; design in
 * `plans/coach/progress/adv1.md`, rules in this folder's README.md).
 *
 * Answers a teacher would give to a general question ("how do I practise
 * chord changes?"), written by us, never by a model, and never about this
 * player. Each entry is an id and a topic here; its words, in one language,
 * are in `text/<lng>.json`: the questions that reach it (`asks`, the search
 * terms, never shown) and the `answer` shown, labelled "General advice".
 *
 * **On, English only** (advon): `ADVICE_OFFERED` ships true, behind a loaded
 * model's yes (`relevance.ts`, `ADVICE_CHECK` "required"). Revert that one
 * commit for the dark build: with it off nothing reads the
 * entries and their words are never loaded (`loadAdvice` is a lazy glob, a
 * chunk of its own). The lookup and Ask's wiring are leg adv2's.
 *
 * Pure: no React, no store, no i18n.
 */

/** Every entry, in reading order. An id is never renamed once published (adv2 and adv3 key on it). */
export const ADVICE_IDS = [
  // How to practise
  "practice.slowFirst",
  "practice.shortOften",
  "practice.oneThing",
  "practice.raiseTempo",
  "practice.plateau",
  "practice.endSession",
  "practice.warmUp",
  "practice.routine",
  "practice.mistakes",
  "practice.recordSelf",
  "practice.littleTime",
  "practice.hardPart",
  "practice.firstWeeks",
  // The metronome and rhythm
  "metronome.why",
  "metronome.subdivisions",
  "metronome.offBeats",
  "metronome.pocket",
  "metronome.losingClick",
  "metronome.countIn",
  "rhythm.counting",
  "rhythm.rests",
  "rhythm.triplets",
  "rhythm.syncopation",
  // Chords
  "chords.changes",
  "chords.anchor",
  "chords.cleanChords",
  "chords.barre",
  "chords.strumAndChange",
  "chords.power",
  // The picking and strumming hand
  "picking.alternate",
  "picking.economy",
  "picking.stringSkipping",
  "picking.palmMute",
  "picking.muting",
  "picking.strumming",
  "picking.strumPatterns",
  "picking.dynamics",
  "picking.fingerstyle",
  // The fretting hand
  "fretting.pressure",
  "fretting.placement",
  "fretting.stretches",
  "fretting.lightHands",
  "fretting.shifts",
  // adv12: the triage entry, reached only through the symptom route (`lookup.ts`, `SYMPTOM_ROUTE`), never ranked.
  "fretting.handsOrInstrument",
  // Technique
  "technique.legato",
  "technique.bends",
  "technique.vibrato",
  "technique.slides",
  "technique.cleanPlaying",
  "technique.syncHands",
  "technique.scales",
  // Speed
  "speed.build",
  "speed.bursts",
  "speed.tension",
  // Songs
  "songs.learn",
  "songs.memorise",
  "songs.sections",
  "songs.byEar",
  "songs.keepGoing",
  // The ear
  "ear.train",
  "ear.intervals",
  "ear.sing",
  // Reading
  "reading.tab",
  "reading.rhythm",
  "reading.neck",
  "reading.theory",
  // Playing with others
  "jam.backingTrack",
  "jam.listen",
  "jam.improvise",
  "jam.soloStart",
  "jam.mistakes",
  // Bass
  "bass.plucking",
  "bass.muting",
  "bass.drums",
  "bass.rootNotes",
  "bass.noteLength",
  "bass.pick",
  "bass.ghostNotes",
  "bass.slap",
  // Mind
  "mind.nerves",
  "mind.motivation",
  "mind.tired",
  "mind.comparing",
  "mind.talent",
] as const;

export type AdviceId = (typeof ADVICE_IDS)[number];

export type AdviceTopic =
  | "practice"
  | "metronome"
  | "rhythm"
  | "chords"
  | "picking"
  | "fretting"
  | "technique"
  | "speed"
  | "songs"
  | "ear"
  | "reading"
  | "jam"
  | "bass"
  | "mind";

export const ADVICE_TOPICS: readonly AdviceTopic[] = [
  "practice",
  "metronome",
  "rhythm",
  "chords",
  "picking",
  "fretting",
  "technique",
  "speed",
  "songs",
  "ear",
  "reading",
  "jam",
  "bass",
  "mind",
];

/** One entry: which it is and what it is about. Its words are `AdviceText`, per language. */
export type AdviceEntry = {
  id: AdviceId;
  /** The id's own prefix: `topicOf(id)`. */
  topic: AdviceTopic;
  /** Related entries. Metadata only: nothing renders it (no button, no chip) in this leg. */
  see?: readonly AdviceId[];
};

/** An entry's words in one language (`text/<lng>.json` → `entries[id]`). */
export type AdviceText = {
  /**
   * The question the answer answers, as a teacher words it ("How to practise
   * chord changes"), shown as the card's heading above the answer (adv8,
   * review adv7 F1), so a near match reads as an answer to another question,
   * never as a statement about the player's problem. Required in every language
   * of `ADVICE_LANGS` (`advice.data.test.ts`); the other locales owe it
   * (`advice.locales.test.ts`, `TITLES_OWED`). At most about sixty characters.
   */
  title?: string;
  /** Two to six questions as a player types them, in that language. The search terms; never shown. */
  asks: readonly string[];
  /** What is shown, under the title: two to four sentences, at most 60 words in English, no digits. */
  answer: string;
};

/** One language's file. */
export type AdviceFile = {
  lng: string;
  /**
   * adv13: the instrument caveat, one sentence shown above a prone entry's answer (`SYMPTOM_PRONE_IDS`) when the
   * question may be the instrument's fault (`lookup.ts`, `SYMPTOM_GATE`). It says what the triage entry's
   * instrument sentence says. English only; a language without it never shows a prone entry under the gate.
   */
  caveat?: string;
  entries: Readonly<Record<AdviceId, AdviceText>>;
};

export function topicOf(id: AdviceId): AdviceTopic {
  return id.slice(0, id.indexOf(".")) as AdviceTopic;
}

/** Related entries, where one answer leads naturally to another. */
const SEE: Partial<Record<AdviceId, readonly AdviceId[]>> = {
  "practice.slowFirst": ["practice.raiseTempo", "speed.build"],
  "practice.raiseTempo": ["practice.slowFirst", "practice.plateau"],
  "practice.plateau": ["practice.raiseTempo", "speed.bursts"],
  "metronome.why": ["metronome.subdivisions", "metronome.losingClick"],
  "metronome.subdivisions": ["rhythm.counting"],
  "metronome.offBeats": ["rhythm.syncopation"],
  "chords.changes": ["chords.anchor", "chords.strumAndChange"],
  "picking.alternate": ["picking.economy", "technique.syncHands"],
  "picking.palmMute": ["picking.muting"],
  "speed.build": ["speed.bursts", "speed.tension"],
  "songs.learn": ["songs.sections", "songs.memorise"],
  "bass.drums": ["jam.listen", "metronome.pocket"],
  "bass.muting": ["picking.muting"],
  "mind.nerves": ["jam.mistakes"],
};

/**
 * adv12 (the orchestrator's destination gate): the entries whose subject is how a note or chord SOUNDS, or
 * whether it sounds at all, so that an instrument that needs a repair shop could produce the complaint they
 * answer. A question whose top entry is one of these gets it only as a close restatement of its own how-to
 * (`lookup.ts`, `closeRestatement`); otherwise the triage entry. Chosen entry by entry (`plans/coach/progress/adv12.md`).
 * adv13: under the gate "caveat" such a question gets the entry under the instrument caveat unless it closely
 * restates it or has a plain how-to form (`plainHowTo`); the deliberate-mute entries stay (a statement such as "my
 * muted notes sound thuddy" carries the caveat). The technician's seven are `ADV12_EXTRA_PRONE_IDS`.
 */
export const SYMPTOM_PRONE_IDS: readonly AdviceId[] = [
  "chords.cleanChords",
  "chords.barre",
  "chords.power",
  "picking.palmMute",
  "picking.muting",
  "picking.strumming",
  "picking.dynamics",
  "picking.fingerstyle",
  "fretting.pressure",
  "fretting.placement",
  "fretting.lightHands",
  "technique.legato",
  "technique.bends",
  "technique.vibrato",
  "technique.slides",
  "technique.cleanPlaying",
  "bass.plucking",
  "bass.muting",
  "bass.noteLength",
  "bass.pick",
  "bass.ghostNotes",
  "bass.slap",
  // Review adv13 finding 7: its asks are how notes sound against the pick ("notes ring at the wrong moment", a
  // note that sounds smeared). Not `picking.alternate`: its subject is the pick's direction, not a sound.
  "technique.syncHands",
];

/**
 * adv13: the technician's seven additions to adv12's list (an instrument that is hard to play, a skipped string
 * that rattles, a jack that drops out). Out of `SYMPTOM_PRONE_IDS`: their subject is not how a note or chord sounds
 * (chord changes, string skipping, a wide reach, speed, tension, playing a song through, less effort), so their
 * complaints are not sounds. Kept only so the gate "replace" stays adv12's behaviour exactly.
 */
export const ADV12_EXTRA_PRONE_IDS: readonly AdviceId[] = [
  "chords.anchor",
  "picking.stringSkipping",
  "fretting.stretches",
  "speed.build",
  "speed.tension",
  "songs.keepGoing",
  "mind.tired",
];

/** Every entry, in `ADVICE_IDS` order. */
export const ADVICE: readonly AdviceEntry[] = ADVICE_IDS.map((id) => {
  const see = SEE[id];
  return see ? { id, topic: topicOf(id), see } : { id, topic: topicOf(id) };
});

// ---------------------------------------------------------------------------
// The switch
// ---------------------------------------------------------------------------

/**
 * Whether Ask may answer from the authored set. **Ships true** (the owner,
 * 2026-11-22: English only, behind a loaded model's yes, `ADVICE_CHECK`
 * "required"). With it off nothing reads `ADVICE` and no text is loaded.
 */
export const ADVICE_OFFERED = true;

/** Tests only: a value other than `ADVICE_OFFERED` (null: the constant). Never set by the app. */
let offeredOverride: boolean | null = null;

export function __setAdviceOfferedForTests(on: boolean | null): void {
  offeredOverride = on;
}

export function adviceOffered(): boolean {
  return offeredOverride ?? ADVICE_OFFERED;
}

/**
 * The languages whose lookup has been calibrated on their own fixtures
 * (`fixtures/<lng>.json`). A language with words but no passing fixtures is
 * not answered from.
 */
export const ADVICE_LANGS: readonly string[] = ["en"];

// ---------------------------------------------------------------------------
// The words, loaded only when asked for
// ---------------------------------------------------------------------------

/** Lazy: each language's file is its own chunk, fetched the first time `loadAdvice` asks for it. */
const TEXT_FILES = import.meta.glob<AdviceFile>("./text/*.json", { import: "default" });

const loaded = new Map<string, AdviceFile>();

/** The language's file once loaded (`loadAdvice`), else null. Synchronous, for the answer chain. */
export function adviceLoaded(lng: string): AdviceFile | null {
  return loaded.get(lng) ?? null;
}

/** Load a language's words; null when there is no file for it. Never called while the switch is off. */
export async function loadAdvice(lng: string): Promise<AdviceFile | null> {
  const have = loaded.get(lng);
  if (have) return have;
  const load = TEXT_FILES[`./text/${lng}.json`];
  if (!load) return null;
  const file = await load();
  loaded.set(lng, file);
  return file;
}
