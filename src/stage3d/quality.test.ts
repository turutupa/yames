import { describe, expect, it, vi } from "vitest";
import { Adaptive, pickTier, tierSettings } from "./quality";
import { isHardwareDirect3D, isSoftwareRenderer } from "./webgl";

describe("pickTier", () => {
  const desk = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
  it("honours a forced tier", () => expect(pickTier({ forced: 1, userAgent: desk, gpu: "NVIDIA" })).toBe(1));
  it("puts software rendering on tier 0", () => {
    expect(pickTier({ userAgent: desk, gpu: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))" })).toBe(0);
    expect(pickTier({ userAgent: desk, gpu: "llvmpipe (LLVM 15.0.7, 256 bits)" })).toBe(0);
  });
  it("puts integrated Intel on tier 1 and a discrete GPU on tier 2", () => {
    expect(pickTier({ userAgent: desk, gpu: "ANGLE (Intel, Intel(R) UHD Graphics 620)" })).toBe(1);
    expect(pickTier({ userAgent: desk, gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070)" })).toBe(2);
  });
  it("puts phones on tier 1, old phone GPUs on 0", () => {
    const phone = "Mozilla/5.0 (Linux; Android 13; Pixel 7) Mobile";
    expect(pickTier({ userAgent: phone, gpu: "Mali-G710" })).toBe(1);
    expect(pickTier({ userAgent: phone, gpu: "Adreno (TM) 506" })).toBe(0);
  });
  it("sizes textures and shadows by tier", () => {
    expect(tierSettings(2)).toEqual({ maxDpr: 2, textureScale: 1, shadows: true });
    expect(tierSettings(0).shadows).toBe(false);
    expect(tierSettings(0).maxDpr).toBe(1.6);
  });
});

describe("Adaptive", () => {
  it("leaves quality alone while frames are on budget", () => {
    const lower = vi.fn(() => true);
    const a = new Adaptive(lower, 10, 26);
    for (let i = 0; i < 100; i++) a.sample(16.7);
    expect(lower).not.toHaveBeenCalled();
  });

  it("lowers resolution first, then shadows, then stops asking", () => {
    const steps: string[] = [];
    const a = new Adaptive((step) => {
      steps.push(step);
      return step === "resolution" || steps.filter((s) => s === "shadows").length === 1;
    }, 10, 26);
    for (let i = 0; i < 200; i++) a.sample(40);
    expect(steps.slice(0, 3)).toEqual(["resolution", "resolution", "resolution"]);
    expect(steps[3]).toBe("shadows");
    // Asked once more, refused, and never again.
    expect(steps.length).toBe(5);
    expect(a.dprScale).toBeCloseTo(0.62, 5);
  });

  it("once nothing is left, three windows in a row under 25 fps call onSpent, once (review fw-neckperf F2)", () => {
    const spent: number[] = [];
    const steps: string[] = [];
    const a = new Adaptive((step) => (steps.push(step), step === "resolution"), 10, 26, (m) => spent.push(m));
    for (let i = 0; i < 40; i++) a.sample(50); // three resolution steps, then shadows refused
    expect(steps).toEqual(["resolution", "resolution", "resolution", "shadows"]);
    for (let i = 0; i < 20; i++) a.sample(50);
    expect(spent).toEqual([]); // two windows: not yet
    for (let i = 0; i < 10; i++) a.sample(50);
    expect(spent).toEqual([50]);
    for (let i = 0; i < 100; i++) a.sample(50);
    expect(spent).toEqual([50]);
    expect(steps.length).toBe(4);
  });

  it("a window under the line at the lowest step starts the count again", () => {
    const spent = vi.fn();
    const a = new Adaptive(() => false, 10, 26, spent);
    for (let i = 0; i < 40; i++) a.sample(50); // spent the steps
    for (let k = 0; k < 20; k++) {
      for (let i = 0; i < 20; i++) a.sample(50); // two slow windows
      for (let i = 0; i < 10; i++) a.sample(20); // then a good one
    }
    expect(spent).not.toHaveBeenCalled();
  });

  it("never flattens a steady 30 fps (a capped webview or a 30 Hz display), nor windows with one long hitch each", () => {
    const spent = vi.fn();
    const a = new Adaptive(() => false, 45, 26, spent);
    for (let i = 0; i < 45 * 20; i++) a.sample(33.4);
    expect(a.dprScale).toBeCloseTo(0.62, 5); // the step-down still did its part
    for (let i = 0; i < 45 * 20; i++) a.sample(i % 45 === 0 ? 240 : 16.7);
    expect(spent).not.toHaveBeenCalled();
  });

  it("calls onCalm once after three windows on budget at full quality, never once it has stepped down", () => {
    const calm = vi.fn();
    const a = new Adaptive(() => true, 10, 26, undefined, calm);
    for (let i = 0; i < 20; i++) a.sample(16.7);
    expect(calm).not.toHaveBeenCalled();
    for (let i = 0; i < 100; i++) a.sample(16.7);
    expect(calm).toHaveBeenCalledTimes(1);
    const b = new Adaptive(() => true, 10, 26, undefined, calm);
    for (let i = 0; i < 10; i++) b.sample(50); // one step down
    for (let i = 0; i < 100; i++) b.sample(16.7);
    expect(calm).toHaveBeenCalledTimes(1);
  });

  it("restart puts a new engine back at full quality and watches it again", () => {
    const spent = vi.fn();
    const lower = vi.fn(() => false);
    const a = new Adaptive(lower, 10, 26, spent);
    for (let i = 0; i < 70; i++) a.sample(50);
    expect(spent).toHaveBeenCalledTimes(1);
    a.restart();
    expect(a.dprScale).toBe(1);
    lower.mockClear();
    for (let i = 0; i < 10; i++) a.sample(50);
    expect(lower).toHaveBeenCalledWith("resolution", expect.closeTo(0.86, 5));
    for (let i = 0; i < 60; i++) a.sample(50);
    expect(spent).toHaveBeenCalledTimes(2);
  });

  it("forgets a partial window on reset", () => {
    const lower = vi.fn(() => true);
    const a = new Adaptive(lower, 10, 26);
    for (let i = 0; i < 9; i++) a.sample(50);
    a.reset();
    for (let i = 0; i < 9; i++) a.sample(50);
    expect(lower).not.toHaveBeenCalled();
  });
});


describe("software renderers", () => {
  it("skips the readback only for named ANGLE Direct3D hardware", () => {
    expect(isHardwareDirect3D("ANGLE (NVIDIA, NVIDIA RTX Spark N1X (0x00002E03) Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe(true);
    // The string the RTX really reports (headless Chromium, --use-angle=d3d11; fw-gpu R4, 2026-11-28).
    expect(isHardwareDirect3D("ANGLE (NVIDIA, NVIDIA RTX Spark N1X (6144-core Blackwell RTX GPU) (0x00002E03) Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe(true);
    expect(isHardwareDirect3D("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe(true);
    expect(isHardwareDirect3D("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)")).toBe(false);
    expect(isHardwareDirect3D("ANGLE (NVIDIA, WARP Direct3D11)")).toBe(false);
    expect(isHardwareDirect3D("ANGLE (NVIDIA Corporation, NVIDIA GB10/PCIe, OpenGL ES 3.2)")).toBe(false);
    expect(isHardwareDirect3D("Apple GPU")).toBe(false);
  });
  it("are recognised, so the stage falls back to the SVG neck on them", () => {
    expect(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)")).toBe(true);
    expect(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (NVIDIA Corporation, NVIDIA GB10/PCIe, OpenGL ES 3.2)")).toBe(false);
    expect(isSoftwareRenderer("Apple M2")).toBe(false);
  });
});
