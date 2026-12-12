import { test, expect } from "@playwright/test";
import { openShot, optInNeck3d } from "./fits";
import { frameBudgetMs, judgeProbe, PROBE_FRAMES } from "../../src/stage3d/speed";
import { isHardwareDirect3D, isSoftwareRenderer } from "../../src/stage3d/webgl";

// About the 3D neck, which a player opts in to since w3-neck ("Realistic neck"): this spec opts in.
test.beforeEach(({ page }) => optInNeck3d(page));

/**
 * A measurement, not a gate (fw-gpu, R1 and R4 of fw-neckperf.md). Skipped
 * unless `YAMES_GPU_PROBE=1`, and meant for a Windows machine with a real GPU.
 *
 * 6761cd8b skips the frame-time guard (`StageEngine.probe`) on named Direct3D
 * hardware, on the claim that its read-back stall alone put a real RTX over
 * the budget. This runs the old probe's exact loop (one `engine.frame(0)` and
 * a 1-pixel `readPixels`, `PROBE_FRAMES` times, the first not judged) on the
 * stage the app built, under ANGLE D3D11, and prints the verdict per round:
 *
 *   GPU-PROBE {"renderer": ..., "hardwareD3D": ..., "canvas": "WxH", "rounds": [{medianMs, budgetMs, slow}]}
 *
 * Round 0 runs as soon as the stage says "3d", the moment the app's probe ran.
 */
test.skip(process.env.YAMES_GPU_PROBE !== "1", "a measurement: YAMES_GPU_PROBE=1");
test.use({
  launchOptions: {
    args: process.platform === "win32" ? ["--use-gl=angle", "--use-angle=d3d11"] : ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"],
  },
});

const SIZES = [
  { name: "wide", width: 1400, height: 900, dpr: 1 },
  { name: "wide-hidpi", width: 1400, height: 900, dpr: 2 },
  { name: "narrow", width: 620, height: 780, dpr: 1 },
];

for (const size of SIZES) {
  test(`the old read-back probe on this GPU at ${size.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ deviceScaleFactor: size.dpr });
    const page = await ctx.newPage();
    // `probe=1`: the app's guard runs, so `lastProbe` says whether it was skipped here.
    await openShot(page, "stage-whole", size, "ember", { probe: "1" });
    await expect(page.getByTestId("neck-stage")).toHaveAttribute("data-mode", "3d", { timeout: 30_000 });
    const r = await page.evaluate(async (frames) => {
      const info = (() => {
        const c = document.createElement("canvas");
        const gl = c.getContext("webgl2");
        const ext = gl?.getExtension("WEBGL_debug_renderer_info");
        const s = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "none";
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        return s;
      })();
      const c = (window as unknown as { __NECK__: { current: { engine: { frame(dt: number): boolean }; lastProbe: unknown; mode: string } } }).__NECK__.current;
      const canvas = document.querySelector("canvas.neck-stage-canvas") as HTMLCanvasElement;
      const gl = canvas.getContext("webgl2")!;
      const px = new Uint8Array(4);
      const rounds: number[][] = [];
      const frameOnly: number[][] = [];
      for (let k = 0; k < 8; k++) {
        const out: number[] = [];
        for (let i = 0; i < frames; i++) {
          const t0 = performance.now();
          c.engine.frame(0);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          out.push(performance.now() - t0);
        }
        rounds.push(out);
        // The same frames without the read-back: what the wait itself costs.
        const fo: number[] = [];
        for (let i = 0; i < frames; i++) {
          const t0 = performance.now();
          c.engine.frame(0);
          fo.push(performance.now() - t0);
        }
        frameOnly.push(fo);
        await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 50)));
      }
      return { renderer: info, appProbe: c.lastProbe, mode: c.mode, w: canvas.width, h: canvas.height, rounds, frameOnly };
    }, PROBE_FRAMES);
    const pixels = r.w * r.h;
    const verdicts = r.rounds.map((t) => judgeProbe(t, pixels));
    const line = {
      size: size.name,
      renderer: r.renderer,
      hardwareD3D: isHardwareDirect3D(r.renderer),
      software: isSoftwareRenderer(r.renderer),
      appProbe: r.appProbe,
      canvas: `${r.w}x${r.h}`,
      budgetMs: +frameBudgetMs(pixels).toFixed(2),
      medians: verdicts.map((v) => +v.medianMs.toFixed(2)),
      slowRounds: verdicts.filter((v) => v.slow).length,
      raw0: r.rounds[0].map((t) => +t.toFixed(2)),
      frameOnlyMedians: r.frameOnly.map((t) => +judgeProbe(t, pixels).medianMs.toFixed(2)),
    };
    console.log(`GPU-PROBE ${JSON.stringify(line)}`);
    await ctx.close();
  });
}
