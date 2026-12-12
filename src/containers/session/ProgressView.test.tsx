/**
 * w3-polish2 extra 13 (audit 13): Progress's week card and its tiles read
 * apart. The tiles are all-time numbers, and an "All time" kicker says so;
 * the week card's quiet sentence no longer repeats the Session count its
 * footer already gives.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { ALT, passed } from "../../session/testKit";
import { ProgressView } from "./ProgressView";
import type { SessionRun } from "./hooks/useSessionRun";

vi.mock("../coach/ToolRuns", () => ({ ToolRuns: () => null }));
vi.mock("../coach/CompanionCard", () => ({ CompanionCard: () => null }));

afterEach(cleanup);

const LANGS = ["en", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];

describe("Progress's tiles say they are all time", () => {
  it("an All time kicker sits over the three tiles", () => {
    const ex = ALT.steps[0].exercises[0];
    const session = {
      paths: [ALT],
      progress: { states: [], takes: [passed(ex.id, 70)], ceilings: [] },
      grading: "ask",
    } as unknown as SessionRun;
    render(<ProgressView session={session} />);
    const kick = screen.getByTestId("progress-totals-kick");
    expect(kick).toHaveTextContent(/^All time$/);
    const tiles = screen.getByTestId("progress-totals");
    expect(kick.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no kicker while nothing was played", () => {
    const session = { paths: [ALT], progress: { states: [], takes: [], ceilings: [] } } as unknown as SessionRun;
    render(<ProgressView session={session} />);
    expect(screen.queryByTestId("progress-totals-kick")).toBeNull();
  });
});

describe("the week card's held sentence", () => {
  it("says only that no clean tempo moved, in every language", () => {
    expect(i18n.t("companion.weekly.say.held", { sessions: 4, lng: "en" })).toBe("No clean tempo moved that week.");
    for (const lng of LANGS) {
      const said = i18n.t("companion.weekly.say.held", { sessions: 4, lng });
      expect(said, lng).not.toMatch(/4/);
      expect(said, lng).not.toMatch(/\{\{/);
    }
  });
});
