import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../../i18n";
import { WarmupNoteNamesOffer } from "./WarmupNoteNamesOffer";
import { __resetAskStoreForTests, appendAskTurn, getAskState, setAskTakeGate, useAskState, type AskTurn } from "./askStore";
import { askPrompt } from "./askContext";

const save = vi.hoisted(() => vi.fn());
vi.mock("../../coach/warmupNoteNames", () => ({
  saveWarmupNoteNames: save,
  useWarmupNoteNames: () => ({ status: "ready", preference: null, saving: false }),
}));

function Offer() {
  const turn = useAskState().turns[0];
  return turn?.kind === "warmupNoteNames" ? <WarmupNoteNamesOffer turn={turn} /> : null;
}

beforeEach(() => {
  save.mockReset();
  __resetAskStoreForTests();
  appendAskTurn({ id: "preference", kind: "warmupNoteNames", state: "offer" });
});
afterEach(() => {
  cleanup();
  setAskTakeGate(() => false);
});

it("skips the offer without writing a setting", () => {
  render(<Offer />);
  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  expect(screen.queryByRole("button")).toBeNull();
  expect(save).not.toHaveBeenCalled();
});

it("acknowledges a save only when it finishes, with retry after a failure", async () => {
  save.mockRejectedValueOnce(new Error("could not save"));
  let finish!: () => void;
  save.mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
  render(<Offer />);
  const confirm = () => screen.getByRole("button", { name: "Remember this for my warm-ups" });
  fireEvent.click(confirm());
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/couldn’t be saved/));
  fireEvent.click(confirm());
  expect(screen.getByRole("status")).toHaveTextContent("Saving…");
  expect(screen.queryByRole("button")).toBeNull();
  await act(async () => finish());
  expect(screen.getByRole("status")).toHaveTextContent(/I’ll use fixed-do/);
  expect(save.mock.calls).toEqual([["fixed-do"], ["fixed-do"]]);
});

it("ignores Remember while a Take is running", () => {
  setAskTakeGate(() => true);
  render(<Offer />);
  fireEvent.click(screen.getByRole("button", { name: "Remember this for my warm-ups" }));
  expect(save).not.toHaveBeenCalled();
  expect(getAskState().turns[0]).toMatchObject({ kind: "warmupNoteNames", state: "offer" });
  expect(screen.getByRole("button", { name: "Remember this for my warm-ups" })).toBeEnabled();
});

it("keeps the preference exchange out of an unrelated model prompt", () => {
  const history: AskTurn[] = [
    { id: "request", kind: "user", text: "I use fixed-do solfège" },
    { id: "preference", kind: "warmupNoteNames", state: "saved" },
  ];
  expect(askPrompt("Metronome", history, "What is a good tempo?")).not.toContain("fixed-do");
});
