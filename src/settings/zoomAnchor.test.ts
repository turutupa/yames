/**
 * The Settings zoom row stays under the pointer after a click (`zoomAnchor.ts`):
 * topAfter = topBefore x oldZoom / newZoom, held inside the window, applied
 * after the window's resize (or a fallback timeout).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { anchoredTop, keepUnderPointer } from "./zoomAnchor";

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("where the row belongs after a zoom", () => {
  it("is where the pointer is on the screen: top x old / new", () => {
    // 400 CSS px at 100% is 400 screen px; at 80% that is 500 CSS px.
    expect(anchoredTop(400, 1, 0.8, 2000, 60)).toBeCloseTo(500);
    expect(anchoredTop(500, 0.8, 1, 2000, 60)).toBeCloseTo(400);
    expect(anchoredTop(300, 1, 1.5, 2000, 60)).toBeCloseTo(200);
  });

  it("is held inside the window", () => {
    // 900 x 1 / 0.67 = 1343, past a 1000 px window: the row's top stays where the row still shows.
    expect(anchoredTop(900, 1, 0.67, 1000, 60)).toBe(940);
    expect(anchoredTop(-50, 1, 0.8, 1000, 60)).toBe(0);
    // A row taller than the window starts at its top.
    expect(anchoredTop(200, 1, 0.8, 100, 300)).toBe(0);
  });

  it("a zoom that is not a number leaves it where it was", () => {
    expect(anchoredTop(300, 0, 1, 1000, 60)).toBe(300);
    expect(anchoredTop(300, 1, Number.NaN, 1000, 60)).toBe(300);
  });
});

/** A scroller holding a row whose top we decide, as the page would after the zoom. */
function setup(topBefore: number, topAfter: number) {
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  Object.defineProperty(scroller, "scrollHeight", { value: 5000 });
  Object.defineProperty(scroller, "clientHeight", { value: 1000 });
  const scrollBy = vi.fn();
  scroller.scrollBy = scrollBy as unknown as typeof scroller.scrollBy;
  const row = document.createElement("div");
  scroller.appendChild(row);
  document.body.appendChild(scroller);
  let top = topBefore;
  row.getBoundingClientRect = () => ({ top, height: 60, bottom: top + 60, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  return { row, scrollBy, zoomed: () => (top = topAfter) };
}

describe("keeping the row under the pointer", () => {
  it("scrolls by the difference once the window has resized at the new zoom", () => {
    const { row, scrollBy, zoomed } = setup(400, 320);
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    keepUnderPointer(row, 1, 0.8, window, 10_000);
    zoomed();
    window.dispatchEvent(new Event("resize"));
    raf.mockRestore();
    // The row is at 320 and belongs at 500: scroll up by 180.
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(scrollBy.mock.calls[0][0].top).toBeCloseTo(-180);
  });

  it("without a resize, after the fallback, and only once", () => {
    vi.useFakeTimers();
    const { row, scrollBy, zoomed } = setup(400, 700);
    keepUnderPointer(row, 1, 1.25, window, 300);
    zoomed();
    expect(scrollBy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(300);
    // 400 x 1 / 1.25 = 320: the row at 700 scrolls down by 380.
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(scrollBy.mock.calls[0][0].top).toBeCloseTo(380);
  });
});

describe("the cancel", () => {
  it("a cancelled anchor never scrolls, even when its resize or fallback comes", () => {
    vi.useFakeTimers();
    const { row, scrollBy, zoomed } = setup(400, 700);
    const cancel = keepUnderPointer(row, 1, 1.25, window, 300);
    zoomed();
    cancel();
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(1000);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
