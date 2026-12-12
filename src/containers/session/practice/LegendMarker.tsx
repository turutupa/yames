/**
 * A marker as the neck draws it, small, for the key under the neck (w3-neck
 * mocks, item 8): the real looks (`noteLook`), so the key and the neck can
 * never disagree, at 1.45 times the key's type.
 */
import { noteLook, useNeckPalette } from "../../../stage3d/neckTheme";
import type { NeckKind } from "../../../stage3d/api";

export function LegendMarker({ kind, label }: { kind: NeckKind; label: string }) {
  const P = useNeckPalette();
  const look = noteLook(kind, P);
  // Drawn in a 20-unit box; the CSS sizes it to the key's type.
  const d = 18;
  const r = d / 2;
  const lw = look.stroke ? Math.max(1.6, look.ringW * d) : 0;
  return (
    <svg className="practice-legend-mark" viewBox="-1 -1 22 22" aria-hidden="true" data-kind={kind}>
      {look.hairline && <circle cx={10} cy={10} r={r + 0.9} fill="none" stroke={P.accent} strokeWidth={1} />}
      <circle
        cx={10}
        cy={10}
        r={r - lw / 2}
        fill={look.fill}
        stroke={look.stroke ?? "none"}
        strokeWidth={lw}
        strokeDasharray={look.dashed ? `${(d * 0.16).toFixed(1)} ${(d * 0.1).toFixed(1)}` : undefined}
      />
      <text x={10} y={10 + 4.2} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily={P.numFont} fill={look.ink}>
        {label}
      </text>
      {look.cross && (
        <g>
          <circle cx={10 + r * 0.87} cy={10 - r * 0.5} r={4} fill={P.board} stroke={P.miss} strokeWidth={1.2} />
          <path d={`M${10 + r * 0.87 - 1.7} ${10 - r * 0.5 - 1.7}l3.4 3.4m0 -3.4l-3.4 3.4`} stroke={P.miss} strokeWidth={1.2} strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
