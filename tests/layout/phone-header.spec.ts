import { test, expect, type Page } from "@playwright/test";
import { openShot, openTool, switchLanguage, widenIvory, MOBILE_URL, IN_ENGLISH } from "./fits";

/**
 * The bar above the stage, on a phone (M09).
 *
 * It is 48px tall and everything in it is 44: the touch pass gave every chip
 * and every text button a 44px minimum, which is the size of a fingertip. The
 * bar was 40, so the sound chip, the volume chip, the overflow and Save were
 * all drawn two pixels above the top of the screen with their top border cut
 * off, on every tab — a thing no unit test can see, because happy-dom gives
 * every one of those boxes the same zero height.
 *
 * The second half is the one a screenshot cannot show either: a real phone
 * pushes `--safe-top` in from Kotlin (M05b), and the bar has to end up below
 * the status bar rather than under it. That is `.main-window`'s padding, so
 * the test sets the token and measures where the bar lands.
 */
const PHONES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

/** Every control in the bar, both halves of it. */
const BAR_CONTROLS = ".main-header .header-context > *, .main-header .header-actions > *";

test.describe("the phone's top bar", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  for (const size of PHONES) {
    test(`draws its controls inside itself at ${size.width}px`, async ({ page }) => {
      // The metronome tab: a name and a Save button on the left, three chips
      // on the right, which is the fullest this bar ever is.
      await openShot(page, "metronome", size);

      const boxes = await page.$$eval(BAR_CONTROLS, (nodes) => {
        const bar = document.querySelector(".main-header")!.getBoundingClientRect();
        return nodes
          .map((n) => {
            const r = n.getBoundingClientRect();
            return {
              top: r.top,
              bottom: r.bottom,
              barTop: bar.top,
              barBottom: bar.bottom,
              what: (n.getAttribute("class") || n.tagName).slice(0, 40),
            };
          })
          .filter((b) => b.bottom > b.top);
      });
      expect(boxes.length, "nothing in the bar to measure").toBeGreaterThan(1);

      for (const box of boxes) {
        expect(
          Math.round(box.top),
          `"${box.what}" starts at ${Math.round(box.top)}, above the bar's ${Math.round(box.barTop)}`,
        ).toBeGreaterThanOrEqual(Math.round(box.barTop));
        expect(
          Math.round(box.bottom),
          `"${box.what}" ends at ${Math.round(box.bottom)}, below the bar's ${Math.round(box.barBottom)}`,
        ).toBeLessThanOrEqual(Math.round(box.barBottom));
        // And nothing is off the top of the screen, which is what the cut
        // borders actually were.
        expect(Math.round(box.top), `"${box.what}" is off the top of the screen`).toBeGreaterThanOrEqual(0);
      }
    });
  }

  // Final panel, fix 3: the save square is the mock's 34x34 (radius 10), and
  // a fingertip still has 44px to land in.
  test("draws Save as a 34px square with a 44px tap box", async ({ page }) => {
    await openShot(page, "metronome", { width: 412, height: 915 });
    const save = page.locator(".main-header .preset-save-btn").first();
    await expect(save).toBeVisible();
    const r = await save.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const at = (x: number, y: number) => {
        const hit = document.elementFromPoint(x, y);
        return !!hit && (hit === el || el.contains(hit));
      };
      const o = 4.5;
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      return {
        w: b.width,
        h: b.height,
        radius: parseFloat(cs.borderTopLeftRadius),
        hits: {
          left: at(b.left - o, cy),
          right: at(b.right + o, cy),
          top: at(cx, b.top - o),
          bottom: at(cx, b.bottom + o),
        },
      };
    });
    expect(Math.round(r.w), "painted width").toBe(34);
    expect(Math.round(r.h), "painted height").toBe(34);
    expect(r.radius).toBe(10);
    expect(r.hits, "a tap just outside the painted square still reaches Save").toEqual({
      left: true,
      right: true,
      top: true,
      bottom: true,
    });
  });

  test("shows the jam's name rather than fragments of a chip", async ({ page }) => {
    // At 360 the jam bar was a JAM badge, a vibe chip and a name squeezed to
    // nothing, with clipped letters of both showing between the volume and
    // the overflow ("C", "sl"). The name is what the bar is for.
    await openShot(page, "jam", { width: 360, height: 800 });

    const name = await page.$(".jam-save-area .preset-active-name");
    expect(name, "no jam name in the bar").toBeTruthy();
    await expectWholeName(page, ".jam-save-area .preset-active-name", "the jam's name");

    // The two that were being clipped are not drawn at all on a phone.
    expect(await page.$(".jam-save-area .jam-badge:visible"), "the JAM badge is still drawn").toBeNull();
    expect(await page.$(".jam-save-area .jam-vibe-chip:visible"), "the vibe chip is still drawn").toBeNull();
  });

  test("sits below the status bar when the phone reports one", async ({ page }) => {
    /*
     * `--safe-top` is 0 in any browser: there is no notch to report. On a
     * phone the Kotlin side measures the status bar and writes it in (M05b),
     * and `.main-window` pads by it — so the whole content region, this bar
     * included, starts below it. Setting the token is the only way to check
     * that here, and it is worth checking: a bar that ends up UNDER the
     * status bar is unreadable and untappable at the same time.
     */
    await openShot(page, "metronome", { width: 360, height: 800 });
    const inset = 48;
    await page.evaluate((px) => {
      document.documentElement.style.setProperty("--safe-top", `${px}px`);
    }, inset);
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );

    const bar = (await (await page.waitForSelector(".main-header")).boundingBox())!;
    expect(Math.round(bar.y), "the bar is drawn under the status bar").toBeGreaterThanOrEqual(inset);

    const tops = await page.$$eval(BAR_CONTROLS, (nodes) =>
      nodes.map((n) => n.getBoundingClientRect().top).filter((t) => t > 0),
    );
    expect(tops.length, "nothing in the bar to measure").toBeGreaterThan(1);
    expect(Math.round(Math.min(...tops)), "a control is drawn under the status bar")
      .toBeGreaterThanOrEqual(inset);
  });

  test("says what is on the stage rather than which tab you are on", async ({ page }) => {
    test.slow(); // three scenes, two languages
    /*
     * M12, then w3-polish ph-toolname (2026-12-10). At 360 the bar said
     * "Unsaved metr…", then the one word "Unsaved", which read as a warning
     * about a problem that does not exist. It names the tool now. In a long
     * locale, and at 360 even in English (the bar's left half is 99 px there:
     * "Metronome" at the heading's 19 px is 74, and Save's tap box is 44), the
     * name ellipsizes, so it carries its whole self in `title`, and it never
     * pushes the right half of the bar off the screen. At 412 it is whole.
     */
    await openShot(page, "metronome", { width: 412, height: 915 });
    const name = page.locator(".preset-save-area .preset-active-name");
    const word = (await name.textContent())?.trim() ?? "";
    if (IN_ENGLISH) expect(word, "the bar names the tool").toBe("Metronome");
    expect(word, "the bar does not say Unsaved").not.toBe("Unsaved");
    expect(await isClipped(page, ".preset-save-area .preset-active-name"), "whole at 412").toBe(false);

    await openShot(page, "metronome", { width: 360, height: 800 });
    await expect(name).toHaveAttribute("title", word);
    await expectBarIntact(page, "metronome at 360");
    // w3-polish2 item 17: with the click's sound in "⋯" and the name at 16px
    // under 375, "Metronome" is whole at 360 in Ember and in Ivory's serif.
    // A long locale (Russian, below) may still ellipsize and keeps its title.
    if (IN_ENGLISH) {
      for (const theme of ["ember", "ivory"]) {
        await openShot(page, "metronome", { width: 360, height: 800 }, theme);
        // Ivory's Ask and body set as Windows sets them (int2: cut there only).
        await widenIvory(page);
        expect(await page.$(".main-header .header-sound-wrap"), "the sound chip is on the phone's bar").toBeNull();
        expect(await isClipped(page, ".preset-save-area .preset-active-name"), `"Metronome" is cut at 360 in ${theme}`).toBe(false);
        await expectBarIntact(page, `metronome at 360 in ${theme}`);
      }
      await openShot(page, "metronome", { width: 360, height: 800 });
    }

    if (IN_ENGLISH) {
      await openTool(page, "drill");
      await expect(name).toHaveText("Drill");
    }

    // Russian: "Метроном" and the long "Темповая тренировка".
    await openShot(page, "metronome", { width: 360, height: 800 }, "ember", { lng: "ru" });
    await expect(name).toHaveText("Метроном");
    await expect(name).toHaveAttribute("title", "Метроном");
    await expectBarIntact(page, "ru metronome at 360");
    await openTool(page, "drill");
    await expect(name).toHaveAttribute("title", "Темповая тренировка");
    await expectBarIntact(page, "ru drill at 360");
  });

  test("gives the routine's name the room the badge and the caption took", async ({ page }) => {
    /*
     * M12. The setlist tab at 360 read `D  [SETLIST]  No changes`: the name
     * cut to its initial, a badge repeating the lit tab, and a caption saying
     * nothing had happened. Both of the last two are gone on a phone.
     */
    await openSetlist(page, { width: 360, height: 800 });

    const name = await page.waitForSelector(".setlist-save-area .preset-active-name");
    await expectWholeName(page, ".setlist-save-area .preset-active-name", "the setlist's name");
    expect((await name.textContent())?.trim()).toBe("Daily routine");
    expect(await isClipped(page, ".setlist-save-area .preset-active-name")).toBe(false);

    expect(
      await page.$(".setlist-save-area .setlist-badge:visible"),
      "the SETLIST badge is still drawn",
    ).toBeNull();
    expect(
      await page.$(".setlist-save-area .preset-text-btn--save:visible"),
      'the bar still says "No changes" when there is nothing to save',
    ).toBeNull();
  });

  test("keeps five tabs in the same places on a tool (w3-polish2 item 7)", async ({ page }) => {
    // The library and Zen used to join the bar inside a tool, which squeezed
    // it and moved Settings about 90px under the thumb. They are in "⋯" now.
    await openShot(page, "phone-today-returning", { width: 360, height: 800 });
    const tabs = () =>
      page.$$eval(".mobile-tabs > *", (nodes) =>
        nodes.map((n) => ({ tab: n.getAttribute("data-tab"), x: Math.round(n.getBoundingClientRect().left) })),
      );
    const onToday = await tabs();
    await openShot(page, "metronome", { width: 360, height: 800 });
    const onTool = await tabs();
    expect(onTool.map((t) => t.tab)).toEqual(["today", "paths", "progress", "tools", "settings"]);
    expect(onTool, "the bar changed shape on a tool").toEqual(onToday);

    // And "⋯" carries them: Library (named by what it holds), Sound and Zen,
    // each a thumb tall, inside the screen.
    await page.click(".main-header .header-more-wrap > button");
    const rows = await page.$$eval(".header-more-menu .header-more-row", (nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { text: (n.textContent ?? "").trim(), h: r.height, right: r.right, vw: innerWidth };
      }),
    );
    if (IN_ENGLISH) {
      expect(rows.map((r) => r.text.replace(/^Sound\S+ ›$/, "Sound ›"))).toEqual(["LibraryPresets ›", "Sound ›", "Zen"]);
    }
    for (const r of rows) {
      expect(r.h, `${r.text} is not a thumb tall`).toBeGreaterThanOrEqual(44);
      expect(r.right, `${r.text} runs off the screen`).toBeLessThanOrEqual(r.vw);
    }
  });

  /*
   * A name longer than the bar, in the three locales whose words are longest
   * (M12). Whatever it is called, it ellipsises inside its own box; it never
   * pushes the volume control or the overflow off the bar.
   *
   * The name is user data, so it is written straight into the element rather
   * than typed through the rename flow: what is under test is the box it is
   * drawn in, and that box is the app's own.
   */
  const LONG_NAME = "Wednesday evening warm-up, then the slow blues in A minor";

  for (const locale of ["de", "ru", "ja"] as const) {
    for (const size of PHONES) {
      test(`keeps a long name in its own box at ${size.width}px in ${locale}`, async ({ page }) => {
        await openShot(page, "metronome", size);
        await switchLanguage(page, locale);

        // The placeholder first: it is the one string in this bar the locale
        // decides. On a phone it is the tool's name since w3-polish
        // (ph-toolname), "Metronom", "Метроном", "メトロノーム".
        const placeholder = await page.waitForSelector(
          ".preset-save-area .preset-active-name--tool",
        );
        expect((await placeholder.textContent())?.trim().length, "no placeholder").toBeGreaterThan(0);
        await expectBarIntact(page, `${locale} @ ${size.width}, placeholder`);

        await page.$eval(
          ".preset-save-area .preset-active-name",
          (el, text) => {
            el.textContent = text;
          },
          LONG_NAME,
        );
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );

        expect(
          await isClipped(page, ".preset-save-area .preset-active-name"),
          "a name too long for the bar is not being cut with an ellipsis",
        ).toBe(true);
        await expectBarIntact(page, `${locale} @ ${size.width}, long name`);
      });
    }
  }
});

/**
 * The setlist tab with a routine on it — the library sheet, then its row.
 *
 * The sheet is left open: it covers the stage, never the bar above it, and
 * the tab that opened it is under the sheet's own layer, so pressing that tab
 * again is a click the sheet intercepts.
 */
async function openSetlist(page: Page, size: { width: number; height: number }) {
  await openShot(page, "metronome", size);
  await openTool(page, "setlist");
  await openPhoneLibrary(page);
  await page.waitForSelector(".sheet--library");
  await page.click(".preset-sidebar-item.setlist-item");
  await page.waitForSelector(".setlist-paragraph");
}

/** Is this element's text being cut off with an ellipsis? */
/**
 * The name is drawn whole: its box is as wide as its own words, and that is
 * more than an initial.
 *
 * These asked for "wider than 80 px", which was the old face's width for
 * these two names and no more than that: when Ember's headings moved to a
 * condensed face (mvp-theme-stage) "Daily routine" became 67 px wide, whole
 * and unclipped, and failed. What was ever meant is the name, not a number.
 */
async function expectWholeName(page: Page, selector: string, what: string) {
  const m = await page.$eval(selector, (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      box: el.getBoundingClientRect().width,
      words: range.getBoundingClientRect().width,
      text: (el.textContent ?? "").trim(),
    };
  });
  expect(m.text.length, `${what} is empty`).toBeGreaterThan(3);
  expect(m.words, `${what} has no width`).toBeGreaterThan(40);
  expect(m.box, `${what} is squeezed: ${Math.round(m.box)}px for ${Math.round(m.words)}px of words`).toBeGreaterThanOrEqual(m.words - 1);
}

async function isClipped(page: Page, selector: string) {
  return page.$eval(selector, (el) => el.scrollWidth > el.clientWidth + 1);
}

/**
 * Nothing in the bar's right-hand half has been pushed off the screen, and
 * the left half has not run into it. This is the failure the name is allowed
 * to prevent by ellipsising, and the one it must never cause.
 */
async function expectBarIntact(page: Page, where: string) {
  const measured = await page.evaluate(() => {
    const bar = document.querySelector(".main-header")!.getBoundingClientRect();
    const actions = [...document.querySelectorAll(".main-header .header-actions > *")].map((n) => {
      const r = n.getBoundingClientRect();
      return { left: r.left, right: r.right, what: (n.getAttribute("class") || n.tagName).slice(0, 40) };
    });
    const nameEl = document.querySelector(".main-header .preset-active-name");
    const name = nameEl ? nameEl.getBoundingClientRect().right : null;
    return { bar: { left: bar.left, right: bar.right }, actions, name, vw: window.innerWidth };
  });

  expect(measured.actions.length, `${where}: nothing in the bar's right half`).toBeGreaterThan(1);
  for (const control of measured.actions) {
    expect(
      Math.round(control.right),
      `${where}: "${control.what}" ends at ${Math.round(control.right)}, past the screen's ${measured.vw}`,
    ).toBeLessThanOrEqual(measured.vw);
    expect(
      Math.round(control.left),
      `${where}: "${control.what}" starts at ${Math.round(control.left)}, off the left of the bar`,
    ).toBeGreaterThanOrEqual(Math.round(measured.bar.left) - 1);
  }
  if (measured.name !== null) {
    const leftmost = Math.min(...measured.actions.map((c) => c.left));
    expect(
      Math.round(measured.name),
      `${where}: the name reaches ${Math.round(measured.name)}, over the first chip at ${Math.round(leftmost)}`,
    ).toBeLessThanOrEqual(Math.round(leftmost) + 1);
  }
}

/** The tool's library on a phone: "⋯", then Library (w3-polish2 item 7). */
async function openPhoneLibrary(page: Page) {
  await page.click(".main-header .header-more-wrap > button");
  await page.click(".header-more-menu .header-more-library");
}
