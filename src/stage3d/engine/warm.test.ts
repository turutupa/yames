import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { warmFrame, type WarmRenderer } from "./warm";

vi.mock("./textures", () => ({
  radial: () => new THREE.Texture(),
  noteDisc: () => new THREE.Texture(),
  noteLabel: () => new THREE.Texture(),
  fretNumber: () => new THREE.Texture(),
  FRET_NUMBER_TOP: 1 - 8 / 192,
  fretNumberAspect: () => 1,
  muteCross: () => new THREE.Texture(),
  fingerBadge: () => new THREE.Texture(),
  DISC_K: 0.36,
  clearCaches: () => {},
}));

/** A renderer that keeps the scissor state and records what was visible at each draw. */
function fakeRenderer(startTest = false) {
  let test = startTest;
  const rect = new THREE.Vector4(10, 20, 300, 200);
  const drawn: Array<{ hidden: string[]; culled: string[]; scissor: boolean }> = [];
  const r: WarmRenderer & { drawn: typeof drawn; rect: THREE.Vector4 } = {
    autoClear: true,
    drawn,
    rect,
    getScissorTest: () => test,
    getScissor: (t) => t.copy(rect),
    setScissor: (x, y, w, h) => (x instanceof THREE.Vector4 ? rect.copy(x) : rect.set(x, y!, w!, h!)),
    setScissorTest: (on) => (test = on),
    render: (scene) => {
      const hidden: string[] = [];
      const culled: string[] = [];
      scene.traverse((o) => {
        if (!o.visible) hidden.push(o.name);
        if (o.frustumCulled) culled.push(o.name);
      });
      drawn.push({ hidden, culled, scissor: test });
    },
    clear: () => {},
    clearDepth: () => {},
  };
  return r;
}

function state(...roots: THREE.Object3D[]) {
  const out: Array<[string, boolean, boolean]> = [];
  for (const root of roots) root.traverse((o) => out.push([o.name, o.visible, o.frustumCulled]));
  return out;
}

function scenes() {
  const scene = new THREE.Scene();
  const overlay = new THREE.Scene();
  const mesh = (name: string, visible: boolean, culled = true) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    m.name = name;
    m.visible = visible;
    m.frustumCulled = culled;
    return m;
  };
  const group = new THREE.Group();
  group.name = "hidden-group";
  group.visible = false;
  group.add(mesh("inside-hidden-group", true));
  scene.add(mesh("board", true), mesh("rib", false), group);
  overlay.add(mesh("label", false), mesh("number", true, false));
  return { scene, overlay };
}

describe("the warm-up frame (review fw-neckperf F4)", () => {
  it("draws both scenes with everything shown and nothing culled, in a scissor", () => {
    const { scene, overlay } = scenes();
    const r = fakeRenderer();
    warmFrame(r, scene, overlay, new THREE.PerspectiveCamera(), () => () => {});
    expect(r.drawn).toHaveLength(2);
    for (const d of r.drawn) expect(d).toEqual({ hidden: [], culled: [], scissor: true });
  });

  it.each([false, true])("leaves visibility, culling, the scissor and autoClear as it found them (scissor test was %s)", (on) => {
    const { scene, overlay } = scenes();
    const before = state(scene, overlay);
    const r = fakeRenderer(on);
    let lent = 0;
    warmFrame(r, scene, overlay, new THREE.PerspectiveCamera(), () => ((lent += 1), () => (lent -= 1)));
    expect(state(scene, overlay)).toEqual(before);
    expect(r.getScissorTest()).toBe(on);
    expect(r.rect.toArray()).toEqual([10, 20, 300, 200]);
    expect(r.autoClear).toBe(true);
    expect(lent).toBe(0);
  });

  it("puts everything back even when a draw throws", () => {
    const { scene, overlay } = scenes();
    const before = state(scene, overlay);
    const r = fakeRenderer();
    r.render = () => {
      throw new Error("context lost");
    };
    let lent = 0;
    expect(() => warmFrame(r, scene, overlay, new THREE.PerspectiveCamera(), () => ((lent += 1), () => (lent -= 1)))).toThrow();
    expect(state(scene, overlay)).toEqual(before);
    expect(r.getScissorTest()).toBe(false);
    expect(lent).toBe(0);
  });
});

describe("the spare note marker the warm-up borrows", () => {
  it("is shown painted for the frame, then hidden and back in the pool: a second loan adds no marker", async () => {
    const { createGuitar } = await import("./guitar");
    const { neckPalette } = await import("../neckTheme");
    const overlay = new THREE.Scene();
    const g = createGuitar({ tier: 1, overlay, palette: neckPalette() });
    const before = state(g.root, overlay);
    const count = () => state(g.root, overlay).length;
    const n0 = count();
    const back = g.spareNote();
    const added = count() - n0;
    expect(added).toBe(3); // disc, glow, letter
    const lent = state(g.root, overlay).filter(([, v]) => v).length;
    expect(lent).toBeGreaterThan(before.filter(([, v]) => v).length);
    back();
    const after = state(g.root, overlay);
    expect(after.filter(([, v]) => v).length).toBe(before.filter(([, v]) => v).length);
    g.spareNote()();
    expect(count()).toBe(n0 + added);
    // setNotes takes it from the pool, not a new one.
    g.setNotes([{ s: 2, f: 3, kind: "now", t: "3" }], 0);
    expect(count()).toBe(n0 + added);
  });
});
