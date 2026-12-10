/**
 * The few small canvas textures the flat neck still uses: the soft glow, the
 * note discs and the numerals. Nothing is downloaded and nothing is slow:
 * the wood, pearl and winding textures went with the realistic neck
 * (art direction "A, graphic", 2026-11-17), and with them the "warming up"
 * wait they cost at load.
 *
 * Part of the lazy chunk: imported by `engine.ts` and `guitar.ts` only.
 */
import * as THREE from "three";
import type { NoteLook } from "../neckTheme";

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function tex(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A radial gradient, white with the given alphas: tinted by the material's colour. */
export function radial(stops: Array<[number, string]>, size = 256): THREE.Texture {
  const c = canvas(size, size);
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  return tex(c);
}

/** A flat note disc: one fill, an optional outline drawn inside the edge. */
const discCache = new Map<string, THREE.Texture>();
export function noteDisc(look: NoteLook): THREE.Texture {
  const k = `${look.fill}|${look.stroke}|${look.strokeW}|${look.size}`;
  const hit = discCache.get(k);
  if (hit) return hit;
  const S = 192;
  const c = canvas(S, S);
  const g = c.getContext("2d")!;
  const m = S / 2;
  const R = S * 0.47 * look.size;
  const lw = look.stroke ? R * look.strokeW : 0;
  g.fillStyle = look.fill;
  g.beginPath();
  g.arc(m, m, R - lw / 2, 0, 7);
  g.fill();
  if (look.stroke && lw > 0) {
    g.strokeStyle = look.stroke;
    g.lineWidth = lw;
    g.beginPath();
    g.arc(m, m, R - lw / 2, 0, 7);
    g.stroke();
  }
  const t = tex(c);
  discCache.set(k, t);
  return t;
}

/**
 * A numeral or a note's letter, in the theme's condensed face. `dot` puts an
 * accent dot under it (the marker frets' numbers).
 */
const labelCache = new Map<string, THREE.Texture>();
/** The theme's number face (`--font-num`, themes.ts), read when a label is drawn. */
function numFace(): string {
  try {
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-num").trim();
    if (face) return face;
  } catch {
    /* no document (a worker, a test) */
  }
  return '"Barlow Condensed","Arial Narrow",system-ui,sans-serif';
}

/**
 * A marker's number. `dot`: a small dot under it in that colour (the fret
 * numbers' marked frets). `bar`: a short bar under it in the number's own ink,
 * the shift mark (`NeckNote.shift`): the hand moves on this note.
 */
export function noteLabel(text: string, color: string, weight = 700, dot: string | null = null, bar = false): THREE.Texture {
  const face = numFace();
  const k = `${text}\u0000${color}\u0000${weight}\u0000${dot}\u0000${face}\u0000${bar}`;
  const hit = labelCache.get(k);
  if (hit) return hit;
  const S = 192;
  const c = canvas(S, S);
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `${weight} ${text.length > 1 ? 96 : 118}px ${face}`;
  g.fillText(text, S / 2, S / 2 + (bar ? -4 : 6));
  if (bar) {
    // Under the digit, inside the disc: wide enough to see on a quiet dot, short enough not to read as a fret.
    g.fillRect(S / 2 - 30, S / 2 + 56, 60, 15);
  }
  if (dot) {
    g.fillStyle = dot;
    g.beginPath();
    g.arc(S / 2, S / 2 + 70, 9, 0, 7);
    g.fill();
  }
  const t = tex(c);
  labelCache.set(k, t);
  return t;
}

/**
 * Where a fret number's digits start, from the bottom of its texture (a
 * sprite's `center.y`): the sprite hangs from the top of its digits, so its
 * position is where the digits begin.
 */
export const FRET_NUMBER_TOP = 1 - 8 / 192;

/**
 * The height of a fret number's digits as a share of its texture's, in the
 * theme's number face: what the engine sizes them by, so a face with short
 * figures (Ivory's serif) is drawn as tall on screen as a condensed one.
 */
const inkCache = new Map<string, number>();
export function fretNumberInk(): number {
  const face = numFace();
  const hit = inkCache.get(face);
  if (hit) return hit;
  let ink = (118 / 192) * 0.72;
  try {
    const g = canvas(8, 8).getContext("2d");
    if (g) {
      g.font = `700 118px ${face}`;
      const m = g.measureText("0123456789");
      const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (h > 20 && h < 192) ink = h / 192;
    }
  } catch {
    /* the condensed face's share */
  }
  inkCache.set(face, ink);
  return ink;
}

/** A fret number's texture is this many times as wide as it is tall: wider for two digits. */
export function fretNumberAspect(text: string): number {
  return text.length > 1 ? 1.5 : 1;
}

/**
 * A fret number: the digits from the top of the texture down (`FRET_NUMBER_TOP`),
 * and an accent dot under the marked frets'. The same face and sizes as
 * `noteLabel`.
 */
export function fretNumber(text: string, color: string, weight: number, dot: string | null): THREE.Texture {
  const face = numFace();
  const k = `fret\u0000${text}\u0000${color}\u0000${weight}\u0000${dot}\u0000${face}`;
  const hit = labelCache.get(k);
  if (hit) return hit;
  const S = 192;
  // Two digits are as tall as one (w3-neck: "12" was drawn smaller than "9"), on a wider texture.
  const c = canvas(Math.round(S * fretNumberAspect(text)), S);
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const size = 118;
  g.font = `${weight} ${size}px ${face}`;
  // The digits' ink top at 8 px: their ascent, measured, or a condensed face's 0.72 em.
  const m = g.measureText(text);
  const ascent = m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : size * 0.72;
  const base = 8 + ascent;
  g.fillText(text, c.width / 2, base);
  if (dot) {
    g.fillStyle = dot;
    g.beginPath();
    g.arc(c.width / 2, Math.min(S - 10, base + 24), 9, 0, 7);
    g.fill();
  }
  const t = tex(c);
  labelCache.set(k, t);
  return t;
}

/** Drop every cached disc and label (on unmount, after a lost context, and on a theme change). */
export function clearCaches(): void {
  inkCache.clear();
  labelCache.forEach((t) => t.dispose());
  labelCache.clear();
  discCache.forEach((t) => t.dispose());
  discCache.clear();
}
