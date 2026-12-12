import { test, expect, type Page } from "@playwright/test";
import { MOBILE_URL, openShot, optInNeck3d, settleAnimations } from "./fits";

/**
 * w3-neck2 (fw-shots/w3-neck2/mocks, panel approved): the Take's picture on a 32-inch window and on a
 * phone, the Tab's size, the 3D neck's string names, the chord by name and the Runway's repeated strums.
 * Each test fails on wave3 before the leg (checked by reverting its fix).
 */
const QHD = { width: 2560, height: 1440 };
const HD = { width: 1920, height: 1080 };

async function box(page: Page, sel: string) {
  const b = await page.locator(sel).first().boundingBox();
  expect(b, `${sel} is on the page`).not.toBeNull();
  return b!;
}

test.describe("A1: the neck's slot at D", () => {
  test("at 2560x1440 the slot grows to about 900 px and sits in the middle of the free height", async ({ page }) => {
    await openShot(page, "w3-neck-scale-playing", QHD);
    await expect(page.getByTestId("neck-fallback")).toBeVisible();
    const slot = await box(page, ".session-body > .practice-neck");
    expect(slot.height, "the slot's height").toBeGreaterThanOrEqual(880);
    expect(slot.height).toBeLessThanOrEqual(900.5);
    const head = await box(page, '[data-testid="practice-head"]');
    const below = await page.evaluate(() => {
      const neck = document.querySelector(".session-body > .practice-neck")!;
      let n = neck.nextElementSibling as HTMLElement | null;
      while (n && n.getBoundingClientRect().height === 0) n = n.nextElementSibling as HTMLElement | null;
      return n ? n.getBoundingClientRect().top : window.innerHeight;
    });
    const above = slot.y - (head.y + head.height);
    const under = below - (slot.y + slot.height);
    expect(Math.abs(above - under), `the free height split: ${above.toFixed(0)} above, ${under.toFixed(0)} under`).toBeLessThanOrEqual(16);
    // The beat dots follow the spacing (13 px on a laptop).
    const dot = await box(page, '[data-testid="practice-beats"] i');
    expect(dot.width).toBeGreaterThanOrEqual(17);
  });

  // w3-attempt's band is 208 px at D (its SPEC), so at 1920x1080 the column has
  // 619 px for the slot, not the 720 it had: the slot takes all of it, held to
  // 720, and nothing is left empty around it (w3-int; the owner decides
  // whether a 1080 p window should give the band less).
  test("at 1920x1080 the slot takes the column's free height, up to 720 px", async ({ page }) => {
    await openShot(page, "w3-neck-scale-playing", HD);
    await settleAnimations(page);
    const slot = await box(page, ".session-body > .practice-neck");
    expect(slot.height).toBeLessThanOrEqual(720.5);
    const free = await page.evaluate(() => {
      const body = document.querySelector(".session-body")!;
      const gap = parseFloat(getComputedStyle(body).rowGap) || 0;
      const head = document.querySelector('[data-testid="practice-head"]')!.getBoundingClientRect();
      const dock = document.querySelector(".session-body > .session-dock")!.getBoundingClientRect();
      return dock.top - head.bottom - 2 * gap;
    });
    expect(slot.height).toBeGreaterThanOrEqual(Math.min(720, free) - 1);
    expect(slot.height).toBeGreaterThanOrEqual(600);
  });
});

test.describe("D: the ready screen's neck is the Take's (a user review)", () => {
  // Guards (pass on wave3 since w3-neck; the review was of an older build): the ready screen frames the
  // frets the Take opens on, and a pattern at the nut starts at the slot's left, flat and 3D.
  for (const neck3d of [false, true]) {
    for (const [ready, playing] of [["w3-ready-fourfingers", "w3-playing-fourfingers"], ["w3-ready-emstrings", "w3-playing-emstrings"]]) {
      test(`the ready screen frames the frets the Take opens on (${ready}, ${neck3d ? "3D" : "flat"})`, async ({ page }) => {
        if (neck3d) await optInNeck3d(page);
        const viewOf = async (scene: string) => {
          await openShot(page, scene, { width: 1440, height: 900 });
          await expect(page.getByTestId("practice-neck")).toBeVisible();
          if (neck3d) await expect.poll(() => page.evaluate(() => window.__NECK__?.current?.mode), { timeout: 30_000 }).toBe("3d");
          return page.evaluate(() => {
            const v = (window.__NECK__!.current as unknown as { getSnapshot(): { view: { kind: string; from?: number; to?: number } } }).getSnapshot().view;
            return { kind: v.kind, from: v.from, to: v.to };
          });
        };
        const a = await viewOf(ready);
        const b = await viewOf(playing);
        expect(a.kind).toBe("zoom");
        expect(a, "the ready screen's frets against the Take's").toEqual(b);
        if (ready.includes("em") && neck3d) {
          const nut = await page.evaluate(() => (window.__NECK__!.current as unknown as { project(s: number, f: number): { x: number } | null }).project(6, 0)!.x);
          const slot = await box(page, ".session-body > .practice-neck");
          expect(nut - slot.x, "the open strings at the slot's left").toBeLessThan(slot.width * 0.15);
        }
      });
    }
  }

  for (const [ready, playing] of [["w3-ready-fourfingers", "w3-playing-fourfingers"], ["w3-ready-emstrings", "w3-playing-emstrings"]]) {
    // The frets already match (cameraPlan frames the ready window). The box: the ready screen's coach
    // card, hand line, How and actions took height under the neck (843-872 against 900 px at 2560, ~240
    // against ~395 px board at 1440). The approved design (fw-shots/w3-neck2/mocks d-*, ANNOTATIONS "D")
    // moved them into the bottom band beside the transport cluster: built by w3-attempt (card #188), so
    // the box is one at 1280x720 and 1440x900 too.
    for (const size of [QHD, { width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
      test(`at ${size.width}x${size.height} the ready slot and the Take's are one box (${ready})`, async ({ page }) => {
        const slotOf = async (scene: string) => {
          await openShot(page, scene, size);
          await expect(page.getByTestId("practice-neck")).toBeVisible();
          await page.waitForTimeout(600);
          return box(page, ".session-body > .practice-neck");
        };
        const a = await slotOf(ready);
        const b = await slotOf(playing);
        // The frets framed are the same (cameraPlan = the ready window when the pattern fits); the box:
        expect(Math.abs(a.height - b.height), "the slot's height, ready against the Take").toBeLessThanOrEqual(2);
        expect(Math.abs(a.y - b.y), "the slot's top, ready against the Take").toBeLessThanOrEqual(2);
      });
    }
  }
});

test.describe("A2: the Tab on a large window", () => {
  test("at 2560x1440 the numbers are the neck's digits' size and the strings spread", async ({ page }) => {
    await openShot(page, "w3-tab-chords-playing", QHD);
    const strip = page.locator('[data-testid="practice-tab"] .tabstrip').first();
    await expect(strip).toBeVisible();
    const fret = await strip.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--ts-fret")));
    expect(fret, "the tab's number size").toBeGreaterThanOrEqual(50);
    const panel = await box(page, '[data-testid="practice-tab"]');
    expect(panel.height, "the panel holds the larger staff").toBeGreaterThanOrEqual(600);
  });

  test("at 1440x900 the Tab is as it was", async ({ page }) => {
    await openShot(page, "w3-tab-chords-playing", { width: 1440, height: 900 });
    const strip = page.locator('[data-testid="practice-tab"] .tabstrip').first();
    const fret = await strip.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--ts-fret")));
    expect(fret).toBeLessThanOrEqual(34);
  });
});

test.describe("B: the 3D neck's string names", () => {
  test("e B G D A E and FRET sit in a gutter left of the board, one per string", async ({ page }) => {
    await optInNeck3d(page);
    await openShot(page, "w3-neck-scale-playing", { width: 1440, height: 900 });
    await expect.poll(() => page.evaluate(() => window.__NECK__?.current?.mode), { timeout: 30_000 }).toBe("3d");
    const names = page.locator('[data-testid="neck-gutter"] .neck-gutter-string');
    await expect(names).toHaveCount(6);
    const m = await page.evaluate(() => {
      const c = (window as unknown as { __NECK__: { current: { getSnapshot(): { view: { from: number; to: number } }; project(s: number, f: number): { x: number; y: number; r: number } | null } } }).__NECK__.current;
      const v = c.getSnapshot().view;
      const lo = Math.max(1, Math.round(Math.min(v.from, v.to)));
      const rows = [1, 2, 3, 4, 5, 6].map((s) => c.project(s, lo)!);
      const letters = [...document.querySelectorAll('[data-testid="neck-gutter"] .neck-gutter-string')].map((e) => e.getBoundingClientRect());
      return { rows, letters };
    });
    for (let i = 0; i < 6; i++) {
      const l = m.letters[i];
      expect(Math.abs(l.y + l.height / 2 - m.rows[i].y), `string ${i + 1}'s name on its row`).toBeLessThanOrEqual(8);
      expect(l.right, `string ${i + 1}'s name left of the board's first fret`).toBeLessThan(m.rows[i].x - m.rows[i].r);
    }
    await expect(page.locator('[data-testid="neck-gutter"] .neck-gutter-fretword')).toHaveText("FRET");
  });
});

test.describe("C: chords by name, repeated strums", () => {
  test("the neck's foot names the chord being played", async ({ page }) => {
    await openShot(page, "w3-neck-chords-playing", { width: 1440, height: 900 });
    const name = page.getByTestId("practice-chord-name");
    await expect(name).toHaveText(/^(Em|Am|C)$/, { timeout: 15_000 });
  });

  test("a single-note Exercise has no chord cell", async ({ page }) => {
    await openShot(page, "w3-neck-scale-playing", { width: 1440, height: 900 });
    await expect(page.getByTestId("practice-neck")).toBeVisible();
    await expect(page.getByTestId("practice-chord")).toHaveCount(0);
  });

  test("the Runway draws a repeated strum as dots, marks a chord's silent lane, and pins the chord at the line", async ({ page }) => {
    await openShot(page, "w3-runway-chords-playing", { width: 1440, height: 900 });
    await expect(page.getByTestId("runway")).toBeVisible();
    // E minor, A minor, C, a strum a beat: three repeats a bar.
    expect(await page.locator(".runway-note[data-repeat]").count()).toBeGreaterThan(0);
    expect(await page.locator(".runway-stem").count()).toBeGreaterThan(0);
    const repeat = page.locator(".runway-note[data-repeat]").first();
    expect((await repeat.textContent())?.trim(), "a repeat's dot has no number").toBe("");
    // A minor and C leave the low E silent.
    expect(await page.getByTestId("runway-mute").count()).toBeGreaterThan(0);
    await expect(page.getByTestId("runway-nowchord")).toHaveText(/^(Em|Am|C)$/, { timeout: 15_000 });
  });
});

test.describe("A3: a phone's Take", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const scene of ["w3-neck-chords-playing", "w3-runway-chords-playing"]) {
    test(`the view switch is in the bar's first row and the picture gets the room (${scene}, 412x915)`, async ({ page }) => {
      await openShot(page, scene, { width: 412, height: 915 });
      const bar = await box(page, '[data-testid="session-bar"]');
      const sw = await box(page, '[data-testid="practice-view"]');
      expect(sw.y, "the switch in the bar").toBeGreaterThanOrEqual(bar.y - 1);
      expect(sw.y + sw.height).toBeLessThanOrEqual(bar.y + bar.height + 1);
      expect(sw.height, "a thumb tall").toBeGreaterThanOrEqual(43);
      const picture = await box(page, scene.includes("runway") ? '[data-testid="runway"]' : ".session-body > .practice-neck");
      // The room is what the Session's column has left over the fixed block
      // (w3-attempt) once the head (w3-sizes' larger phone text) and the cue
      // have theirs: the picture takes all of it, and that is at least half the
      // screen. It was a flat 480 px before the cluster and the 14 px floor
      // (the neck now 467 at 412x915; the Runway was 325, under a 260 px
      // band basis, w3-int).
      expect(picture.height, "the picture's height").toBeGreaterThanOrEqual(915 / 2);
      const slack = await page.evaluate(() => {
        const body = document.querySelector(".session-body")!;
        const rows = [...body.querySelectorAll<HTMLElement>(":scope > *, :scope > .session-dock > *")].filter(
          (e) => getComputedStyle(e).display !== "contents" && getComputedStyle(e).position !== "fixed" && e.getBoundingClientRect().height > 0,
        );
        return body.getBoundingClientRect().bottom - Math.max(...rows.map((e) => e.getBoundingClientRect().bottom));
      });
      expect(slack, "room left unused under the column").toBeLessThanOrEqual(2);
    });
  }

  for (const scene of ["w3-neck-chords-playing", "w3-runway-chords-playing"]) {
    test(`at 360x640 the switch in the bar reads its three words whole (${scene})`, async ({ page }) => {
      await openShot(page, scene, { width: 360, height: 640 });
      await expect(page.locator('[data-testid="session-bar"] [data-testid="practice-view"]')).toBeVisible();
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('[data-testid="session-bar"] [data-testid="practice-view"] button')]
          .flatMap((b) => [b, ...b.querySelectorAll("span")])
          .filter((e) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 0.5)
          .map((e) => e.textContent),
      );
      expect(cut, "words cut short").toEqual([]);
    });
  }

  test("the flat neck grows in a portrait slot (412x915)", async ({ page }) => {
    await openShot(page, "w3-neck-chords-playing", { width: 412, height: 915 });
    await expect(page.locator("svg[data-sp]").first()).toBeVisible();
    const sp = Number(await page.locator("svg[data-sp]").first().getAttribute("data-sp"));
    expect(sp, "the string spacing").toBeGreaterThanOrEqual(38);
  });
});
