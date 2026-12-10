/**
 * The desk tier (wave 3, leg `scale`): a computer's window at least 1800 CSS px
 * wide and 1000 tall. A large window shows more, not bigger: past this the
 * library pages add columns (the CSS behind `DESK_QUERY` in `session.css`).
 *
 * Most of that is CSS alone. This hook is for the one decision CSS cannot make:
 * WHERE something renders. A Step's Technique notes are open in the side column
 * at the desk tier and behind one click under the Exercises otherwise, and are
 * rendered once, in one place.
 *
 * Like the CSS, it answers no with Ask docked beside the page (`.main-body`
 * has `data-ask`): the dock takes ~420 px back and the page falls back to the
 * laptop layout. Always no on a phone.
 */
import { useLayoutEffect, useState, type RefObject } from "react";
import { IS_MOBILE } from "../platform";
import { useMediaQuery } from "./useMediaQuery";

/** Keep in step with the desk-tier blocks in `src/styles/session.css`. */
export const DESK_QUERY = "(min-width: 1800px) and (min-height: 1000px)";

/** Whether the page holding `ref` gets the desk layout. */
export function useDeskLibrary(ref: RefObject<HTMLElement | null>): boolean {
  const desk = useMediaQuery(DESK_QUERY);
  // Read before the first render, so the notes start where they belong
  // rather than render in the side column for a frame and move.
  const [askDocked, setAskDocked] = useState(
    () => typeof document !== "undefined" && !!document.querySelector(".main-body[data-ask]"),
  );
  useLayoutEffect(() => {
    const body = ref.current?.closest(".main-body");
    if (!body) return;
    const read = () => setAskDocked(body.hasAttribute("data-ask"));
    read();
    if (typeof MutationObserver !== "function") return;
    const mo = new MutationObserver(read);
    mo.observe(body, { attributes: true, attributeFilter: ["data-ask"] });
    return () => mo.disconnect();
  }, [ref]);
  return !IS_MOBILE && desk && !askDocked;
}
