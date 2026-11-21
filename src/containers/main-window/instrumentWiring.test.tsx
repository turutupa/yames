/**
 * inst1c (inst1b re-read, M-2): MainWindow hands the coach's session whether
 * the instrument was chosen. `useSession` defaults `instrumentChosen` to true,
 * so losing the wiring would name the fallback ("electric guitar") in the
 * mini-report, session-summary and rephrase prompts again; this catches it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { installSettings } from "../../test/parity/store";
import { instrumentChoice } from "../../instrumentChoice";
import * as sessionModule from "../../hooks/useSession";
import { MainWindow } from "./MainWindow";

vi.mock("../../hooks/useSession", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../hooks/useSession")>();
  return { ...actual, useSession: vi.fn(actual.useSession) };
});

const useSessionSpy = vi.mocked(sessionModule.useSession);

/** What the latest render handed `useSession`, as the label the prompts get. */
function labelHanded(): string {
  const options = useSessionSpy.mock.calls[useSessionSpy.mock.calls.length - 1]![0];
  return sessionModule.coachInstrumentLabel(options.instrument ?? "electric-guitar", options.instrumentChosen ?? true);
}

// The window's launch reads (the songs' shelf among them) finish before the
// environment is torn down.
afterEach(async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
});

describe("MainWindow → useSession: the instrument the coach is told about", () => {
  it("a fallback store gives the prompts no instrument", async () => {
    await installSettings({ "onboarding.version": 1, instrument: "electric-guitar", instrumentPicked: false });
    useSessionSpy.mockClear();
    render(<MainWindow />);
    await waitFor(() => expect(instrumentChoice().read).toBe(true));
    await waitFor(() => expect(useSessionSpy.mock.calls.at(-1)![0].instrumentChosen).toBe(false));
    expect(labelHanded()).toBe("");
  });

  it("a chosen bass is named", async () => {
    await installSettings({ "onboarding.version": 1, instrument: "bass", instrumentPicked: true });
    useSessionSpy.mockClear();
    render(<MainWindow />);
    await waitFor(() => expect(labelHanded()).toBe("bass guitar"));
  });
});
