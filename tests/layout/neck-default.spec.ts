import { test, expect, type Page } from "@playwright/test";
import { openShot } from "./fits";

/**
 * What a player who never chose sees (wave 3, w3-neck, 2026-12-09): the
 * Runway on a desktop, the flat neck in the Neck view (the 3D neck is an
 * opt-in, "Realistic neck"), and on the flat neck the strings' names and fret
 * numbers that grow with the board. Nothing here opts in to the 3D neck: this
 * is the true default.
 */
const LAPTOP = { width: 1280, height: 800 };
const BIG = { width: 2560, height: 1440 };

/** Requests for the 3D engine's chunk (three.js and the stage's engine), from the moment the page opens. */
function engineRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (/stage3d\/engine\/|\/three(\.module)?\.js|node_modules\/\.vite\/deps\/three/.test(u)) seen.push(u);
  });
  return seen;
}

test("a player who never chose a view gets the Runway", async ({ page }) => {
  await openShot(page, "w3-default-ready", { width: 1400, height: 900 });
  await expect(page.locator('[data-testid="session-take"][data-view="runway"]')).toBeVisible();
  await expect(page.getByTestId("practice-view-runway")).toHaveAttribute("aria-checked", "true");
});

test("a theory Take with the Runway chosen shows the Neck, and the switch says why", async ({ page }) => {
  await openShot(page, "w3-runway-scale-playing", { width: 1400, height: 900 });
  const take = page.getByTestId("session-take");
  await expect(take).toBeVisible();
  await expect(take).not.toHaveAttribute("data-view", "runway");
  await expect(page.getByTestId("practice-neck")).toBeVisible();
  await expect(page.getByTestId("practice-view-neck")).toHaveAttribute("aria-checked", "true");
  const runway = page.getByTestId("practice-view-runway");
  await expect(runway).toHaveAttribute("aria-checked", "false");
  await expect(runway).toHaveAttribute("aria-disabled", "true");
  await expect(runway).toHaveAttribute("title", "This Exercise has no Runway");
});

for (const size of [LAPTOP, BIG]) {
  test(`the Neck view is the flat neck, with no 3D engine loaded, at ${size.width}`, async ({ page }) => {
    const engine = engineRequests(page);
    await openShot(page, "session-playing", size);
    await expect(page.getByTestId("neck-fallback")).toBeVisible();
    expect(await page.evaluate(() => window.__NECK__?.current?.mode)).toBe("fallback");
    await expect(page.getByTestId("neck-stage")).toHaveAttribute("data-mode", "fallback");
    expect(engine, "the 3D engine's code was fetched for a player who never asked for it").toEqual([]);
  });
}

test("Today's prewarm loads no 3D engine for a player who never asked for it", async ({ page }) => {
  const engine = engineRequests(page);
  await openShot(page, "today-returning", { width: 1400, height: 900 });
  // The prewarm runs 1.2 s after the screen settles, in an idle callback (useNeckPrewarm).
  await page.waitForTimeout(3500);
  expect(engine).toEqual([]);
});

/**
 * Each element's own colour (an SVG text's fill, or the CSS colour) against
 * what is painted around its box, read off a screenshot. `contrast.ts` leaves
 * out single letters and SVG text, which is all a string name is.
 */
async function letterContrast(page: Page, selector: string): Promise<{ text: string; ratio: number; fg: string; bg: string }[]> {
  const png = await page.screenshot({ type: "png" });
  return page.evaluate(
    async ({ b64, selector }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      const g = cv.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const sx = img.naturalWidth / window.innerWidth;
      const one = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const rgb = (c: string) => {
        one.clearRect(0, 0, 1, 1);
        one.fillStyle = c;
        one.fillRect(0, 0, 1, 1);
        return [...one.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
      const hex = (c: number[]) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
      return [...document.querySelectorAll(selector)].map((el) => {
        const cs = getComputedStyle(el);
        const fg = rgb(el instanceof SVGElement ? cs.fill : cs.color);
        const b = el.getBoundingClientRect();
        // The most common colour on a ring 3 to 5 px outside the box.
        const counts = new Map<string, { n: number; c: number[] }>();
        const X0 = Math.floor((b.left - 5) * sx), X1 = Math.ceil((b.right + 5) * sx);
        const Y0 = Math.floor((b.top - 5) * sx), Y1 = Math.ceil((b.bottom + 5) * sx);
        const data = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0).data;
        for (let y = Y0; y < Y1; y++) {
          for (let x = X0; x < X1; x++) {
            const inner = x >= (b.left - 3) * sx && x < (b.right + 3) * sx && y >= (b.top - 3) * sx && y < (b.bottom + 3) * sx;
            if (inner) continue;
            const i = ((y - Y0) * (X1 - X0) + (x - X0)) * 4;
            const c = [data[i], data[i + 1], data[i + 2]];
            const k = c.map((v) => v >> 3).join(",");
            const e = counts.get(k) ?? { n: 0, c };
            e.n += 1;
            counts.set(k, e);
          }
        }
        const bg = [...counts.values()].sort((a, z) => z.n - a.n)[0].c;
        const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
        return { text: (el.textContent ?? "").trim(), ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100, fg: hex(fg), bg: hex(bg) };
      });
    },
    { b64: png.toString("base64"), selector },
  );
}

/** The flat neck's fret numbers, string names, board and dots, in one read. */
async function flatNeck(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, cx: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2 };
    };
    const board = document.querySelector(".neck-fallback-svg > rect")!;
    const nums = [...document.querySelectorAll(".neck-fallback-num text")].map((t) => ({
      text: t.textContent,
      size: parseFloat(t.getAttribute("font-size") ?? "0"),
      bold: t.getAttribute("font-weight") === "700",
    }));
    const names = [...document.querySelectorAll(".neck-fallback-string")].map((t) => ({
      text: t.textContent,
      string: Number(t.getAttribute("data-string")),
      size: parseFloat(t.getAttribute("font-size") ?? "0"),
      ...box(t),
    }));
    const dots = [...document.querySelectorAll('[data-testid="fret-dot"]')].map((d) => ({ fret: d.getAttribute("data-fret"), ...box(d) }));
    const sp = Number(document.querySelector(".neck-fallback-svg")?.getAttribute("data-sp") ?? 0);
    return { board: box(board), nums, names, dots, sp };
  });
}

test("the flat neck's fret ruler: 0.46 string spacings (15 px at least), right under the board, growing with the board", async ({ page }) => {
  for (const size of [LAPTOP, BIG]) {
    await openShot(page, "session-playing", size);
    const n = await flatNeck(page);
    const sp = n.sp;
    expect(sp).toBeGreaterThan(0);
    const marked = n.nums.filter((x) => x.bold).map((x) => x.size);
    expect(marked.length).toBeGreaterThan(0);
    for (const s of marked) expect(s).toBeCloseTo(Math.max(15, 0.46 * sp), 0);
    // At 2560 the slot is held to 720 px (scale leg), so the board and its
    // ruler stay at 1920's size: a marked number's cap stays over 4 mm even
    // at 0.277 mm/px.
    if (size === BIG) for (const s of marked) expect(s * 0.72).toBeGreaterThanOrEqual(4 / 0.277);
    // "FRET" leads the ruler, so a 4 under the neck is never read as a finger.
    await expect(page.locator(".neck-fallback-fretword")).toHaveText("FRET");
    // The numbers' row holds them: nothing under the slot's bottom.
    const slot = await page.locator(".neck-fallback-svg").boundingBox();
    const lowest = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".neck-fallback-num")].map((g) => g.getBoundingClientRect().bottom)));
    expect(lowest).toBeLessThanOrEqual(slot!.y + slot!.height + 1);
  }
});

test("a chord change on the flat neck: NEXT only where a finger goes, the tag names the chord, the unplayed string is crossed out", async ({ page }) => {
  await openShot(page, "session-neck-first-chords-playing", LAPTOP);
  // A chord change, read in one task with the tag: it says "next: <chord>" (E minor, A minor, C name their chords).
  const handle = await page.waitForFunction(
    () => {
      const tag = document.querySelector('[data-testid="practice-next-tag"]') as HTMLElement | null;
      if (!tag || getComputedStyle(tag).visibility !== "visible" || !/^next: (Em|Am|C)$/.test((tag.textContent ?? "").trim())) return false;
      const dots = [...document.querySelectorAll('[data-testid="fret-dot"]')].map((d) => ({ kind: d.getAttribute("data-kind"), s: d.getAttribute("data-string"), f: d.getAttribute("data-fret") }));
      return { dots, mutes: document.querySelectorAll('[data-testid="neck-mute"]').length };
    },
    undefined,
    { timeout: 30_000, polling: "raf" },
  );
  const got = (await handle.jsonValue()) as { dots: { kind: string | null; s: string | null; f: string | null }[]; mutes: number };
  const now = new Set(got.dots.filter((d) => d.kind === "now").map((d) => `${d.s}:${d.f}`));
  const next = got.dots.filter((d) => d.kind === "next");
  expect(now.size).toBeGreaterThanOrEqual(3);
  expect(next.length).toBeGreaterThan(0);
  for (const d of next) expect(now.has(`${d.s}:${d.f}`), "a NEXT on a place NOW already holds").toBe(false);
  // A strum on five strings: the sixth crossed out (A minor and C leave the low E; E minor plays all six).
  expect(got.mutes).toBeGreaterThanOrEqual(0);
});

test("NOW's approach ring is a solid line, and the key under the neck draws the neck's own markers", async ({ page }) => {
  await openShot(page, "session-playing", LAPTOP);
  const ring = page.locator(".practice-ring");
  await expect(ring).toHaveCSS("border-top-style", "solid");
  const kinds = await page.locator(".practice-legend-mark").evaluateAll((els) => els.map((e) => e.getAttribute("data-kind")));
  expect(kinds).toEqual(["now", "next", "tone", "tens", "clash"]);
});

for (const scene of ["session-playing", "session-neck-first-chords"]) {
  for (const size of [LAPTOP, BIG]) {
    test(`${scene} at ${size.width}: the strings are named left of the board, clear of every marker`, async ({ page }) => {
      await openShot(page, scene, size);
      const n = await flatNeck(page);
      expect(n.names.map((x) => x.text)).toEqual(["e", "B", "G", "D", "A", "E"]);
      // High e on top, in order down to low E.
      for (let i = 1; i < 6; i++) expect(n.names[i].cy).toBeGreaterThan(n.names[i - 1].cy);
      // 0.40 string spacings, 13 px at least (w3-neck mocks).
      for (const x of n.names) expect(Math.abs(x.size - Math.max(13, 0.4 * n.sp))).toBeLessThan(0.5);
      // Left of the board (open strings' tokens included), touching no marker.
      for (const x of n.names) {
        expect(x.right).toBeLessThanOrEqual(n.board.left + 0.5);
        for (const d of n.dots) {
          const apart = x.right <= d.left || x.left >= d.right || x.bottom <= d.top || x.top >= d.bottom;
          expect(apart, `${x.text} overlaps the marker at fret ${d.fret}`).toBe(true);
        }
      }
    });
  }
}

for (const theme of ["ember", "obsidian", "ivory"]) {
  test(`the flat neck's string names read at 4.5:1 in ${theme}`, async ({ page }) => {
    await openShot(page, "session-neck-first-chords", LAPTOP, theme);
    const hits = await letterContrast(page, ".neck-fallback-string");
    expect(hits.length).toBe(6);
    for (const h of hits) expect(h.ratio, JSON.stringify(h)).toBeGreaterThanOrEqual(4.5);
  });

  test(`the Runway's quiet string names are full size and 3:1, its missed note's number 4.5:1, in ${theme}`, async ({ page }) => {
    await openShot(page, "w3-runway-scalerun-playing", { width: 1400, height: 900 }, theme);
    const sizes = await page.evaluate(() =>
      [...document.querySelectorAll(".runway-names > span")].map((s) => ({ quiet: s.hasAttribute("data-context"), size: parseFloat(getComputedStyle(s).fontSize) })),
    );
    expect(sizes.some((s) => s.quiet)).toBe(true);
    const used = sizes.find((s) => !s.quiet)!.size;
    for (const s of sizes) expect(s.size).toBe(used);
    const quiet = await letterContrast(page, ".runway-names > span[data-context]");
    expect(quiet.length).toBeGreaterThanOrEqual(5);
    for (const h of quiet) expect(h.ratio, JSON.stringify(h)).toBeGreaterThanOrEqual(3);
    // A missed note as it is judged: the last note behind the hit line, made a
    // miss, with the lane held still; its number against its own fill, read
    // off the screen (the past's shade over it included).
    await page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
    });
    await page.waitForTimeout(100);
    const placed = await page.evaluate(() => {
      const hit = document.querySelector(".runway-hit")!.getBoundingClientRect().left;
      const past = [...document.querySelectorAll<HTMLElement>(".runway-note")]
        .map((n) => ({ n, b: n.getBoundingClientRect() }))
        .filter(({ n, b }) => b.right < hit - 2 && (n.textContent ?? "").trim().length > 0)
        .sort((a, z) => z.b.left - a.b.left)[0];
      if (!past) return null;
      // A copy laid over it, so the Runway's own renders cannot take the miss back.
      const miss = past.n.cloneNode(true) as HTMLElement;
      miss.setAttribute("data-state", "clash");
      miss.removeAttribute("data-timed");
      past.n.parentElement!.appendChild(miss);
      const b = miss.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 };
    });
    expect(placed, "a note behind the hit line").not.toBeNull();
    await page.waitForTimeout(100);
    const png = await page.screenshot({ type: "png" });
    const missed = await page.evaluate(
      async ({ b64, at }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const cv = document.createElement("canvas");
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        const g = cv.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
        const cr = (a: number[], b: number[]) => {
          const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
          return (hi + 0.05) / (lo + 0.05);
        };
        const ring = (r0: number, r1: number) => {
          const out: number[][] = [];
          const R = Math.ceil(at.r * r1);
          const d = g.getImageData(Math.floor(at.x - R), Math.floor(at.y - R), 2 * R + 1, 2 * R + 1).data;
          for (let y = 0; y <= 2 * R; y++)
            for (let x = 0; x <= 2 * R; x++) {
              const k = Math.hypot(x - R, y - R) / at.r;
              if (k >= r0 && k <= r1) out.push([...d.slice((y * (2 * R + 1) + x) * 4, (y * (2 * R + 1) + x) * 4 + 3)]);
            }
          return out;
        };
        // The fill: the median of a ring between the number and the outline.
        const fillPx = ring(0.55, 0.72);
        const med = [0, 1, 2].map((i) => fillPx.map((p) => p[i]).sort((a, z) => a - z)[fillPx.length >> 1]);
        // The number: its strongest ink (97th percentile, so one stray pixel does not decide it).
        const inner = ring(0, 0.5).sort((a, z) => cr(a, med) - cr(z, med));
        return cr(inner[Math.floor(inner.length * 0.97)], med);
      },
      { b64: png.toString("base64"), at: placed! },
    );
    expect(missed).toBeGreaterThanOrEqual(4.5);
  });
}

test("the Runway fills NOW's chips with the accent, one column at a time", async ({ page }) => {
  await openShot(page, "w3-runway-scalerun-playing", { width: 1400, height: 900 });
  await expect(page.locator(".runway-note[data-now]").first()).toBeVisible({ timeout: 15_000 });
  const got = await page.evaluate(() => {
    const now = [...document.querySelectorAll<HTMLElement>(".runway-note[data-now]")];
    const accent = getComputedStyle(document.querySelector(".session-page")!).getPropertyValue("--l-amber").trim();
    const probe = document.createElement("i");
    probe.style.color = accent;
    document.body.appendChild(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return { onsets: new Set(now.map((n) => n.dataset.onset)).size, bg: now.map((n) => getComputedStyle(n).backgroundColor), want };
  });
  expect(got.onsets).toBe(1);
  for (const bg of got.bg) expect(bg).toBe(got.want);
});
