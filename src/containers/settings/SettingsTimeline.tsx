import { useEffect, useRef, useState, useCallback } from "react";
import { IS_MOBILE } from "../../platform";
import "../../styles/settings-timeline.css";

interface Section {
  id: string;
  label: string;
}

interface SettingsTimelineProps {
  sections: Section[];
  containerRef: React.RefObject<HTMLElement | null>;
}

/** Returns true if the accent CSS variable resolves to a light color (needs dark text). */
function useAccentIsLight(): boolean {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const check = () => {
      const el = document.documentElement;
      const accent = getComputedStyle(el).getPropertyValue("--accent").trim();
      if (!accent) return;

      let r = 0, g = 0, b = 0;
      if (accent.startsWith("#")) {
        const hex = accent.replace("#", "");
        const full = hex.length === 3
          ? hex.split("").map((c) => c + c).join("")
          : hex;
        r = parseInt(full.slice(0, 2), 16);
        g = parseInt(full.slice(2, 4), 16);
        b = parseInt(full.slice(4, 6), 16);
      } else {
        const m = accent.match(/(\d+)/g);
        if (m && m.length >= 3) {
          r = parseInt(m[0]);
          g = parseInt(m[1]);
          b = parseInt(m[2]);
        }
      }

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      setLight(lum > 0.55);
    };

    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-theme-group", "style", "class"] });
    return () => obs.disconnect();
  }, []);

  return light;
}

/**
 * The tick rail down the right edge of Settings.
 *
 * Not on a phone. It is a hover-era scroll indicator: the ticks are 14x3px,
 * the label only appears on hover, and the "you are here" popover it shows
 * while scrolling lands on top of the section it is naming when the card is
 * 292px wide. A thumb scrolls the sheet; it does not aim at a 3px tick
 * (M03-GAPS open question 5, decided for M03c).
 *
 * Returned null from inside rather than gated at the call site because that
 * call site is `MainWindow.tsx`, which M03b owns.
 */
export default function SettingsTimeline({ sections, containerRef }: SettingsTimelineProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [scrolling, setScrolling] = useState(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A click lights its section and holds it until the smooth scroll it starts
  // has ended (w3-polish settings-rail). Without the hold, the scroll's own
  // updates relit whichever section was passing, and the end of the sheet
  // never let a short last section win at all.
  const clickHoldRef = useRef<number | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The last clicked section, kept lit after the hold only while it is still
  // where the click put it (final panel, fix 2).
  const clickedRef = useRef<number | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const railRef = useRef<HTMLDivElement | null>(null);
  // P1-10 (acceptance, 2026-11-18): the "you are here" label sits to the left
  // of its tick, in the gutter between the sheet and the window's edge. At
  // 1024px that gutter is a few pixels wide and the label landed on the rows.
  // So it is measured: a tick whose label does not fit the gutter shows no
  // label, and when the ticks themselves would touch the sheet the whole
  // rail steps aside. It never draws over a row, at any width or language.
  const [labelFits, setLabelFits] = useState<boolean[]>([]);
  const [railFits, setRailFits] = useState(true);
  const accentIsLight = useAccentIsLight();

  const getScrollContainer = useCallback(() => {
    return containerRef.current?.querySelector(".view-transition-wrapper") as HTMLElement | null;
  }, [containerRef]);

  // Scroll listener — active section tracking + visibility
  useEffect(() => {
    const container = getScrollContainer();
    if (!container) return;

    let rafId = 0;

    const measure = () => {
      const sectionEls = container.querySelectorAll("section.settings-section, section.hotkeys-section");
      const rail = railRef.current;
      if (sectionEls.length === 0 || !rail) return;
      let contentRight = 0;
      sectionEls.forEach((el) => {
        contentRight = Math.max(contentRight, el.getBoundingClientRect().right);
      });
      // From 1700px the rail stands 48px right of the column, ticks first and
      // the labels reading on to their right (w3-polish2 S2): pinned to the
      // window's edge it sat ~600px from the sheet at 2560, out of the eye
      // line. The column's edge is measured, so a docked Ask is followed.
      const anchored = window.innerWidth >= 1700;
      if (anchored) {
        rail.style.setProperty("--stl-left", `${Math.round(contentRight + 48)}px`);
        rail.dataset.anchored = "";
      } else if ("anchored" in rail.dataset) {
        rail.style.removeProperty("--stl-left");
        delete rail.dataset.anchored;
      }
      // The ticks, not the rail's box: the rail is a flex column whose own
      // width is not the ticks'.
      let railLeft = Infinity;
      let railRight = -Infinity;
      tickRefs.current.forEach((tick) => {
        if (!tick) return;
        const r = tick.getBoundingClientRect();
        railLeft = Math.min(railLeft, r.left);
        railRight = Math.max(railRight, r.right);
      });
      if (!Number.isFinite(railLeft)) {
        const r = rail.getBoundingClientRect();
        railLeft = r.left;
        railRight = r.right;
      }
      // 8px of air between the sheet and anything the rail draws, and (when
      // anchored) between the ticks and the window's edge.
      const gutter = railLeft - contentRight - 8;
      setRailFits(gutter >= 0 && (!anchored || railRight <= window.innerWidth - 8));
      setLabelFits((prev) => {
        const next = tipRefs.current.map((tip, i) => {
          const tick = tickRefs.current[i];
          if (!tip || !tick) return false;
          if (anchored) {
            // The label's left edge is 10px right of its tick's right edge.
            return tick.getBoundingClientRect().right + 10 + tip.offsetWidth <= window.innerWidth - 8;
          }
          // The label's right edge is 10px left of its tick's left edge.
          const labelLeft = tick.getBoundingClientRect().left - 10 - tip.offsetWidth;
          return labelLeft >= contentRight + 8;
        });
        return next.length === prev.length && next.every((v, i) => v === prev[i]) ? prev : next;
      });
    };

    const update = () => {
      const sectionEls = container.querySelectorAll("section.settings-section, section.hotkeys-section");
      if (sectionEls.length === 0) return;
      measure();

      const containerRect = container.getBoundingClientRect();

      // Active: the last section whose top has passed 30 % of the view, or
      // the last section once the sheet is at its end. Not the largest
      // overlap, which a short section under a tall one never wins.
      let best = 0;
      const viewTop = containerRect.top;
      const viewBottom = containerRect.bottom - 56;
      const line = viewTop + containerRect.height * 0.3;
      const atEnd = container.scrollTop + container.clientHeight >= container.scrollHeight - 2;
      let clickedHere = false;
      sectionEls.forEach((el, i) => {
        const rect = el.getBoundingClientRect();

        // Visible: any overlap with the usable viewport (excluding bottom fade)
        const tick = tickRefs.current[i];
        const overlapTop = Math.max(rect.top, viewTop);
        const overlapBottom = Math.min(rect.bottom, viewBottom);
        const overlap = Math.max(0, overlapBottom - overlapTop);
        if (tick) {
          if (overlap > 0) {
            tick.classList.add("stl-visible");
          } else {
            tick.classList.remove("stl-visible");
          }
        }

        if (rect.top <= line) best = i;
        // The clicked section stays lit while its top sits between the view's
        // top and the 30 % line, or the sheet is at its end with it in view.
        if (i === clickedRef.current) {
          clickedHere = (rect.top >= viewTop - 2 && rect.top <= line) || (atEnd && overlap > 0);
        }
      });
      if (atEnd) best = sectionEls.length - 1;

      if (clickHoldRef.current !== null) return;
      if (clickedHere && clickedRef.current !== null) {
        setActiveIdx(clickedRef.current);
      } else {
        clickedRef.current = null;
        setActiveIdx(best);
      }
    };

    const releaseHold = () => {
      const held = clickHoldRef.current !== null;
      // An update queued by the scroll's last step would run after the
      // release and relight whatever is passing the line; drop it.
      if (held) cancelAnimationFrame(rafId);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
      clickHoldRef.current = null;
      // Then look once: the player may have scrolled on (a wheel during the
      // smooth scroll) and the clicked section is no longer the one in view.
      if (held) update();
    };

    const onScroll = () => {
      // While a click holds, every scroll step pushes the release back:
      // `scrollend` is the signal, 600 ms of quiet the fallback.
      if (clickHoldRef.current !== null) {
        if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
        holdTimerRef.current = setTimeout(releaseHold, 600);
      }
      setScrolling(true);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => setScrolling(false), 1500);

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    // Run initial update after view transition settles
    const initId = requestAnimationFrame(() => requestAnimationFrame(update));
    const initTimer = setTimeout(update, 350);

    container.addEventListener("scroll", onScroll, { passive: true });
    container.addEventListener("scrollend", releaseHold);
    // The sheet's width changes with the window, the rail collapsing and
    // the language; any of them can open or close the gutter.
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measure()) : null;
    ro?.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
      container.removeEventListener("scroll", onScroll);
      container.removeEventListener("scrollend", releaseHold);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
      clickHoldRef.current = null;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(initId);
      clearTimeout(initTimer);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, [getScrollContainer]);

  const handleClick = useCallback(
    (idx: number) => {
      const container = getScrollContainer();
      if (!container) return;
      const sectionEls = container.querySelectorAll("section.settings-section, section.hotkeys-section");
      if (sectionEls[idx]) {
        clickHoldRef.current = idx;
        clickedRef.current = idx;
        setActiveIdx(idx);
        // Released by the scroll's end; this covers a click that scrolls
        // nothing (the section is already where it would go).
        if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
        holdTimerRef.current = setTimeout(() => {
          holdTimerRef.current = null;
          clickHoldRef.current = null;
        }, 600);
        sectionEls[idx].scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [getScrollContainer]
  );

  if (IS_MOBILE || sections.length === 0) return null;

  return (
    <div ref={railRef} className={`settings-timeline${railFits ? "" : " stl-hidden"}`}>
      {sections.map((section, i) => {
        const isActive = i === activeIdx;
        const fits = labelFits[i] ?? false;

        return (
          <div
            key={section.id}
            ref={(el) => { tickRefs.current[i] = el; }}
            className={`stl-tick${isActive ? " stl-active" : ""}${fits ? "" : " stl-no-label"}`}
            onClick={() => handleClick(i)}
            title={fits ? undefined : section.label}
          >
            <div ref={(el) => { tipRefs.current[i] = el; }} className="stl-tooltip">{section.label}</div>
            {isActive && scrolling && fits && (
              <div className={`stl-popover ${accentIsLight ? "stl-dark-text" : "stl-light-text"}`}>{section.label}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
