/**
 * Whether the stored instrument is the player's own choice (leg inst1; the
 * relay, 2026-11-21: "a fallback is not a choice. Never word it as 'you
 * chose'. Where the instrument matters, ask once, as a one-press chip, and
 * store the answer").
 *
 * The wizard falls back to an electric guitar when a player leaves it without
 * a pick (Skip on W1, "Just give me the click"). That fallback used to be
 * stored exactly as a pick, so the reminder then said "guitar" as if chosen.
 * From now on every writer of `instrument` writes `instrumentPicked` beside
 * it: `true` for a press (W1's Next, Settings → Devices, the question below),
 * `false` for the fallback. An install from before has no marker; it is read
 * once from what the store already holds (`instrumentPickedFrom`), and
 * nothing is written by that reading.
 *
 * MainWindow owns the instrument (its state, the store, the DSP profile). It
 * publishes what it knows here and registers the one function that applies a
 * change, so the question can be asked from Today and from Settings → Coach
 * without threading props through either. No IPC of its own: the question's
 * "Not now" (inst2) is written through the coach's store.
 */
import { useSyncExternalStore } from "react";
import {
  CARD_DISMISSALS_TO_STOP,
  cardQuietOver,
  coachKeyStates,
  coachPressSettled,
  coachStored,
  coachStoredLoaded,
  saveCardDismissed,
  saveCardRestored,
  type CardRecord,
  type CoachCards,
  type CoachKeyState,
} from "./coach/store";
import { DEFAULT_INSTRUMENT, FIRST_RUN_INSTRUMENTS } from "./constants/instruments";
import { coachHeld } from "./hooks/coachLoadGate";

/** The store key beside `instrument` (settings.json): the stored instrument was pressed, not fallen back to. */
export const INSTRUMENT_PICKED_KEY = "instrumentPicked";

/**
 * Was the stored instrument the player's press? `null` when no instrument is
 * stored at all (a first run: the wizard asks).
 *
 * - The marker, when it is there, says so; except that a non-default
 *   instrument under a `false` marker was set by something that did not write
 *   the marker (an older build after a downgrade), and only a press sets one.
 * - Without the marker (an install from before inst1): the fallback has only
 *   ever written the electric guitar, so anything else was picked; an electric
 *   guitar is the fallback when the last wizard run listed W1 as skipped
 *   (`onboarding.skipped`), and a pick otherwise. Asking a player who chose is
 *   the worse mistake, so every case the store cannot tell apart reads as a pick.
 */
export function instrumentPickedFrom(instrument: unknown, picked: unknown, skipped: unknown): boolean | null {
  if (typeof instrument !== "string" || instrument === "") return null;
  if (instrument !== DEFAULT_INSTRUMENT) return true;
  if (picked === true || picked === false) return picked;
  return !(Array.isArray(skipped) && skipped.includes("instrument"));
}

export type InstrumentChoice = Readonly<{
  /** MainWindow has read the store (or applied an instrument first). Until then nothing is asked. */
  read: boolean;
  instrument: string;
  /** The instrument is the player's own press. */
  picked: boolean;
}>;

const UNREAD: InstrumentChoice = Object.freeze({ read: false, instrument: DEFAULT_INSTRUMENT, picked: false });
let current: InstrumentChoice = UNREAD;
/**
 * How many presses have chosen an instrument this run, wherever they were made
 * (`noteInstrumentPick`), published beside the choice. An Undo remembers the
 * count its own press left, so the same id chosen again in Settings → Devices
 * retires it (inst3 LOW-3): the choice alone cannot tell the two apart.
 */
let pickCount = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

/** Saves the instrument and its marker and pushes the profile; resolves true when the store took it. */
export type InstrumentApplier = (id: string, picked: boolean) => Promise<boolean>;
let applier: InstrumentApplier | null = null;

/** MainWindow, on every change of what it knows. */
export function publishInstrumentChoice(next: InstrumentChoice): void {
  if (next.read === current.read && next.instrument === current.instrument && next.picked === current.picked) return;
  current = Object.freeze({ read: next.read, instrument: next.instrument, picked: next.picked });
  notify();
}

/**
 * MainWindow, on every press that chooses an instrument (Settings → Devices,
 * the wizard's W1, the question's own answer through the applier), even when
 * the id is the one already stored. Any Undo made before it is retired.
 */
export function noteInstrumentPick(): void {
  pickCount += 1;
  notify();
}

export function instrumentPickCount(): number {
  return pickCount;
}

/** The pick count, for a component that shows an Undo (it re-renders when another press retires it). */
export function useInstrumentPickCount(): number {
  return useSyncExternalStore(subscribe, instrumentPickCount, instrumentPickCount);
}

/** MainWindow, once: the way a press here changes the instrument. Returns the unregister. */
export function registerInstrumentApplier(fn: InstrumentApplier): () => void {
  applier = fn;
  return () => {
    if (applier === fn) applier = null;
  };
}

export function instrumentChoice(): InstrumentChoice {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInstrumentChoice(): InstrumentChoice {
  return useSyncExternalStore(subscribe, instrumentChoice, instrumentChoice);
}

/** The question is owed: the store was read and the instrument is the fallback. */
export function instrumentAskDue(choice: InstrumentChoice): boolean {
  return choice.read && !choice.picked && choice.instrument === DEFAULT_INSTRUMENT;
}

/**
 * The question's answers: the wizard's first step's three, in its order
 * (leg inst3; the relay, 2026-11-21 ~20:35: the grader's onset profile, the
 * calibration cache and the demo's voice differ between the two guitars, so a
 * plain "Guitar" that stored the electric one was a guess worded as a choice).
 */
export const INSTRUMENT_ANSWERS = FIRST_RUN_INSTRUMENTS;
export type InstrumentAnswer = (typeof FIRST_RUN_INSTRUMENTS)[number];

/**
 * What a press changed, and the one way back: from `left` to `back`, fallen
 * back again. `pick` is the pick count the press left (`instrumentPickCount`).
 */
export type InstrumentUndo = Readonly<{ back: string; left: string; pick: number }>;

/**
 * The answer's one press. Refused (null, nothing written) when the question is
 * not owed (already answered, not read yet), when nothing can apply it, when
 * the answer is not one of the three, or while the click sounds or a Session
 * runs. The answer is stored as pressed: "Electric guitar" keeps the instrument
 * the tools already listen for and only marks it picked.
 */
export function answerInstrument(
  answer: InstrumentAnswer,
): { undo: InstrumentUndo; saved: Promise<boolean> } | null {
  const was = current;
  if (!instrumentAskDue(was) || !applier || coachHeld()) return null;
  if (!(INSTRUMENT_ANSWERS as readonly string[]).includes(answer)) return null;
  const to: string = answer;
  const saved = applier(to, true);
  // At once, not when MainWindow's state comes back round: a second press in
  // between finds the question answered.
  publishInstrumentChoice({ read: true, instrument: to, picked: true });
  // After the applier: MainWindow's applier counts this press itself.
  return { undo: { back: was.instrument, left: to, pick: pickCount }, saved };
}

/**
 * The Undo is still good: the instrument is still the one the answer left,
 * still marked picked, and nothing has chosen an instrument since (the same id
 * picked again in Settings is that player's choice, not this answer's).
 */
export function instrumentUndoGood(undo: InstrumentUndo): boolean {
  return (
    current.read &&
    current.picked &&
    current.instrument === undo.left &&
    pickCount === undo.pick &&
    applier !== null
  );
}

/**
 * Puts back exactly the fallback state: the instrument it was, unpicked, so the
 * question is owed again. Refused once the instrument moved, and while the
 * click sounds or a Session runs.
 */
export function undoInstrumentAnswer(undo: InstrumentUndo): Promise<boolean> | null {
  if (!instrumentUndoGood(undo) || coachHeld() || !applier) return null;
  const saved = applier(undo.back, false);
  publishInstrumentChoice({ read: true, instrument: undo.back, picked: false });
  return saved;
}

// ---------------------------------------------------------------------------
// "Not now" (leg inst2; the relay, 2026-11-21 ~15:45: "It hides the question
// for 7 days, then asks again once"). Kept in the coach's store, `coach.cards`,
// as a card record of its own kind: when it was pressed and how many times.
// Offered on Today only; Settings → Coach keeps asking (no Not now there), so
// a player who said "not now" twice can still choose.
// ---------------------------------------------------------------------------

/** The `coach.cards` kind that holds the question's "Not now" presses. */
export const INSTRUMENT_ASK_CARD = "instrumentAsk";

/**
 * May Today ask now? Owed (`instrumentAskDue`), and either never put off or
 * put off once more than seven days ago. No while `coach.cards` is not read
 * (it may hold two presses). `now` is Today's one clock (the reminder's).
 */
export function instrumentAskMayShowToday(
  choice: InstrumentChoice,
  cards: CoachCards,
  cardsState: CoachKeyState,
  now: number,
): boolean {
  return instrumentAskDue(choice) && cardQuietOver(cards, INSTRUMENT_ASK_CARD, now, cardsState);
}

/** What a "Not now" press changed, and the one way back: the record from `left` to `before`. */
export type InstrumentNotNow = Readonly<{
  before: CardRecord | undefined;
  left: CardRecord;
  /** This press was the second: Today does not ask again. */
  forGood: boolean;
}>;

/**
 * "Not now": one press. Refused (null, nothing written) unless the question is
 * owed and Today may ask now, while `coach.cards` is not read, and while the
 * click sounds or a Session runs. Not a choice of instrument: nothing about the
 * instrument is written. `now` is the moment of the press.
 */
export function notNowInstrumentAsk(now: number): { notNow: InstrumentNotNow; saved: Promise<boolean> } | null {
  if (coachHeld()) return null;
  const states = coachKeyStates();
  const cards = coachStored().cards;
  if (!coachStoredLoaded() || !instrumentAskMayShowToday(current, cards, states.cards, now)) return null;
  const before = Object.prototype.hasOwnProperty.call(cards, INSTRUMENT_ASK_CARD) ? cards[INSTRUMENT_ASK_CARD] : undefined;
  if (saveCardDismissed(INSTRUMENT_ASK_CARD, now) !== "saved") return null;
  const left = coachStored().cards[INSTRUMENT_ASK_CARD];
  return {
    notNow: { before, left, forGood: left.dismissed >= CARD_DISMISSALS_TO_STOP },
    saved: coachPressSettled("cards").then((s) => s === "saved"),
  };
}

/** The Undo is still good: the record is still the one the press left. */
export function instrumentNotNowUndoGood(notNow: InstrumentNotNow): boolean {
  return coachStored().cards[INSTRUMENT_ASK_CARD] === notNow.left;
}

/**
 * Puts the record back exactly as it was before the press, so the question is
 * asked again at once. Refused once the record moved, and while the click
 * sounds or a Session runs.
 */
export function undoInstrumentNotNow(notNow: InstrumentNotNow): Promise<boolean> | null {
  if (coachHeld() || !instrumentNotNowUndoGood(notNow)) return null;
  if (saveCardRestored(INSTRUMENT_ASK_CARD, notNow.before) !== "saved") return null;
  return coachPressSettled("cards").then((s) => s === "saved");
}

/** Tests only. */
export function resetInstrumentChoiceForTests(): void {
  current = UNREAD;
  pickCount = 0;
  applier = null;
  listeners.clear();
}
