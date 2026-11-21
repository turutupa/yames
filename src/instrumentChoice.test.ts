/**
 * inst1: a fallback instrument is not a choice. What an install's store says
 * (`instrumentPickedFrom`), and the question's one press and its Undo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCoachClickPlaying, setCoachSessionBusy } from "./hooks/coachLoadGate";
import {
  answerInstrument,
  instrumentAskDue,
  instrumentChoice,
  instrumentPickedFrom,
  instrumentUndoGood,
  publishInstrumentChoice,
  registerInstrumentApplier,
  resetInstrumentChoiceForTests,
  undoInstrumentAnswer,
} from "./instrumentChoice";

describe("instrumentPickedFrom: what the store already says", () => {
  it.each([
    // [instrument, instrumentPicked, onboarding.skipped, picked?]
    [undefined, undefined, undefined, null],
    ["", undefined, undefined, null],
    [42, true, undefined, null],
    // The marker, written from inst1 on.
    ["electric-guitar", true, ["instrument"], true],
    ["electric-guitar", false, undefined, false],
    ["electric-guitar", false, [], false],
    // Only a press sets anything but the electric guitar: a false marker under one is an older writer's.
    ["bass", false, ["instrument"], true],
    // No marker (an install from before): the fallback only ever wrote the electric guitar.
    ["bass", undefined, ["instrument"], true],
    ["acoustic-guitar", undefined, ["instrument"], true],
    ["drums", undefined, undefined, true],
    ["other", undefined, ["instrument"], true],
    ["electric-guitar", undefined, ["instrument", "ready"], false],
    ["electric-guitar", undefined, ["sound-look"], true],
    ["electric-guitar", undefined, [], true],
    ["electric-guitar", undefined, undefined, true],
    ["electric-guitar", undefined, "instrument", true],
    ["electric-guitar", "yes", ["instrument"], false],
  ] as const)("%j / %j / %j -> %j", (instrument, picked, skipped, expected) => {
    expect(instrumentPickedFrom(instrument, picked, skipped)).toBe(expected);
  });
});

describe("the question's press and its Undo", () => {
  const applied: Array<[string, boolean]> = [];
  let saveOk = true;
  const applier = vi.fn(async (id: string, picked: boolean) => {
    applied.push([id, picked]);
    return saveOk;
  });

  beforeEach(() => {
    resetInstrumentChoiceForTests();
    applied.length = 0;
    saveOk = true;
    applier.mockClear();
    setCoachClickPlaying(false);
    setCoachSessionBusy(false);
  });
  afterEach(() => {
    setCoachClickPlaying(false);
    setCoachSessionBusy(false);
  });

  const fallback = () => {
    registerInstrumentApplier(applier);
    publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });
  };

  it("is owed only once read, on the electric-guitar fallback", () => {
    expect(instrumentAskDue(instrumentChoice())).toBe(false);
    expect(instrumentAskDue({ read: false, instrument: "electric-guitar", picked: false })).toBe(false);
    expect(instrumentAskDue({ read: true, instrument: "electric-guitar", picked: true })).toBe(false);
    expect(instrumentAskDue({ read: true, instrument: "bass", picked: false })).toBe(false);
    expect(instrumentAskDue({ read: true, instrument: "electric-guitar", picked: false })).toBe(true);
  });

  it("Bass sets the bass, picked; a second press finds it answered", async () => {
    fallback();
    const done = answerInstrument("bass");
    expect(done).not.toBeNull();
    expect(applied).toEqual([["bass", true]]);
    expect(await done!.saved).toBe(true);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "bass", picked: true });
    expect(answerInstrument("guitar")).toBeNull();
    expect(applied).toHaveLength(1);
  });

  it("Guitar keeps the electric guitar and only marks it picked", () => {
    fallback();
    answerInstrument("guitar");
    expect(applied).toEqual([["electric-guitar", true]]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: true });
  });

  it("Undo puts back exactly the fallback, so the question is owed again", () => {
    fallback();
    const done = answerInstrument("bass")!;
    expect(instrumentUndoGood(done.undo)).toBe(true);
    expect(undoInstrumentAnswer(done.undo)).not.toBeNull();
    expect(applied).toEqual([
      ["bass", true],
      ["electric-guitar", false],
    ]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
    expect(instrumentAskDue(instrumentChoice())).toBe(true);
    // Twice is refused: nothing to undo now.
    expect(undoInstrumentAnswer(done.undo)).toBeNull();
    expect(applied).toHaveLength(2);
  });

  it("Undo is refused once the instrument moved by another way", () => {
    fallback();
    const done = answerInstrument("bass")!;
    publishInstrumentChoice({ read: true, instrument: "drums", picked: true });
    expect(instrumentUndoGood(done.undo)).toBe(false);
    expect(undoInstrumentAnswer(done.undo)).toBeNull();
    expect(applied).toEqual([["bass", true]]);
  });

  it("nothing while the click sounds or a Session runs (a Take): no answer, no Undo", () => {
    fallback();
    setCoachClickPlaying(true);
    expect(answerInstrument("bass")).toBeNull();
    setCoachClickPlaying(false);
    setCoachSessionBusy(true);
    expect(answerInstrument("bass")).toBeNull();
    setCoachSessionBusy(false);
    const done = answerInstrument("bass")!;
    setCoachClickPlaying(true);
    expect(undoInstrumentAnswer(done.undo)).toBeNull();
    expect(applied).toEqual([["bass", true]]);
  });

  it("nothing before the store was read, and nothing with no applier", () => {
    registerInstrumentApplier(applier);
    expect(answerInstrument("bass")).toBeNull();
    resetInstrumentChoiceForTests();
    publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });
    expect(answerInstrument("bass")).toBeNull();
    expect(applied).toEqual([]);
  });

  it("an unregistered applier stays registered when an older one unregisters", () => {
    const older = vi.fn(async () => true);
    const offOlder = registerInstrumentApplier(older);
    registerInstrumentApplier(applier);
    offOlder();
    publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });
    answerInstrument("bass");
    expect(older).not.toHaveBeenCalled();
    expect(applied).toEqual([["bass", true]]);
  });
});
