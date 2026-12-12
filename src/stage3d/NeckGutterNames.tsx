/**
 * The 3D neck's string names and "FRET" (w3-neck2 mocks, B; card #182): the flat neck's gutter, the same
 * type and ink (`FallbackNeck`: names 0.40 sp, weight 600, `stringName`, right-aligned 0.16 sp left of the
 * board; "FRET" 0.20 sp, at least 13 px (11 where the gutter is short, w3-sizes H9), on the fret ruler's baseline), drawn on the page in the gutter the
 * engine keeps left of the board (`NeckGutter`). Placed from the engine's projection when the view or the
 * window changes, never per frame.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { NeckGutter } from "./engineTypes";
import { fretWordPx, useFretWordWidth } from "./FallbackNeck";
import { useNeckPalette } from "./neckTheme";

const STRING_NAMES = ["e", "B", "G", "D", "A", "E"] as const;
/** The ruler's digits hang from their top (`numTop`); a figure's cap is about this share of its size. */
const CAP = 0.7;

export function NeckGutterNames({ gutter }: { gutter: NeckGutter }) {
  const { t } = useTranslation();
  const P = useNeckPalette();
  const { x, sp, ys, numTop, numPx } = gutter;
  const nameFs = Math.max(13, sp * 0.4);
  const right = x - sp * 0.16;
  const word = t("session.practice.fretWord");
  const measured = useFretWordWidth(word, P.numFont);
  // How far the gutter starts right of the Session's neck panel: "FRET" may run into that room.
  const svgRef = useRef<SVGSVGElement>(null);
  const [lead, setLead] = useState(0);
  useLayoutEffect(() => {
    const left = svgRef.current?.getBoundingClientRect().left;
    if (left === undefined) return;
    const panel = document.querySelector('[data-testid="practice-neck"]')?.getBoundingClientRect().left ?? 0;
    setLead(Math.max(0, left - Math.max(0, panel)));
  }, [x]);
  // The flat neck's rule (w3-sizes H9): 13 px at the least, shrunk to 11 or left out where the gutter is short.
  const wordFs = fretWordPx(sp, lead + right - 2, measured.width);
  if (right < nameFs * 0.6) return null;
  return (
    <svg ref={svgRef} className="neck-gutter" data-testid="neck-gutter" width={x} height="100%" aria-hidden="true">
      {ys.map((y, i) => (
        <text
          key={i}
          className="neck-gutter-string"
          data-string={i + 1}
          x={right}
          y={y + nameFs * 0.35}
          textAnchor="end"
          fontFamily={P.numFont}
          fontWeight={600}
          fontSize={nameFs}
          fill={P.stringName}
        >
          {STRING_NAMES[i]}
        </text>
      ))}
      {wordFs !== null && (
      <text
        ref={measured.ref}
        className="neck-gutter-fretword"
        x={right}
        y={numTop + numPx * CAP}
        textAnchor="end"
        fontFamily={P.numFont}
        fontWeight={600}
        letterSpacing="0.08em"
        fontSize={wordFs}
        fill={P.numFaint}
      >
        {word}
      </text>
      )}
    </svg>
  );
}
