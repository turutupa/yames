/**
 * The 3D neck during a Take (w3-neck, 2026-12-09): a heard note lights its
 * marker, not the board around it or its whole string, and the fret numbers
 * sit right under the board, one on every fret of a Take's zoom.
 */
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { paletteFrom } from "../neckTheme";

// Canvas textures need a 2D context happy-dom does not have: a plain texture stands in.
vi.mock("./textures", () => {
  const t = () => new THREE.Texture();
  return {
    radial: t,
    noteDisc: t,
    noteLabel: t,
    fretNumber: t,
    muteCross: t,
    fingerBadge: t,
    clearCaches: () => {},
    DISC_K: 0.36,
    FRET_NUMBER_TOP: 1 - 8 / 192,
    fretNumberAspect: (s: string) => (s.length > 1 ? 1.5 : 1),
  };
});

const { createGuitar, HALO_MAX, NOTE_R, SP, boardW, fretX } = await import("./guitar");
const { HALO_K, MARKER_D } = await import("../neckTheme");

/** A guitar in a palette: a light theme by default (no halo under NOW), a dark one with `dark`. */
function guitar(dark = false) {
  const overlay = new THREE.Scene();
  const g = createGuitar({ tier: 2, overlay, palette: paletteFrom(() => "", !dark) });
  return { g, overlay };
}

/** Every mesh drawn with the soft round glow texture (halos, flashes, the sweep) and visible now. */
function glows(root: THREE.Object3D) {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshBasicMaterial | undefined;
    if (m.isMesh && m.visible && mat?.map && mat.transparent && mat.opacity > 0.004 && (m.geometry as THREE.BufferGeometry).type === "PlaneGeometry") out.push(m);
  });
  return out;
}

/** The drawn radius of NOW's marker on the board: 0.43 string spacings, as on the flat neck. */
const NOW_R = (MARKER_D.now / 2) * SP;

describe("a heard note lights its marker, not the board or the string", () => {
  it("NOW is the flat neck's size, and its halo is the mocks' static one: 1.75 of its radius, on a dark theme only", () => {
    const dark = guitar(true);
    dark.g.setNotes([{ s: 3, f: 5, kind: "now", t: "2" }], 0);
    dark.g.update(0.016);
    expect(dark.g.drawnD(3, 5)).toBeCloseTo(2 * NOW_R, 6);
    const lit = glows(dark.g.root);
    expect(lit).toHaveLength(1);
    // The glow plane is 1 world unit wide at scale 1, fading to nothing at its edge.
    expect(lit[0].scale.x / 2).toBeCloseTo(HALO_K * NOW_R, 6);
    const light = guitar(false);
    light.g.setNotes([{ s: 3, f: 5, kind: "now", t: "2" }], 0);
    light.g.update(0.016);
    expect(glows(light.g.root)).toHaveLength(0);
  });

  it("a pluck flashes the marker's own place, and leaves the string its colour", () => {
    const { g } = guitar();
    g.setNotes([{ s: 2, f: 7, kind: "box", t: "" }], 0);
    g.update(0.016);
    g.pluck(2, 7, "tone");
    g.pluck(4, 3, "clash"); // a place with no marker: the flash alone
    g.update(0.016);
    const lit = glows(g.root);
    expect(lit.length).toBeGreaterThan(0);
    for (const m of lit) expect(m.scale.x / 2).toBeLessThanOrEqual(HALO_MAX * NOTE_R + 1e-9);
    // No string takes the note's colour, along its length or in the glow beside it.
    const ribs: THREE.Mesh[] = [];
    g.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.ShaderMaterial).isShaderMaterial) ribs.push(m);
    });
    expect(ribs).toHaveLength(6);
    for (const r of ribs) {
      const u = (r.material as THREE.ShaderMaterial).uniforms;
      expect(u.uG.value).toBe(0);
      expect(u.uPA.value).toBe(0);
      expect(r.visible).toBe(false);
    }
    // The string still moves.
    expect(ribs.some((r) => (r.material as THREE.ShaderMaterial).uniforms.uA.value > 0)).toBe(true);
  });
});

describe("a heard note's flash is on its marker", () => {
  it("lights a stepped-aside marker where it is drawn, with no second glow at the fret", () => {
    const { g } = guitar();
    // NOW on the G string and NEXT on the D string at one fret: the D string's steps aside toward the nut.
    g.setNotes([
      { s: 3, f: 2, kind: "now", t: "3" },
      { s: 4, f: 2, kind: "next", t: "3" },
    ], 0);
    g.update(0.016);
    const before = glows(g.root).length;
    g.pluck(4, 2, "tone");
    g.update(0.016);
    const lit = glows(g.root);
    // One more glow at most (the marker's own halo), and every glow sits on a marker.
    expect(lit.length).toBeLessThanOrEqual(before + 1);
    const at = g.notePoint(4, 2);
    expect(lit.some((m) => Math.abs(m.getWorldPosition(new THREE.Vector3()).x - at.x) < 1e-6)).toBe(true);
    for (const m of lit) {
      const p = m.getWorldPosition(new THREE.Vector3());
      const onMarker = [g.notePoint(3, 2), at].some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1e-6);
      expect(onMarker, `a glow at x ${p.x.toFixed(3)} that is on no marker`).toBe(true);
    }
  });
});

describe("the fret numbers", () => {
  const sprites = (overlay: THREE.Object3D) => {
    const out: THREE.Sprite[] = [];
    overlay.traverse((o) => {
      if ((o as THREE.Sprite).isSprite && (o as THREE.Sprite).userData.base) out.push(o as THREE.Sprite);
    });
    return out;
  };

  it("hang from the top of their digits a gap under the board, one on every fret of a Take's zoom", () => {
    const { g, overlay } = guitar();
    g.setNumbers(0.05, 0.035, 0.008, true);
    const nums = sprites(overlay);
    expect(nums).toHaveLength(24);
    for (const sp of nums) {
      expect(sp.visible).toBe(true);
      expect(sp.center.y).toBeCloseTo(1 - 8 / 192, 6);
      expect(sp.position.z).toBeCloseTo(boardW(sp.position.x) / 2 + 0.008, 6);
      // The marked frets' em, the others' smaller; as tall for two digits as for one (a wider sprite).
      const em = sp.userData.base === 0.122 ? 0.05 : 0.035;
      expect(sp.scale.y).toBeCloseTo((em * 192) / 118, 6);
      expect(sp.scale.x).toBeCloseTo(((em * 192) / 118) * (sp.position.x > fretX(9) ? 1.5 : 1), 6);
    }
    // Every fret, 13 to 24 included: the fast passage's numbers no longer jump 12 to 15.
    const xs = nums.map((sp) => sp.position.x).sort((a, b) => a - b);
    for (let f = 1; f <= 24; f++) expect(xs[f - 1]).toBeCloseTo((fretX(f - 1) + fretX(f)) / 2, 6);
  });

  it("on the whole neck, only the marked ones above the 12th", () => {
    const { g, overlay } = guitar();
    g.setNumbers(0.07, 0.05, 0.01);
    const shown = sprites(overlay).filter((sp) => sp.visible);
    expect(shown).toHaveLength(12 + 5);
  });
});

describe("the flat neck's markers on the 3D neck (w3-neck mocks)", () => {
  it("draws each kind at the flat neck's diameter, grown to hold a 13 px digit, a strum's muted strings as crosses, and the next finger's tab", () => {
    const { g, overlay } = guitar(true);
    g.setNotes(
      [
        { s: 4, f: 2, kind: "now", t: "3", b: "2" },
        { s: 5, f: 3, kind: "next", t: "3" },
        { s: 3, f: 2, kind: "clash", t: "3" },
        { s: 2, f: 1, kind: "box", t: "1" },
        { s: 6, f: 0, kind: "mute", t: "" },
      ],
      0,
    );
    g.update(0.016);
    for (const [s0, f0, kind] of [[4, 2, "now"], [5, 3, "next"], [3, 2, "clash"], [2, 1, "box"]] as const) {
      expect(g.drawnD(s0, f0), kind).toBeCloseTo(MARKER_D[kind] * SP, 6);
    }
    // A zoom where 13 px needs more: every disc grows to hold it.
    g.setMinDisc(0.12);
    expect(g.drawnD(2, 1)).toBeCloseTo(0.12, 6);
    // The tab: one mesh more in the overlay, visible, beside NOW.
    const badges: THREE.Object3D[] = [];
    overlay.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.renderOrder === 4 && o.visible) badges.push(o);
    });
    expect(badges).toHaveLength(1);
    expect(badges[0].position.x).toBeGreaterThan(fretX(1));
  });
});

describe("a Take's zoom filling its slot (w3-neck mocks, item 4)", () => {
  it("draws the neck wider along its length, the markers still round and on their places", () => {
    const { g } = guitar(true);
    g.setNotes([{ s: 3, f: 5, kind: "now", t: "2" }], 0);
    g.update(0.016);
    const before = g.notePoint(3, 5).x;
    g.setStretch(1.8);
    expect(g.root.scale.x).toBe(1.8);
    // The marker moves with its place (project goes through notePoint), and stays a circle.
    expect(g.notePoint(3, 5).x).toBeCloseTo(before * 1.8, 6);
    const discs: THREE.Mesh[] = [];
    g.overlayGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.renderOrder === 2) discs.push(o as THREE.Mesh);
    });
    for (const d of discs) expect(d.scale.x).toBeCloseTo(d.scale.z, 9);
    expect(discs.some((d) => Math.abs(d.position.x - before * 1.8) < 1e-6)).toBe(true);
  });
});
