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
  return { radial: t, noteDisc: t, noteLabel: t, fretNumber: t, clearCaches: () => {}, FRET_NUMBER_TOP: 1 - 8 / 192, fretNumberAspect: (s: string) => (s.length > 1 ? 1.5 : 1), fretNumberInk: () => 0.44 };
});

const { createGuitar, HALO_MAX, NOTE_R, boardW, fretX } = await import("./guitar");

function guitar() {
  const overlay = new THREE.Scene();
  const g = createGuitar({ tier: 2, overlay, palette: paletteFrom(() => "", false) });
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

/** The drawn radius of NOW's marker on the board (`markerExtent("now")`). */
const NOW_R = NOTE_R * 1.3 * 0.94;

describe("a heard note lights its marker, not the board or the string", () => {
  it("NOW's tint reaches no further than 1.15 of its marker", () => {
    const { g } = guitar();
    g.setNotes([{ s: 3, f: 5, kind: "now", t: "2" }], 0);
    g.update(0.016);
    const lit = glows(g.root);
    expect(lit.length).toBeGreaterThan(0);
    // The glow plane is 1 world unit wide at scale 1, fading to nothing at its edge.
    for (const m of lit) expect(m.scale.x / 2).toBeLessThanOrEqual(HALO_MAX * NOW_R + 1e-9);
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
    for (const m of lit) expect(m.scale.x / 2).toBeLessThanOrEqual(HALO_MAX * NOTE_R * 0.94 + 1e-9);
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
    g.setNumberScale(1.5, 0.008, true);
    const nums = sprites(overlay);
    expect(nums).toHaveLength(24);
    for (const sp of nums) {
      expect(sp.visible).toBe(true);
      expect(sp.center.y).toBeCloseTo(1 - 8 / 192, 6);
      expect(sp.position.z).toBeCloseTo(boardW(sp.position.x) / 2 + 0.008, 6);
      // As tall for two digits as for one (a wider sprite, not a smaller numeral).
      expect(sp.scale.y).toBeCloseTo(sp.userData.base * 1.5, 6);
      expect(sp.scale.x).toBeCloseTo(sp.userData.base * 1.5 * (sp.position.x > fretX(9) ? 1.5 : 1), 6);
    }
    // Every fret, 13 to 24 included: the fast passage's numbers no longer jump 12 to 15.
    const xs = nums.map((sp) => sp.position.x).sort((a, b) => a - b);
    for (let f = 1; f <= 24; f++) expect(xs[f - 1]).toBeCloseTo((fretX(f - 1) + fretX(f)) / 2, 6);
  });

  it("on the whole neck, only the marked ones above the 12th", () => {
    const { g, overlay } = guitar();
    g.setNumberScale(1.55);
    const shown = sprites(overlay).filter((sp) => sp.visible);
    expect(shown).toHaveLength(12 + 5);
  });
});
