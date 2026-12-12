/**
 * WHY on the ready band closes on Escape before anything that sounds stops
 * (w3-attempt), but a menu or a dialog open over the Session is above it:
 * Escape puts that away first (w3-int: WHY's window-capture listener ate the
 * Escape meant for the Sound menu, which then never closed).
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useWhyDisclosure } from "./SessionCoach";

function escape() {
  act(() => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
}

describe("useWhyDisclosure: Escape", () => {
  let menu: HTMLElement | null = null;
  let menuClosed = 0;
  const menuEsc = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !menu) return;
    e.stopPropagation();
    menuClosed += 1;
    menu.remove();
    menu = null;
  };

  beforeEach(() => {
    window.localStorage?.clear();
    menuClosed = 0;
  });
  afterEach(() => {
    document.removeEventListener("keydown", menuEsc, true);
    menu?.remove();
    menu = null;
  });

  it("closes WHY, open on a first meet", () => {
    const h = renderHook(() => useWhyDisclosure("ex.first"));
    expect(h.result.current[0]).toBe(true);
    escape();
    expect(h.result.current[0]).toBe(false);
  });

  it("leaves a menu open over the Session to close first, then closes WHY", () => {
    const h = renderHook(() => useWhyDisclosure("ex.menu"));
    expect(h.result.current[0]).toBe(true);
    menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    document.body.appendChild(menu);
    document.addEventListener("keydown", menuEsc, true);
    escape();
    expect(menuClosed).toBe(1);
    expect(h.result.current[0]).toBe(true);
    escape();
    expect(h.result.current[0]).toBe(false);
  });
});
