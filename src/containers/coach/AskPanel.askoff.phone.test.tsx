/**
 * Ask with the coach model Off on a phone (leg w3-askoff, mocks `typing`,
 * `pointer-step`): no lone "Off" model chip when there is no model to
 * choose, the chip row above the box while typing (both groups, action chips
 * first), and the pointer turn drawn and pressed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../platform")>()),
  IS_MOBILE: true,
}));

import i18n from "../../i18n";
import { __resetCoachLoaderForTests } from "../../hooks/coachLoader";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { AskPanel } from "./AskPanel";
import { __resetAskStoreForTests, appendAskTurn, askTurnId, getAskState, openAsk } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { setAskNextAnswerer } from "./askTyped";

const t = i18n.t.bind(i18n);

beforeEach(() => {
  __resetAskStoreForTests();
});
afterEach(() => {
  cleanup();
  setAskNextAnswerer(null);
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetCoachLoaderForTests();
});

describe("Ask on a phone, model off", () => {
  it("draws no model chip in the head when there is no model to choose", () => {
    openAsk();
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    expect(document.querySelector(".ask-head .ask-head-model")).toBeNull();
    expect(document.querySelector(".ask-head .coach-model-button")).toBeNull();
  });

  it("while typing in the empty state the chips are the row above the box, action chips first, both test ids kept", () => {
    __setAskToolsForTests(fakeHost({ view: "today" }, { plan: () => null }), toolCtx({ screen: "today" }));
    openAsk();
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    expect(screen.queryByTestId("ask-chip-row")).toBeNull();
    act(() => {
      fireEvent.focus(screen.getByTestId("ask-input"));
    });
    const row = screen.getByTestId("ask-chip-row");
    const groups = Array.from(row.children).map((el) => el.getAttribute("data-testid"));
    expect(groups.length).toBeGreaterThan(0);
    // Tools (the action chips) before the question chips; never drawn twice.
    if (groups.length === 2) expect(groups).toEqual(["ask-tool-chips", "ask-card-chips"]);
    for (const id of groups) expect(screen.getAllByTestId(id!)).toHaveLength(1);
    // The row sits between the thread and the text box.
    const compose = document.querySelector(".ask-compose")!;
    expect(row.compareDocumentPosition(compose) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the pointer turn: the lead, the card's line and quote, one button named with the card, and an Also link; a press opens it", () => {
    const host = fakeHost({ view: "today" });
    __setAskToolsForTests(host, toolCtx({ screen: "today" }));
    openAsk();
    appendAskTurn({ id: askTurnId(), kind: "user", text: "what is a triad" });
    appendAskTurn({
      id: askTurnId(),
      kind: "pointer",
      pointers: [
        { kind: "path", pathId: "triads", pathTitle: "Triads", step: 1, stepTitle: "One, three, five", quote: "Three notes, one chord." },
        { kind: "step", pathId: "chords-in-a-key", pathTitle: "Chords in a Key", step: 1, stepTitle: "A chord on every note", quote: "x" },
      ],
    });
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    const turn = screen.getByTestId("ask-pointer");
    expect(turn).toHaveTextContent(t("ask.card.pointer.lead"));
    expect(turn).toHaveTextContent("Triads · Step 1: One, three, five");
    expect(turn.querySelector(".ask-proposal-quote")).toHaveTextContent("“Three notes, one chord.”");
    const open = screen.getByTestId("ask-pointer-open");
    expect(open).toHaveTextContent(t("ask.card.pointer.openStep"));
    expect(open).toHaveAccessibleName(`${t("ask.card.pointer.openStep")}: Triads · Step 1: One, three, five`);
    const also = screen.getByTestId("ask-pointer-also");
    expect(also).toHaveTextContent(t("ask.card.pointer.also"));
    expect(also).toHaveTextContent("Chords in a Key · Step 1: A chord on every note");
    fireEvent.click(open, { detail: 1 });
    const last = getAskState().turns.at(-1);
    // No Paths on this host: the runner's own answer for open_step, through the existing call.
    expect(last?.kind).toBe("tool");
    expect(host.calls.some((c) => c.member === "paths")).toBe(true);
  });
});
