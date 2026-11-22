import { test, expect, type Page } from "@playwright/test";
import { openShot, insideViewport, noSidewaysScroll, settleAnimations, notHitTestable, MOBILE_URL } from "./fits";

/**
 * "Make this my finisher" (leg c5a1b): the accent-tonal button under Jam's
 * stage while the band is stopped (mock 09), its receipt in its place with
 * Undo; the same by a typed command in Ask (a proposal, then the press); and
 * Today's twenty-minute plan ending on the jam. Ember, English and German.
 * Pictures only when `YAMES_SHOT_DIR` names a folder.
 */
test.slow();

const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

async function stop(page: Page) {
  await expect(page.locator(".transport-play.playing")).toHaveCount(1);
  await page.locator(".transport-play").first().click();
  await expect(page.locator(".transport-play.playing")).toHaveCount(0);
}

const SIZES = { "1440": { width: 1440, height: 900 }, "1024": { width: 1024, height: 768 } } as const;

for (const [lng, size] of [
  ["en", "1440"],
  ["de", "1024"],
] as const) {
  test(`Jam's "Make this my finisher": stopped only, one press, its receipt and Undo (${lng}, ${size})`, async ({ page }) => {
    await openShot(page, "jam", SIZES[size], "ember", { lng });
    // Nothing while the band plays.
    await expect(page.getByTestId("jam-finisher")).toHaveCount(0);
    await stop(page);
    const make = page.getByTestId("jam-finisher-make");
    await expect(make).toBeVisible();
    if (lng === "en") await expect(make).toHaveText("Make this my finisher");
    await insideViewport(page, "[data-testid=jam-finisher-make]", `the finisher button (${lng})`, SIZES[size]);
    expect(await notHitTestable(page, "[data-testid=jam-finisher-make]")).toEqual([]);
    await noSidewaysScroll(page, `the finisher button (${lng})`);
    await settleAnimations(page);
    await shot(page, `ember-jam-finisher-${lng}-${size}`);

    await make.click();
    const receipt = page.getByTestId("jam-finisher-receipt");
    await expect(receipt).toBeVisible();
    if (lng === "en") await expect(receipt).toContainText("Slow blues in A is today's finisher");
    const undo = page.getByTestId("jam-finisher-undo");
    await expect(undo).toBeVisible();
    await expect(make).toHaveCount(0);
    await insideViewport(page, "[data-testid=jam-finisher-receipt]", `the receipt (${lng})`, SIZES[size]);
    const box = await receipt.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const row = el.closest(".tool-coach")!.getBoundingClientRect();
      return { left: r.left, right: r.right, rowLeft: row.left, rowRight: row.right };
    });
    expect(box.left).toBeGreaterThanOrEqual(box.rowLeft - 0.5);
    expect(box.right).toBeLessThanOrEqual(box.rowRight + 0.5);
    await noSidewaysScroll(page, `the receipt (${lng})`);
    await settleAnimations(page);
    await shot(page, `ember-jam-finisher-receipt-${lng}-${size}`);

    await undo.click();
    if (lng === "en") await expect(receipt).toContainText("Today's finisher is back as it was.");
    await expect(undo).toHaveCount(0);
    // Gone when the band plays again.
    await page.locator(".transport-play").first().click();
    await expect(page.getByTestId("jam-finisher")).toHaveCount(0);
  });
}

test("Ask: a typed \"make this my finisher\" is a proposal; its press stores it", async ({ page }) => {
  await openShot(page, "jam", SIZES["1440"], "ember", { lng: "en" });
  await stop(page);
  await page.locator(".rail-footer .rail-action").first().click();
  await expect(page.locator(".ask-panel")).toBeVisible();
  await page.locator(".ask-panel [data-testid=ask-input]").fill("make this my finisher");
  await page.locator(".ask-panel [data-testid=ask-send]").click();
  await expect(page.locator(".ask-panel")).toContainText("Make Slow blues in A today's finisher");
  // Nothing stored before the press: the Jam row still offers the button.
  await expect(page.getByTestId("jam-finisher-make")).toBeVisible();
  await settleAnimations(page);
  await noSidewaysScroll(page, "the finisher's proposal");
  await shot(page, "ember-ask-finisher-proposal");
});

for (const lng of ["en", "de"] as const) {
  test(`Today at twenty minutes ends on the jam made today's finisher (${lng})`, async ({ page }) => {
    await openShot(page, "today-finisher", SIZES["1440"], "ember", { lng });
    const plan = page.locator('[data-testid="today-plan"]');
    await expect(plan).toHaveCount(1);
    const rows = plan.locator(".session-plan-item");
    const last = rows.last();
    await expect(last).toHaveAttribute("data-role", "finisher");
    await expect(last).toContainText("Slow blues in A");
    if (lng === "en") await expect(last).toContainText("not graded");
    await last.scrollIntoViewIfNeeded();
    await settleAnimations(page);
    await noSidewaysScroll(page, `today-finisher (${lng})`);
    await shot(page, `ember-today-finisher-${lng}`);
  });

  // c5a1bb (review M1 / M2): a plan with no finisher says so under the plan, inside the window.
  test(`Today at fifteen minutes says the finisher comes at twenty (${lng})`, async ({ page }) => {
    await openShot(page, "today-finisher-short", SIZES["1440"], "ember", { lng });
    const plan = page.locator('[data-testid="today-plan"]');
    await expect(plan).toHaveCount(1);
    await expect(plan.locator('.session-plan-item[data-role="finisher"]')).toHaveCount(0);
    const note = page.getByTestId("today-finisher-left-out");
    await expect(note).toHaveCount(1);
    await expect(note).toContainText("Slow blues in A");
    await expect(note).toContainText("20");
    await note.scrollIntoViewIfNeeded();
    await insideViewport(page, "[data-testid=today-finisher-left-out]", `the finisher's note (${lng})`, SIZES["1440"]);
    await settleAnimations(page);
    await noSidewaysScroll(page, `today-finisher-short (${lng})`);
    await shot(page, `ember-today-finisher-short-${lng}`);
  });

  test(`Today at twenty minutes not ending with the band keeps its end and says the finisher isn't in it (${lng})`, async ({ page }) => {
    await openShot(page, "today-finisher-noslot", SIZES["1440"], "ember", { lng });
    const plan = page.locator('[data-testid="today-plan"]');
    await expect(plan).toHaveCount(1);
    await expect(plan.locator('.session-plan-item[data-role="finisher"]')).toHaveCount(0);
    const note = page.getByTestId("today-finisher-left-out");
    await expect(note).toHaveCount(1);
    await expect(note).toContainText("Slow blues in A");
    await note.scrollIntoViewIfNeeded();
    await insideViewport(page, "[data-testid=today-finisher-left-out]", `the finisher's note, no slot (${lng})`, SIZES["1440"]);
    await noSidewaysScroll(page, `today-finisher-noslot (${lng})`);
    await shot(page, `ember-today-finisher-noslot-${lng}`);
  });

  // c5a1bc (review H1): at fifteen, when twenty would not end with the band either, no "choose 20".
  test(`Today at fifteen minutes, twenty without the band's slot, promises nothing (${lng})`, async ({ page }) => {
    await openShot(page, "today-finisher-short-noslot", SIZES["1440"], "ember", { lng });
    const plan = page.locator('[data-testid="today-plan"]');
    await expect(plan).toHaveCount(1);
    await expect(plan.locator('.session-plan-item[data-role="finisher"]')).toHaveCount(0);
    const note = page.getByTestId("today-finisher-left-out");
    await expect(note).toHaveCount(1);
    await expect(note).toContainText("Slow blues in A");
    await expect(note).not.toContainText("20");
    await note.scrollIntoViewIfNeeded();
    await insideViewport(page, "[data-testid=today-finisher-left-out]", `the finisher's note, fifteen, no slot (${lng})`, SIZES["1440"]);
    await noSidewaysScroll(page, `today-finisher-short-noslot (${lng})`);
    await shot(page, `ember-today-finisher-short-noslot-${lng}`);
  });
}

/**
 * fin1: "Remove from today" on today's finisher's row. One press: the plan is
 * the planner's own again and the receipt says so, with Undo, inside the
 * window; Undo: the row is back.
 */
async function removeAndUndo(page: Page, lng: string, size: { width: number; height: number }, name: string) {
  const plan = page.locator('[data-testid="today-plan"]');
  await expect(plan).toHaveCount(1);
  const finisherRow = plan.locator('.session-plan-item[data-role="finisher"]');
  await expect(finisherRow).toHaveCount(1);
  const remove = plan.locator('[data-testid^="today-finisher-remove-"]');
  await expect(remove).toHaveCount(1);
  if (lng === "en") await expect(remove).toHaveText("Remove from today");
  await remove.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await insideViewport(page, '[data-testid^="today-finisher-remove-"]', `Remove from today (${name})`, size);
  expect(await notHitTestable(page, '[data-testid^="today-finisher-remove-"]')).toEqual([]);
  // Beside the row, inside the plan's column, and the row's words are not cut by it.
  const fit = await remove.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const li = el.closest("li")!.getBoundingClientRect();
    const title = el.closest("li")!.querySelector(".session-plan-title")!;
    return { left: b.left, right: b.right, liLeft: li.left, liRight: li.right, titleCut: title.scrollWidth > title.clientWidth + 1 };
  });
  expect(fit.left).toBeGreaterThanOrEqual(fit.liLeft - 0.5);
  expect(fit.right).toBeLessThanOrEqual(fit.liRight + 0.5);
  expect(fit.titleCut).toBe(false);
  await noSidewaysScroll(page, `Today's finisher with Remove (${name})`);
  await shot(page, `ember-today-finisher-remove-${name}`);

  await remove.click();
  const receipt = page.getByTestId("today-finisher-removed");
  await expect(receipt).toBeVisible();
  if (lng === "en") await expect(receipt).toContainText("Removed Slow blues in A from today's Session. The jam itself is kept.");
  await expect(receipt).not.toContainText(/delet|lösch/i);
  // The plan is the planner's own again: no finisher row.
  await expect(finisherRow).toHaveCount(0);
  const undo = page.getByTestId("today-finisher-remove-undo");
  await expect(undo).toBeVisible();
  await receipt.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await insideViewport(page, "[data-testid=today-finisher-removed]", `the receipt (${name})`, size);
  expect(await notHitTestable(page, "[data-testid=today-finisher-remove-undo]")).toEqual([]);
  await noSidewaysScroll(page, `the receipt (${name})`);
  await shot(page, `ember-today-finisher-removed-${name}`);

  await undo.click();
  await expect(finisherRow).toHaveCount(1);
  await expect(undo).toHaveCount(0);
  await expect(plan.locator('[data-testid^="today-finisher-remove-"]')).toHaveCount(1);
  await finisherRow.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await noSidewaysScroll(page, `after Undo (${name})`);
  await shot(page, `ember-today-finisher-undone-${name}`);
}

for (const lng of ["en", "de"] as const) {
  test(`Today's finisher: Remove from today, its receipt with Undo, and Undo (${lng}, 1440)`, async ({ page }) => {
    await openShot(page, "today-finisher", SIZES["1440"], "ember", { lng });
    await removeAndUndo(page, lng, SIZES["1440"], `${lng}-1440`);
  });

  test(`Today's finisher stored with no place in the plan: Remove beside the note (${lng})`, async ({ page }) => {
    await openShot(page, "today-finisher-short", SIZES["1440"], "ember", { lng });
    const note = page.getByTestId("today-finisher-left-out");
    const remove = page.getByTestId("today-finisher-remove-note");
    await expect(remove).toBeVisible();
    await note.scrollIntoViewIfNeeded();
    await settleAnimations(page);
    await insideViewport(page, "[data-testid=today-finisher-remove-note]", `Remove beside the note (${lng})`, SIZES["1440"]);
    await remove.click();
    await expect(note).toHaveCount(0);
    await expect(page.getByTestId("today-finisher-removed")).toBeVisible();
    await page.getByTestId("today-finisher-remove-undo").click();
    await expect(page.getByTestId("today-finisher-left-out")).toHaveCount(1);
    await settleAnimations(page);
    await shot(page, `ember-today-finisher-short-undone-${lng}`);
  });
}

test.describe("Today's finisher on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const lng of ["en", "de"] as const) {
    test(`Remove from today, its receipt with Undo, and Undo at 360x800 (${lng})`, async ({ page }) => {
      const size = { width: 360, height: 800 };
      await openShot(page, "phone-today-finisher", size, "ember", { lng });
      await removeAndUndo(page, lng, size, `${lng}-phone`);
    });
  }
});
