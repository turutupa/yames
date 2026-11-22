/**
 * The coach's four stored keys: each reads anything as a valid value and never
 * throws, a stored null is "no choice", nothing is written until a writer is
 * called, and the 6.6 / 6.7 rules hold as pure functions.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = new Map<string, unknown>();
const saves: Array<[string, unknown]> = [];
let failLoad: string | null = null;
let failSave: string | null = null;

vi.mock("../ipc", () => ({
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

import {
  CARD_QUIET_DAYS,
  cardMayShow,
  COACH_STORED_DEFAULTS,
  coachGoalKnown,
  coachKeyStates,
  coachPressSettled,
  coachStored,
  coachStoredLoaded,
  coachStoredUnread,
  isSuppressed,
  loadCoachStored,
  milestoneSaid,
  lookBackSaid,
  readCards,
  readSaidLookBacks,
  readSaidMilestones,
  SAID_WEEKS_KEEP_DAYS,
  SAID_WEEKS_MAX,
  saidLookBacksForDisk,
  saveLookBackSaid,
  SAID_BENCHMARK_KEEP_DAYS,
  SAID_MILESTONES_MAX,
  saidMilestonesForDisk,
  saveMilestoneSaid,
  readGoal,
  readReminder,
  readSuggestions,
  readSuppressed,
  REMINDER_OFF,
  resetCoachStored,
  saveCardAsked,
  saveCardDismissed,
  saveGoal,
  saveReminder,
  saveSuggestions,
  saveSuppressed,
  saveUnsuppressed,
  subscribeCoachStored,
  SUPPRESS_DAYS,
  withCardAsked,
  withCardDismissed,
  withCardStopLifted,
  withSuppressed,
} from "./store";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 20, 12);
const MALFORMED: unknown[] = [undefined, null, 0, 1, true, "", "nonsense", [], [1, 2], {}, { a: 1 }, NaN];
const READ = { suggestions: "read", cards: "read", goal: "read", suppressed: "read", reminder: "read", milestones: "read", lookBacks: "read" } as const;

beforeEach(() => {
  disk.clear();
  saves.length = 0;
  failLoad = null;
  failSave = null;
  resetCoachStored();
});

describe("coach.suggestions", () => {
  it("reads \"asked\" as asked and everything else, null included, as the default \"on\"", () => {
    expect(readSuggestions("asked")).toBe("asked");
    expect(readSuggestions("on")).toBe("on");
    for (const raw of MALFORMED) expect(readSuggestions(raw)).toBe("on");
    expect(readSuggestions("ASKED")).toBe("on");
  });
});

describe("coach.cards", () => {
  it("reads a malformed value, or null, as no cards", () => {
    for (const raw of MALFORMED) expect(readCards(raw, NOW)).toEqual({});
  });

  it("keeps good records, drops bad ones, and keeps a kind it does not know", () => {
    const raw = {
      weekly: { dismissed: 1, lastDismissed: NOW },
      milestone: { dismissed: 0, lastDismissed: null },
      future: {},
      plateau: { lastDismissed: "yesterday", dismissed: 0 },
      goal: { dismissed: -1 },
      other: { dismissed: 1.5 },
      bare: 3,
    };
    expect(readCards(raw, NOW)).toEqual({
      weekly: { dismissed: 1, lastDismissed: NOW },
      milestone: { dismissed: 0, lastDismissed: null },
      future: { dismissed: 0, lastDismissed: null },
    });
  });

  it("stores no \"last shown\": an older record's is not read back (c4a1b, M2)", () => {
    expect(readCards({ weekly: { lastShown: NOW, dismissed: 1, lastDismissed: NOW } }, NOW)).toEqual({
      weekly: { dismissed: 1, lastDismissed: NOW },
    });
  });

  it("a dismissal dated in the future reads as the moment it was read (c4a1b, L7)", () => {
    const cards = readCards({ weekly: { dismissed: 1, lastDismissed: NOW + 365 * DAY } }, NOW);
    expect(cards.weekly.lastDismissed).toBe(NOW);
    expect(cardMayShow({ suggestions: "on", cards }, "weekly", NOW + CARD_QUIET_DAYS * DAY, READ)).toBe(true);
  });
});

describe("coach.goal", () => {
  it("reads a malformed value, or null, as no goal", () => {
    for (const raw of MALFORMED) expect(readGoal(raw)).toBeNull();
    expect(readGoal({ text: "   " })).toBeNull();
    expect(readGoal({ text: 42, at: NOW })).toBeNull();
    expect(readGoal({ text: "x".repeat(201), at: NOW })).toBeNull();
  });

  it("reads one sentence and its date; a missing date is null, not now", () => {
    expect(readGoal({ text: "  Play Sultans at 140  ", at: NOW })).toEqual({ text: "Play Sultans at 140", at: NOW });
    expect(readGoal({ text: "Funk", at: "monday" })).toEqual({ text: "Funk", at: null });
    expect(readGoal({ text: "x".repeat(200) })?.text).toHaveLength(200);
  });
});

describe("coach.suppressed", () => {
  it("reads a malformed value, or null, as nothing left out", () => {
    // `{ a: 1 }` is a well-formed entry (id "a", left out at 1 ms), so it is not in this list.
    for (const raw of MALFORMED.filter((r) => !(typeof r === "object" && r !== null && "a" in r))) {
      expect(readSuppressed(raw, NOW)).toEqual({});
    }
    expect(readSuppressed({ a: "x", b: null }, NOW)).toEqual({});
  });

  it("keeps ids with a date and drops the rest", () => {
    expect(readSuppressed({ "lean:first:late": NOW, bad: "x", neg: -5, "": NOW }, NOW)).toEqual({ "lean:first:late": NOW });
  });

  it("a line left out at a date in the future reads as left out when it was read (c4a1b, L7)", () => {
    const s = readSuppressed({ "lean:first:late": NOW + 365 * DAY }, NOW);
    expect(s).toEqual({ "lean:first:late": NOW });
    expect(isSuppressed(s, "lean:first:late", NOW + SUPPRESS_DAYS * DAY)).toBe(false);
  });
});

describe("the rules of DESIGN 6.6", () => {
  const on = { suggestions: "on" as const, cards: {} };

  it("a card never shown may show", () => {
    expect(cardMayShow(on, "weekly", NOW, READ)).toBe(true);
  });

  it("\"Only when I ask\" shows no card of any kind", () => {
    expect(cardMayShow({ suggestions: "asked", cards: {} }, "weekly", NOW, READ)).toBe(false);
    expect(cardMayShow({ suggestions: "asked", cards: {} }, "milestone", NOW, READ)).toBe(false);
  });

  it("a dismissed kind does not return for seven days, then may", () => {
    const cards = withCardDismissed({}, "weekly", NOW);
    expect(cardMayShow({ suggestions: "on", cards }, "weekly", NOW + (CARD_QUIET_DAYS * DAY - 1), READ)).toBe(false);
    expect(cardMayShow({ suggestions: "on", cards }, "weekly", NOW + CARD_QUIET_DAYS * DAY, READ)).toBe(true);
    // Another kind is not held by it.
    expect(cardMayShow({ suggestions: "on", cards }, "plateau", NOW, READ)).toBe(true);
  });

  it("after two dismissals, not until asked", () => {
    let cards = withCardDismissed({}, "plateau", NOW);
    cards = withCardDismissed(cards, "plateau", NOW + 8 * DAY);
    expect(cards.plateau.dismissed).toBe(2);
    expect(cardMayShow({ suggestions: "on", cards }, "plateau", NOW + 400 * DAY, READ)).toBe(false);
    cards = withCardAsked(cards, "plateau");
    expect(cardMayShow({ suggestions: "on", cards }, "plateau", NOW + 400 * DAY, READ)).toBe(true);
  });

  // Owner, 2026-11-21: On lifts "until you ask" from now, never a Hide's seven days.
  it("On (withCardStopLifted) keeps the last Hide's seven days and leaves a kind hidden once alone", () => {
    const once = withCardDismissed({}, "weekly", NOW);
    expect(withCardStopLifted(once, "weekly")).toBe(once);
    let twice = withCardDismissed({}, "plateau", NOW);
    twice = withCardDismissed(twice, "plateau", NOW + 8 * DAY);
    const lifted = withCardStopLifted(twice, "plateau");
    expect(lifted.plateau).toEqual({ dismissed: 0, lastDismissed: NOW + 8 * DAY });
    expect(cardMayShow({ suggestions: "on", cards: lifted }, "plateau", NOW + 9 * DAY, READ)).toBe(false);
    expect(cardMayShow({ suggestions: "on", cards: lifted }, "plateau", NOW + 15 * DAY, READ)).toBe(true);
  });

  // c4a1c, F1: either key may hold "Only when I ask" or two dismissals.
  it.each(["loading", "unreadable"] as const)("no card while coach.suggestions or coach.cards is %s", (state) => {
    expect(cardMayShow(on, "weekly", NOW, { ...READ, suggestions: state })).toBe(false);
    expect(cardMayShow(on, "weekly", NOW, { ...READ, cards: state })).toBe(false);
    // The two other keys do not hold a card back.
    expect(cardMayShow(on, "weekly", NOW, { ...READ, goal: state, suppressed: state })).toBe(true);
  });

  it("the states as the store has them: loading until the load, unreadable after a failed read", async () => {
    expect(coachKeyStates()).toEqual({
      suggestions: "loading",
      cards: "loading",
      goal: "loading",
      suppressed: "loading",
      reminder: "loading",
      milestones: "loading",
      lookBacks: "loading",
    });
    expect(cardMayShow(coachStored(), "weekly", NOW, coachKeyStates())).toBe(false);
    failLoad = "coach.suggestions";
    await loadCoachStored();
    expect(coachKeyStates()).toEqual({ ...READ, suggestions: "unreadable" });
    // The same object until something changes (a `useSyncExternalStore` snapshot).
    expect(coachKeyStates()).toBe(coachKeyStates());
    expect(cardMayShow(coachStored(), "weekly", NOW, coachKeyStates())).toBe(false);
    // Settings → Coach's row sets the whole value: now it is known.
    saveSuggestions("on");
    expect(coachKeyStates().suggestions).toBe("read");
    expect(cardMayShow(coachStored(), "weekly", NOW, coachKeyStates())).toBe(true);
  });
});

describe("the rule of DESIGN 6.7: thirty days left out", () => {
  it("a line left out is out for thirty days, then may return", () => {
    const s = withSuppressed({}, "tempoEvenness:100:90", NOW);
    expect(isSuppressed(s, "tempoEvenness:100:90", NOW + SUPPRESS_DAYS * DAY - 1)).toBe(true);
    expect(isSuppressed(s, "tempoEvenness:100:90", NOW + SUPPRESS_DAYS * DAY)).toBe(false);
    expect(isSuppressed(s, "other", NOW)).toBe(false);
  });

  // c4a2b, L6: nothing is removed that the player did not press; an expired entry is ignored when read.
  it("leaving a line out keeps the ids whose thirty days are over; they read as not left out", () => {
    const old = withSuppressed({}, "old", NOW - 31 * DAY);
    const both = withSuppressed(old, "new", NOW);
    expect(both).toEqual({ old: NOW - 31 * DAY, new: NOW });
    expect(isSuppressed(both, "old", NOW)).toBe(false);
  });
});

describe("the values in memory and the store", () => {
  it("before the load: the defaults, and not loaded", () => {
    expect(coachStoredLoaded()).toBe(false);
    expect(coachStored()).toEqual(COACH_STORED_DEFAULTS);
  });

  it("a player who never opened the coach: the load reads defaults and writes nothing", async () => {
    const got = await loadCoachStored();
    expect(got).toEqual({ suggestions: "on", cards: {}, goal: null, suppressed: {}, reminder: REMINDER_OFF, milestones: {}, lookBacks: {} });
    expect(coachStoredLoaded()).toBe(true);
    expect(saves).toEqual([]);
  });

  it("stored nulls read back as no choice, and are not rewritten", async () => {
    for (const key of ["coach.suggestions", "coach.cards", "coach.goal", "coach.suppressed", "coach.reminder"]) disk.set(key, null);
    expect(await loadCoachStored()).toEqual(COACH_STORED_DEFAULTS);
    expect(saves).toEqual([]);
  });

  it("an unreadable key is its default; the others still load", async () => {
    disk.set("coach.goal", { text: "Learn the blues", at: NOW });
    disk.set("coach.suggestions", "asked");
    failLoad = "coach.suggestions";
    const got = await loadCoachStored();
    expect(got.suggestions).toBe("on");
    expect(got.goal).toEqual({ text: "Learn the blues", at: NOW });
  });

  it("each writer writes its own key and only that", async () => {
    await loadCoachStored();
    saveSuggestions("asked");
    saveGoal("  Play in a band  ", NOW);
    expect(saveCardDismissed("weekly", NOW + 1)).toBe("saved");
    expect(saveSuppressed("lean:last:late", NOW)).toBe("saved");
    await Promise.resolve();
    expect(saves.map(([key]) => key)).toEqual(["coach.suggestions", "coach.goal", "coach.cards", "coach.suppressed"]);
    expect(disk.get("coach.goal")).toEqual({ text: "Play in a band", at: NOW });
    expect(disk.get("coach.cards")).toEqual({ weekly: { dismissed: 1, lastDismissed: NOW + 1 } });
    expect(coachStored().suggestions).toBe("asked");
  });

  it("a goal that is empty or too long is not written", async () => {
    await loadCoachStored();
    expect(saveGoal("   ", NOW)).toBeNull();
    expect(saveGoal("x".repeat(201), NOW)).toBeNull();
    expect(saves).toEqual([]);
  });

  it("asking for a card with nothing to clear writes nothing; with dismissals it clears them", async () => {
    await loadCoachStored();
    expect(saveCardAsked("weekly")).toBe("unchanged");
    expect(saves).toEqual([]);
    saveCardDismissed("weekly", NOW);
    expect(saveCardAsked("weekly")).toBe("saved");
    expect(coachStored().cards.weekly).toEqual({ dismissed: 0, lastDismissed: null });
  });

  it("leave out and its undo", async () => {
    await loadCoachStored();
    saveSuppressed("place:afterHeld:late", NOW);
    expect(isSuppressed(coachStored().suppressed, "place:afterHeld:late", NOW)).toBe(true);
    saveUnsuppressed("place:afterHeld:late");
    expect(coachStored().suppressed).toEqual({});
    const before = saves.length;
    expect(saveUnsuppressed("never-left-out")).toBe("unchanged");
    expect(saves.length).toBe(before);
  });

  // c4a1b, M1: a map is written whole, so a press before the load must not start from `{}`.
  it("a dismissal and a leave-out before the load are replayed onto what is on disk, not over it", async () => {
    disk.set("coach.cards", { weekly: { dismissed: 2, lastDismissed: NOW - DAY } });
    disk.set("coach.suppressed", { "lean:first:late": NOW - DAY });
    expect(saveCardDismissed("plateau", NOW)).toBe("queued");
    expect(saveSuppressed("place:shift:early", NOW)).toBe("queued");
    // Shown at once, and nothing on disk replaced before the read.
    expect(coachStored().cards.plateau).toEqual({ dismissed: 1, lastDismissed: NOW });
    expect(saves).toEqual([]);
    await loadCoachStored();
    const cards = { weekly: { dismissed: 2, lastDismissed: NOW - DAY }, plateau: { dismissed: 1, lastDismissed: NOW } };
    const suppressed = { "lean:first:late": NOW - DAY, "place:shift:early": NOW };
    expect(coachStored().cards).toEqual(cards);
    expect(coachStored().suppressed).toEqual(suppressed);
    expect(disk.get("coach.cards")).toEqual(cards);
    expect(disk.get("coach.suppressed")).toEqual(suppressed);
  });

  it("an asked card before the load acts on what is on disk; an undo with no leave-out of its own before it touches nothing", async () => {
    disk.set("coach.cards", { weekly: { dismissed: 2, lastDismissed: NOW - DAY } });
    disk.set("coach.suppressed", { "lean:first:late": NOW - DAY, "lean:last:early": NOW - DAY });
    // c4a1c, F3: an entry nobody has read yet is not deleted by an Undo that never saw it.
    expect(saveUnsuppressed("lean:first:late")).toBe("unchanged");
    expect(saveCardAsked("weekly")).toBe("queued");
    await loadCoachStored();
    expect(coachStored().suppressed).toEqual({ "lean:first:late": NOW - DAY, "lean:last:early": NOW - DAY });
    expect(coachStored().cards.weekly).toEqual({ dismissed: 0, lastDismissed: null });
    expect(disk.get("coach.cards")).toEqual({ weekly: { dismissed: 0, lastDismissed: null } });
    // F7: the press on coach.cards writes coach.cards alone.
    expect(saves.map(([key]) => key)).toEqual(["coach.cards"]);
  });

  // c4a1c, F7: a press on one map key before the load leaves the other key unwritten.
  it("a press on one map key before the load writes that key and not the other", async () => {
    disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW - DAY } });
    disk.set("coach.suppressed", { "lean:first:late": NOW - DAY });
    expect(saveSuppressed("place:shift:early", NOW)).toBe("queued");
    await loadCoachStored();
    expect(saves.map(([key]) => key)).toEqual(["coach.suppressed"]);
    expect(disk.get("coach.cards")).toEqual({ weekly: { dismissed: 1, lastDismissed: NOW - DAY } });
  });

  // c4a1c, F3.
  it("a leave-out and its undo, both before the load, leave the stored entry exactly as it was", async () => {
    disk.set("coach.suppressed", { "lean:first:late": NOW - 10 * DAY });
    expect(saveSuppressed("lean:first:late", NOW)).toBe("queued");
    expect(isSuppressed(coachStored().suppressed, "lean:first:late", NOW)).toBe(true);
    expect(saveUnsuppressed("lean:first:late")).toBe("queued");
    // Back at once on screen.
    expect(coachStored().suppressed).toEqual({});
    await loadCoachStored();
    expect(coachStored().suppressed).toEqual({ "lean:first:late": NOW - 10 * DAY });
    expect(disk.get("coach.suppressed")).toEqual({ "lean:first:late": NOW - 10 * DAY });
    expect(saves).toEqual([]);
  });

  it("an undo before the load cancels only its own line's leave-out", async () => {
    disk.set("coach.suppressed", { old: NOW - DAY });
    saveSuppressed("a", NOW);
    saveSuppressed("b", NOW);
    saveUnsuppressed("a");
    expect(coachStored().suppressed).toEqual({ b: NOW });
    await loadCoachStored();
    expect(disk.get("coach.suppressed")).toEqual({ old: NOW - DAY, b: NOW });
  });

  it("a press before the load that changes nothing on what is read writes nothing", async () => {
    expect(saveCardAsked("weekly")).toBe("queued");
    await loadCoachStored();
    expect(saves).toEqual([]);
  });

  // c4a1c, F4.
  it("a caller told \"queued\" hears how it ended: saved when the key reads, not saved when it does not", async () => {
    disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW - DAY } });
    failLoad = "coach.suppressed";
    expect(saveCardDismissed("plateau", NOW)).toBe("queued");
    expect(saveSuppressed("early", NOW)).toBe("queued");
    expect(await coachPressSettled("cards")).toBe("saved");
    expect(await coachPressSettled("suppressed")).toBe("notSaved");
    expect(disk.get("coach.suppressed")).toBeUndefined();
  });

  it("a save that fails is reported as not saved", async () => {
    await loadCoachStored();
    failSave = "coach.cards";
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(saveCardDismissed("weekly", NOW)).toBe("saved");
      expect(await coachPressSettled("cards")).toBe("notSaved");
      failSave = null;
      saveCardDismissed("weekly", NOW + 1);
      expect(await coachPressSettled("cards")).toBe("saved");
    } finally {
      quiet.mockRestore();
    }
  });

  it("a map key that could not be read is never written over: refused after the load, kept in memory only before", async () => {
    disk.set("coach.suppressed", { "lean:first:late": NOW - DAY });
    failLoad = "coach.suppressed";
    expect(saveSuppressed("early", NOW)).toBe("queued");
    await loadCoachStored();
    expect(coachStoredUnread("suppressed")).toBe(true);
    expect(saveSuppressed("late", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
    expect(disk.get("coach.suppressed")).toEqual({ "lean:first:late": NOW - DAY });
  });

  // c4a1b, L5.
  it("a goal that could not be read is unknown, not \"no goal\": nothing replaces it", async () => {
    disk.set("coach.goal", { text: "Learn the blues", at: NOW - DAY });
    failLoad = "coach.goal";
    await loadCoachStored();
    expect(coachStoredUnread("goal")).toBe(true);
    expect(coachGoalKnown()).toBe(false);
    expect(saveGoal("Play in a band", NOW)).toBeNull();
    expect(saves).toEqual([]);
  });

  it("before the load, the goal is not known and is not written", () => {
    expect(coachGoalKnown()).toBe(false);
    expect(saveGoal("Play in a band", NOW)).toBeNull();
    expect(saves).toEqual([]);
  });

  // c4a1b, L4.
  it("putting back the goal a new one replaced brings back its own date", async () => {
    disk.set("coach.goal", { text: "Learn the blues", at: NOW - 10 * DAY });
    await loadCoachStored();
    saveGoal("Play in a band", NOW);
    expect(saveGoal("Learn the blues", NOW + 1, { restore: true })).toEqual({ text: "Learn the blues", at: NOW - 10 * DAY });
    expect(disk.get("coach.goal")).toEqual({ text: "Learn the blues", at: NOW - 10 * DAY });
    // Any other text is dated now.
    expect(saveGoal("Join a band", NOW + 2)?.at).toBe(NOW + 2);
  });

  // c4a2b, L3: the same words typed again are a new press, dated the day they were typed.
  it("a replaced goal typed again (not an Undo) is dated now", async () => {
    disk.set("coach.goal", { text: "Blues in A", at: NOW - 17 * DAY });
    await loadCoachStored();
    saveGoal("Sweep at 90", NOW - DAY);
    expect(saveGoal("Blues in A", NOW)).toEqual({ text: "Blues in A", at: NOW });
    expect(disk.get("coach.goal")).toEqual({ text: "Blues in A", at: NOW });
  });

  // c4a1c, F2: not only the last one replaced.
  it("undo, undo: each goal comes back with its own date", async () => {
    await loadCoachStored();
    saveGoal("A", NOW + 1);
    saveGoal("B", NOW + 2);
    saveGoal("C", NOW + 3);
    expect(saveGoal("B", NOW + 4, { restore: true })).toEqual({ text: "B", at: NOW + 2 });
    expect(disk.get("coach.goal")).toEqual({ text: "B", at: NOW + 2 });
    expect(saveGoal("A", NOW + 5, { restore: true })).toEqual({ text: "A", at: NOW + 1 });
    expect(disk.get("coach.goal")).toEqual({ text: "A", at: NOW + 1 });
  });

  // c4a2b, L2: the goal and Suggestions say how their save ended, as the map keys do.
  it("a goal or a Suggestions choice that could not be saved is reported as not saved", async () => {
    await loadCoachStored();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      failSave = "coach.goal";
      expect(saveGoal("Join a band", NOW)).not.toBeNull();
      expect(await coachPressSettled("goal")).toBe("notSaved");
      failSave = "coach.suggestions";
      saveSuggestions("asked");
      expect(await coachPressSettled("suggestions")).toBe("notSaved");
      failSave = null;
      saveGoal("Learn the blues", NOW + 1);
      saveSuggestions("on");
      expect(await coachPressSettled("goal")).toBe("saved");
      expect(await coachPressSettled("suggestions")).toBe("saved");
    } finally {
      quiet.mockRestore();
    }
  });

  // c4a1c, F6.
  it("a whole value of a shape this build does not read is unreadable, and nothing replaces it", async () => {
    disk.set("coach.suggestions", "never");
    disk.set("coach.cards", [1, 2]);
    disk.set("coach.goal", "Join a band");
    disk.set("coach.suppressed", "x");
    await loadCoachStored();
    expect(coachKeyStates()).toEqual({
      suggestions: "unreadable",
      cards: "unreadable",
      goal: "unreadable",
      suppressed: "unreadable",
      reminder: "read",
      milestones: "read",
      lookBacks: "read",
    });
    expect(coachGoalKnown()).toBe(false);
    expect(saveGoal("Play in a band", NOW)).toBeNull();
    expect(saveCardDismissed("weekly", NOW)).toBe("notRead");
    expect(saveSuppressed("lean:first:late", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
  });

  it("a press keeps the map entries it could not read, and a kept card's unknown fields", async () => {
    const odd = { dismissed: "many" };
    disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW - DAY, colour: "red" }, later: odd });
    disk.set("coach.suppressed", { "lean:first:late": NOW - DAY, bad: "x", "": NOW - DAY });
    await loadCoachStored();
    expect(saveCardDismissed("weekly", NOW)).toBe("saved");
    expect(saveSuppressed("place:shift:early", NOW)).toBe("saved");
    expect(disk.get("coach.cards")).toEqual({ weekly: { dismissed: 2, lastDismissed: NOW, colour: "red" }, later: odd });
    expect(disk.get("coach.suppressed")).toEqual({ "lean:first:late": NOW - DAY, bad: "x", "": NOW - DAY, "place:shift:early": NOW });
    // A press on the kind it could not read writes that kind over its own fields, the press's two
    // changed; it counts from "closed" (two dismissals, c4a2b L6), which is what it was read as.
    saveCardDismissed("later", NOW);
    expect((disk.get("coach.cards") as Record<string, unknown>).later).toEqual({ dismissed: 3, lastDismissed: NOW });
  });

  // c4a2b, L6: an entry this build cannot read, inside a key it can, fails closed.
  it("a malformed entry reads as dismissed until asked / left out, and is written back as it was", async () => {
    const odd = { dismissed: "2" };
    disk.set("coach.cards", { goal: odd });
    disk.set("coach.suppressed", { x: { at: NOW - DAY, why: "later build" } });
    await loadCoachStored();
    expect(coachKeyStates()).toEqual(READ);
    expect(cardMayShow(coachStored(), "goal", NOW, coachKeyStates())).toBe(false);
    expect(isSuppressed(coachStored().suppressed, "x", NOW + 365 * DAY)).toBe(true);
    // A press on another entry writes both malformed entries back exactly.
    saveCardDismissed("weekly", NOW);
    saveSuppressed("y", NOW);
    expect(disk.get("coach.cards")).toEqual({ goal: odd, weekly: { dismissed: 1, lastDismissed: NOW } });
    expect(disk.get("coach.suppressed")).toEqual({ x: { at: NOW - DAY, why: "later build" }, y: NOW });
  });

  // c4a2b, L6: a press on line B neither deletes line A's expired entry nor rewrites a future date.
  it("a press on one line leaves every other entry on disk exactly as it was", async () => {
    const later = Date.now() + 365 * DAY;
    const stale = { "lean:first:late": Date.now() - 40 * DAY, "lean:last:early": later };
    disk.set("coach.suppressed", stale);
    disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: later } });
    await loadCoachStored();
    const at = Date.now();
    saveSuppressed("place:shift:early", at);
    saveCardDismissed("plateau", at);
    expect(disk.get("coach.suppressed")).toEqual({ ...stale, "place:shift:early": at });
    expect(disk.get("coach.cards")).toEqual({ weekly: { dismissed: 1, lastDismissed: later }, plateau: { dismissed: 1, lastDismissed: at } });
  });

  it("a goal with fields this build does not know: one press replaces it, and its Undo puts the stored value back exactly", async () => {
    const raw = { text: "  Learn the blues ", at: "monday", mood: "keen" };
    disk.set("coach.goal", raw);
    await loadCoachStored();
    expect(coachStored().goal).toEqual({ text: "Learn the blues", at: null });
    expect(saveGoal("Join a band", NOW)).toEqual({ text: "Join a band", at: NOW });
    expect(saveGoal("Learn the blues", NOW + 1, { restore: true })).toEqual({ text: "Learn the blues", at: null });
    expect(disk.get("coach.goal")).toEqual(raw);
  });

  // c4a1b, L7.
  it("a date in the future on disk reads as now and the file is not rewritten", async () => {
    const later = Date.now() + 365 * DAY;
    disk.set("coach.suppressed", { "lean:first:late": later });
    disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: later } });
    await loadCoachStored();
    expect(coachStored().suppressed["lean:first:late"]).toBeLessThanOrEqual(Date.now());
    expect(coachStored().cards.weekly.lastDismissed).toBeLessThanOrEqual(Date.now());
    expect(saves).toEqual([]);
    expect(disk.get("coach.suppressed")).toEqual({ "lean:first:late": later });
  });

  it("a press made before the load finished is not undone by the load", async () => {
    disk.set("coach.suggestions", "on");
    disk.set("coach.goal", { text: "Old goal", at: NOW - DAY });
    const loading = loadCoachStored();
    saveSuggestions("asked");
    await loading;
    expect(coachStored().suggestions).toBe("asked");
    expect(coachStored().goal?.text).toBe("Old goal");
  });

  it("listeners hear each change", async () => {
    await loadCoachStored();
    const heard = vi.fn();
    const off = subscribeCoachStored(heard);
    saveSuggestions("asked");
    off();
    saveSuggestions("on");
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("coach.reminder (leg rem2)", () => {
  const ALL = [0, 1, 2, 3, 4, 5, 6];
  const MALFORMED_REMINDERS: unknown[] = [
    ...MALFORMED,
    { on: "yes", time: "18:00", days: ALL },
    { on: true, time: "6pm", days: ALL },
    { on: true, time: "24:00", days: ALL },
    { on: true, time: "18:60", days: ALL },
    { on: true, time: "8:00", days: ALL },
    { on: true, time: 1800, days: ALL },
    { on: true, time: "18:00" },
    { on: true, time: "18:00", days: "weekdays" },
    { on: true, time: "18:00", days: [7] },
    { on: true, time: "18:00", days: [-1] },
    { on: true, time: "18:00", days: [1.5] },
    { on: true, time: "18:00", days: ["1"] },
    { time: "18:00", days: ALL },
  ];

  it.each(MALFORMED_REMINDERS.map((raw) => [JSON.stringify(raw) ?? String(raw), raw]))(
    "reads %s as off and never throws",
    (_name, raw) => {
      expect(readReminder(raw)).toEqual(REMINDER_OFF);
    },
  );

  it("off by default: 18:00 and all seven days are what the first On fills", () => {
    expect(COACH_STORED_DEFAULTS.reminder).toEqual({ on: false, time: "18:00", days: ALL, since: null });
  });

  it("reads a valid value; repeated days once, in order; a bad `since` as null", () => {
    expect(readReminder({ on: true, time: "07:30", days: [5, 1, 1], since: NOW })).toEqual({
      on: true,
      time: "07:30",
      days: [1, 5],
      since: NOW,
    });
    expect(readReminder({ on: true, time: "23:59", days: [], since: "x" })).toEqual({
      on: true,
      time: "23:59",
      days: [],
      since: null,
    });
  });

  it("nothing is written at the load, with or without a value", async () => {
    disk.set("coach.reminder", { on: true, time: "18:00", days: [1], since: NOW });
    await loadCoachStored();
    expect(coachStored().reminder).toEqual({ on: true, time: "18:00", days: [1], since: NOW });
    expect(coachKeyStates().reminder).toBe("read");
    expect(saves).toEqual([]);
  });

  it("a value this build does not read is unreadable, reads as off, and is not rewritten at the load", async () => {
    disk.set("coach.reminder", { on: true, time: "18:00", days: "weekdays", tone: "soft" });
    await loadCoachStored();
    expect(coachKeyStates().reminder).toBe("unreadable");
    expect(coachStored().reminder.on).toBe(false);
    expect(saves).toEqual([]);
    // The row's press is the whole value: it saves, keeping the field this build does not know.
    expect(saveReminder({ on: true, time: "18:00", days: ALL }, NOW)).not.toBeNull();
    expect(disk.get("coach.reminder")).toEqual({ on: true, time: "18:00", days: ALL, since: NOW, tone: "soft" });
    expect(coachKeyStates().reminder).toBe("read");
  });

  it("a failed read is unreadable and reads as off", async () => {
    failLoad = "coach.reminder";
    await loadCoachStored();
    expect(coachKeyStates().reminder).toBe("unreadable");
    expect(coachStored().reminder).toEqual(REMINDER_OFF);
  });

  it("is refused before the load: the row waits for it", () => {
    expect(saveReminder({ on: true, time: "18:00", days: ALL }, NOW)).toBeNull();
    expect(saves).toEqual([]);
  });

  it("On dates the press, changes while on keep that date, Off clears it", async () => {
    await loadCoachStored();
    expect(saveReminder({ on: true, time: "18:00", days: ALL }, NOW)?.since).toBe(NOW);
    expect(saveReminder({ on: true, time: "19:15", days: [1, 3] }, NOW + DAY)).toEqual({
      on: true,
      time: "19:15",
      days: [1, 3],
      since: NOW,
    });
    expect(saveReminder({ on: false, time: "19:15", days: [1, 3] }, NOW + 2 * DAY)?.since).toBeNull();
    // Off keeps the time and days, so the next On comes back to them.
    expect(disk.get("coach.reminder")).toEqual({ on: false, time: "19:15", days: [1, 3], since: null });
    expect(saveReminder({ on: true, time: "19:15", days: [1, 3] }, NOW + 3 * DAY)?.since).toBe(NOW + 3 * DAY);
    expect(await coachPressSettled("reminder")).toBe("saved");
  });

  it("writes nothing for a press that changes nothing or is not a reminder", async () => {
    await loadCoachStored();
    expect(saveReminder({ on: false, time: "18:00", days: ALL }, NOW)).toBeNull();
    expect(saveReminder({ on: true, time: "25:00", days: ALL }, NOW)).toBeNull();
    expect(saveReminder({ on: true, time: "18:00", days: [9] }, NOW)).toBeNull();
    expect(saves).toEqual([]);
  });

  it("a failed save says notSaved", async () => {
    await loadCoachStored();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      failSave = "coach.reminder";
      saveReminder({ on: true, time: "18:00", days: ALL }, NOW);
      expect(await coachPressSettled("reminder")).toBe("notSaved");
      expect(coachStored().reminder.on).toBe(true);
    } finally {
      quiet.mockRestore();
    }
  });
});

describe("coach.milestones (leg mso1): a milestone is said once, ever", () => {
  const quietly = async (run: () => Promise<void>) => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await run();
    } finally {
      quiet.mockRestore();
    }
  };

  it("reads a map of id → time; an entry it cannot read is held as said; anything else is empty", () => {
    expect(readSaidMilestones({ "stepDone:p/s1": NOW, odd: "later build", "": NOW })).toEqual({
      "stepDone:p/s1": NOW,
      odd: Number.POSITIVE_INFINITY,
    });
    for (const raw of MALFORMED) if (!(typeof raw === "object" && raw !== null && !Array.isArray(raw))) expect(readSaidMilestones(raw)).toEqual({});
  });

  it("nothing is written before the store was read, and the load writes nothing", async () => {
    expect(saveMilestoneSaid("firstPassed", NOW)).toBe("notRead");
    expect(milestoneSaid(coachStored().milestones, "firstPassed")).toBe(false);
    disk.set("coach.milestones", { "stepDone:p/s1": NOW - DAY });
    await loadCoachStored();
    expect(saves).toEqual([]);
    expect(coachKeyStates().milestones).toBe("read");
    expect(milestoneSaid(coachStored().milestones, "stepDone:p/s1")).toBe(true);
  });

  // pol3b2 F3: an id from before pol3b (no `@<start>`) still counts for the Session it was shown in.
  it("a benchmark said under the old id is not said again; an earlier Session's old id does not count", () => {
    const start = NOW - DAY;
    const said = { "benchmark:p/e/2026-11-20": start + 60_000 };
    expect(milestoneSaid(said, `benchmark:p/e/2026-11-20@${start}`)).toBe(true);
    // Shown before this Session began: another improvement, said.
    expect(milestoneSaid(said, `benchmark:p/e/2026-11-20@${start + 120_000}`)).toBe(false);
    expect(milestoneSaid(said, `benchmark:p/x/2026-11-20@${start}`)).toBe(false);
    expect(milestoneSaid({ "stepDone:p/s1": NOW }, "stepDone:p/s1@1")).toBe(false);
  });

  it("an unreadable value (a failed read, or not a map) is not overwritten and nothing is recorded", async () => {
    failLoad = "coach.milestones";
    await loadCoachStored();
    expect(coachKeyStates().milestones).toBe("unreadable");
    expect(saveMilestoneSaid("firstPassed", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
    resetCoachStored();
    failLoad = null;
    disk.set("coach.milestones", ["firstPassed"]);
    await loadCoachStored();
    expect(coachKeyStates().milestones).toBe("unreadable");
    expect(saveMilestoneSaid("firstPassed", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
    expect(disk.get("coach.milestones")).toEqual(["firstPassed"]);
  });

  it("records once: a second call (a re-render, StrictMode's double effect) writes nothing more", async () => {
    await loadCoachStored();
    expect(saveMilestoneSaid("stepDone:p/s3", NOW)).toBe("saved");
    expect(saveMilestoneSaid("stepDone:p/s3", NOW + 1)).toBe("unchanged");
    expect(await coachPressSettled("milestones")).toBe("saved");
    expect(saves).toEqual([["coach.milestones", { "stepDone:p/s3": NOW }]]);
    // Step 4 is another milestone.
    expect(saveMilestoneSaid("stepDone:p/s4", NOW + 2)).toBe("saved");
    expect(await coachPressSettled("milestones")).toBe("saved");
    expect(disk.get("coach.milestones")).toEqual({ "stepDone:p/s3": NOW, "stepDone:p/s4": NOW + 2 });
  });

  // mso1 review L1 (pol3b): "another writer" here is this process's store
  // changed since the load (the mock re-reads its Map); a second app
  // instance's writes to the file are not seen by the re-read.
  it("keeps what this process's store gained since the load, and an entry this build cannot read, as they are", async () => {
    disk.set("coach.milestones", { odd: { at: NOW, by: "later build" } });
    await loadCoachStored();
    disk.set("coach.milestones", { odd: { at: NOW, by: "later build" }, "pathDone:q": NOW - 5 });
    saveMilestoneSaid("levelDone:p/l1", NOW);
    expect(await coachPressSettled("milestones")).toBe("saved");
    expect(disk.get("coach.milestones")).toEqual({ odd: { at: NOW, by: "later build" }, "pathDone:q": NOW - 5, "levelDone:p/l1": NOW });
  });

  it("a value that turned unreadable on disk since the load is not overwritten (notSaved; said for this run)", async () => {
    await loadCoachStored();
    disk.set("coach.milestones", "hand edit");
    await quietly(async () => {
      saveMilestoneSaid("firstPassed", NOW);
      expect(await coachPressSettled("milestones")).toBe("notSaved");
    });
    expect(disk.get("coach.milestones")).toBe("hand edit");
    expect(milestoneSaid(coachStored().milestones, "firstPassed")).toBe(true);
  });

  it("a failed save says notSaved and the milestone stays said for this run", async () => {
    await loadCoachStored();
    failSave = "coach.milestones";
    await quietly(async () => {
      saveMilestoneSaid("firstPassed", NOW);
      expect(await coachPressSettled("milestones")).toBe("notSaved");
    });
    expect(milestoneSaid(coachStored().milestones, "firstPassed")).toBe(true);
  });

  it("is bounded: a benchmark said over eight days ago is dropped, and past the cap the oldest go", () => {
    const out = saidMilestonesForDisk(
      { "benchmark:p/e/2026-11-01": NOW - (SAID_BENCHMARK_KEEP_DAYS + 1) * DAY, "benchmark:p/e/2026-11-19": NOW - DAY, "stepDone:p/s1": NOW - 400 * DAY },
      {},
      NOW,
    );
    expect(Object.keys(out).sort()).toEqual(["benchmark:p/e/2026-11-19", "stepDone:p/s1"]);
    // pol3b2 F2: shown by a clock that was far behind, its Session yesterday: kept; both old: dropped.
    const stale = NOW - (SAID_BENCHMARK_KEEP_DAYS + 30) * DAY;
    const byStart = saidMilestonesForDisk(
      { [`benchmark:p/e/2026-11-20@${NOW - DAY}`]: stale, [`benchmark:p/e/2026-10-01@${stale}`]: stale },
      {},
      NOW,
    );
    expect(Object.keys(byStart)).toEqual([`benchmark:p/e/2026-11-20@${NOW - DAY}`]);
    const many: Record<string, number> = {};
    for (let i = 0; i < SAID_MILESTONES_MAX + 10; i += 1) many[`stepDone:p/s${i}`] = NOW - (SAID_MILESTONES_MAX + 10 - i);
    const capped = saidMilestonesForDisk({ odd: "later build" }, many, NOW);
    // The unreadable entry is kept; the oldest timed ones made room.
    expect(Object.keys(capped)).toHaveLength(SAID_MILESTONES_MAX);
    expect(capped.odd).toBe("later build");
    expect(capped["stepDone:p/s0"]).toBeUndefined();
    expect(capped[`stepDone:p/s${SAID_MILESTONES_MAX + 9}`]).toBe(NOW - 1);
  });

  it("past the cap, benchmarks then Steps go; the first pass, a Level, a Path and a later build's ids never (mso1 L3, L4; pol3b)", () => {
    const many: Record<string, number> = {};
    for (let i = 0; i < SAID_MILESTONES_MAX; i += 1) many[`stepDone:p/s${i}`] = NOW - DAY + i;
    // Older than every Step: what "oldest first" used to drop.
    const kept = { firstPassed: NOW - 300 * DAY, "levelDone:p/l1": NOW - 299 * DAY, "pathDone:p": NOW - 298 * DAY, v: 2 };
    const fresh = { "benchmark:p/e/7@1": NOW - 2 * DAY, "benchmark:p/e/14@2": NOW - 3 * DAY };
    const capped = saidMilestonesForDisk({ ...kept, ...fresh }, many, NOW);
    for (const id of Object.keys(kept)) expect(capped[id], id).toBeDefined();
    // Six over: the two benchmarks first, then the four oldest Steps.
    for (const id of Object.keys(fresh)) expect(capped[id], id).toBeUndefined();
    for (let i = 0; i < 4; i += 1) expect(capped[`stepDone:p/s${i}`]).toBeUndefined();
    expect(capped["stepDone:p/s4"]).toBeDefined();
    expect(Object.keys(capped)).toHaveLength(SAID_MILESTONES_MAX);
  });

  it("an older build never reads or writes the key; this build's other keys load as before beside it", async () => {
    disk.set("coach.milestones", { firstPassed: NOW });
    disk.set("coach.suggestions", "asked");
    await loadCoachStored();
    expect(coachStored().suggestions).toBe("asked");
    expect(saveCardDismissed("weekly", NOW)).toBe("saved");
    // A press on another key does not touch it.
    expect(saves.map(([key]) => key)).toEqual(["coach.cards"]);
  });
});

describe("coach.lookBacks (leg lb2): each week's look-back is shown once", () => {
  const quietly = async (run: () => Promise<void>) => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await run();
    } finally {
      quiet.mockRestore();
    }
  };

  it("reads a map of week → time; an entry it cannot read is held as said; anything else is empty", () => {
    expect(readSaidLookBacks({ "2026-11-09": NOW, "2026-11-02": "later build", "": NOW })).toEqual({
      "2026-11-09": NOW,
      "2026-11-02": Number.POSITIVE_INFINITY,
    });
    for (const raw of MALFORMED) if (!(typeof raw === "object" && raw !== null && !Array.isArray(raw))) expect(readSaidLookBacks(raw)).toEqual({});
  });

  it("a week is said when its id is stored, or when a stored week shares most of its days (the first weekday changed)", () => {
    const said = { "2026-11-09": NOW };
    expect(lookBackSaid(said, "2026-11-09")).toBe(true);
    // The region now starts its weeks on Sunday: the same days, a day earlier.
    expect(lookBackSaid(said, "2026-11-08")).toBe(true);
    // H1: the next Sunday-first week (15..21) shares one day with 09..15: another week.
    expect(lookBackSaid(said, "2026-11-15")).toBe(false);
    // The next whole week and the one before are other weeks.
    expect(lookBackSaid(said, "2026-11-16")).toBe(false);
    expect(lookBackSaid(said, "2026-11-02")).toBe(false);
    // Across a month and a year's edge.
    expect(lookBackSaid({ "2026-12-28": NOW }, "2027-01-03")).toBe(false);
    expect(lookBackSaid({ "2026-12-28": NOW }, "2026-12-27")).toBe(true);
    expect(lookBackSaid({ "2026-12-28": NOW }, "2027-01-04")).toBe(false);
    // An id that is not a date matches only itself; a date that does not exist is not one.
    expect(lookBackSaid({ "v2:2026-11-09": NOW }, "2026-11-09")).toBe(false);
    expect(lookBackSaid({ "2026-02-31": NOW }, "2026-03-03")).toBe(false);
    expect(lookBackSaid({}, "2026-11-09")).toBe(false);
  });

  it("H1: Monday 2026-11-09 shown; the region turns Sunday-first (next week 2026-11-15) or Saturday-first (next week 2026-11-14): the next week is still shown", () => {
    const said = { "2026-11-09": NOW };
    // The same days under the new first weekday: said.
    expect(lookBackSaid(said, "2026-11-08")).toBe(true);
    expect(lookBackSaid(said, "2026-11-07")).toBe(true);
    // The next week under the new first weekday: not said.
    expect(lookBackSaid(said, "2026-11-15")).toBe(false);
    expect(lookBackSaid(said, "2026-11-14")).toBe(false);
    // The other direction: Sunday 2026-11-08 shown, the next Monday week.
    expect(lookBackSaid({ "2026-11-08": NOW }, "2026-11-16")).toBe(false);
    expect(lookBackSaid({ "2026-11-08": NOW }, "2026-11-09")).toBe(true);
  });

  it("nothing is written before the store was read, and the load writes nothing", async () => {
    expect(saveLookBackSaid("2026-11-09", NOW)).toBe("notRead");
    expect(lookBackSaid(coachStored().lookBacks, "2026-11-09")).toBe(false);
    disk.set("coach.lookBacks", { "2026-11-02": NOW - 7 * DAY });
    await loadCoachStored();
    expect(saves).toEqual([]);
    expect(coachKeyStates().lookBacks).toBe("read");
    expect(lookBackSaid(coachStored().lookBacks, "2026-11-02")).toBe(true);
  });

  it("an unreadable value (a failed read, or not a map) is not overwritten and nothing is recorded", async () => {
    failLoad = "coach.lookBacks";
    await loadCoachStored();
    expect(coachKeyStates().lookBacks).toBe("unreadable");
    expect(saveLookBackSaid("2026-11-09", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
    resetCoachStored();
    failLoad = null;
    disk.set("coach.lookBacks", ["2026-11-09"]);
    await loadCoachStored();
    expect(coachKeyStates().lookBacks).toBe("unreadable");
    expect(saveLookBackSaid("2026-11-09", NOW)).toBe("notRead");
    expect(saves).toEqual([]);
    expect(disk.get("coach.lookBacks")).toEqual(["2026-11-09"]);
  });

  it("records once: a second call (a re-render, StrictMode's double effect) or the same week shifted a day writes nothing more", async () => {
    await loadCoachStored();
    expect(saveLookBackSaid("2026-11-09", NOW)).toBe("saved");
    expect(saveLookBackSaid("2026-11-09", NOW + 1)).toBe("unchanged");
    expect(saveLookBackSaid("2026-11-08", NOW + 2)).toBe("unchanged");
    expect(await coachPressSettled("lookBacks")).toBe("saved");
    expect(saves).toEqual([["coach.lookBacks", { "2026-11-09": NOW }]]);
    // The next week is another look-back.
    expect(saveLookBackSaid("2026-11-16", NOW + 7 * DAY)).toBe("saved");
    expect(await coachPressSettled("lookBacks")).toBe("saved");
    expect(disk.get("coach.lookBacks")).toEqual({ "2026-11-09": NOW, "2026-11-16": NOW + 7 * DAY });
  });

  it("keeps an entry this build cannot read, and what this process's store holds, as they are", async () => {
    disk.set("coach.lookBacks", { "v2:2026-11-02": { at: NOW, by: "later build" }, "2026-11-02": "odd" });
    await loadCoachStored();
    expect(lookBackSaid(coachStored().lookBacks, "2026-11-02")).toBe(true);
    saveLookBackSaid("2026-11-09", NOW);
    expect(await coachPressSettled("lookBacks")).toBe("saved");
    expect(disk.get("coach.lookBacks")).toEqual({ "v2:2026-11-02": { at: NOW, by: "later build" }, "2026-11-02": "odd", "2026-11-09": NOW });
  });

  it("a value that turned unreadable in the store since the load is not overwritten (notSaved; said for this run)", async () => {
    await loadCoachStored();
    disk.set("coach.lookBacks", "hand edit");
    await quietly(async () => {
      saveLookBackSaid("2026-11-09", NOW);
      expect(await coachPressSettled("lookBacks")).toBe("notSaved");
    });
    expect(disk.get("coach.lookBacks")).toBe("hand edit");
    expect(lookBackSaid(coachStored().lookBacks, "2026-11-09")).toBe(true);
  });

  it("a failed save says notSaved and the week stays said for this run", async () => {
    await loadCoachStored();
    failSave = "coach.lookBacks";
    await quietly(async () => {
      saveLookBackSaid("2026-11-09", NOW);
      expect(await coachPressSettled("lookBacks")).toBe("notSaved");
    });
    expect(lookBackSaid(coachStored().lookBacks, "2026-11-09")).toBe(true);
  });

  it("is bounded: a week too old to be offered again is dropped; past the cap the oldest weeks go; an id that is not a week stays", () => {
    // NOW is 2026-11-20; the look-back on offer then is the week of 2026-11-09.
    const out = saidLookBacksForDisk({ "2026-10-19": NOW - 32 * DAY, "2026-10-26": NOW - 25 * DAY, "v2:x": "later build" }, { "2026-11-09": NOW }, NOW);
    expect(Object.keys(out).sort()).toEqual(["2026-10-26", "2026-11-09", "v2:x"]);
    expect(SAID_WEEKS_KEEP_DAYS).toBeGreaterThanOrEqual(14);
    // Past the cap (weeks dated in the future, a clock moved back): the oldest weeks go, the other id stays.
    const many: Record<string, number> = {};
    for (let i = 0; i < SAID_WEEKS_MAX + 5; i += 1) {
      const d = new Date(2027, 0, 4 + 7 * i);
      many[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`] = NOW;
    }
    const capped = saidLookBacksForDisk({ "v2:x": "later build" }, many, NOW);
    expect(Object.keys(capped)).toHaveLength(SAID_WEEKS_MAX + 1);
    expect(capped["v2:x"]).toBe("later build");
    expect(capped["2027-01-04"]).toBeUndefined();
  });

  it("is its own key: a milestone's record and a press on another key leave it alone, and its record touches nothing else", async () => {
    disk.set("coach.lookBacks", { "2026-11-02": NOW - 7 * DAY });
    disk.set("coach.suggestions", "asked");
    await loadCoachStored();
    expect(coachStored().suggestions).toBe("asked");
    expect(saveCardDismissed("weekly", NOW)).toBe("saved");
    saveMilestoneSaid("firstPassed", NOW);
    expect(await coachPressSettled("milestones")).toBe("saved");
    expect(saves.map(([key]) => key)).toEqual(["coach.cards", "coach.milestones"]);
    saveLookBackSaid("2026-11-09", NOW);
    expect(await coachPressSettled("lookBacks")).toBe("saved");
    expect(saves.map(([key]) => key)).toEqual(["coach.cards", "coach.milestones", "coach.lookBacks"]);
    expect(milestoneSaid(coachStored().milestones, "2026-11-09")).toBe(false);
  });
});
