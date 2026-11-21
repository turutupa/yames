/**
 * `make_finisher`'s command words (leg c5a1b): every language's `finisher`
 * lines reach the tool, whole lines only, on Jam (the jam on screen) and by a
 * jam's name; never during a Take; and nothing that was a command before
 * becomes one.
 */
import { describe, expect, it } from "vitest";
import { toolCtx } from "../tools/fakeHost";
import { runIn } from "../tools/testPaths";
import { COMMAND_TABLES } from "./commandTable";
import { commandFacts, routeCommand } from "./router";

const jam = commandFacts(toolCtx({ screen: "jam" }), "jam");
const today = commandFacts(toolCtx({ screen: "today" }), "today");
const beat = commandFacts(toolCtx({ screen: "beat" }), "beat");
const take = commandFacts(toolCtx({ screen: "session", run: runIn("playing") }), "session");
const NAME = "blues";

const LANGUAGES = Object.keys(COMMAND_TABLES).sort();

describe("every table types a finisher", () => {
  it.each(LANGUAGES)("%s has `this` and `named` lines", (lng) => {
    const f = COMMAND_TABLES[lng].finisher;
    expect(f?.this?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(f?.named?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it.each(LANGUAGES)("%s: each `this` line is the jam on screen, on Jam", (lng) => {
    const table = COMMAND_TABLES[lng];
    for (const text of table.finisher?.this ?? []) {
      expect(routeCommand(text, table, jam), `${lng}: ${text}`).toEqual({ kind: "call", call: { tool: "make_finisher", args: {} } });
    }
  });

  it.each(LANGUAGES)("%s: each `named` line carries the jam's name, on Today", (lng) => {
    const table = COMMAND_TABLES[lng];
    for (const pattern of table.finisher?.named ?? []) {
      const text = pattern.replace("#", table.noSpaces ? NAME : ` ${NAME} `).replace(/\s+/g, " ").trim();
      const routed = routeCommand(text, table, today);
      expect(routed.kind, `${lng}: ${text}`).toBe("call");
      if (routed.kind !== "call") continue;
      expect(routed.call.tool, `${lng}: ${text}`).toBe("make_finisher");
      expect(String(routed.call.args.jam ?? ""), `${lng}: ${text}`).toContain(NAME);
    }
  });

  it.each(LANGUAGES)("%s: not where the tool cannot run (a Take, the Metronome)", (lng) => {
    const table = COMMAND_TABLES[lng];
    const first = table.finisher?.this?.[0];
    if (!first) return;
    for (const facts of [take, beat]) {
      expect(routeCommand(first, table, facts)).toEqual({ kind: "none", notHere: { tool: "make_finisher", args: {} } });
    }
  });
});

describe("English, whole lines only", () => {
  const en = COMMAND_TABLES.en;
  it("a question or a sentence about it is not a command", () => {
    for (const text of ["can you make this my finisher?", "why is this my finisher", "i want to make this my finisher later"]) {
      expect(routeCommand(text, en, jam).kind, text).toBe("none");
    }
  });
  it("a recipe still makes an exercise", () => {
    const routed = routeCommand("make a minor pentatonic", en, jam);
    expect(routed.kind === "call" && routed.call.tool).toBe("make_exercise");
  });
  it("a named line strips the jam noun", () => {
    expect(routeCommand("make the slow blues jam my finisher", en, today)).toEqual({ kind: "call", call: { tool: "make_finisher", args: { jam: "slow blues" } } });
  });
});
