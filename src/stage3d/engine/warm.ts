/**
 * The engine's warm-up frame (`StageEngine.warm`), apart from the engine so it
 * can be tested without a GPU.
 *
 * `compileAsync` asks for every program, but a program's link is only waited
 * for, and its uniforms read, the first time something drawn uses it (three's
 * `onFirstUse`), and ANGLE builds some of its D3D shaders at the first draw.
 * Without this, the programs of whatever was hidden as the engine was built
 * (the strings' vibration, the flashes, the note markers) were linked in the
 * first Take frame that showed them: the vibration's took 42 to 1283 ms on
 * SwiftShader on the loaded DGX (fw-neckperf, 2026-11-27). On Windows the
 * probe is skipped, so nothing at all was drawn before the Session's first
 * frame. So: one frame with everything shown, mostly at zero opacity, in a
 * 2-pixel scissor, cleared; and everything it touched put back as it was.
 */
import * as THREE from "three";

/** The part of `THREE.WebGLRenderer` the warm-up uses. */
export type WarmRenderer = {
  autoClear: boolean;
  getScissorTest(): boolean;
  getScissor(target: THREE.Vector4): THREE.Vector4;
  setScissor(x: THREE.Vector4 | number, y?: number, w?: number, h?: number): void;
  setScissorTest(on: boolean): void;
  render(scene: THREE.Object3D, camera: THREE.Camera): void;
  clear(): void;
  clearDepth(): void;
};

/**
 * Draw `scene` then `overlay` once with every object shown and none culled.
 * `spare` lends a note marker for the frame and returns how to give it back.
 */
export function warmFrame(renderer: WarmRenderer, scene: THREE.Object3D, overlay: THREE.Object3D, camera: THREE.Camera, spare: () => () => void): void {
  const back = spare();
  const shown: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  const scissorTest = renderer.getScissorTest();
  const scissor = renderer.getScissor(new THREE.Vector4());
  const autoClear = renderer.autoClear;
  try {
    for (const root of [scene, overlay]) {
      root.traverse((obj) => {
        if (!obj.visible) (obj.visible = true), shown.push(obj);
        if (obj.frustumCulled) (obj.frustumCulled = false), culled.push(obj);
      });
    }
    // A few pixels are enough to link and draw with every program; a CPU
    // rasteriser is not asked to fill the window for a frame nobody sees.
    renderer.setScissor(0, 0, 2, 2);
    renderer.setScissorTest(true);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(overlay, camera);
    renderer.clear();
  } finally {
    for (const obj of shown) obj.visible = false;
    for (const obj of culled) obj.frustumCulled = true;
    renderer.autoClear = autoClear;
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
    back();
  }
}
