import { test, expect, type Page } from "@playwright/test";
import { openShot, noSidewaysScroll, MOBILE_URL, notHitTestable, overlapping, spillingLabels, settleAnimations, IN_ENGLISH } from "./fits";
import { PHONE_LEARNING_SCENES } from "../../src/shots/scenarios";

/**
 * The learning side and the first run, on a phone (M7, the MVP).
 *
 * The owner's targets are Windows, macOS and Android, and every MVP feature
 * works on all three: so Today, a Session, its result, Paths, Progress and the
 * first run's input step are measured here in the PHONE build (the second
 * server in playwright.config.ts) at the two widths Android phones cluster
 * at — 360 (the narrowest still sold) and 412 (a Pixel). Three things each:
 *
 * 1. Nothing scrolls sideways.
 * 2. Every control a thumb can reach is at least 44×44 px (a range input is
 *    held to its height only: you drag along it). A control's hit box counts
 *    its absolutely-positioned `::before` when it has one, the way
 *    `.context-chip-icon` and the sidebar buttons grow theirs.
 * 3. The bottom tab bar sits above the gesture bar the phone reports
 *    (`--safe-bottom`, written in from Kotlin on Android), and nothing is
 *    drawn under it that cannot be scrolled out from under it.
 *
 * Only what is on top at its own centre is measured: a control under the
 * first-run overlay is not reachable and not this test's business.
 */
/** Pictures only when `YAMES_SHOT_DIR` names a folder; a test never writes to a fixed path. */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

const WIDTHS = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
];

/** Every reachable control in view that is smaller than a thumb. */
async function smallTargets(page: Page): Promise<{ small: string[]; seen: number }> {
  // A screen comes in with `fade-scale` (98.7% → 100%): measured mid-way, a
  // 44 px button reads 43.4. Wait for the finite animations to land; endless
  // ones (a pulsing dot) never would.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  return page.evaluate(() => {
    const out: string[] = [];
    let seen = 0;
    const sel =
      'button, a[href], [role="button"], select, input:not([type="hidden"]), [role="radio"], [role="tab"], [role="switch"]';
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === "hidden" || cs.display === "none") continue;
      // In view, and on top at its centre: what a thumb can actually press.
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
      const top = document.elementFromPoint(cx, cy);
      if (!top || !(el === top || el.contains(top))) continue;
      if ((el as HTMLButtonElement).disabled) continue;
      seen++;

      let w = r.width;
      let h = r.height;
      const before = getComputedStyle(el, "::before");
      if (before.content !== "none" && before.position === "absolute") {
        const px = (v: string) => (v.endsWith("px") ? -Math.min(0, parseFloat(v)) : 0);
        w += px(before.left) + px(before.right);
        h += px(before.top) + px(before.bottom);
      }
      const isRange = el instanceof HTMLInputElement && el.type === "range";
      if (Math.round(h) < 44 || (!isRange && Math.round(w) < 44)) {
        const name = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30);
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} "${name}" ${Math.round(w)}×${Math.round(h)}`);
      }
    }
    return { small: out, seen };
  });
}

test.describe("the learning side on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  for (const scene of PHONE_LEARNING_SCENES) {
    for (const size of WIDTHS) {
      test(`${scene} fits a thumb at ${size.width}px`, async ({ page }) => {
        // Find my edge plays its Takes in real time (see session.spec.ts).
        // Every one of these walks the app from Today (and the session scenes
        // play a Take in real time with the neck or the runway drawing): under
        // SwiftShader and the full parallel suite, Paths alone passed 30 s.
        // The budget session.spec.ts gives its own.
        test.slow();
        await openShot(page, `phone-${scene}`, size);
        await noSidewaysScroll(page, `phone-${scene} at ${size.width}px`);
        const first = await smallTargets(page);
        // A sweep that finds nothing looks exactly like one that cannot find
        // anything: every one of these screens has a control to press (the
        // welcome card has two; the rest have the tab bar as well, except a
        // running Session, which has no tab bar (QA 2026-11-17 #3) and whose
        // recap has only "Done").
        expect(first.seen, "no controls measured at all").toBeGreaterThan(scene.startsWith("session-") ? 0 : 1);
        expect(first.small, "controls smaller than 44×44 px").toEqual([]);

        // And again at the bottom of the screen, where the last card meets
        // the tab bar.
        await page.evaluate(() => {
          const pane = document.querySelector(".main-content > .view-transition-wrapper");
          if (pane) pane.scrollTop = pane.scrollHeight;
        });
        await page.waitForTimeout(150);
        expect((await smallTargets(page)).small, "controls smaller than 44×44 px, scrolled down").toEqual([]);
      });
    }
  }

  // The Session bar's blocks and Today's rows, a thumb each (owner, 2026-11-18).
  for (const size of WIDTHS) {
    test(`the Session bar's blocks are a thumb tall, and a tap opens one, at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-session-warmup-ready", size);
      await noSidewaysScroll(page, `phone-session-warmup-ready at ${size.width}px`);
      await settleAnimations(page);
      // Its own height, not its box: a screen still scaling in (98.5% → 100%) reads 43.3.
      const heights = await page.locator(".session-pip").evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).height)));
      expect(heights.length).toBeGreaterThan(1);
      for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
      expect(await notHitTestable(page, ".session-pip")).toEqual([]);
      await page.locator('[data-testid="session-pip-1"]').tap();
      await expect(page.locator('[data-testid="session-pip-1"]')).toHaveAttribute("aria-current", "step");
      await page.locator('[data-testid="session-previous"]').tap();
      await expect(page.locator('[data-testid="session-pip-0"]')).toHaveAttribute("aria-current", "step");
    });

    test(`a tap on Today's second row starts there at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-today-returning", size);
      const row = page.locator(".session-plan-go").nth(1);
      await row.scrollIntoViewIfNeeded();
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      await row.tap();
      await expect(page.locator('[data-testid="session-pip-1"]')).toHaveAttribute("aria-current", "step");
    });
  }

  // QA 2 (2026-11-17) #1 and #2: in the longest languages, on the narrowest
  // phones, the recap's "What moved" number drew over its own details, and the
  // first run's Next ran off the card.
  for (const lng of ["ru", "de", "pt-BR", "fr"]) {
    for (const size of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
      test(`the recap and the first run's footer fit in ${lng} at ${size.width}px`, async ({ page }) => {
        test.slow();
        await openShot(page, "phone-session-recap", size, "ember", { lng });
        const recap = await page.evaluate(() =>
          [...document.querySelectorAll(".session-recap-item")].map((item) => {
            const box = item.getBoundingClientRect();
            const text = item.querySelector(".session-recap-text")!.getBoundingClientRect();
            const num = item.querySelector(".session-recap-number")?.getBoundingClientRect();
            return {
              textWide: Math.round(text.width) >= 150,
              apart: !num || num.top >= text.bottom - 1 || num.left >= text.right - 1,
              inside: !num || (num.right <= box.right + 1 && num.left >= box.left - 1),
            };
          }),
        );
        expect(recap.length, "no recap rows").toBeGreaterThan(0);
        expect(recap.every((r) => r.textWide && r.apart && r.inside), JSON.stringify(recap)).toBe(true);

        await openShot(page, "phone-firstrun-start", size, "ember", { lng });
        const out = await page.evaluate(() => {
          const footer = document.querySelector(".onboarding-footer")!.getBoundingClientRect();
          return [...document.querySelectorAll<HTMLElement>(".onboarding-footer .onboarding-btn")]
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return r.left < footer.left - 1 || r.right > footer.right + 1 || b.scrollWidth > b.clientWidth + 1;
            })
            .map((b) => b.textContent);
        });
        expect(out, "footer buttons off the card").toEqual([]);
      });
    }
  }

  test("the tab bar clears the gesture bar the phone reports", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 360, height: 800 });
    const inset = 24;
    await page.evaluate((px) => {
      document.documentElement.style.setProperty("--safe-bottom", `${px}px`);
    }, inset);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const labels = await page.$$eval(".mobile-tabs .mobile-tab", (tabs) =>
      tabs.map((t) => t.getBoundingClientRect().bottom),
    );
    expect(labels.length, "no tab bar").toBeGreaterThan(3);
    for (const bottom of labels) {
      expect(Math.round(bottom), "a tab is drawn under the gesture bar").toBeLessThanOrEqual(800 - inset);
    }
  });

  // The runway Take on a phone (mvp-runway, "one picture at a time"): while
  // the Take runs, the runway is the picture — on screen, as wide as the
  // phone, and inside the window (no tab bar while a Session runs), at both widths.
  for (const size of WIDTHS) {
    test(`the runway Take fills the phone at ${size.width}px`, async ({ page }) => {
      await openShot(page, "phone-session-runway-playing", size);
      const runway = page.locator('[data-testid="runway"]');
      await expect(runway, "no runway during the Take").toBeVisible();
      const r = (await runway.boundingBox())!;
      expect(Math.round(r.x), "the runway starts off the left edge").toBeGreaterThanOrEqual(0);
      expect(Math.round(r.x + r.width), "the runway runs off the right edge").toBeLessThanOrEqual(size.width);
      expect(Math.round(r.width), "the runway is a strip, not the picture").toBeGreaterThan(size.width * 0.8);
      expect(Math.round(r.height), "the runway has no height to fall down").toBeGreaterThan(200);
      expect(Math.round(r.y + r.height), "the runway runs off the bottom").toBeLessThanOrEqual(size.height);
    });
  }

  // QA 2026-11-17 #3: one picture at a time. While a Session runs the tab bar
  // is gone (it covered "Start take" at 360x800); Exit is the way out.
  for (const scene of ["session-ready", "session-playing", "session-between", "session-result", "session-recap"]) {
    test(`no tab bar during ${scene}`, async ({ page }) => {
      await openShot(page, `phone-${scene}`, { width: 360, height: 800 });
      await expect(page.locator('[data-testid="session"]')).toBeVisible();
      await expect(page.locator(".mobile-tabs")).toHaveCount(0);
    });
  }

  test("a Session's big button is reachable, with nothing over it", async ({ page }) => {
    await openShot(page, "phone-session-ready", { width: 360, height: 800 });
    expect(await notHitTestable(page, '[data-testid="session-big"], [data-testid="session-exit"]')).toEqual([]);
  });

  test("the tab bar is back on Today after a Session", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 360, height: 800 });
    await expect(page.locator(".mobile-tabs")).toBeVisible();
  });

  test("phone-step-detail: each exercise's purpose shows whole (w3-polish ph-step-purpose)", async ({ page }) => {
    // A phone has no hover to read a clamped line's tooltip by, so the
    // purpose is never cut at two lines there.
    await openShot(page, "phone-step-detail", { width: 412, height: 915 });
    const purposes = page.locator(".session-exercise-purpose");
    expect(await purposes.count(), "no purpose to measure").toBeGreaterThan(0);
    const cut = await purposes.evaluateAll((els) =>
      els
        .filter((el) => el.scrollHeight > el.clientHeight + 1 || el.hasAttribute("title"))
        .map((el) => el.textContent?.slice(0, 40)),
    );
    expect(cut, "purposes cut at two lines, or leaning on a tooltip").toEqual([]);
    const lines = await purposes.evaluateAll((els) =>
      Math.max(...els.map((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))),
    );
    expect(lines, "the scene has no purpose longer than two lines to show").toBeGreaterThan(2);
  });

  for (const size of WIDTHS) {
    // #1: the Step page's first card's buttons, under the neck's slot.
    test(`phone-step-detail: every button takes a tap, nothing overlaps, at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-step-detail", size);
      expect(await notHitTestable(page, '[data-testid="step-detail"] button')).toEqual([]);
      expect(await overlapping(page)).toEqual([]);
    });

    // #2: Exit under the Take's heading on the result scenes.
    for (const scene of ["session-between", "session-edge-result"]) {
      test(`phone-${scene}: Exit takes a tap, nothing overlaps, at ${size.width}px`, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-${scene}`, size);
        expect(await notHitTestable(page, '[data-testid="session-exit"]')).toEqual([]);
        expect(await overlapping(page)).toEqual([]);
      });
    }

    // #4: "0 / 8" is one line, and the live numbers do not overlap.
    test(`phone-session-playing: the bar counter is one line at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-session-playing", size);
      const lines = await page.$eval('[data-testid="session-live-bars"]', (b) => {
        const lh = parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize);
        return Math.round(b.getBoundingClientRect().height / lh);
      });
      expect(lines, "the bar counter wraps").toBe(1);
      expect(await overlapping(page)).toEqual([]);
    });

    // #11: the longest translations on the Take and its result.
    for (const lng of ["ru", "de", "pt-BR", "ja"]) {
      for (const scene of ["session-playing", "session-between"]) {
        test(`phone-${scene} in ${lng}: every label fits at ${size.width}px`, async ({ page }) => {
          test.slow();
          await openShot(page, `phone-${scene}`, size, "ember", { lng });
          await noSidewaysScroll(page, `phone-${scene} in ${lng}`);
          expect(await spillingLabels(page)).toEqual([]);
          expect(await overlapping(page)).toEqual([]);
        });
      }
    }

    // #5: Progress, nothing drawn over anything.
    test(`phone-progress: nothing overlaps at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-progress", size);
      expect(await overlapping(page)).toEqual([]);
    });
  }

  // Progress on a phone (2026-11-18): the Path's own number sat mid-card, out
  // of the column the Exercises' numbers keep at the right edge; and in a wide
  // face at 360 px "SESSIONS" ran out of its stat tile over the next one.
  for (const theme of ["ember", "neon"]) {
    for (const size of WIDTHS) {
      test(`phone-progress in ${theme}: one column of numbers, every tile holds its words, at ${size.width}px`, async ({ page }) => {
        test.slow();
        await openShot(page, "phone-progress", size, theme);
        await settleAnimations(page);
        const m = await page.evaluate(() => {
          const right = (el: Element) => Math.round(el.getBoundingClientRect().right);
          const card = document.querySelector(".session-prog-path")!;
          const tiles = [...document.querySelectorAll(".session-stat-tile")].map((tile) => {
            const box = tile.getBoundingClientRect();
            const words = [...tile.querySelectorAll(".session-num, .session-stat-label")].map((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const r = range.getBoundingClientRect();
              return { text: (el.textContent ?? "").trim(), left: r.left, right: r.right };
            });
            return { left: box.left, right: box.right, words };
          });
          return {
            head: right(card.querySelector(".session-prog-head .session-progress-value")!),
            rows: [...card.querySelectorAll(".session-skill .session-progress-value")].map(right),
            tiles,
          };
        });
        expect(m.rows.length, "no Exercise rows on the card").toBeGreaterThan(0);
        for (const row of m.rows) {
          expect(Math.abs(row - m.head), `the Path's number ends at ${m.head}, a row's at ${row}`).toBeLessThanOrEqual(1);
        }
        expect(m.tiles.length).toBe(3);
        for (const tile of m.tiles) {
          for (const w of tile.words) {
            expect(w.right, `"${w.text}" runs out of its tile`).toBeLessThanOrEqual(tile.right);
            expect(w.left, `"${w.text}" starts before its tile`).toBeGreaterThanOrEqual(tile.left);
          }
        }
        await noSidewaysScroll(page, `phone-progress in ${theme} at ${size.width}px`);
      });
    }
  }

  // Owner, 2026-11-18: Start is on the first screen of every ready view, with
  // nothing to scroll to find it. The warm-up had no sticky footer at all and
  // the runway Take's stuck nothing (its row had no group to stick), so on a
  // 360x640 phone the one button the screen is for was 200 px under the fold.
  const READY_SIZES = [
    { width: 360, height: 640 },
    { width: 390, height: 844 },
    { width: 412, height: 915 },
  ];
  for (const scene of ["session-ready", "session-warmup-ready"]) {
    for (const view of ["neck", "runway", "tab"] as const) {
      for (const size of READY_SIZES) {
        test(`phone-${scene}, ${view} view: Start is on the first screen at ${size.width}x${size.height}`, async ({ page }) => {
          test.slow();
          await openShot(page, `phone-${scene}`, size);
          await page.locator(`[data-testid="practice-view-${view}"]`).first().tap();
          await settleAnimations(page);
          const big = page.locator('[data-testid="session-big"]');
          await expect(big).toBeVisible();
          const box = (await big.boundingBox())!;
          expect(Math.round(box.y), "Start begins above the window").toBeGreaterThanOrEqual(0);
          expect(Math.round(box.y + box.height), "Start is under the fold").toBeLessThanOrEqual(size.height);
          expect(await notHitTestable(page, '[data-testid="session-big"]')).toEqual([]);
          // What rides with it (the transport cluster, w3-attempt): the stepper's − / +, and Next.
          const beside = '[data-testid="session-tempo-stepper"] button, [data-testid="session-second"] button';
          for (const b of await page.locator(beside).all()) {
            const r = (await b.boundingBox())!;
            expect(Math.round(r.y + r.height), "a footer control is under the fold").toBeLessThanOrEqual(Math.round(box.y) + 1);
            expect(Math.round(r.y), "a footer control is above the window").toBeGreaterThanOrEqual(0);
          }
          expect(await notHitTestable(page, beside)).toEqual([]);
          await noSidewaysScroll(page, `phone-${scene} ${view} at ${size.width}px`);
        });
      }
    }
  }

  // Owner, 2026-11-18: after the first Watch the Tab view's footer wrapped to
  // two rows at 390 px ("Watch again" pushed Slower and Faster down). One row:
  // the word stays "Watch", and gives way to the icon before the row breaks.
  for (const scene of ["session-ready", "session-warmup-ready"]) {
    for (const size of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 412, height: 915 }]) {
      test(`phone-${scene}, Tab view: the footer is one row after a Watch at ${size.width}px`, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-${scene}`, size);
        await page.locator('[data-testid="practice-view-tab"]').first().tap();
        const watch = page.locator('[data-testid="practice-watch"]');
        await watch.tap();
        await expect(watch).toHaveAttribute("aria-pressed", "true");
        await watch.tap();
        await expect(watch).toHaveAttribute("data-again", "");
        await settleAnimations(page);
        await shot(page, `phone-${scene}-tab-footer-after-watch-${size.width}`);
        const row = page.locator('.practice-watchrow[data-place="footer"]');
        const rects = await row.locator("button").evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) };
          }),
        );
        // Watch and Sound (and a warm-up's "Again" link when there is one): the tempo's − / + are the
        // transport cluster's since w3-attempt, not this row's.
        expect(rects.length, "Watch, Sound and what the footer carries").toBeGreaterThanOrEqual(2);
        const rowBox = (await row.boundingBox())!;
        // What the fit saw, for a failure: `data-fit` and the row's own overflow.
        const overflow = await row.evaluate((el) => `scrollWidth ${el.scrollWidth}, clientWidth ${el.clientWidth}`);
        const seen = `data-fit=${await row.getAttribute("data-fit")}, row ${Math.round(rowBox.x)}..${Math.round(rowBox.x + rowBox.width)}, ${overflow}, ${JSON.stringify(rects)}`;
        for (const r of rects) {
          // Centred on one line: a taller control may start a few px higher.
          expect(Math.abs(r.top + r.h / 2 - (rects[0].top + rects[0].h / 2)), `the footer's row broke into two: ${seen}`).toBeLessThanOrEqual(2);
          expect(r.right, `a control runs off the row: ${seen}`).toBeLessThanOrEqual(Math.round(rowBox.x + rowBox.width) + 1);
          expect(r.w, "a control is smaller than a thumb").toBeGreaterThanOrEqual(44);
        }
        for (let i = 1; i < rects.length; i++) {
          expect(rects[i].left, "two footer controls overlap").toBeGreaterThanOrEqual(rects[i - 1].right);
        }
        // English in the default face has the room for the word.
        if (IN_ENGLISH && size.width >= 390) {
          await expect(watch.locator(".practice-watch-word")).toBeVisible();
          await expect(watch.locator(".practice-watch-word")).toHaveText("Watch");
        }
        await expect(watch).toHaveAttribute("aria-label", /.+/);
      });
    }
  }

  // The same row in the long languages: still one row, by its shorter forms.
  for (const lng of ["de", "ru", "pt-BR"]) {
    test(`phone-session-ready, Tab view in ${lng}: the footer's row holds at 360px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-session-ready", { width: 360, height: 800 }, "ember", { lng });
      await page.locator('[data-testid="practice-view-tab"]').first().tap();
      await settleAnimations(page);
      const row = page.locator('.practice-watchrow[data-place="footer"]');
      const tops = await row.locator("button").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
      expect(Math.max(...tops) - Math.min(...tops), `the footer's row broke into two in ${lng}`).toBeLessThanOrEqual(2);
      await noSidewaysScroll(page, `phone-session-ready tab in ${lng}`);
      expect(await notHitTestable(page, '.practice-watchrow[data-place="footer"] button')).toEqual([]);
    });
  }
});
