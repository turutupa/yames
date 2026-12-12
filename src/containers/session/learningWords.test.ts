/**
 * w3-polish2 (card #179 items 1 and 4): one word for each thing, in every
 * place a player reads it, in English (the other 14 languages are translated
 * from these and listed in plans/coach/LOCALES-UNREAD.md).
 *
 * - Item 1: a Path is "in my Paths" (Add to / Remove from), the daily mix is
 *   the switch inside it. No "subscribe" and no "follow" left on the Path
 *   page, in Ask's tool words, or in help. The model-facing `follow_path` tool
 *   and its notes are not player copy and are not touched.
 * - Item 4: the climb is "Push the tempo" everywhere, its result the "top
 *   clean tempo", and Test out says what it does: "Skip by testing out".
 */
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";

const en = (key: string, values: Record<string, unknown> = {}) => i18n.t(key, { lng: "en", ...values }) as string;

const MY_PATHS_KEYS = [
  "session.paths.subscribe",
  "session.paths.unsubscribe",
  "session.paths.subscribed",
  "session.paths.subscribeHow",
  "session.paths.subscribeCap",
  "session.paths.unsubscribedNote",
  "session.paths.levelSubscribed",
  "help.entry.screen.path",
  "help.entry.screen.today",
  "help.entry.word.benchmark",
  "coachTools.receipt.followPath",
  "coachTools.receipt.followPathLevel",
  "coachTools.propose.followPath",
  "coachTools.propose.followPathLevel",
  "coachTools.choice.followPath",
  "coachTools.verb.follow",
  "coachTools.why.notNow.notFollowed",
  "coachTools.why.notNow.following",
  "coachTools.why.refused.cap",
  "coachTools.yours.unfollowing",
];

const CLIMB_KEYS = [
  "session.edge.start",
  "session.edge.kick",
  "session.edge.offerTitle",
  "session.edge.reached",
  "session.edge.done",
  "session.edge.recap",
  "coachTools.verb.findEdge",
  "coachTools.receipt.findEdge",
  "coachTools.propose.findEdge",
  "coachTools.propose.findEdgeNoBpm",
  "help.entry.screen.step",
];

describe("one word for a Path you plan from: my Paths", () => {
  it.each(MY_PATHS_KEYS)("%s never says subscribe or follow", (key) => {
    const said = en(key, { cap: 4, n: 3, path: "Shred", level: "Beginner" });
    expect(said).not.toMatch(/subscri|follow/i);
  });

  it("the Path page's words", () => {
    expect(en("session.paths.subscribe")).toBe("Add to my Paths");
    expect(en("session.paths.unsubscribe")).toBe("Remove from my Paths");
    expect(en("session.paths.subscribed")).toBe("In my Paths");
    expect(en("coachTools.verb.follow")).toBe("Add it to my Paths");
  });
});

describe("one name for the climb: Push the tempo", () => {
  it.each(CLIMB_KEYS)("%s never says edge", (key) => {
    expect(en(key, { bpm: 90, title: "Box 1", path: "Shred", step: 2 })).not.toMatch(/edge/i);
  });

  it("its button, its result and Test out", () => {
    expect(en("session.edge.start")).toBe("Push the tempo");
    expect(en("session.edge.reached", { bpm: 90 })).toBe("Top clean tempo so far: 90 BPM");
    expect(en("session.paths.testOut")).toBe("Skip by testing out");
    expect(en("coachTools.verb.testOut")).toBe("Skip by testing out");
  });
});

describe("the Step's help names the button by its own words (final panel, tech #6)", () => {
  const langs = Object.keys(i18n.options.resources ?? {});
  it("covers every language", () => {
    expect(langs).toHaveLength(15);
  });
  it.each(langs)("%s: help.entry.screen.step says the Step page's Skip by testing out label", (lng) => {
    const button = i18n.t("session.paths.testOut", { lng }) as string;
    expect(i18n.t("help.entry.screen.step", { lng })).toContain(button);
  });
});
