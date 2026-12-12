import { describe, it, expect } from "vitest";
import { readStylesheet } from "../test/readStyles";

/**
 * The 12-bar chart on a big screen (w3-sizes I.2, user review F16), and the
 * parts of it only the stylesheet can get wrong. The sizes themselves are
 * measured in a browser (tests/layout/jam-wide.spec.ts); these pin what a
 * browser test at one width cannot see:
 *
 * - a `cqi` size is always preceded by a plain one in the same rule, so a
 *   webview without container units (macOS 10.15) keeps today's size (I2-M2);
 * - the cells are the containers those `cqi` read;
 * - the desktop rules never reach the phone build (I2-M3);
 * - inside the wide tier the docked sheet's push variant comes after the plain
 *   column, so the column's padding never wipes the sheet's (I2-M1).
 */

const css = readStylesheet("jam.css");
const WIDE = "@media (min-width: 1800px) and (min-height: 1000px) {";

/** Every rule body (with its selector) in a stretch of the stylesheet. */
function rules(text: string): Array<{ selector: string; body: string; at: number }> {
  const out: Array<{ selector: string; body: string; at: number }> = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    out.push({ selector: m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), body: m[2], at: m.index });
  }
  return out;
}

/** The wide tier's block: from its media query to its closing brace. */
function wideTier(): string {
  const start = css.indexOf(WIDE);
  expect(start, "the wide tier is not in jam.css").toBeGreaterThan(-1);
  let depth = 0;
  for (let i = start + WIDE.length - 1; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start + WIDE.length, i);
  }
  throw new Error("the wide tier never closes");
}

describe("the chart's chord names", () => {
  it("keep a plain size before every container-unit size", () => {
    const sized = rules(css).filter((r) => /font-size:[^;]*cqi/.test(r.body));
    expect(sized.length, "no chord name is sized by its cell").toBeGreaterThanOrEqual(2);
    for (const r of sized) {
      const sizes = [...r.body.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1].trim());
      expect(sizes.length, `${r.selector}: ${sizes.join(" / ")}`).toBeGreaterThanOrEqual(2);
      expect(sizes[0], `${r.selector}: the first size must be plain`).not.toMatch(/cq/);
      expect(sizes[sizes.length - 1], r.selector).toMatch(/cqi/);
    }
  });

  it("are sized by their own cell, on the desktop only", () => {
    const cell = rules(css).find((r) => r.selector === ".main-window:not(.is-mobile) .jam-timeline-cell");
    expect(cell?.body).toMatch(/container-type:\s*inline-size/);
    expect(cell?.body).toMatch(/height:\s*44px/);
    for (const r of rules(css).filter((r) => /cqi/.test(r.body))) {
      expect(r.selector, "a cqi size that reaches the phone").toMatch(/^\.main-window:not\(\.is-mobile\) /);
    }
  });
});

describe("the wide tier", () => {
  it("widens the column and grows the chart", () => {
    const tier = rules(wideTier());
    const body = (selector: string) => tier.find((r) => r.selector === selector)?.body ?? "";
    expect(body('.main-content[data-view="jam"] > .view-transition-wrapper')).toMatch(/max-width:\s*1680px/);
    expect(body(".main-window:not(.is-mobile) .jam-timeline-cell")).toMatch(/height:\s*72px/);
    expect(body(".main-window:not(.is-mobile) .jam-timeline-chord")).toMatch(/clamp\(11\.5px,\s*22cqi,\s*28px\)/);
  });

  it("keeps the docked sheet's room, after the plain column and after the base push rule", () => {
    const tierStart = css.indexOf(WIDE);
    const push = ".main-content.has-jam-sheet.jam-sheet-wide > .view-transition-wrapper";
    const tier = rules(wideTier());
    const plain = tier.findIndex((r) => r.selector === '.main-content[data-view="jam"] > .view-transition-wrapper');
    const pushed = tier.findIndex((r) => r.selector === push);
    expect(pushed, "no push variant inside the wide tier").toBeGreaterThan(-1);
    expect(pushed, "the push variant must come after the plain column").toBeGreaterThan(plain);
    expect(tier[pushed].body).toMatch(/padding-right:\s*calc\(var\(--jam-sheet-width\)\s*\+\s*64px\)/);
    expect(tier[pushed].body).toMatch(/max-width:\s*calc\(1680px \+ var\(--jam-sheet-width\)\)/);
    // The base push rule (1176 + sheet) is earlier in the file, so the tier's wins at equal specificity.
    expect(css.indexOf(`${push} {`)).toBeLessThan(tierStart);
  });
});
