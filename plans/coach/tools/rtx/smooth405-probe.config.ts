/**
 * Leg smooth405 (session 15): the layout suite's own config, pointed at one probe spec that lives
 * here rather than under tests/layout, so the suite never runs it. Run from the checkout's root:
 *   npx playwright test -c plans/coach/tools/rtx/smooth405-probe.config.ts --workers=1
 * Not a gate: every test passes; what it measures is printed as `PROBE ...` lines.
 */
import { defineConfig } from "@playwright/test";
import base from "../../../../playwright.config";

export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: "smooth405-probe.spec.ts",
});
