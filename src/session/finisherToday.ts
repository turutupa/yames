/**
 * "Make this my finisher" (TOOLS 2.2, leg c5a1b): one of the player's jams as
 * the end of today's Session.
 *
 * One settings key, `coach.finisher`: `{ jamId, title, day: "yyyy-mm-dd" }`.
 * It is for that local day's plan only: on any other day it reads as none, and
 * nothing is written to say so (not on load, not at midnight). Missing or null:
 * no choice. A value of another shape is unreadable, and nothing is ever
 * written over it (the press says so instead).
 *
 * Who changes it: only a press. The `make_finisher` tool's commit (a proposal's
 * button, or the Jam screen's "Make this my finisher", which is the press
 * itself) and its receipt's Undo (`undo_make_finisher`), both through
 * `setFinisherToday` / `undoFinisherPress` here, one write at a time
 * (`queue`); and Today's "Remove" on the finisher's row (fin1, an app button,
 * not a tool), `clearFinisherToday`, with the same Undo. Nothing is written on
 * load, by the planner, or by the coach on its own.
 *
 * The load race: a press waits for the key's first read before it writes, and
 * takes what was there at that moment as what its Undo puts back. A press while
 * the read failed writes nothing. The Undo puts back exactly the value the press
 * replaced (another day's, or none), and only while the key still holds what
 * the press wrote: a later press, or one on another day, is not undone by it.
 *
 * The day is the caller's clock: the Session runner's (`todayNow`, the clock
 * Today and the planner read; t2eb M4), so a press just after midnight writes
 * the day the plan is for.
 */
import { useSyncExternalStore } from "react";
import { storeLoad, storeSave } from "../ipc";
import { dayKey } from "./swap";

export const FINISHER_KEY = "coach.finisher";

/** The stored choice. `title` is the jam's name when it was pressed, for a line the jam list cannot answer any more. */
export type StoredFinisher = { jamId: string; title: string; day: string };

/** Today's finisher, as the planner takes it (`PlannerInput.finisher`). */
export type FinisherChoice = { jamId: string; title: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A jam's id and name are short; anything longer was not written by this app. */
const MAX_FIELD = 200;

const field = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_FIELD;

/**
 * The stored value, checked. Missing or null: no choice (`null`). A value of
 * another shape: `undefined`, unreadable, never written over.
 */
export function readFinisher(raw: unknown): StoredFinisher | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as { jamId?: unknown; title?: unknown; day?: unknown };
  if (!field(r.jamId) || !field(r.title) || typeof r.day !== "string" || !DAY.test(r.day)) return undefined;
  return { jamId: r.jamId, title: r.title, day: r.day };
}

/** The finisher for the day `now` falls on: the stored one on its own day, none on any other. */
export function finisherOn(stored: StoredFinisher | null, now: number): FinisherChoice | null {
  return stored && stored.day === dayKey(now) ? { jamId: stored.jamId, title: stored.title } : null;
}

/**
 * Today's finisher if its jam is still in the library (by id): what the runner
 * hands the planner. A jam deleted since is no finisher, and the plan is the
 * planner's own; the stored value is left alone.
 */
export function finisherInLibrary(
  choice: FinisherChoice | null,
  jams: ReadonlyArray<{ id: string; name: string }>,
): FinisherChoice | null {
  if (!choice) return null;
  const jam = jams.find((j) => j.id === choice.jamId);
  // The jam's name as it is now: a rename since the press is the name Today shows.
  return jam ? { jamId: jam.id, title: jam.name || choice.title } : null;
}

// ---------------------------------------------------------------------------
// The key as the app holds it.
// ---------------------------------------------------------------------------

export type FinisherState = "loading" | "read" | "unreadable";
let state: FinisherState = "loading";
let stored: StoredFinisher | null = null;
let loaded: Promise<void> | null = null;
let writing: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

/**
 * What a press replaced and what it wrote, by the press's token, for its Undo.
 * `wrote: null` is Today's "Remove" (fin1); its `gen` is the write it made,
 * so any later write retires its Undo even when the key reads null again.
 */
const pressed = new Map<string, { before: StoredFinisher | null; wrote: StoredFinisher | null; gen?: number }>();
/** Presses seen not to stand any more (`finisherPressHolds`): their Undo stays gone. */
const retired = new Set<string>();
/** Successful writes so far (fin1: a Remove's Undo holds only while it was the last). */
let writes = 0;

function set(next: FinisherState, value: StoredFinisher | null): void {
  state = next;
  stored = value;
  for (const fn of [...listeners]) fn();
}

/** Read the key once. A failed read is tried again by the next load. Writes nothing. */
export function loadFinisher(): Promise<void> {
  loaded ??= storeLoad<unknown>(FINISHER_KEY).then(
    (raw) => {
      const read = readFinisher(raw);
      if (read === undefined) set("unreadable", null);
      else set("read", read);
    },
    (err) => {
      console.warn("[yames] could not read today's finisher", err);
      loaded = null;
      set("unreadable", null);
    },
  );
  return loaded;
}

function queue<T>(write: () => Promise<T>): Promise<T> {
  const result = writing.then(write, write);
  writing = result;
  return result;
}

/** What a press was told. */
export type FinisherWrite = "saved" | "unchanged" | "unreadable" | "failed";

async function save(value: StoredFinisher | null): Promise<boolean> {
  try {
    await storeSave(FINISHER_KEY, value);
  } catch (err) {
    console.warn("[yames] could not keep today's finisher", err);
    return false;
  }
  writes += 1;
  set("read", value);
  return true;
}

const same = (a: StoredFinisher | null, b: StoredFinisher | null): boolean =>
  a === b || (!!a && !!b && a.jamId === b.jamId && a.title === b.title && a.day === b.day);

/**
 * The press: `choice` is the finisher for the day `now` falls on. `token`
 * names the press for its Undo (`undoFinisherPress`). The same jam already
 * chosen for that day: unchanged, nothing written, nothing to undo.
 */
export function setFinisherToday(choice: FinisherChoice, token: string, now: number): Promise<FinisherWrite> {
  return queue(async (): Promise<FinisherWrite> => {
    await loadFinisher();
    if (state !== "read") return "unreadable";
    const wrote: StoredFinisher = { jamId: choice.jamId, title: choice.title, day: dayKey(now) };
    const before = stored;
    if (same(before, wrote)) return "unchanged";
    if (!(await save(wrote))) return "failed";
    pressed.set(token, { before: before ? { ...before } : null, wrote });
    return "saved";
  });
}

/**
 * Today's "Remove" (fin1): the press on the finisher's row on Today. Clears
 * the key (null) only while it holds `jamId` for the day `now` falls on: the
 * row the player pressed. Anything else (no finisher, another jam, another
 * day's): unchanged, nothing written, nothing to undo. `token` names the
 * press for its Undo (`undoFinisherPress`), which puts back exactly the record
 * removed, and only while no write came after it. The jam itself is not
 * touched: this key is the only thing written.
 */
export function clearFinisherToday(jamId: string, token: string, now: number): Promise<FinisherWrite> {
  return queue(async (): Promise<FinisherWrite> => {
    await loadFinisher();
    if (state !== "read") return "unreadable";
    const before = stored;
    if (!before || before.day !== dayKey(now) || before.jamId !== jamId) return "unchanged";
    if (!(await save(null))) return "failed";
    pressed.set(token, { before: { ...before }, wrote: null, gen: writes });
    return "saved";
  });
}

/** Whether the press can still be undone, the key as read: it holds what the press wrote, and (a Remove) nothing was written since. */
function pressStands(press: { wrote: StoredFinisher | null; gen?: number }): boolean {
  return same(stored, press.wrote) && (press.gen === undefined || press.gen === writes);
}

/** What the Undo came to: undone; nothing to undo (`gone`: the press wrote nothing, or the key changed since); or not kept. */
export type FinisherUndo = "undone" | "gone" | "unreadable" | "failed";

/**
 * The Undo of the press `token`: the value it replaced, exactly, and only while
 * the key still holds what that press wrote. Spent once it has run.
 */
export function undoFinisherPress(token: string): Promise<FinisherUndo> {
  return queue(async (): Promise<FinisherUndo> => {
    const press = pressed.get(token);
    if (!press) return "gone";
    await loadFinisher();
    if (state !== "read") return "unreadable";
    if (!pressStands(press)) {
      pressed.delete(token);
      return "gone";
    }
    if (!(await save(press.before))) return "failed";
    pressed.delete(token);
    return "undone";
  });
}

/** The stored value as read (null while loading or unreadable). */
export function finisherStored(): StoredFinisher | null {
  return stored;
}

export function finisherState(): FinisherState {
  return state;
}

/** For tests: forget what was read, written and pressed. */
export function resetFinisherForTest(): void {
  state = "loading";
  stored = null;
  loaded = null;
  writing = Promise.resolve();
  writes = 0;
  pressed.clear();
  retired.clear();
  listeners.clear();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  void loadFinisher();
  return () => {
    listeners.delete(fn);
  };
}

/** The stored value, kept current. Loads it the first time a screen asks. */
export function useFinisherStored(): StoredFinisher | null {
  return useSyncExternalStore(subscribe, finisherStored, finisherStored);
}

/**
 * Whether the press `token` could still be undone: the key still holds what
 * it wrote. True while that is not known (the write not answered yet, the key
 * not read, the Undo already spent): only a later change says no. Reads
 * nothing from the store (c5a1bb review L3, pol3b).
 */
export function finisherPressHolds(token: string): boolean {
  if (retired.has(token)) return false;
  const press = pressed.get(token);
  if (!press || state !== "read") return true;
  if (pressStands(press)) return true;
  // Gone for good the first time it is seen not to stand: a later press's Undo
  // that puts this press's value back must not bring this Undo back (pol3b2 F4).
  retired.add(token);
  pressed.delete(token);
  return false;
}

function watch(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * `finisherPressHolds`, kept current: Ask's Undo of a finisher press goes
 * once a later press (the Jam screen's, or another of Ask's) has changed the
 * key, instead of staying to say it can no longer undo. `null`: not a
 * finisher's Undo, always true. Loads nothing.
 */
export function useFinisherPressHolds(token: string | null): boolean {
  const read = () => (token === null ? true : finisherPressHolds(token));
  return useSyncExternalStore(watch, read, read);
}
