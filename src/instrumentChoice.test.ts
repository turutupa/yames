/**
 * inst1: a fallback instrument is not a choice. What an install's store says
 * (`instrumentPickedFrom`), and the question's one press and its Undo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCoachClickPlaying, setCoachSessionBusy } from "./hooks/coachLoadGate";
import {
  answerInstrument,
  INSTRUMENT_ANSWERS,
  instrumentAskDue,
  instrumentChoice,
  type InstrumentAnswer,
  instrumentPickedFrom,
  instrumentUndoGood,
  noteInstrumentPick,
  publishInstrumentChoice,
  registerInstrumentApplier,
  resetInstrumentChoiceForTests,
  undoInstrumentAnswer,
} from "./instrumentChoice";
import i18n from "./i18n";
import { coachInstrumentLabel } from "./hooks/useSession";
import { formatMiniReportContext } from "./coach/miniReport";
import { buildRephrasePrompt } from "./hooks/useToolCoach";
import type { SessionReport } from "./types";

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
    expect(answerInstrument("electric-guitar")).toBeNull();
    expect(applied).toHaveLength(1);
  });

  it("Electric guitar keeps the electric guitar and only marks it picked", () => {
    fallback();
    answerInstrument("electric-guitar");
    expect(applied).toEqual([["electric-guitar", true]]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: true });
  });

  // inst3: the wizard's three answers; the acoustic guitar is stored as itself.
  it("the answers are the wizard's three, in its order; Acoustic guitar stores the acoustic guitar, picked", () => {
    expect(INSTRUMENT_ANSWERS).toEqual(["electric-guitar", "acoustic-guitar", "bass"]);
    fallback();
    const done = answerInstrument("acoustic-guitar")!;
    expect(applied).toEqual([["acoustic-guitar", true]]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "acoustic-guitar", picked: true });
    expect(done.undo).toEqual({ back: "electric-guitar", left: "acoustic-guitar", pick: 0 });
  });

  it("anything that is not one of the three writes nothing", () => {
    fallback();
    for (const other of ["guitar", "drums", "piano", "other", ""]) {
      expect(answerInstrument(other as InstrumentAnswer)).toBeNull();
    }
    expect(applied).toEqual([]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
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

  // inst3 LOW-3: the same id picked again in Settings → Devices is that
  // player's choice; the question's Undo may not unpick it.
  it("Undo is refused once the same instrument is picked again elsewhere", () => {
    fallback();
    const done = answerInstrument("acoustic-guitar")!;
    expect(instrumentUndoGood(done.undo)).toBe(true);
    // What MainWindow's Settings path does: count the press, publish the same choice.
    noteInstrumentPick();
    publishInstrumentChoice({ read: true, instrument: "acoustic-guitar", picked: true });
    expect(instrumentUndoGood(done.undo)).toBe(false);
    expect(undoInstrumentAnswer(done.undo)).toBeNull();
    expect(applied).toEqual([["acoustic-guitar", true]]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "acoustic-guitar", picked: true });
  });

  it("an applier that counts the question's own press keeps its Undo good", () => {
    registerInstrumentApplier(async (id, picked) => {
      if (picked) noteInstrumentPick();
      applied.push([id, picked]);
      return true;
    });
    publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });
    const done = answerInstrument("bass")!;
    expect(done.undo.pick).toBe(1);
    expect(instrumentUndoGood(done.undo)).toBe(true);
    expect(undoInstrumentAnswer(done.undo)).not.toBeNull();
    expect(applied).toEqual([
      ["bass", true],
      ["electric-guitar", false],
    ]);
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

// inst1b, M5: the coach never states as known what was never chosen, and never
// tells a player who chose bass "guitar".
describe("what the coach is told about the instrument", () => {
  const report = {
    score: 70,
    meanDeviationMs: 0,
    meanAbsDeviationMs: 5,
    stdDeviationMs: 5,
    gridCorrelation: 0.9,
    totalBeats: 16,
    skippedBeats: 0,
    hitsCount: 14,
    missCount: 2,
  } as unknown as SessionReport;

  it("the fallback gives the prompts no instrument; a choice names it", () => {
    expect(coachInstrumentLabel("electric-guitar", false)).toBe("");
    expect(coachInstrumentLabel("electric-guitar", true)).toBe("electric guitar");
    expect(coachInstrumentLabel("bass", true)).toBe("bass guitar");
  });

  it("the mini-report's prompt leaves the instrument out when there is none", () => {
    const none = formatMiniReportContext(120, 4, 88, report, "");
    expect(none).toContain("The player just finished a passage.");
    expect(none).not.toMatch(/guitar|\(\)/);
    expect(formatMiniReportContext(120, 4, 88, report, "bass guitar")).toContain("The player (bass guitar) just finished");
  });

  // inst1c (inst1b re-read, M-2): the tool coach's rephrase prompt, both branches.
  it("the rephrase prompt names the instrument only when there is one", () => {
    const args = { template: "Steady.", scenario: "on-grid" as never, narrativeBlock: "" };
    const none = buildRephrasePrompt({ ...args, instrumentLabel: "" });
    expect(none).toContain("Rephrase this practice-coach observation for the player.");
    expect(none).not.toMatch(/guitar|player of/);
    expect(buildRephrasePrompt({ ...args, instrumentLabel: "bass guitar" })).toContain(
      "Rephrase this practice-coach observation for a player of bass guitar.",
    );
  });

  it('"I can\'t hear ..." names no instrument', () => {
    expect(i18n.t("session.run.noInput")).not.toMatch(/guitar/i);
  });
});
