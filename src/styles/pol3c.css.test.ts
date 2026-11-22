import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Two of pol3a's stylesheet rules, held to what the review asked of them
 * (pol3c, review pol3a L2 and L3). The layout suite measures the desktop
 * window; these are the cases it does not draw: a phone held sideways, and a
 * screen reader on a narrow bar.
 */

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, "src/styles", file), "utf8");

/** The body of the first `@<at> <prelude> { ... }` block, braces balanced. */
function block(css: string, head: string): string {
  const start = css.indexOf(head);
  expect(start, head).toBeGreaterThanOrEqual(0);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`unclosed ${head}`);
}

/** The declarations of `selector { ... }` inside `css`. */
function rule(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
}

describe("pol3a's short-window and narrow-bar rules", () => {
  it("the short window's 12 px beat gap is not a phone's: scoped to :not(.is-mobile) (L2)", () => {
    const body = block(read("metronome.css"), "@media (min-width: 621px) and (max-height: 760px)");
    const selectors = body.match(/[^{}]+(?=\{)/g)!.map((s) => s.trim());
    expect(selectors.length).toBeGreaterThan(0);
    for (const s of selectors) expect(s).toMatch(/^\.main-window:not\(\.is-mobile\) /);
  });

  it("'Unsaved metronome' on a narrow bar is clipped for the eye, not taken from a screen reader (L3)", () => {
    const body = block(read("shell.css"), "@container presetbar (max-width: 150px)");
    const unsaved = rule(body, ".main-window:not(.is-mobile) .preset-active-name--unsaved");
    expect(unsaved).not.toMatch(/display:\s*none/);
    expect(unsaved).toMatch(/clip-path:\s*inset\(50%\)/);
    expect(unsaved).toMatch(/position:\s*absolute/);
  });
});
