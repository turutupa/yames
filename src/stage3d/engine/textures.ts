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

/**
 * The disc's radius as a share of its texture's width: the quad is wider than
 * the disc, so a miss's cross on the rim, NOW's hairline and the drop under
 * the marker fit inside it (w3-neck mocks).
 */
export const DISC_K = 0.36;

/**
 * A marker, as the flat neck draws it (`noteLook`): the fill, its ring inside
 * the edge (dashed for early or late), NOW's hairline on paper, a miss's cross,
 * and, on the 3D neck, a soft hard-edged drop under it. Made once per look and
 * palette; nothing per frame.
 */
const discCache = new Map<string, THREE.Texture>();
export function noteDisc(look: NoteLook, drop = 0, board = "#000000"): THREE.Texture {
  const k = `${look.fill}|${look.stroke}|${look.ringW}|${look.dashed}|${look.cross}|${look.hairline}|${drop}|${board}`;
  const hit = discCache.get(k);
  if (hit) return hit;
  const S = 256;
  const c = canvas(S, S);
  const g = c.getContext("2d")!;
  const m = S / 2;
  const R = S * DISC_K;
  const D = 2 * R;
  if (drop > 0) {
    g.fillStyle = `rgba(0,0,0,${drop})`;
    g.beginPath();
    g.arc(m, m + D * 0.06, R, 0, 7);
    g.fill();
  }
  const lw = look.stroke ? D * Math.max(look.ringW, 0.04) : 0;
  if (look.fill !== "transparent") {
    g.fillStyle = look.fill;
    g.beginPath();
    g.arc(m, m, R - lw / 2, 0, 7);
    g.fill();
  }
  if (look.stroke && lw > 0) {
    g.strokeStyle = look.stroke;
    g.lineWidth = lw;
    if (look.dashed) g.setLineDash([D * 0.16, D * 0.1]);
    g.beginPath();
    g.arc(m, m, R - lw / 2, 0, 7);
    g.stroke();
    g.setLineDash([]);
  }
  if (look.hairline) {
    // NOW on paper: an accent hairline just outside the paper edge.
    g.strokeStyle = look.fill;
    g.lineWidth = Math.max(2, D * 0.035);
    g.beginPath();
    g.arc(m, m, R + D * 0.03, 0, 7);
    g.stroke();
  }
  if (look.cross) {
    const bx = m + R * 0.87;
    const by = m - R * 0.5;
    const br = D * 0.19;
    const a = br * 0.42;
    g.fillStyle = board;
    g.strokeStyle = look.fill;
    g.lineWidth = br * 0.28;
    g.beginPath();
    g.arc(bx, by, br, 0, 7);
    g.fill();
    g.stroke();
    g.lineWidth = br * 0.3;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(bx - a, by - a);
    g.lineTo(bx + a, by + a);
    g.moveTo(bx + a, by - a);
    g.lineTo(bx - a, by + a);
    g.stroke();
  }
  const t = tex(c);
  discCache.set(k, t);
  return t;
}

/** A strummed NOW's muted string: a quiet cross, arms 0.3 of the texture either side of its centre. */
export function muteCross(color: string): THREE.Texture {
  const k = `mute|${color}`;
  const hit = discCache.get(k);
  if (hit) return hit;
  const S = 128;
  const c = canvas(S, S);
  const g = c.getContext("2d")!;
  const a = S * 0.3;
  g.strokeStyle = color;
  g.lineWidth = S * 0.104;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(S / 2 - a, S / 2 - a);
  g.lineTo(S / 2 + a, S / 2 + a);
  g.moveTo(S / 2 + a, S / 2 - a);
  g.lineTo(S / 2 - a, S / 2 + a);
  g.stroke();
  const t = tex(c);
  discCache.set(k, t);
  return t;
}

/** The "→n" tab beside NOW's disc (a finger that stays but changes): a pill 1.45 times as wide as tall. */
export function fingerBadge(text: string, board: string, accent: string): THREE.Texture {
  const face = numFace();
  const k = `badge|${text}|${board}|${accent}|${face}`;
  const hit = discCache.get(k);
  if (hit) return hit;
  const Hh = 96;
  const Ww = Math.round(Hh * 1.45);
  const c = canvas(Ww, Hh);
  const g = c.getContext("2d")!;
  const lw = Hh * 0.12;
  const r = (Hh - lw) / 2;
  g.fillStyle = board;
  g.strokeStyle = accent;
  g.lineWidth = lw;
  g.beginPath();
  g.moveTo(lw / 2 + r, lw / 2);
  g.lineTo(Ww - lw / 2 - r, lw / 2);
  g.arc(Ww - lw / 2 - r, Hh / 2, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(lw / 2 + r, Hh - lw / 2);
  g.arc(lw / 2 + r, Hh / 2, r, Math.PI / 2, (3 * Math.PI) / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = accent;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 ${Math.round(Hh * 0.72)}px ${face}`;
  g.fillText(`→${text}`, Ww / 2, Hh / 2 + 3);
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
  labelCache.forEach((t) => t.dispose());
  labelCache.clear();
  discCache.forEach((t) => t.dispose());
  discCache.clear();
}
