/**
 * inst2: "Guitar or bass?" gets "Not now" (the relay, 2026-11-21 ~15:45: "It
 * hides the question for 7 days, then asks again once"). Kept in `coach.cards`
 * as the kind `instrumentAsk`. What the store's reviewer holds it to: no write
 * without a press; nothing written while `coach.cards` is not loaded or could
 * not be read; a null (or no record) reads as never pressed; one clock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const disk = new Map<string, unknown>();
const saves: Array<[string, unknown]> = [];
let failLoad: string | null = null;
let failSave: string | null = null;

vi.mock("../../ipc", () => ({
  storeLoad: vi.fn(async (key: string) => {
    if (key === failLoad) throw new Error("store unreadable");
    return disk.get(key);
  }),
  storeSave: vi.fn(async (key: string, value: unknown) => {
    if (key === failSave) throw new Error("store unwritable");
    saves.push([key, value]);
    disk.set(key, value);
  }),
}));

import i18n from "../../i18n";
import {
  CARD_QUIET_DAYS,
  cardQuietOver,
  coachStored,
  loadCoachStored,
  readCards,
  resetCoachStored,
  saveCardRestored,
  withCardRestored,
} from "../../coach/store";
import { setCoachClickPlaying, setCoachSessionBusy } from "../../hooks/coachLoadGate";
import {
  INSTRUMENT_ASK_CARD,
  instrumentChoice,
  notNowInstrumentAsk,
  publishInstrumentChoice,
  registerInstrumentApplier,
  resetInstrumentChoiceForTests,
} from "../../instrumentChoice";
import { InstrumentAsk } from "./InstrumentAsk";

const t = i18n.t.bind(i18n);
const DAY = 86_400_000;
const applied: Array<[string, boolean]> = [];

beforeEach(() => {
  disk.clear();
  saves.length = 0;
  failLoad = null;
  failSave = null;
  applied.length = 0;
  resetCoachStored();
  resetInstrumentChoiceForTests();
  setCoachClickPlaying(false);
  setCoachSessionBusy(false);
  registerInstrumentApplier(async (id, picked) => {
    applied.push([id, picked]);
    publishInstrumentChoice({ read: true, instrument: id, picked });
    return true;
  });
  publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });
});
afterEach(() => {
  setCoachClickPlaying(false);
  setCoachSessionBusy(false);
});

const settle = () => act(async () => {
  await loadCoachStored().catch(() => {});
  await new Promise((r) => setTimeout(r, 0));
});
const cardsSaved = () => saves.filter(([k]) => k === "coach.cards");

describe("the rule (pure)", () => {
  const now = Date.UTC(2026, 10, 21, 18);

  it("no record, or a null one, reads as never pressed", () => {
    expect(cardQuietOver({}, INSTRUMENT_ASK_CARD, now, "read")).toBe(true);
    const cards = readCards({ [INSTRUMENT_ASK_CARD]: null }, now);
    expect(cardQuietOver(cards, INSTRUMENT_ASK_CARD, now, "read")).toBe(true);
  });

  it("one press: hidden for seven days, then asked again; two presses: not again", () => {
    const once = { [INSTRUMENT_ASK_CARD]: { dismissed: 1, lastDismissed: now } };
    expect(cardQuietOver(once, INSTRUMENT_ASK_CARD, now + CARD_QUIET_DAYS * DAY - 1, "read")).toBe(false);
    expect(cardQuietOver(once, INSTRUMENT_ASK_CARD, now + CARD_QUIET_DAYS * DAY, "read")).toBe(true);
    const twice = { [INSTRUMENT_ASK_CARD]: { dismissed: 2, lastDismissed: now } };
    expect(cardQuietOver(twice, INSTRUMENT_ASK_CARD, now + 365 * DAY, "read")).toBe(false);
  });

  it("fails closed while coach.cards is loading or unreadable", () => {
    expect(cardQuietOver({}, INSTRUMENT_ASK_CARD, now, "loading")).toBe(false);
    expect(cardQuietOver({}, INSTRUMENT_ASK_CARD, now, "unreadable")).toBe(false);
  });

  it("the Undo's record goes back as it was: an entry the press made goes; the same object when nothing moved", () => {
    const pressed = { weekly: { dismissed: 1, lastDismissed: now }, [INSTRUMENT_ASK_CARD]: { dismissed: 1, lastDismissed: now } };
    expect(withCardRestored(pressed, INSTRUMENT_ASK_CARD, undefined)).toEqual({ weekly: pressed.weekly });
    const before = { dismissed: 1, lastDismissed: now - 8 * DAY };
    expect(withCardRestored(pressed, INSTRUMENT_ASK_CARD, before)[INSTRUMENT_ASK_CARD]).toBe(before);
    const same = { [INSTRUMENT_ASK_CARD]: before };
    expect(withCardRestored(same, INSTRUMENT_ASK_CARD, before)).toBe(same);
    expect(withCardRestored({}, INSTRUMENT_ASK_CARD, undefined)).toEqual({});
  });
});

describe("the writes", () => {
  it("nothing is written without a press: Today asks, the store is read, and coach.cards is untouched", async () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    expect(screen.getByTestId("today-instrument-ask-not-now")).toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it("before coach.cards is loaded: Today does not ask and a press is refused, nothing written", () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
    expect(notNowInstrumentAsk(Date.now())).toBeNull();
    expect(saves).toEqual([]);
  });

  it("coach.cards unreadable: Today does not ask, a press writes nothing; Settings still asks", async () => {
    failLoad = "coach.cards";
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
    expect(notNowInstrumentAsk(Date.now())).toBeNull();
    expect(saveCardRestored(INSTRUMENT_ASK_CARD, undefined)).toBe("notRead");
    expect(saves).toEqual([]);
    render(<InstrumentAsk testId="settings-ask" />);
    expect(screen.getByTestId("settings-ask")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-ask-not-now")).toBeNull();
  });

  it("a press stores when and how many times, keeps the other kinds as they were, and is not a choice of instrument", async () => {
    const weekly = { dismissed: 1, lastDismissed: 1_000, later: "a field this build does not know" };
    disk.set("coach.cards", { weekly });
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    const before = Date.now();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    const after = Date.now();
    expect(cardsSaved()).toHaveLength(1);
    const written = cardsSaved()[0][1] as Record<string, { dismissed: number; lastDismissed: number }>;
    expect(written.weekly).toEqual(weekly);
    expect(written[INSTRUMENT_ASK_CARD].dismissed).toBe(1);
    expect(written[INSTRUMENT_ASK_CARD].lastDismissed).toBeGreaterThanOrEqual(before);
    expect(written[INSTRUMENT_ASK_CARD].lastDismissed).toBeLessThanOrEqual(after);
    // Not a choice: nothing about the instrument, still the fallback, still unnamed.
    expect(applied).toEqual([]);
    expect(saves.some(([k]) => k === "instrument" || k === "instrumentPicked")).toBe(false);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
  });

  it("refused during a Take or a Session: nothing shown, nothing written", async () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    act(() => setCoachClickPlaying(true));
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
    expect(notNowInstrumentAsk(Date.now())).toBeNull();
    act(() => {
      setCoachClickPlaying(false);
      setCoachSessionBusy(true);
    });
    expect(notNowInstrumentAsk(Date.now())).toBeNull();
    expect(saves).toEqual([]);
  });
});

describe("on Today", () => {
  it("four buttons, the last quieter; Not now: a receipt that says so, the question gone, Undo puts it back as it was", async () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    // inst3: the wizard's three answers, then "Not now".
    expect(
      Array.from(screen.getByTestId("today-instrument-ask").querySelectorAll("button")).map((b) => b.getAttribute("data-testid")),
    ).toEqual([
      "today-instrument-ask-electric-guitar",
      "today-instrument-ask-acoustic-guitar",
      "today-instrument-ask-bass",
      "today-instrument-ask-not-now",
    ]);
    expect(screen.getByTestId("today-instrument-ask-not-now")).toHaveClass("instrument-ask-later");
    expect(screen.getByTestId("today-instrument-ask-not-now")).toHaveTextContent(t("notebook.reminder.instrument.notNow"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
    expect(screen.getByTestId("today-instrument-ask-receipt")).toHaveTextContent(t("notebook.reminder.instrument.notNowHidden"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-undo"));
    });
    await settle();
    expect(screen.getByTestId("today-instrument-ask")).toBeInTheDocument();
    // The entry the press made is gone again.
    expect(cardsSaved().at(-1)![1]).toEqual({});
    expect(coachStored().cards[INSTRUMENT_ASK_CARD]).toBeUndefined();
  });

  it("asked again seven days after one Not now, once: a second Not now ends it on Today; Settings keeps asking", async () => {
    const pressedAt = Date.now() - 1_000;
    disk.set("coach.cards", { [INSTRUMENT_ASK_CARD]: { dismissed: 1, lastDismissed: pressedAt } });
    const early = render(<InstrumentAsk testId="today-instrument-ask" now={pressedAt + 6 * DAY} />);
    await settle();
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
    early.unmount();
    // The second press stores the real moment, so for it the first press is put
    // seven days and a moment in the past, on a fresh launch.
    resetCoachStored();
    disk.set("coach.cards", { [INSTRUMENT_ASK_CARD]: { dismissed: 1, lastDismissed: Date.now() - CARD_QUIET_DAYS * DAY - 1 } });
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    expect(screen.getByTestId("today-instrument-ask")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    expect(screen.getByTestId("today-instrument-ask-receipt")).toHaveTextContent(t("notebook.reminder.instrument.notNowForGood"));
    expect((disk.get("coach.cards") as Record<string, { dismissed: number }>)[INSTRUMENT_ASK_CARD].dismissed).toBe(2);
    // A year on, Today still does not ask; Settings → Coach does, with no Not now.
    const year = render(<InstrumentAsk testId="later" now={Date.now() + 365 * DAY} />);
    expect(screen.queryByTestId("later")).toBeNull();
    year.unmount();
    render(<InstrumentAsk testId="settings-ask" />);
    expect(screen.getByTestId("settings-ask")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-ask-not-now")).toBeNull();
  });

  it("the second Not now's Undo puts back the first press exactly, so Today asks again", async () => {
    const first = { dismissed: 1, lastDismissed: Date.now() - 8 * DAY, later: "kept" };
    disk.set("coach.cards", { [INSTRUMENT_ASK_CARD]: first });
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-undo"));
    });
    await settle();
    expect(disk.get("coach.cards")).toEqual({ [INSTRUMENT_ASK_CARD]: first });
    expect(screen.getByTestId("today-instrument-ask")).toBeInTheDocument();
  });

  it("a Take that starts over the receipt retires its Undo", async () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    act(() => setCoachClickPlaying(true));
    expect(screen.queryByTestId("today-instrument-ask-receipt")).toBeNull();
    act(() => setCoachClickPlaying(false));
    expect(screen.getByTestId("today-instrument-ask-receipt")).toBeInTheDocument();
    expect(screen.queryByTestId("today-instrument-ask-undo")).toBeNull();
  });

  it("pol3c: a Not now answered since in Settings → Coach leaves no receipt and no Undo on Today", async () => {
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    expect(screen.getByTestId("today-instrument-ask-undo")).toBeInTheDocument();
    // Settings is an overlay: Today stays mounted while the player answers Bass there.
    act(() => publishInstrumentChoice({ read: true, instrument: "bass", picked: true }));
    expect(screen.queryByTestId("today-instrument-ask-receipt")).toBeNull();
    expect(screen.queryByTestId("today-instrument-ask-undo")).toBeNull();
    expect(screen.queryByTestId("today-instrument-ask")).toBeNull();
  });

  it("pol3c: a failed save that lands after a Take does not bring the retired Undo back (Settings stays mounted)", async () => {
    let settleSave: (ok: boolean) => void = () => {};
    registerInstrumentApplier(() => new Promise<boolean>((r) => (settleSave = r)));
    render(<InstrumentAsk testId="settings-ask" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("settings-ask-bass"));
    });
    expect(screen.getByTestId("settings-ask-undo")).toBeInTheDocument();
    act(() => setCoachClickPlaying(true));
    act(() => setCoachClickPlaying(false));
    expect(screen.queryByTestId("settings-ask-undo")).toBeNull();
    await act(async () => {
      settleSave(false);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.getByTestId("settings-ask-receipt")).toHaveTextContent(t("notebook.ui.notSaved"));
    expect(screen.queryByTestId("settings-ask-undo")).toBeNull();
  });

  it("a save that does not land says so", async () => {
    failSave = "coach.cards";
    render(<InstrumentAsk testId="today-instrument-ask" now={Date.now()} />);
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-instrument-ask-not-now"));
    });
    await settle();
    expect(screen.getByTestId("today-instrument-ask-receipt")).toHaveTextContent(t("notebook.ui.notSaved"));
  });
});
