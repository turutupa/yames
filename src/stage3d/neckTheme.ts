/**
 * The neck's colours, from the theme (art direction "A, graphic", 2026-11-17).
 *
 * The neck is a flat UI surface in the theme's own colours: nothing on it is a
 * fixed colour. Every value here is derived from the theme's CSS tokens, read
 * at runtime from the document root, and a theme change is noticed (the root's
 * `style` and `data-theme` change) and handed on, so the 3D neck, the SVG
 * fallback and the overview strip repaint without a rebuild.
 *
 * The derivation is the designer's (`.preview/neck-style/README.md`):
 *
 * | part            | dark theme                         | light theme                      |
 * |-----------------|------------------------------------|----------------------------------|
 * | board           | mix(bg-card, accent, 7%)           | mix(bg-card, bg-primary, 25%)    |
 * | edge hairline   | text-primary at 10%                | text-primary at 22%              |
 * | frets           | mix(board, text-primary, 46%)      | the same at 45%                  |
 * | nut             | text-primary                       | text-primary                     |
 * | plain strings   | mix(board, text-secondary, 92%)    | the same at 95%                  |
 * | wound strings   | plain mixed 35% toward the accent  |                                  |
 * | inlays          | mix(board, text-primary, 16%)      | the same at 12%                  |
 * | fret numbers    | marker frets text-primary, bold, an accent dot under; others text-faint |
 * | string names    | text-primary over the page, at least 4.5:1 (the flat neck, w3-neck)  |
 * | markers         | the w3-neck mocks: `noteLook` and `MARKER_D` below                    |
 * | played on time  | --neck-hit (defaults to --feedback-perfect)                            |
 * | played off      | --neck-miss (a real red: --feedback-miss is a grey in every theme)     |
 * | shadow          | one soft black shadow under the board, dark themes only               |
 *
 * A theme may override the board, the frets, the strings and the hit colour
 * (`NECK_OVERRIDES`); everything else follows from those.
 *
 * No three.js here: the fallback and the strip use it too.
 */
import { useSyncExternalStore } from "react";
import { OPTIONAL_TOKENS } from "../themes";
import type { NeckKind } from "./api";

export type NeckPalette = {
  dark: boolean;
  /** The page behind the neck, flattened (a gradient's stops averaged). */
  bg: string;
  board: string;
  edge: string;
  fret: string;
  nut: string;
  string: string;
  wound: string;
  inlay: string;
  /** Marker fret numbers. */
  num: string;
  /** The other fret numbers. */
  numFaint: string;
  /** The strings' names beside the flat neck, on the page: text, 4.5:1 on its background. */
  stringName: string;
  accent: string;
  accentInk: string;
  /** NOW's edge: the ink on a dark theme, the paper on a light one. */
  nowEdge: string;
  hit: string;
  hitInk: string;
  miss: string;
  missInk: string;
  /** The quiet shape's faint disc (the board 7% toward the ink), its outline and its ink, derived on that disc. */
  restFill: string;
  ghost: string;
  ghostInk: string;
  /** A played note's fill: the hit colour as a tint on the board, deep enough to keep the ink digit at 4.6:1. */
  hitTint: string;
  /** The muted strings' cross beside a strummed NOW (text-primary taken to 3:1 on the board). */
  mute: string;
  /** Even quieter: places that are only context. */
  dim: string;

  /** NOW's halo, as an alpha of the accent at half its radius (dark themes; 0 on paper, which has a hairline instead). */
  glowA: number;
  /**
   * A played note's flash, as a multiple of its full strength. On paper the
   * flash is a dark ink, and at full strength it reads as a smudge, not light.
   */
  flashA: number;
  /** The backdrop's pool of accent light behind the neck, as an alpha. */
  poolA: number;
  /** The board's shadow, as an alpha of black (0 on light themes). */
  shadowA: number;
  /** The theme's number face (`--font-num`): fret numbers and the notes' numerals. */
  numFont: string;
};

/** Optional per-theme overrides, read when a theme sets them. */
export const NECK_OVERRIDES = OPTIONAL_TOKENS;

// ─── colour arithmetic ───

type RGB = [number, number, number];
const HEX6 = /#([0-9a-f]{6})\b/gi;
const HEX3 = /^#([0-9a-f]{3})$/i;
const RGBA = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)/i;

function hexRGB(h: string): RGB {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}
export function toHex(c: RGB): string {
  return "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
}
export function mix(a: string, b: string, t: number): string {
  const A = hexRGB(a);
  const B = hexRGB(b);
  return toHex(A.map((x, i) => x + (B[i] - x) * t) as RGB);
}

/**
 * A token's value as one opaque `#rrggbb`. A gradient is the average of its
 * stops; a translucent colour is painted over `base` at its own alpha.
 */
export function solid(value: string, base = "#000000"): string {
  const v = value.trim();
  const m3 = v.match(HEX3);
  if (m3) return "#" + [...m3[1]].map((c) => c + c).join("").toLowerCase();
  const rgba = v.match(RGBA);
  if (rgba && !/gradient/i.test(v)) {
    const rgb = [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])] as RGB;
    let a = rgba[4] === undefined ? 1 : rgba[4].endsWith("%") ? parseFloat(rgba[4]) / 100 : Number(rgba[4]);
    if (!Number.isFinite(a)) a = 1;
    return mix(base, toHex(rgb), a);
  }
  const hexes = [...v.matchAll(HEX6)].map((m) => "#" + m[1].toLowerCase());
  if (hexes.length) {
    const sum = hexes.map(hexRGB).reduce((s, c) => s.map((x, i) => x + c[i]) as RGB, [0, 0, 0] as RGB);
    return toHex(sum.map((x) => x / hexes.length) as RGB);
  }
  return base;
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const c = hexRGB(hex).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Hue in degrees, or null for a grey. */
export function hue(hex: string): number | null {
  const [r, g, b] = hexRGB(hex).map((x) => x / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.08) return null;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** WCAG contrast ratio between two opaque colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * `base` mixed toward `toward`, at `from` or as much further as it takes to
 * reach `ratio` against `base` (WCAG: 3 for a mark, 4.5 for a numeral). The
 * derivations below are the designer's; this only lifts the ones that fall
 * short in a theme (a pale board's frets, the quiet shape's rings).
 */
export function reach(base: string, toward: string, from: number, ratio: number): string {
  for (let t = from; t < 1; t += 0.02) {
    const c = mix(base, toward, t);
    if (contrastRatio(c, base) >= ratio) return c;
  }
  return toward;
}

/** The ink for a numeral on a filled disc: near-black on a light fill, white on a dark one. */
function inkOn(fill: string): string {
  return luminance(fill) > 0.2 ? mix(fill, "#000000", 0.86) : "#ffffff";
}

/** The hit colour laid on the board, 30% (dark) or 22% (paper), lighter until the ink digit reads at 4.6:1. */
function hitTintOf(board: string, hit: string, ink: string, dark: boolean): string {
  for (let t = dark ? 0.3 : 0.22; t > 0.05; t -= 0.02) {
    const c = mix(board, hit, t);
    if (contrastRatio(ink, c) >= 4.6) return c;
  }
  return board;
}

// ─── the palette ───

/** Defaults for the two tokens a theme may not have yet (an older build's store). */
const MISS_DARK = "#ff5d6c";
const MISS_LIGHT = "#b3261e";
export const DEFAULT_NUM_FONT = '"Barlow Condensed","Arial Narrow",system-ui,sans-serif';

/**
 * The palette for a theme, given a reader of its tokens (`--name` to its raw
 * value, "" when unset) and whether it is a light theme.
 */
export function paletteFrom(read: (name: string) => string, light: boolean): NeckPalette {
  const get = (n: string) => read(n).trim();
  const dark = !light;
  const bgRaw = get("--bg-primary") || (dark ? "#110d0a" : "#faf8f2");
  const bg = solid(bgRaw);
  const flat = (n: string, fallback: string) => solid(get(n) || fallback, bg);
  const card = flat("--bg-card", bg);
  const ink = flat("--text-primary", dark ? "#f5ece2" : "#1e1b16");
  const ink2 = flat("--text-secondary", ink);
  const faint = flat("--text-faint", ink2);
  const accent = flat("--accent", dark ? "#ff7a3c" : "#725207");
  const accentInk = flat("--accent-text", inkOn(accent));
  const over = (n: string) => (get(n) ? solid(get(n), bg) : null);

  const board = over("--neck-board") ?? (dark ? mix(card, accent, 0.07) : mix(card, bg, 0.25));
  // Frets are marks: at least 3:1 on the board (a pale board's 45% fell short).
  const fret = over("--neck-fret") ?? reach(board, ink, dark ? 0.46 : 0.45, 3);
  const string = over("--neck-string") ?? mix(board, ink2, dark ? 0.92 : 0.95);
  const wound = mix(mix(board, string, 0.92), accent, 0.35);
  const hit = over("--neck-hit") ?? flat("--feedback-perfect", "#5fd08a");
  const miss = flat("--neck-miss", dark ? MISS_DARK : MISS_LIGHT);
  return {
    dark,
    bg,
    board,
    edge: mix(board, ink, dark ? 0.1 : 0.22),
    fret,
    nut: ink,
    string,
    wound,
    inlay: mix(board, ink, dark ? 0.16 : 0.12),
    num: ink,
    numFaint: faint,
    // 5:1 against the page's flat colour, so a gradient or a card under it still leaves 4.5.
    stringName: reach(bg, ink, 0.6, 5),
    accent,
    accentInk,
    nowEdge: dark ? ink : bg,
    hit,
    hitInk: inkOn(hit),
    miss,
    missInk: inkOn(miss),
    // The quiet shape is a faint disc; its ring is a mark (3:1 on that disc)
    // and its finger number text (4.6:1): quiet by size and weight, never by
    // fading below what reads (w3-neck mocks: derived on the disc, not the bare board).
    restFill: mix(board, ink, 0.07),
    ghost: reach(mix(board, ink, 0.07), ink, 0.35, 3),
    ghostInk: reach(mix(board, ink, 0.07), ink, 0.7, 4.6),
    hitTint: hitTintOf(board, hit, ink, dark),
    mute: reach(board, ink, 0.35, 3),
    dim: reach(board, ink, 0.2, 3),
    glowA: dark ? 0.3 : 0,
    flashA: dark ? 1 : 0.45,
    poolA: dark ? 0.08 : 0.05,
    shadowA: dark ? 0.45 : 0,
    numFont: get("--font-num") || DEFAULT_NUM_FONT,
  };
}

/** The palette of the theme on the document root now. */
export function readNeckPalette(root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null): NeckPalette {
  if (!root) return paletteFrom(() => "", false);
  const cs = getComputedStyle(root);
  const read = (n: string) => root.style.getPropertyValue(n) || cs.getPropertyValue(n);
  const group = root.dataset.themeGroup;
  const light = group ? group === "light" : luminance(solid(read("--bg-primary") || "#000000")) > 0.4;
  return paletteFrom(read, light);
}

// ─── the markers ───

/**
 * How a marker is drawn, the same on the flat neck, the 3D neck and the strip
 * (w3-neck mocks, ANNOTATIONS.md §2). Sizes are fractions of the marker's
 * diameter, with a floor in pixels where the pixels are known (the flat neck).
 */
export type NoteLook = {
  fill: string;
  /** Outline colour, or null for none. */
  stroke: string | null;
  /** Outline width as a fraction of the diameter, and its floor in px. */
  ringW: number;
  ringMin: number;
  /** The outline is dashed (early or late: heard, but off the beat). */
  dashed: boolean;
  /** The numeral or letter on it, and its weight. */
  ink: string;
  weight: number;
  /** A missed note's second cue (for a red-green blind eye): a small cross on the rim. */
  cross: boolean;
  /** NOW on paper: an accent hairline just outside the paper edge. */
  hairline: boolean;
  /** NOW on a dark theme: the static halo under the markers. */
  glow: boolean;
  /** Kept for the strip and older callers: the drawn circle's share of the marker's radius (always 1 now). */
  size: number;
  /** Old name of `ringW` as a fraction of the radius, for callers drawing by radius. */
  strokeW: number;
};

/**
 * Each kind's diameter in string spacings (`sp`). Only NOW is a full-strength
 * solid and the largest; NEXT and a miss are a step smaller; the rest of the
 * shape, a played note and an early/late one are the resting size.
 */
export const MARKER_D: Readonly<Record<NeckKind, number>> = {
  now: 0.86,
  next: 0.78,
  clash: 0.78,
  aim: 0.72,
  tone: 0.72,
  tens: 0.72,
  box: 0.72,
  dim: 0.62,
  mute: 0.72,
};
/** The resting marker's diameter in string spacings: what `NeckStage.project`'s `r` is the radius of. */
export const REST_D = 0.72;
/** An open string's token, as a share of its kind's marker (left of the nut). */
export const OPEN_K = 0.74;
/** The smallest digit on any marker, in px; a disc grows to hold it (open tokens included). */
export const MIN_DIGIT_PX = 13;
/** A NOW strum's muted strings: the cross's arm and stroke, in string spacings. */
export const MUTE_ARM = 0.13;
export const MUTE_STROKE = 0.045;
/** NOW's halo: its radius in NOW radii. */
export const HALO_K = 1.75;

/** How much larger than a resting marker each kind is drawn (NOW, NEXT and a miss). */
export const MARKER_SCALE: Partial<Record<NeckKind, number>> = {
  now: MARKER_D.now / REST_D,
  next: MARKER_D.next / REST_D,
  clash: MARKER_D.clash / REST_D,
};

/**
 * The radius a kind of marker is drawn at, as a multiple of the resting
 * marker's radius (`NeckStage.project`'s `r`). What the overlay needs to keep
 * its words and rings off the dots.
 */
export function markerExtent(kind: NeckKind): number {
  return MARKER_D[kind] / REST_D;
}

/** A face whose figures are a serif's (shorter at a size than a condensed face's): its digit is 0.60 of the disc, not 0.64. */
export function digitShare(numFont: string): number {
  return /barlow|condensed|narrow|mono/i.test(numFont) ? 0.64 : 0.6;
}

/**
 * The diameter a marker is drawn at, and its digit's size, in px: the rule
 * (`MARKER_D` × sp, × `OPEN_K` on an open string), grown until its digit is
 * at least `MIN_DIGIT_PX` (panel round 1: every digit max(13 px, its rule)).
 */
export function markerPx(kind: NeckKind, sp: number, open: boolean, numFont: string): { d: number; digit: number } {
  const k = digitShare(numFont);
  const d = Math.max(sp * MARKER_D[kind] * (open ? OPEN_K : 1), MIN_DIGIT_PX / k);
  return { d, digit: Math.max(MIN_DIGIT_PX, d * k) };
}

const look = (o: Partial<NoteLook> & Pick<NoteLook, "fill" | "ink">): NoteLook => {
  const ringW = o.ringW ?? 0;
  return { stroke: null, ringW, ringMin: 0, dashed: false, weight: 700, cross: false, hairline: false, glow: false, size: 1, strokeW: ringW * 2, ...o };
};

/**
 * How each kind of marker looks (w3-neck mocks): NOW the accent with an edge
 * (the ink on a dark theme, the paper and an accent hairline on a light one);
 * NEXT an accent ring on the board; a played note quieter than NOW (a tint of
 * the hit colour, its ring, the ink digit), dashed when it was early or late;
 * a miss solid red with a cross; the rest of the shape a faint disc.
 */
export function noteLook(kind: NeckKind, p: NeckPalette, open = false): NoteLook {
  // NEXT on an open string, beside NOW's solid open tokens (final panel G3):
  // a hairline ring and a lighter digit, so "next" never reads as "open now"
  // on the smallest thing on screen. Its digit keeps the 13 px floor.
  if (open && kind === "next") return look({ fill: p.board, stroke: p.accent, ringW: 0.06, ringMin: 1.5, ink: p.accent, weight: 600 });
  switch (kind) {
    case "now":
      return look({ fill: p.accent, stroke: p.nowEdge, ringW: 0.05, ringMin: 2, ink: p.accentInk, hairline: !p.dark, glow: p.dark });
    case "next":
      return look({ fill: p.board, stroke: p.accent, ringW: 0.11, ringMin: 2.5, ink: p.accent });
    case "aim":
      return look({ fill: p.accent, ink: p.accentInk });
    case "tone":
      return look({ fill: p.hitTint, stroke: p.hit, ringW: 0.08, ringMin: 2, ink: p.num });
    case "tens":
      return look({ fill: p.hitTint, stroke: p.hit, ringW: 0.08, ringMin: 2, ink: p.num, dashed: true });
    case "clash":
      return look({ fill: p.miss, ink: p.missInk, cross: true });
    case "dim":
      return look({ fill: p.restFill, stroke: p.dim, ringW: 0.065, ringMin: 1.5, ink: p.ghostInk, weight: 600 });
    case "mute":
      return look({ fill: "transparent", stroke: p.mute, ink: p.mute });
    case "box":
    default:
      return look({ fill: p.restFill, stroke: p.ghost, ringW: 0.065, ringMin: 1.5, ink: p.ghostInk, weight: 600 });
  }
}

// ─── live: the palette as an external store ───

let current: NeckPalette | null = null;
let currentKey = "";
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function refresh(): void {
  const next = readNeckPalette();
  const key = JSON.stringify(next);
  if (key === currentKey) return;
  current = next;
  currentKey = key;
  listeners.forEach((l) => l());
}

/** The palette now (cached; refreshed when the theme changes). */
export function neckPalette(): NeckPalette {
  if (!current) {
    current = readNeckPalette();
    currentKey = JSON.stringify(current);
  }
  return current;
}

/** Called whenever the palette changes (a theme change). Returns the unsubscribe. */
export function subscribeNeckPalette(cb: () => void): () => void {
  listeners.add(cb);
  if (!observer && typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "data-theme-group"] });
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && observer) {
      observer.disconnect();
      observer = null;
      current = null;
      currentKey = "";
    }
  };
}

/** The palette, in React: re-renders on a theme change. */
export function useNeckPalette(): NeckPalette {
  return useSyncExternalStore(subscribeNeckPalette, neckPalette, neckPalette);
}
