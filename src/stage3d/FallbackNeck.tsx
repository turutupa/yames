/**
 * The neck without WebGL2: the same flat neck the 3D stage draws (art
 * direction "A, graphic", 2026-11-17), as SVG, in the same theme colours
 * (`neckTheme.ts`). A is literally drawable as SVG, so the fallback is not a
 * downgrade: a flat board, crisp frets, solid strings heavier toward low E,
 * flat inlays, bold marker fret numbers with an accent dot, the notes in the
 * same looks as the 3D markers, and one soft shadow on a dark theme.
 *
 * Each marker is a `[data-testid="fret-dot"]` circle carrying `data-string`
 * (0 = low E, as the app's `Fretboard` numbers them), `data-fret` and
 * `data-kind`: the controller's `project` finds a place's centre through it,
 * and the flash on a pluck is a class on it.
 */
import { useId, useLayoutEffect, useRef, useState } from "react";
import { GUITAR_STANDARD_TUNING } from "../components/fretboard";
import type { NeckKind, NeckNote, NeckView } from "./api";
import type { StageSnapshot } from "./controller";
import { useTranslation } from "react-i18next";
import { HALO_K, MUTE_ARM, MUTE_STROKE, OPEN_K, REST_D, markerPx, noteLook, useNeckPalette, type NeckPalette } from "./neckTheme";


/** Stage string (1 = high E) to Fretboard's index (0 = lowest string). */
export const stringIndex = (s: number) => 6 - s;
export const pitchOf = (s: number, fret: number) => (GUITAR_STANDARD_TUNING[stringIndex(s)] + fret) % 12;

/** Which frets the fallback draws for a view. */
export function fallbackRange(view: NeckView): { startFret: number; frets: number } {
  if (view.kind !== "zoom") return { startFret: 0, frets: 24 };
  const lo = Math.max(0, Math.min(24, Math.round(Math.min(view.from, view.to))));
  const hi = Math.max(lo + 1, Math.min(24, Math.round(Math.max(view.from, view.to))));
  return lo <= 1 ? { startFret: 0, frets: hi } : { startFret: lo, frets: hi - lo + 1 };
}

const MARK = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
const DOUBLE = (f: number) => f === 12 || f === 24;
/** String widths as a fraction of the string spacing, high e to low E (the 3D neck's progression). */
const STR_K = [0.04, 0.05, 0.064, 0.082, 0.1, 0.118];
const fx = (n: number) => 1 - Math.pow(2, -n / 12);
/** The strings' names, string 1 (high e) first: the runway's lanes' (`runwayModel.STRING_NAMES`, not imported: a session module). */
const STRING_NAMES = ["e", "B", "G", "D", "A", "E"] as const;

/**
 * The marked fret numbers' font size for a string spacing `sp` (w3-neck mocks:
 * 0.46 sp, at least 15 px): they grow with the board, so a 32-inch screen's
 * are not a laptop's few millimetres under a board twice the size.
 */
/**
 * A Take's zoom: the string spacing. A wide slot keeps the board within 0.45 of its width (the laptop's
 * picture, unchanged). A slot taller than 0.7 of its width (a phone held upright, w3-neck2 mocks A3) is
 * no longer held to that: the board grows with the height until the note to play (0.86 sp) would take
 * 80% of the narrowest fret on show (sp <= 0.93 x that cell), the gutter and the nut's stub counted
 * (two passes: they grow with sp).
 */
export function zoomSpacing(W: number, H: number, a: number, b: number): number {
  const byHeight = H / 7.12;
  if (!(H > W * 0.7) || b <= a) return Math.max(6, Math.min(byHeight, (W * 0.45) / 6.3));
  const share = (fx(b) - fx(b - 1)) / (fx(b) - fx(a));
  const left = (sp: number) => Math.max(0.66 * sp, 22) + (a === 0 ? sp : 0);
  let sp = Math.min(byHeight, 0.93 * share * W);
  for (let i = 0; i < 2; i++) sp = Math.min(byHeight, 0.93 * share * Math.max(0, W - left(sp)));
  // Never smaller than the wide slot's rule would draw it.
  return Math.max(6, sp, Math.min(byHeight, (W * 0.45) / 6.3));
}

export function fretNumberSize(sp: number, zoom = false): number {
  // A Take's zoom is read from the stand: 16 px at the least on a phone (w3-sizes H8). The whole neck (Today's
  // picture, sp about 6.5 on a phone) keeps 15, or frets 10 and 11 would touch.
  return Math.max(zoom ? 16 : 15, sp * 0.46);
}

/** The unmarked frets' numbers: 14 px at the least in a Take's zoom (w3-sizes H8), 12 on the whole neck. */
export function fretNumberSizeOther(sp: number, zoom = false): number {
  return Math.max(zoom ? 14 : 12, sp * 0.34);
}

/**
 * "FRET" left of the ruler (w3-sizes H9, tech H-M4): display caps, so 13 px at the least (0.2 sp above
 * that). Its right end is anchored `room` px from the slot's left edge; a long word (es "TRASTE",
 * ja "フレット") would run out of the slot there, so it shrinks to what fits, never under 11 px, and is
 * left out (null) when it does not fit even at 11: the numbers carry the ruler on their own.
 * `widthAt13` is the word's width at 13 px, letter spacing included.
 */
export function fretWordPx(sp: number, room: number, widthAt13: number): number | null {
  const base = Math.max(13, sp * 0.2);
  if (!(widthAt13 > 0)) return base;
  if ((widthAt13 * base) / 13 <= room) return base;
  const fs = Math.max(11, Math.min(13, (room / widthAt13) * 13));
  return (widthAt13 * fs) / 13 <= room + 0.01 ? fs : null;
}

/**
 * The zoom's gutter left of the board: the string names', and wide enough for "FRET" at its size under
 * them (w3-int). With the drawing at the panel's own left edge (`lead` 0) the names' 22 px left it no
 * room, and English lost the word the ruler leads with. A long word in another language still gives
 * way (`fretWordPx`): the gutter grows by 24 px at most.
 */
export function neckGutterPx(sp: number, fretWidthAt13: number, lead: number): number {
  const names = Math.max(0.66 * sp, 22);
  const fret = (fretWidthAt13 * Math.max(13, sp * 0.2)) / 13 + sp * 0.16 + 2 - lead;
  return Math.max(names, Math.min(fret, names + 24));
}

/** A word's width at 13 px in the numbers' condensed face, from its letters: before it is measured, and in tests. */
export function fretWordWidthGuess(word: string): number {
  let w = 0;
  for (const ch of word) w += (/[\u2E80-\uFFEF]/.test(ch) ? 1 : 0.52) * 13 + 0.08 * 13;
  return w;
}

/**
 * The word's real width at 13 px, measured from the drawn `<text>` (its length at the size it was drawn,
 * scaled), again once the fonts have loaded; the letter-count guess until then and where nothing lays out.
 */
export function useFretWordWidth(word: string, font: string, drawn = true) {
  const ref = useRef<SVGTextElement>(null);
  const key = `${word}\u0000${font}`;
  const [state, setState] = useState(() => ({ key, width: fretWordWidthGuess(word) }));
  // A new word or face starts again from the guess.
  const width = state.key === key ? state.width : fretWordWidthGuess(word);
  // Measured when the word, the face or whether it is drawn changes, and once the fonts are in: never per
  // render, since the neck re-renders through a Take and a text's length is a layout read.
  useLayoutEffect(() => {
    const setWidth = (at13: number) =>
      setState((s) => (s.key === key && Math.abs(s.width - at13) <= 0.5 ? s : { key, width: at13 }));
    const measure = () => {
      const el = ref.current;
      if (!el || typeof el.getComputedTextLength !== "function") return;
      const fs = parseFloat(el.getAttribute("font-size") ?? "");
      const len = el.getComputedTextLength();
      if (!(fs > 0) || !(len > 0)) return;
      setWidth((len * 13) / fs);
    };
    measure();
    let live = true;
    document.fonts?.ready?.then(() => live && measure());
    return () => {
      live = false;
    };
  }, [key, drawn]);
  return { ref, width };
}

/** A missed note's second cue: a small cross in a ring on its rim (missed only). */
function Cross({ cx, cy, r, board, color }: { cx: number; cy: number; r: number; board: string; color: string }) {
  const a = r * 0.42;
  return (
    <g className="neck-fallback-cross" data-testid="neck-cross">
      <circle cx={cx} cy={cy} r={r} fill={board} stroke={color} strokeWidth={Math.max(1.5, r * 0.28)} />
      <path d={`M${cx - a} ${cy - a}L${cx + a} ${cy + a}M${cx + a} ${cy - a}L${cx - a} ${cy + a}`} stroke={color} strokeWidth={Math.max(1.5, r * 0.3)} strokeLinecap="round" />
    </g>
  );
}


export function FallbackNeck({
  view,
  notes,
  pluck,
  palette,
}: {
  view: NeckView;
  notes: readonly NeckNote[];
  pluck: StageSnapshot["pluck"];
  /** Paint in this palette rather than the live theme's (the wizard's theme preview). */
  palette?: NeckPalette;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const fretWord = t("session.practice.fretWord");
  const live = useNeckPalette();
  const P = palette ?? live;
  const fretWordMeasure = useFretWordWidth(fretWord, P.numFont, view.kind === "zoom");
  const uid = useId().replace(/:/g, "");
  const [size, setSize] = useState({ w: 0, h: 0, lead: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // `lead`: how far the drawing starts right of the Session's neck panel (or of the window), the room
    // "FRET" may run into left of the SVG's origin (it is drawn `overflow: visible`, w3-sizes H9).
    const measure = () => {
      const left = el.getBoundingClientRect().left;
      const panel = document.querySelector('[data-testid="practice-neck"]')?.getBoundingClientRect().left ?? 0;
      setSize({ w: el.clientWidth, h: el.clientHeight, lead: Math.max(0, left - Math.max(0, panel)) });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A heard note: flash its dot.
  useLayoutEffect(() => {
    if (!pluck) return;
    const dot = ref.current?.querySelector<SVGCircleElement>(
      `[data-testid="fret-dot"][data-string="${stringIndex(pluck.string)}"][data-fret="${Math.round(pluck.fret)}"]`,
    );
    if (!dot) return;
    dot.classList.remove("neck-flash");
    void dot.getBoundingClientRect();
    dot.classList.add("neck-flash");
  }, [pluck]);

  const whole = view.kind !== "zoom";
  const range = fallbackRange(view);
  const a = range.startFret === 0 ? 0 : range.startFret - 1;
  const b = a + range.frets;
  // happy-dom lays nothing out: draw at a nominal size there, the viewBox scales it.
  const W = size.w || 800;
  const H = size.h || 300;
  // Every size is a fraction of the string spacing (w3-neck mocks, ANNOTATIONS §2): a Take's zoom is
  // 7.12 spacings tall (the board 6.3, the fret ruler under it); the whole neck keeps its picture's proportions.
  const sp = whole ? Math.max(24, Math.min(H - 30, W * 0.115)) / 6.3 : zoomSpacing(W, H, a, b);
  const bh = 6.3 * sp;
  // A portrait slot's board sits at the slot's foot, by its beat row and map (w3-neck2 A3): the room it
  // cannot use goes above it, between the header and the picture, not between the board and its foot.
  const portraitZoom = !whole && H > W * 0.7 && H - 7.12 * sp > 4;
  const bT = whole ? Math.max(4, (H - 0.85 * sp - bh) / 2) : portraitZoom ? Math.max(2, H - 7.12 * sp - 2) : Math.max(2, (H - 7.12 * sp) / 2);
  const bB = bT + bh;
  const S = (s: number) => bT + 0.65 * sp + (s - 1) * sp;
  const R = (REST_D / 2) * sp;
  // The strings' names (e B G D A E, high e on top, as on the runway) in a gutter left of the board, a
  // Take's zoom only: the whole neck on Today is a picture.
  const names = !whole;
  const nameFs = Math.max(13, sp * 0.4);
  const gutter = names ? neckGutterPx(sp, fretWordMeasure.width, size.lead) : 0;
  const nutW = Math.max(3, sp * 0.16);
  // An open string's token sits 0.48 spacings left of the nut, or further when the 13 px floor makes it
  // bigger (a phone): the stub of board before the nut holds it clear of the string names.
  const tokR = markerPx("now", sp, true, P.numFont).d / 2;
  const tokOff = Math.max(0.48 * sp, tokR + 2);
  const stub = a === 0 ? Math.max(1.0 * sp, nutW + tokOff + tokR + 3) : 0;
  const mL = whole ? Math.max(14, sp * 1.2) : gutter + stub;
  const mR = whole ? 14 + W * 0.012 : 0;
  const X = (f: number) => mL + ((fx(f) - fx(a)) / (fx(b) - fx(a))) * (W - mL - mR);
  const xL = whole ? Math.max(0, X(0) - sp) : gutter;
  const xR = whole ? X(24) + (X(24) - X(23)) * 0.6 : W;
  const fretW = Math.max(1.5, sp * 0.065);
  // A marker sits 0.6 of the way along its fret's cell, toward the fret wire; an open string's token left of the nut.
  const noteX = (f: number) => (f <= 0 ? X(0) - nutW - tokOff : X(f - 1) + 0.6 * (X(f) - X(f - 1)));
  const fsMark = fretNumberSize(sp, !whole);
  const fsOther = fretNumberSizeOther(sp, !whole);
  const numTop = bB + 0.16 * sp;
  // Its right end is 0.16 sp left of the board; it may start anywhere right of the neck panel's edge, 2 px kept.
  const fretWordFs = names ? fretWordPx(sp, size.lead + xL - sp * 0.16 - 2, fretWordMeasure.width) : null;
  const base = numTop + fsMark * 0.7;

  const frets: number[] = [];
  for (let f = Math.max(1, a); f <= b; f++) frets.push(f);
  const cells: number[] = [];
  for (let f = Math.max(1, a + 1); f <= b; f++) cells.push(f);
  const shown = notes.filter((n) => n.string >= 1 && n.string <= 6 && n.fret >= Math.max(0, a) && n.fret <= b);
  const marks = shown.filter((n) => n.kind !== "mute");
  const mutes = shown.filter((n) => n.kind === "mute");
  const sizeOf = (n: NeckNote) => markerPx(n.kind, sp, n.fret <= 0, P.numFont);
  const order: NeckKind[] = ["dim", "box", "aim", "tone", "tens", "clash", "next", "now"];
  const sorted = [...marks].sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind));

  return (
    <div ref={ref} className="neck-fallback" data-testid="neck-fallback" data-view={view.kind}>
      <svg
        className="neck-fallback-svg"
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={whole ? "Fretboard, the whole neck" : `Fretboard, frets ${range.startFret} to ${range.startFret + range.frets}`}
        // Where any place would be, for the controller's `project` when no dot
        // stands there (a NEXT tag looks for the strings either side of its note).
        data-geom={JSON.stringify({ a, top: bT + 0.65 * sp, sp, r: R, xs: Array.from({ length: b - a + 1 }, (_u, i) => Math.round(noteX(a + i) * 10) / 10) })}
        data-sp={Math.round(sp * 100) / 100}
      >
        <defs>
          {P.shadowA > 0 && (
            <filter id={`${uid}sh`} x="-10%" y="-40%" width="120%" height="180%">
              <feDropShadow dx="0" dy={bh * 0.04} stdDeviation={0} floodColor="#000" floodOpacity={P.shadowA * 0.6} />
            </filter>
          )}
          <radialGradient id={`${uid}glow`}>
            <stop offset="0.5" stopColor={P.accent} stopOpacity={P.glowA} />
            <stop offset="1" stopColor={P.accent} stopOpacity={0} />
          </radialGradient>
        </defs>
        {/* Board, its edges, the inlays and the frets. */}
        <rect x={xL} y={bT} width={xR - xL} height={bh} rx={whole ? 3 : 0} fill={P.board} filter={P.shadowA > 0 ? `url(#${uid}sh)` : undefined} />
        <line x1={xL} x2={xR} y1={bT + 0.5} y2={bT + 0.5} stroke={P.edge} />
        <line x1={xL} x2={xR} y1={bB - 0.5} y2={bB - 0.5} stroke={P.edge} />
        {cells
          .filter((f) => MARK.includes(f))
          .map((f) => {
            const c = (X(f) + X(f - 1)) / 2;
            const ys = DOUBLE(f) ? [(S(2) + S(3)) / 2, (S(4) + S(5)) / 2] : [(S(3) + S(4)) / 2];
            // Small, and not drawn where a note stands on or beside it: an inlay is a landmark, never a second dot.
            const ri = sp * 0.17;
            return ys
              .filter((y) => !marks.some((n) => Math.hypot(noteX(n.fret) - c, S(n.string) - y) < sp * 0.75))
              .map((y) => <circle key={`${f}:${y}`} data-testid="neck-inlay" cx={c} cy={y} r={ri} fill={P.inlay} />);
          })}
        {frets.map((f) => (
          <rect key={f} x={X(f) - fretW / 2} y={bT} width={fretW} height={bh} fill={P.fret} />
        ))}
        {a === 0 && <rect x={X(0) - nutW} y={bT} width={nutW} height={bh} fill={P.nut} />}
        {/* Strings: heavier toward low E, the wound ones warmed toward the accent; never recoloured. */}
        {[1, 2, 3, 4, 5, 6].map((s) => {
          const w = Math.max(1, sp * STR_K[s - 1]);
          return <rect key={s} x={xL} y={S(s) - w / 2} width={xR - xL} height={w} fill={s >= 4 ? P.wound : P.string} />;
        })}
        {names &&
          [1, 2, 3, 4, 5, 6].map((s) => (
            <text
              key={`name${s}`}
              className="neck-fallback-string"
              data-string={s}
              x={xL - sp * 0.16}
              y={S(s) + nameFs * 0.35}
              textAnchor="end"
              fontFamily={P.numFont}
              fontWeight={600}
              fontSize={nameFs}
              fill={P.stringName}
            >
              {STRING_NAMES[s - 1]}
            </text>
          ))}
        {/* The fret ruler, right under the board: the marker frets bold in the ink with a quiet dot, the rest quiet;
            "FRET" at its start, so a 4 under the neck is never read as a finger. */}
        {cells.map((f) => {
          const m = MARK.includes(f);
          if (whole && !m && f > 12) return null;
          const c = (X(f) + X(f - 1)) / 2;
          return (
            <g key={f} className="neck-fallback-num">
              <text x={c} y={base} textAnchor="middle" fontFamily={P.numFont} fontWeight={m ? 700 : 500} fontSize={m ? fsMark : fsOther} fill={m ? P.num : P.numFaint}>
                {f}
              </text>
              {m && <circle cx={c} cy={base + sp * 0.15} r={Math.max(1.8, sp * 0.045)} fill={P.numFaint} />}
            </g>
          );
        })}
        {names && fretWordFs !== null && (
          <text
            ref={fretWordMeasure.ref}
            className="neck-fallback-fretword"
            x={xL - sp * 0.16}
            y={base}
            textAnchor="end"
            fontFamily={P.numFont}
            fontWeight={600}
            letterSpacing="0.08em"
            fontSize={fretWordFs}
            fill={P.numFaint}
          >
            {fretWord}
          </text>
        )}
        {/* A strummed NOW's muted strings: a quiet cross where the open string's token would be. */}
        {mutes.map((n) => {
          const cx = noteX(0);
          const cy = S(n.string);
          const m = sp * MUTE_ARM;
          return (
            <path
              key={`mute${n.string}`}
              className="neck-fallback-mute"
              data-testid="neck-mute"
              data-string={stringIndex(n.string)}
              d={`M${cx - m} ${cy - m}L${cx + m} ${cy + m}M${cx + m} ${cy - m}L${cx - m} ${cy + m}`}
              stroke={P.mute}
              strokeWidth={Math.max(2, sp * MUTE_STROKE)}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
        {/* NOW's halo (dark themes): static, under every marker. */}
        {P.glowA > 0 &&
          marks
            .filter((n) => n.kind === "now")
            .map((n) => (
              <circle key={`g${n.string}:${n.fret}`} cx={noteX(n.fret)} cy={S(n.string)} r={(sizeOf(n).d / 2) * HALO_K} fill={`url(#${uid}glow)`} pointerEvents="none" />
            ))}
        {/* The markers. */}
        {sorted.map((n) => {
          const look = noteLook(n.kind, P, n.fret <= 0);
          const { d } = sizeOf(n);
          const r = d / 2;
          const lw = look.stroke ? Math.max(look.ringMin, look.ringW * d) : 0;
          const cx = noteX(n.fret);
          const cy = S(n.string);
          return (
            <g key={`${n.string}:${n.fret}`}>
              {look.hairline && <circle cx={cx} cy={cy} r={r + 1.6} fill="none" stroke={P.accent} strokeWidth={1.8} />}
              <circle
                data-testid="fret-dot"
                data-string={stringIndex(n.string)}
                data-fret={Math.round(n.fret)}
                data-kind={n.kind}
                // The resting marker's radius here, which `project` reports as
                // the 3D neck does (not this kind's drawn size).
                data-r={R * (n.fret <= 0 ? OPEN_K : 1)}
                className="neck-fallback-dot"
                cx={cx}
                cy={cy}
                r={r - lw / 2}
                fill={look.fill}
                stroke={look.stroke ?? "none"}
                strokeWidth={lw}
                strokeDasharray={look.dashed ? `${(d * 0.16).toFixed(1)} ${(d * 0.1).toFixed(1)}` : undefined}
              />
              {look.cross && <Cross cx={cx + r * 0.87} cy={cy - r * 0.5} r={Math.max(5, d * 0.19)} board={P.board} color={P.miss} />}
            </g>
          );
        })}
        <g data-neck-labels="" pointerEvents="none">
          {sorted
            .filter((n) => n.label)
            .map((n) => {
              const look = noteLook(n.kind, P, n.fret <= 0);
              const { digit } = sizeOf(n);
              return (
                <text
                  key={`${n.string}:${n.fret}`}
                  className="neck-fallback-label"
                  data-kind={n.kind}
                  x={noteX(n.fret)}
                  y={S(n.string) + digit * 0.35}
                  fontSize={digit}
                  fontFamily={P.numFont}
                  fontWeight={look.weight}
                  textAnchor="middle"
                  fill={look.ink}
                >
                  {n.label}
                </text>
              );
            })}
          {sorted
            .filter((n) => n.label && n.shift)
            .map((n) => {
              const look = noteLook(n.kind, P, n.fret <= 0);
              const r = sizeOf(n).d / 2;
              // The shift mark: a short bar under the number.
              return (
                <line
                  key={`shift-${n.string}:${n.fret}`}
                  className="neck-fallback-shift"
                  x1={noteX(n.fret) - r * 0.32}
                  x2={noteX(n.fret) + r * 0.32}
                  y1={S(n.string) + r * 0.62}
                  y2={S(n.string) + r * 0.62}
                  stroke={look.ink}
                  strokeWidth={r * 0.14}
                />
              );
            })}
          {/* NEXT on a place NOW holds, with another finger: "→n" on a tab beside NOW's disc. */}
          {sorted
            .filter((n) => n.badge)
            .map((n) => {
              const r = sizeOf(n).d / 2;
              const bh2 = Math.max(14, r * 2 * 0.46);
              const bw = bh2 * 1.45;
              const bx = noteX(n.fret) + r + 3;
              const by = S(n.string) - bh2 / 2;
              const bf = bh2 * 0.72;
              return (
                <g key={`badge-${n.string}:${n.fret}`} className="neck-fallback-badge" data-testid="neck-badge">
                  <rect x={bx} y={by} width={bw} height={bh2} rx={bh2 / 2} fill={P.board} stroke={P.accent} strokeWidth={Math.max(2, bh2 * 0.12)} />
                  <text x={bx + bw / 2} y={by + bh2 / 2 + bf * 0.35} textAnchor="middle" fontFamily={P.numFont} fontWeight={700} fontSize={bf} fill={P.accent}>
                    →{n.badge}
                  </text>
                </g>
              );
            })}
        </g>
      </svg>
    </div>
  );

}
