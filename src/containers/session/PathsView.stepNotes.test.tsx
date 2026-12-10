/**
 * A Step's Technique notes (wave 3, leg `scale`): rendered once. At the desk
 * tier (a window 1800x1000 and up, Ask not docked) they are open in the side
 * column; otherwise they are behind one click under the Exercises.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PathsView } from "./PathsView";
import type { SessionRun } from "./hooks/useSessionRun";
import { ALT, NOW } from "../../session/testKit";
import { DESK_QUERY } from "../../hooks/useDeskTier";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** matchMedia that says yes to the desk query when `desk` is. */
function stubMedia(desk: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: desk && query === DESK_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function openStep(container?: HTMLElement) {
  const session = {
    paths: [ALT],
    progress: { states: [{ pathId: ALT.id, startedAt: NOW, updatedAt: NOW }], takes: [], ceilings: [] },
    actions: { testOut: vi.fn(), chooseStep: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn(), playExercise: vi.fn(), findEdge: vi.fn(), chooseLevel: vi.fn() },
  } as unknown as SessionRun;
  render(<PathsView session={session} />, container ? { container } : undefined);
  fireEvent.click(screen.getByTestId(`path-card-${ALT.id}`));
  fireEvent.click(screen.getByTestId(`step-row-${ALT.steps[0].id}`));
}

/** A `.main-body` around the page, as in the app, so Ask's dock can be seen. */
function inMainBody(): HTMLElement {
  const body = document.createElement("div");
  body.className = "main-body";
  const host = document.createElement("div");
  body.appendChild(host);
  document.body.appendChild(body);
  return host;
}

describe("a Step's Technique notes", () => {
  it("on a laptop: once, under the Exercises, closed", () => {
    stubMedia(false);
    openStep();
    const notes = screen.getAllByTestId("step-notes");
    expect(notes).toHaveLength(1);
    expect(notes[0].closest(".session-step-main")).not.toBeNull();
    expect((notes[0] as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByTestId("step-detail").hasAttribute("data-desk")).toBe(false);
  });

  it("at the desk tier: once, open, in the side column", () => {
    stubMedia(true);
    openStep(inMainBody());
    const notes = screen.getAllByTestId("step-notes");
    expect(notes).toHaveLength(1);
    expect(notes[0].closest(".session-step-side")).not.toBeNull();
    expect(notes[0].closest(".session-step-main")).toBeNull();
    expect((notes[0] as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByTestId("step-detail").hasAttribute("data-desk")).toBe(true);
  });

  it("with Ask docked the desk tier falls back: the notes go back under the Exercises", async () => {
    stubMedia(true);
    const host = inMainBody();
    openStep(host);
    expect(screen.getByTestId("step-notes").closest(".session-step-side")).not.toBeNull();
    await act(async () => {
      host.parentElement!.setAttribute("data-ask", "");
      await new Promise((r) => setTimeout(r, 0));
    });
    const notes = screen.getAllByTestId("step-notes");
    expect(notes).toHaveLength(1);
    expect(notes[0].closest(".session-step-main")).not.toBeNull();
  });

  it("with Ask docked from the start, the notes never pass through the side column", () => {
    stubMedia(true);
    const host = inMainBody();
    host.parentElement!.setAttribute("data-ask", "");
    const seen: string[] = [];
    const read = (records: MutationRecord[]) => {
      for (const r of records)
        for (const n of r.addedNodes)
          if (n instanceof HTMLElement) {
            for (const d of [n, ...n.querySelectorAll("[data-testid=step-notes]")])
              if (d.getAttribute("data-testid") === "step-notes") seen.push(d.getAttribute("data-place") ?? "");
          }
    };
    const mo = new MutationObserver(read);
    mo.observe(document.body, { childList: true, subtree: true });
    openStep(host);
    read(mo.takeRecords());
    mo.disconnect();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain("side");
    expect(screen.getAllByTestId("step-notes")).toHaveLength(1);
  });
});

