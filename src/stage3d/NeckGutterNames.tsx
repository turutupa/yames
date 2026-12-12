/**
 * The 3D neck's string names and "FRET" (w3-neck2 mocks, B; card #182): the flat neck's gutter, the same
 * type and ink (`FallbackNeck`: names 0.40 sp, weight 600, `stringName`, right-aligned 0.16 sp left of the
 * board; "FRET" 0.20 sp, at least 11 px, on the fret ruler's baseline), drawn on the page in the gutter the
 * engine keeps left of the board (`NeckGutter`). Placed from the engine's projection when the view or the
 * window changes, never per frame.
 */
import { useTranslation } from "react-i18next";
import type { NeckGutter } from "./engineTypes";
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
  if (right < nameFs * 0.6) return null;
  return (
    <svg className="neck-gutter" data-testid="neck-gutter" width={x} height="100%" aria-hidden="true">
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
      <text
        className="neck-gutter-fretword"
        x={right}
        y={numTop + numPx * CAP}
        textAnchor="end"
        fontFamily={P.numFont}
        fontWeight={600}
        letterSpacing="0.08em"
        fontSize={Math.max(11, sp * 0.2)}
        fill={P.numFaint}
      >
        {t("session.practice.fretWord")}
      </text>
    </svg>
  );
}
