/**
 * Keep the Settings zoom row under the pointer (wave 3, leg `scale`, PANEL-1).
 *
 * A click on a zoom segment re-zooms the whole page under the pointer: every
 * CSS pixel above the row is drawn bigger or smaller, so the row moves on the
 * screen and the next click would land on something else. The pointer stays
 * where it is on the screen, which is `top × zoom` device-independent pixels
 * from the top, so after the zoom the row belongs at
 *
 *     topAfter = topBefore × oldZoom / newZoom   (CSS px of the new zoom)
 *
 * held inside the window. The settings page is scrolled by the difference once
 * the webview has re-laid out at the new zoom: on the window's `resize` that a
 * webview zoom fires, or after `fallbackMs` if none comes.
 */

/** Where the row's top belongs after the zoom, in the new zoom's CSS px, clamped to the window. */
export function anchoredTop(
  topBefore: number,
  oldZoom: number,
  newZoom: number,
  viewportHeight: number,
  rowHeight: number,
): number {
  if (!(oldZoom > 0) || !(newZoom > 0)) return topBefore;
  const target = (topBefore * oldZoom) / newZoom;
  const max = Math.max(0, viewportHeight - Math.min(rowHeight, viewportHeight));
  return Math.min(max, Math.max(0, target));
}

/** The nearest ancestor that scrolls up and down, or the document's scroller. */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (el.ownerDocument.scrollingElement as HTMLElement | null) ?? null;
}

/**
 * Measure `row` now (before the zoom is set), and put it back under the pointer
 * once the page has re-laid out at `newZoom`. Returns a cancel.
 */
export function keepUnderPointer(
  row: HTMLElement,
  oldZoom: number,
  newZoom: number,
  win: Window = window,
  fallbackMs = 300,
): () => void {
  const topBefore = row.getBoundingClientRect().top;
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const apply = () => {
    if (done) return;
    done = true;
    win.removeEventListener("resize", onResize);
    if (timer !== undefined) clearTimeout(timer);
    if (!row.isConnected) return;
    const now = row.getBoundingClientRect();
    const want = anchoredTop(topBefore, oldZoom, newZoom, win.innerHeight, now.height);
    const delta = now.top - want;
    if (Math.abs(delta) < 1) return;
    scrollerOf(row)?.scrollBy({ top: delta, behavior: "instant" as ScrollBehavior });
  };
  // One frame after the resize: the layout at the new zoom is done by then.
  const onResize = () => {
    if (typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(apply);
    else apply();
  };
  win.addEventListener("resize", onResize);
  timer = setTimeout(apply, fallbackMs);
  return () => {
    done = true;
    win.removeEventListener("resize", onResize);
    if (timer !== undefined) clearTimeout(timer);
  };
}
