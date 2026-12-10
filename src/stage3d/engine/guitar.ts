/**
 * The neck, as a UI surface (art direction "A, graphic", 2026-11-17): a flat
 * board in the theme's colours, crisp fret bars, strings as solid lines that
 * get heavier toward low E (the wound ones tinted toward the accent), flat
 * inlay dots, bold fret numbers with an accent dot under the marker frets,
 * and one soft shadow under the board on a dark theme. Everything is unlit
 * (`MeshBasicMaterial`, not tone-mapped), so the theme's colours land exactly;
 * there is no texture, no light and no shadow map. A theme change is
 * `setPalette`: colours only, nothing is rebuilt.
 *
 * The geometry (fret spacing, the taper, string heights, where a marker sits)
 * is the realistic neck's, unchanged, so framing and placement are too.
 * `update(dt)` returns true while anything on the neck is still moving, which
 * is what lets the stage render on demand and then stop.
 */
import * as THREE from "three";
import type { NeckKind } from "../api";
import { HALO_K, OPEN_K as OPEN_SHARE, digitShare, markerExtent, noteLook, type NeckPalette } from "../neckTheme";
import * as T from "./textures";

export const L = 6.5;
const NW = 1.3;
const RAD = 4.2;
export const fretX = (n: number) => L * (1 - Math.pow(2, -n / 12));
/** The string spacing near the nut, in world units: what the flat neck's sizes are fractions of (w3-neck mocks). */
export const SP = (0.4 * 1.3) / 5;
/** The resting marker's radius: 0.36 string spacings, the flat neck's (`REST_D`). */
export const NOTE_R = 0.36 * SP;
/**
 * An open string is a token just left of the nut, the way tab apps draw it
 * (acceptance 2, P1-3): 0.74 of its kind's marker (`OPEN_K`, shared with the flat neck).
 */
export const OPEN_K = OPEN_SHARE;
// Markers sit 0.6 of the way along their fret's cell, toward the wire, as on the flat neck; an open token left of the nut.
export const noteX = (f: number) => (f <= 0 ? -0.012 - 0.017 - 0.48 * SP : fretX(f - 1) + 0.6 * (fretX(f) - fretX(f - 1)));
/** Where the board starts: a short stub before the nut, just room for the open strings' tokens. */
export const HEAD = -0.115;
const INLAY_FRETS = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
const DOUBLE = (f: number) => f === 12 || f === 24;
// The taper, nut to the 24th fret. A real neck goes about 43 mm to 56 mm (0.77);
// mock A is "unrealistically horizontal, more symbolic" (acceptance P1-3), so
// the board and the strings barely widen: 0.525 to 0.555 (0.95), the strings
// 0.4 to 0.44, and they keep a margin to the edges wide enough that NOW's
// larger disc on an outer string stays on the board (0.08 each side).
// No taper since the w3-neck mocks: the straight-on neck's strings run parallel, as the flat neck's do
// (a taper read as strings sloping across a zoom stretched to its slot). `x` kept for the callers.
const span = (_x: number) => 0.4 * NW;
export const strZ = (s: number, x: number) => ((s - 3.5) * span(x)) / 5;
export const XEND = fretX(24) + 0.14;
export const boardW = (_x: number) => 0.525 * NW;
const crown = (z: number) => (-z * z) / (2 * RAD);
const strH = (x: number) => 0.05 + (0.018 * x) / L;
/** Each string's drawn width, high e to low E: the mock's 2.2 to 6.6 px at the practice zoom. */
const STR_W = [0.0042, 0.0054, 0.007, 0.0088, 0.0108, 0.0128];
const WOUND = (s: number) => s >= 4;
/** A fret bar's width (the mock's 3.5 px at the practice zoom), the nut's, and the edge hairline's. */
const FRET_W = 0.0072;
const NUT_W = 0.017;
const EDGE_W = 0.0032;
/**
 * The inlay dots' radius: small, so an inlay is a landmark of the board and
 * never reads as a note (the coordinator, 2026-11-18: the 9th fret's inlay
 * under a "2" read as a second dot). One a note stands on or beside is not
 * drawn at all (`setNotes`).
 */
const INLAY_R = 0.019;
/** How close a note's centre may come to an inlay's before the inlay steps aside (0.75 string spacings, as on the flat neck). */
const INLAY_CLEAR = 0.75 * SP;

/** The widest a marker's halo (NOW's tint, a heard note's flash) reaches, in the marker's radii. */
export const HALO_MAX = 1.15;


type Arrays = { p: number[]; c: number[]; i: number[] };
const arrays = (): Arrays => ({ p: [], c: [], i: [] });
function toGeo(a: Arrays, colorSize = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(a.p, 3));
  if (colorSize) g.setAttribute("color", new THREE.Float32BufferAttribute(a.c, colorSize));
  if (a.i.length) g.setIndex(a.i);
  return g;
}

/** The board's top: the crowned surface, nut to the end of the board. */
function boardGeometry() {
  const xs = [HEAD, -0.012];
  for (let f = 1; f <= 24; f++) xs.push(fretX(f));
  xs.push(XEND);
  const cols = 10;
  const a = arrays();
  xs.forEach((x) => {
    const W = boardW(x);
    for (let c = 0; c <= cols; c++) {
      const z = (c / cols - 0.5) * W;
      a.p.push(x, crown(z), z);
    }
  });
  for (let r = 0; r < xs.length - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * (cols + 1) + c;
      const j = i + cols + 1;
      a.i.push(i, i + 1, j, j, i + 1, j + 1);
    }
  }
  return toGeo(a);
}

/** A flat bar across the board at `x`, `w` wide, lying on the crown. */
function barAcross(a: Arrays, x: number, w: number, lift: number) {
  const cols = 8;
  const W = boardW(x);
  const base = a.p.length / 3;
  for (let c = 0; c <= cols; c++) {
    const z = (c / cols - 0.5) * W;
    const y = crown(z) + lift;
    a.p.push(x - w / 2, y, z, x + w / 2, y, z);
  }
  for (let c = 0; c < cols; c++) {
    const i = base + c * 2;
    a.i.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
}

/** All 24 fret bars, merged. */
function fretsGeometry(w = FRET_W) {
  const a = arrays();
  for (let f = 1; f <= 24; f++) barAcross(a, fretX(f), w, 0.0016);
  return toGeo(a);
}

/** The board's two long edges, as hairlines just inside them. */
function edgeGeometry() {
  const a = arrays();
  const xs = [HEAD, XEND / 2, XEND];
  [-1, 1].forEach((side) => {
    const base = a.p.length / 3;
    xs.forEach((x) => {
      const z = side * (boardW(x) / 2 - EDGE_W / 2);
      const y = crown(z) + 0.0024;
      a.p.push(x, y, z - EDGE_W / 2, x, y, z + EDGE_W / 2);
    });
    for (let k = 0; k < xs.length - 1; k++) {
      const i = base + k * 2;
      a.i.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
  });
  return toGeo(a);
}

/**
 * The one soft shadow under the board (dark themes): a quad grid whose
 * vertex alpha falls off smoothly over `blur` past the board's outline,
 * pushed a little toward the low-E side, the way a light from above-front
 * would throw it. Painted, not a shadow map.
 */
function shadowGeometry() {
  const blur = 0.075;
  const drop = 0.028;
  const x0 = HEAD;
  const x1 = XEND;
  const steps = [-1, -0.6, -0.25, 0.25, 0.6, 1];
  const fall = (d: number) => {
    // d: distance inside the outline (negative outside), in units of blur.
    const t = Math.max(0, Math.min(1, (d + 1) / 2));
    return t * t * (3 - 2 * t);
  };
  const xs = [...steps.map((k) => x0 + k * blur), ...steps.map((k) => x1 + k * blur)];
  const a = arrays();
  const zk = [...steps.map((k) => ({ side: -1, k })), ...steps.map((k) => ({ side: 1, k }))];
  xs.forEach((x) => {
    const W = boardW(Math.max(0, Math.min(XEND, x))) / 2;
    const ax = fall(Math.min(x - x0, x1 - x) / blur);
    zk.forEach(({ side, k }) => {
      const z = side * W + k * blur + drop;
      const az = fall(Math.min(z - drop + W, W - (z - drop)) / blur);
      a.p.push(x, -0.03, z);
      a.c.push(0, 0, 0, ax * az);
    });
  });
  const n = zk.length;
  for (let r = 0; r < xs.length - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const i = r * n + c;
      const j = i + n;
      a.i.push(i, i + 1, j, j, i + 1, j + 1);
    }
  }
  return toGeo(a, 4);
}

/** A string: a flat ribbon `w` wide, facing up, nut to the end of the board. */
function stringGeometry(s: number, segs: number, w: number) {
  const a = arrays();
  const aT: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = t * XEND;
    const z = strZ(s, x);
    const y = crown(z) + strH(x);
    a.p.push(x, y, z - w / 2, x, y, z + w / 2);
    aT.push(t, t);
  }
  for (let i = 0; i < segs; i++) {
    const p = i * 2;
    a.i.push(p, p + 1, p + 2, p + 2, p + 1, p + 3);
  }
  const g = toGeo(a);
  g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1));
  return g;
}

function ribbonGeometry(s: number, segs: number) {
  const a = arrays();
  const aT: number[] = [];
  const aV: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = t * XEND;
    const z = strZ(s, x);
    const y = crown(z) + strH(x) - 0.006;
    [-1, 1].forEach((v) => {
      a.p.push(x, y, z);
      aT.push(t);
      aV.push(v);
    });
  }
  for (let i = 0; i < segs; i++) {
    const p = i * 2;
    a.i.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
  }
  const g = toGeo(a);
  g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1));
  g.setAttribute("aV", new THREE.Float32BufferAttribute(aV, 1));
  g.computeBoundingSphere();
  g.boundingSphere!.radius = 6;
  return g;
}

type StringUniforms = {
  uF: { value: number };
  uA: { value: number };
  uPh: { value: number };
  uGC: { value: THREE.Color };
  uG: { value: number };
  uP: { value: number };
  uPA: { value: number };
  uW: { value: number };
};

/** A plucked string moves, and takes the note's colour where the pulse runs along it. */
function vibrate(material: THREE.MeshBasicMaterial, u: StringUniforms) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aT; uniform float uF,uA,uPh; varying float vS;`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float sp=(aT-uF)/(1.-uF); vS=sp;
        if(sp>0.){ float e=sin(3.14159*sp); transformed.z+=uA*(e*cos(uPh)+.35*sin(6.28318*sp)*cos(uPh*1.7+1.)); transformed.y+=uA*.35*e*sin(uPh*.9); }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uGC; uniform float uG,uP,uPA; varying float vS;`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if(vS>0.){ float dd=vS-uP; float k=uG*(.25+.75*abs(sin(3.14159*vS*2.)))*.7+uPA*exp(-dd*dd*90.); diffuseColor.rgb=mix(diffuseColor.rgb,uGC,clamp(k,0.,1.)); }`,
      );
  };
  material.customProgramCacheKey = () => "yames-string-flat";
}

// The glow beside a ringing string: the note's colour, blended normally so it
// shows on a light board as well as a dark one.
const RIB_VERT = `attribute float aT; attribute float aV; uniform float uF,uA,uW; varying float vS,vV,vE;
void main(){ float sp=(aT-uF)/(1.-uF); vS=sp; vV=aV; float e=sp>0.?sin(3.14159*sp):0.; vE=e;
 vec3 p=position; p.z+=aV*(uW+uA*(.2+1.25*e)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const RIB_FRAG = `uniform vec3 uGC; uniform float uG,uP,uPA; varying float vS,vV,vE;
void main(){ if(vS<0.) discard; float a=exp(-vV*vV*3.2)-.04; float dd=vS-uP; float wave=.22+.78*vE;
 float k=uG*wave*.35+uPA*exp(-dd*dd*70.)*.6; gl_FragColor=vec4(uGC,clamp(k*max(a,0.),0.,1.));
 #include <colorspace_fragment>
}`;

type GString = {
  s: number;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  rib: THREE.Mesh;
  u: StringUniforms;
  amp: number;
  glow: number;
  pulse: number;
  pulseA: number;
  hz: number;
  ph: number;
};

type Note = {
  disc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  label: THREE.Sprite;
  /** The "→n" tab beside NOW's disc, made the first time a note needs one. */
  badge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
  badgeText: string;
  /** The diameter it is drawn at, in world units (`drawnD`). */
  d: number;
  o: number;
  to: number;
  fade: number;
  flash: number;
  kind: NeckKind | null;
  text: string;
};

/** A marker's drawn radius on the board (`markerExtent`), and the clear gap two neighbours keep. */
const markerR = (kind: NeckKind) => NOTE_R * markerExtent(kind);
const MARKER_GAP = 0.004;

/**
 * The markers that step aside toward the nut ("string:fret"). Same-fret
 * markers stay in line, as a chord box draws them: one steps aside only when it
 * would really touch the one on the next string up (NOW's large disc beside
 * another that is not quiet). The old stagger zig-zagged every box shape and
 * read as different frets (acceptance 5, P2-10).
 */
export function steppedAside(list: readonly { s: number; f: number; kind: NeckKind }[], minDisc = 0): Set<string> {
  const out = new Set<string>();
  // The drawn radius: the kind's, or the 13 px digit's floor where a small
  // slot grows the discs (`setMinDisc`): only then can two really touch now.
  const rOf = (kind: NeckKind) => Math.max(markerR(kind), minDisc / 2);
  const kindAt = new Map(list.map((d) => [d.s + ":" + d.f, d.kind] as const));
  for (const d of [...list].sort((a, b) => a.s - b.s)) {
    if (d.f <= 0) continue;
    const above = d.s - 1 + ":" + d.f;
    const up = kindAt.get(above);
    if (up === undefined || out.has(above)) continue;
    const x = noteX(d.f);
    if (rOf(d.kind) + rOf(up) + MARKER_GAP > Math.abs(strZ(d.s, x) - strZ(d.s - 1, x))) out.add(d.s + ":" + d.f);
  }
  return out;
}

/** `sh`: the shift mark under the number (`NeckNote.shift`). */
export type GuitarNote = { s: number; f: number; kind: NeckKind; t: string; sh?: boolean; b?: string };

const flat = (color: string, extra: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide, ...extra });

export function createGuitar({ tier, overlay, palette }: { tier: number; overlay: THREE.Scene; palette: NeckPalette }) {
  const root = new THREE.Group();
  let P = palette;

  // The shadow, under everything.
  const shadowMat = flat("#000000", { vertexColors: true, transparent: true, depthWrite: false, opacity: P.shadowA });
  const shadow = new THREE.Mesh(shadowGeometry(), shadowMat);
  shadow.renderOrder = -10;
  shadow.visible = P.shadowA > 0;
  root.add(shadow);

  // Board, its edges, the frets and the nut.
  const boardMat = flat(P.board, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  root.add(new THREE.Mesh(boardGeometry(), boardMat));
  const edgeMat = flat(P.edge);
  root.add(new THREE.Mesh(edgeGeometry(), edgeMat));
  const fretMat = flat(P.fret);
  const fretMesh = new THREE.Mesh(fretsGeometry(), fretMat);
  root.add(fretMesh);
  const nutMat = flat(P.nut);
  const nutGeo = (w: number) => {
    const nutA = arrays();
    barAcross(nutA, 0.005 - w / 2, w, 0.0026);
    return toGeo(nutA);
  };
  const nutMesh = new THREE.Mesh(nutGeo(NUT_W), nutMat);
  root.add(nutMesh);
  /**
   * How much the neck is drawn wider than it is along its length: a Take's
   * zoom stretches it so the frets it frames fill the slot's width, as the
   * flat neck does (w3-neck mocks, item 4; `setStretch`). The markers, the
   * inlays, the frets' and the nut's widths and the numbers keep their shapes.
   */
  let stretch = 1;

  // Flat inlay dots.
  const inlayMat = flat(P.inlay);
  const inlayGeo = new THREE.CircleGeometry(INLAY_R, 32).rotateX(-Math.PI / 2);
  const inlays: THREE.Mesh[] = [];
  INLAY_FRETS.forEach((f) => {
    const x = (fretX(f - 1) + fretX(f)) / 2;
    const place = (z: number) => {
      const m = new THREE.Mesh(inlayGeo, inlayMat);
      m.position.set(x, crown(z) + 0.0012, z);
      // Under everything on the board: the strings and the notes draw over it.
      m.renderOrder = -1;
      inlays.push(m);
      root.add(m);
    };
    if (DOUBLE(f)) {
      place(-0.112);
      place(0.112);
    } else place(0);
  });

  // Strings: solid ribbons, heavier toward low E, the wound three tinted toward the accent.
  const strings: GString[] = [];
  const segs = tier >= 2 ? 150 : tier === 1 ? 110 : 80;
  for (let s = 1; s <= 6; s++) {
    const u: StringUniforms = {
      uF: { value: 0 },
      uA: { value: 0 },
      uPh: { value: s * 1.7 },
      uGC: { value: new THREE.Color(P.accent) },
      uG: { value: 0 },
      uP: { value: 0 },
      uPA: { value: 0 },
      uW: { value: 0.006 + s * 0.0012 },
    };
    const mat = flat(WOUND(s) ? P.wound : P.string);
    vibrate(mat, u);
    const mesh = new THREE.Mesh(stringGeometry(s, segs, STR_W[s - 1]), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    root.add(mesh);
    const rib = new THREE.Mesh(
      ribbonGeometry(s, segs >> 1),
      new THREE.ShaderMaterial({ uniforms: u, vertexShader: RIB_VERT, fragmentShader: RIB_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    rib.visible = false;
    rib.frustumCulled = false;
    rib.renderOrder = 2;
    root.add(rib);
    strings.push({ s, mesh, rib, u, amp: 0, glow: 0, pulse: 0, pulseA: 0, hz: 22 + (6 - s) * 3.2, ph: 0 });
  }

  // Notes. Markers draw in the overlay scene, above the strings, so a wound string never crosses a letter.
  // A marker is a square quad its texture fills (`T.noteDisc`: the disc a share `DISC_K` of it, room round it for the rim's cross).
  const discGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const haloGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // NOW's halo (w3-neck mocks): even to half its radius, then gone at its edge.
  const haloTex = T.radial([
    [0, "rgba(255,255,255,1)"],
    [0.5, "rgba(255,255,255,1)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  const pool: Note[] = [];
  const active = new Map<string, Note>();
  const overlayGroup = new THREE.Group();
  overlay.add(overlayGroup);
  function makeNote(): Note {
    const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    // No depth test: the glow is a flat plane over a crowned board, and on an
    // outer string the crown rose through it and cut it off square (acceptance
    // 4, P2-9). It draws over the board and the strings, under every marker.
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    disc.renderOrder = 2;
    halo.renderOrder = 3;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
    label.scale.setScalar(0.118);
    label.renderOrder = 4;
    root.add(halo);
    overlayGroup.add(disc, label);
    return { disc, halo, label, badge: null, badgeText: "", d: 2 * NOTE_R, o: 0, to: 0, fade: 0.25, flash: 0, kind: null, text: "" };
  }
  /** Places whose marker would touch the one on the next string up, this setNotes: stepped aside so neither hides the other. */
  let crowded = new Set<string>();
  function placeNote(n: Note, d: GuitarNote) {
    // Two markers on one fret, neighbouring strings: the lower string's sits a
    // marker's width toward the nut (UX audit SES-7: "2 hides under 1").
    const x = noteX(d.f) - (crowded.has(d.s + ":" + d.f) ? NOTE_R * 1.7 : 0);
    const z = strZ(d.s, x);
    const y = crown(z);
    const top = y + strH(x) + 0.012;
    // The halo lies on the board (stretched with it); the marker, its digit and its tab over it, at the stretched place.
    n.disc.position.set(x * stretch, top, z);
    n.halo.position.set(x, y + 0.0028, z);
    n.label.position.set(x * stretch, top, z);
    if (n.badge) n.badge.position.set(x * stretch + n.d / 2 + 0.006 + n.badge.scale.x / 2, top, z);
  }
  /**
   * The smallest a disc is drawn, in world units: what holds a 13 px digit at
   * the zoom on screen (`setMinDisc`, worked out per view by the engine).
   */
  let minDisc = 0;
  /** A heard note's flash stays on its marker: no wider than `HALO_MAX` of its radius. */
  const flashScale = (d: number) => HALO_MAX * d;
  /**
   * Paint a note for its kind and text in the current palette, at the size the
   * flat neck draws it (w3-neck mocks: `MARKER_D` × the string spacing, grown
   * to hold a 13 px digit). `force` repaints after a theme or zoom change.
   * `text` carries the shift mark as a trailing "\u0001", so a mark change repaints.
   */
  function styleNote(n: Note, kind: NeckKind, text: string, force = false, badge = "") {
    if (force || n.kind !== kind) {
      const open = n.disc.position.x < 0;
      n.kind = kind;
      const look = noteLook(kind, P, open);
      const k = digitShare(P.numFont);
      if (kind === "mute") {
        n.disc.material.map = T.muteCross(P.mute);
        n.d = 0.433 * SP;
        n.disc.scale.setScalar(n.d);
      } else {
        n.disc.material.map = T.noteDisc(look, P.dark ? 0.35 : 0.12, P.board);
        n.d = Math.max(2 * NOTE_R * markerExtent(kind) * (open ? OPEN_K : 1), minDisc);
        n.disc.scale.setScalar(n.d / (2 * T.DISC_K));
      }
      n.disc.material.needsUpdate = true;
      n.halo.material.color.set(look.fill === "transparent" ? P.mute : look.fill);
      const h = look.glow ? HALO_K * n.d : flashScale(n.d);
      n.halo.scale.set(h / stretch, 1, h);
      // The digit: 0.64 of the disc (0.60 in a serif face), its em 118 px of the label's 192.
      n.label.scale.setScalar((k * n.d * 192) / 118);
      n.text = "\u0000";
    }
    if (n.text !== text) {
      n.text = text;
      const mark = text.endsWith("\u0001");
      const digits = mark ? text.slice(0, -1) : text;
      const look = noteLook(kind, P, n.disc.position.x < 0);
      n.label.material.map = digits && kind !== "mute" ? T.noteLabel(digits, look.ink, look.weight, null, mark) : null;
      n.label.material.needsUpdate = true;
    }
    if (n.badgeText !== badge || force) {
      n.badgeText = badge;
      if (badge && !n.badge) {
        n.badge = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
        n.badge.renderOrder = 4;
        overlayGroup.add(n.badge);
      }
      if (n.badge) {
        n.badge.visible = !!badge;
        if (badge) {
          const bh = 0.46 * n.d;
          n.badge.material.map = T.fingerBadge(badge, P.board, P.accent);
          n.badge.material.needsUpdate = true;
          n.badge.scale.set(bh * 1.45, 1, bh);
          n.badge.position.set(n.disc.position.x + n.d / 2 + 0.006 + (bh * 1.45) / 2, n.disc.position.y, n.disc.position.z);
        }
      }
    }
  }
  function setNotes(list: GuitarNote[], fade = 0.25) {
    const keep = new Set<string>();
    const next = steppedAside(list, minDisc);
    const moved = [...next].some((k) => !crowded.has(k)) || [...crowded].some((k) => !next.has(k));
    crowded = next;
    list.forEach((d) => {
      const k = d.s + ":" + d.f;
      keep.add(k);
      let n = active.get(k);
      if (!n) {
        n = pool.pop() ?? makeNote();
        n.kind = null;
        active.set(k, n);
        placeNote(n, d);
        n.o = fade ? 0 : 1;
      } else if (moved) placeNote(n, d);
      styleNote(n, d.kind, d.t + (d.sh && d.t ? "\u0001" : ""), false, d.b ?? "");
      n.to = 1;
      n.fade = fade;
    });
    active.forEach((n, k) => {
      if (!keep.has(k)) {
        n.to = 0;
        n.fade = fade;
      }
    });
    // An inlay a note stands on or beside steps aside, so it never shows
    // through the marker or reads as a second dot next to it.
    const at2 = list.map((d) => {
      const x = noteX(d.f) - (crowded.has(d.s + ":" + d.f) ? NOTE_R * 1.7 : 0);
      return { x, z: strZ(d.s, x) };
    });
    for (const m of inlays) {
      m.visible = !at2.some((p) => Math.hypot(p.x - m.position.x, p.z - m.position.z) < INLAY_CLEAR);
    }
  }
  function updateNotes(dt: number): boolean {
    let busy = false;
    active.forEach((n, k) => {
      const rate = n.fade ? dt / n.fade : 1;
      n.o = n.o < n.to ? Math.min(n.to, n.o + rate) : Math.max(n.to, n.o - rate);
      n.flash = Math.max(0, n.flash - dt * 2.4);
      if (n.o !== n.to || n.flash > 0) busy = true;
      const v = n.o;
      n.disc.material.opacity = v;
      n.label.material.opacity = v;
      n.disc.visible = v > 0.004;
      n.label.visible = v > 0.004 && !!n.text && n.kind !== "mute";
      if (n.badge) {
        n.badge.material.opacity = v;
        n.badge.visible = v > 0.004 && !!n.badgeText;
      }
      const glow = n.kind === "now";
      n.halo.material.opacity = (glow ? v * P.glowA : 0) + n.flash * 0.6 * P.flashA;
      n.halo.visible = n.halo.material.opacity > 0.004;
      if (n.o <= 0 && n.to === 0) {
        n.disc.visible = n.halo.visible = n.label.visible = false;
        if (n.badge) n.badge.visible = false;
        n.badgeText = "";
        active.delete(k);
        pool.push(n);
      }
    });
    return busy;
  }

  // Fret numbers along the low-E edge, centred on the fret spaces: the marker frets bold in the
  // ink with an accent dot under them, the others quiet. Each hangs from the top of its digits
  // (`T.fretNumber`), so it sits right under the board's edge (`setNumberScale`'s gap), never
  // floating below it (w3-neck: 90 px under the board at 2560 before).
  const numSprites: Array<{ sp: THREE.Sprite; f: number; marked: boolean; x: number }> = [];
  // The marker frets' dots in the quiet ink, not the accent (w3-neck mocks, item 16).
  const numberMap = (f: number, marked: boolean) => T.fretNumber(String(f), marked ? P.num : P.numFaint, marked ? 700 : 500, marked ? P.numFaint : null);
  for (let f = 1; f <= 24; f++) {
    const x = (fretX(f - 1) + fretX(f)) / 2;
    const marked = INLAY_FRETS.includes(f);
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: numberMap(f, marked), transparent: true, opacity: 1, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    sp.center.set(0.5, T.FRET_NUMBER_TOP);
    sp.position.set(x * stretch, 0.001, boardW(x) / 2 + 0.01);
    sp.userData.base = marked ? 0.122 : 0.084;
    sp.userData.aspect = T.fretNumberAspect(String(f));
    sp.scale.set(sp.userData.base * sp.userData.aspect, sp.userData.base, 1);
    sp.renderOrder = 1;
    // Up where the frets get tight, the whole neck shows only the marked ones (`setNumberScale`).
    sp.visible = marked || f <= 12;
    overlayGroup.add(sp);
    numSprites.push({ sp, f, marked, x });
  }

  // Transient flashes on the board, for notes with no resting disc.
  const flashes = Array.from({ length: 8 }, () => {
    // No depth test, as the NOW glow: a flat flash over the crowned board was cut off square.
    const m = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    m.visible = false;
    m.renderOrder = 1;
    root.add(m);
    return { m, v: 0 };
  });
  let fi = 0;

  const kindColor = (kind: NeckKind) => noteLook(kind, P).fill;

  function pluck(s: number, f: number, kind: NeckKind, { amp = 0.0075, reduce = false } = {}) {
    const st = strings[s - 1];
    if (!st) return;
    const col = kindColor(kind);
    const x = noteX(f);
    st.u.uF.value = f > 0 ? fretX(f) / XEND : 0;
    // The string moves; it is not recoloured (w3-neck): the whole string
    // taking the note's colour, and the glow beside it, drew the eye off the
    // markers on every heard note. The verdict is the marker's own flash.
    st.amp = reduce ? 0 : Math.max(st.amp, amp);
    const n = active.get(s + ":" + f);
    // A marker there flashes itself (its own halo, wherever it was stepped
    // aside to); only a place with no marker gets a flash of its own, so no
    // second glow lands beside a marker that moved (w3-neck).
    if (n) {
      n.flash = 1;
      return;
    }
    const F = flashes[fi++ % flashes.length];
    const z = strZ(s, x);
    F.m.position.set(x, crown(z) + 0.003, z);
    F.m.material.color.set(col);
    F.v = 0.6 * P.flashA;
    F.m.visible = true;
    const fs = HALO_MAX * 2 * NOTE_R * (f > 0 ? 1 : OPEN_K);
    F.m.scale.set(fs / stretch, 1, fs);
  }

  // A soft band of the accent that runs along the frets: arrivals and results.
  let sweepT = -1;
  let sweepDur = 1;
  let sweepPow = 1;
  const sweepA = -0.2;
  const sweepB = 5.2;
  const sweepMesh = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: haloTex, color: P.accent, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  sweepMesh.scale.set(0.9, 1, 1.1);
  sweepMesh.visible = false;
  sweepMesh.renderOrder = 0;
  root.add(sweepMesh);
  function sweep({ dur = 2.2, power = 2.6 } = {}) {
    sweepT = 0;
    sweepDur = dur;
    sweepPow = power;
  }

  /** Recolour everything for a new theme. Nothing is rebuilt. */
  function setPalette(p: NeckPalette) {
    P = p;
    shadow.visible = P.shadowA > 0;
    shadowMat.opacity = P.shadowA;
    boardMat.color.set(P.board);
    edgeMat.color.set(P.edge);
    fretMat.color.set(P.fret);
    nutMat.color.set(P.nut);
    inlayMat.color.set(P.inlay);
    strings.forEach((st) => st.mesh.material.color.set(WOUND(st.s) ? P.wound : P.string));
    sweepMesh.material.color.set(P.accent);
    numSprites.forEach(({ sp, f, marked }) => {
      sp.material.map = numberMap(f, marked);
      sp.material.needsUpdate = true;
    });
    active.forEach((n) => {
      if (n.kind) styleNote(n, n.kind, n.text, true, n.badgeText);
    });
  }

  /** Where a place's marker sits, in world space (for `project`). */
  function notePoint(s: number, f: number): THREE.Vector3 {
    // Where the marker is drawn, stagger included, so a ring or a word hung on
    // it lands on the dot and not beside it.
    const x = noteX(f) - (crowded.has(s + ":" + f) ? NOTE_R * 1.7 : 0);
    const z = strZ(s, x);
    const p = new THREE.Vector3(x, crown(z) + strH(x) + 0.012, z);
    return root.localToWorld(p);
  }

  // Point list to frame a stretch of the neck. The low-E side leaves room for the fret numbers.
  const tmp = new THREE.Vector3();
  function windowPoints(lo: number, hi: number): THREE.Vector3[] {
    const a = lo <= 1 ? HEAD - 0.02 : fretX(lo - 1);
    const b = hi >= 24 ? XEND + 0.02 : fretX(hi);
    const out: THREE.Vector3[] = [];
    [a, b].forEach((x) => {
      const W = boardW(x) / 2;
      // The low-E side keeps room for the fret ruler (0.16 spacings of gap, the numbers and their dots).
      [-W - 0.02, W + 0.09].forEach((z) => {
        tmp.set(x, 0, z);
        out.push(root.localToWorld(tmp.clone()));
      });
    });
    return out;
  }

  /** Advance by dt seconds. True while anything is still moving. */
  function update(dt: number): boolean {
    let busy = false;
    overlayGroup.position.copy(root.position);
    strings.forEach((st) => {
      st.amp *= Math.exp(-dt * 2.6);
      st.glow *= Math.exp(-dt * 3.1);
      st.pulseA *= Math.exp(-dt * 3.4);
      if (st.amp < 0.00004) st.amp = 0;
      if (st.glow < 0.012) st.glow = 0;
      if (st.pulseA < 0.012) st.pulseA = 0;
      if (st.amp || st.glow || st.pulseA) busy = true;
      st.pulse += dt * 1.25;
      st.ph += dt * st.hz * 6.283;
      const u = st.u;
      u.uA.value = st.amp;
      u.uPh.value = st.ph % 62.83;
      u.uG.value = st.glow;
      u.uP.value = st.pulse;
      u.uPA.value = st.pulseA;
      st.rib.visible = st.glow > 0 || st.pulseA > 0;
    });
    if (sweepT >= 0) {
      busy = true;
      sweepT += dt / sweepDur;
      const e = sweepT;
      const x = sweepA + (sweepB - sweepA) * e;
      const env = Math.sin(Math.PI * Math.min(1, e));
      sweepMesh.position.set(x, 0.003, 0);
      sweepMesh.material.opacity = Math.min(P.dark ? 0.2 : 0.1, 0.08 * sweepPow * env);
      sweepMesh.visible = true;
      if (sweepT >= 1) {
        sweepT = -1;
        sweepMesh.visible = false;
      }
    }
    flashes.forEach((F) => {
      if (F.v > 0) {
        busy = true;
        F.v = Math.max(0, F.v - dt * 1.8);
        F.m.material.opacity = F.v;
        if (F.v === 0) F.m.visible = false;
      }
    });
    if (updateNotes(dt)) busy = true;
    return busy;
  }

  /**
   * A note marker, painted (disc and letter), out of the pool and out of
   * sight, so the engine's warm-up frame (`StageEngine.warm`) draws every
   * kind of material a Take can show. The returned function puts it back.
   */
  function spareNote(): () => void {
    const n = pool.pop() ?? makeNote();
    n.kind = null;
    placeNote(n, { s: 3, f: 5, kind: "now", t: "5" });
    styleNote(n, "now", "5");
    n.o = n.to = 0;
    n.disc.material.opacity = n.label.material.opacity = n.halo.material.opacity = 0;
    n.disc.visible = n.label.visible = n.halo.visible = true;
    return () => {
      n.disc.visible = n.label.visible = n.halo.visible = false;
      pool.push(n);
    };
  }

  return {
    root,
    overlayGroup,
    spareNote,
    setNotes,
    setPalette,
    pluck,
    sweep,
    windowPoints,
    notePoint,
    update,
    /**
     * The fret numbers (w3-neck mocks, item 16): the marker frets' em and the
     * others', and the gap under the board, all in world units. `every`: a
     * number on every fret (a Take's zoom, where a gap in the count reads as a
     * missing fret); otherwise the marked ones above the 12th only.
     */
    setNumbers: (marked: number, other: number, gap: number, every = false) =>
      numSprites.forEach(({ sp, x, f, marked: m }) => {
        const h = ((m ? marked : other) * 192) / 118;
        sp.scale.set(h * sp.userData.aspect, h, 1);
        sp.position.z = boardW(x) / 2 + gap;
        sp.position.x = x * stretch;
        sp.visible = every || m || f <= 12;
      }),
    /** The smallest disc, in world units, that holds a 13 px digit at this zoom: repaints what is on the neck if it changed. */
    setMinDisc: (world: number) => {
      if (Math.abs(world - minDisc) < 1e-6) return;
      minDisc = world;
      active.forEach((n) => {
        if (n.kind) styleNote(n, n.kind, n.text, true, n.badgeText);
      });
    },
    /** Draw the neck `k` times wider along its length (a Take's zoom filling its slot; 1 for the whole neck). */
    setStretch: (k: number) => {
      if (Math.abs(k - stretch) < 1e-3) return;
      stretch = k;
      root.scale.x = k;
      fretMesh.geometry.dispose();
      fretMesh.geometry = fretsGeometry(FRET_W / k);
      nutMesh.geometry.dispose();
      nutMesh.geometry = nutGeo(NUT_W / k);
      for (const m of inlays) m.scale.x = 1 / k;
      numSprites.forEach(({ sp, x }) => (sp.position.x = x * k));
      active.forEach((n, key) => {
        const [s0, f0] = key.split(":").map(Number);
        placeNote(n, { s: s0, f: f0, kind: n.kind ?? "box", t: "" });
        const h = n.halo.scale.z;
        n.halo.scale.set(h / k, 1, h);
      });
    },
    /** The diameter the marker at a place is drawn at, in world units, or null when there is none. */
    drawnD: (s0: number, f0: number) => active.get(s0 + ":" + f0)?.d ?? null,
  };
}

export type Guitar = ReturnType<typeof createGuitar>;
