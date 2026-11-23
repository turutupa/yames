/**
 * Leg smooth405 (session 15): the layout suite's own config, pointed at the probe specs that live
 * here rather than under tests/layout, so the suite never runs them. Run from the checkout's root:
 *   npx playwright test -c plans/coach/tools/rtx/smooth405-probe.config.ts [probe|probe2] --workers=1
 * Not a gate: every test passes; what it measures is printed as `PROBE ...` / `PROBE2 ...` lines.
 *
 * Four projects, one per Chromium launch configuration (a describe group cannot change them):
 * probe 1 runs under `smooth` only (its own top-level `test.use` gives it smooth.spec's arguments).
 */
import { defineConfig, devices } from "@playwright/test";
import base from "../../../../playwright.config";

// A web server's cwd defaults to the config's folder; the suite's servers run from the checkout's root.
const servers = Array.isArray(base.webServer) ? base.webServer : base.webServer ? [base.webServer] : [];

const project = (name: string, args: string[], testMatch: string) => ({
  name,
  testMatch,
  use: { ...devices["Desktop Chrome"], launchOptions: { args } },
});

export default defineConfig({
  ...base,
  testDir: ".",
  webServer: servers.map((s) => ({ ...s, cwd: process.cwd() })),
  projects: [
    project("smooth", ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], "smooth405-probe*.spec.ts"),
    project("fake-media", ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"], "smooth405-probe2.spec.ts"),
    project("d3d11", ["--use-gl=angle", "--use-angle=d3d11"], "smooth405-probe2.spec.ts"),
    project("nogpu", ["--disable-gpu"], "smooth405-probe2.spec.ts"),
  ],
});
