/*
 * Listen first (card #28): Watch with Sound on a Take's ready screen. The
 * Sound switch sits beside Watch and fits; Watch plays one pass (a bar of
 * count-in, then the notes, lit from the engine's position) and stops by
 * itself, offering "Watch again"; nothing runs a Take meanwhile.
 *
 * `LISTEN_SHOTS=<dir>` also writes the two pictures the card asks for.
 */
import { test, expect } from "@playwright/test";
import { openShot, insideViewport, notHitTestable } from "./fits";

const SHOTS = process.env.LISTEN_SHOTS;

test("a Path exercise plays a reference in place and stops when its Take opens", async ({ page }) => {
  await openShot(page, "step-detail", { width: 1400, height: 900 });
  const row = page.locator(".session-exercise:has([data-testid^='play-'])").first();
  const hear = row.getByTestId(/^hear-/);
  await hear.click();
  await expect(hear).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("session-take")).toHaveCount(0);
  await row.getByTestId(/^play-/).click();
  await expect(page.getByTestId("session-take")).toHaveAttribute("data-phase", "ready");
  await expect(page.getByTestId("practice-watch")).toHaveAttribute("aria-pressed", "false");
});

test("a beginner who chose Just play can still rehearse with the reference", async ({ page }) => {
  await openShot(page, "session-ungraded-ready", { width: 1400, height: 900 });
  const guide = page.getByTestId("coach-play-along");
  await expect(guide).toHaveText("Play along");
  await guide.click();
  await expect(guide).toContainText("Stop play-along");
  await expect(page.getByTestId("session-take")).toHaveAttribute("data-phase", "ready");
});

for (const size of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
  test(`a beginner can rehearse with the reference and then start an independent Take at ${size.width}px`, async ({ page }) => {
    await openShot(page, "session-neck-fingers", size);
    const guide = page.getByTestId("coach-play-along");
    await guide.click();
    await expect(guide).toContainText("Stop play-along");
    await expect(page.getByTestId("session-take")).toHaveAttribute("data-phase", "ready");
    await expect(page.getByTestId("session-listen-note")).toBeVisible();
    await page.getByTestId("session-big").click();
    await expect(page.getByTestId("session-take")).toHaveAttribute("data-phase", "playing", { timeout: 10_000 });
    await expect(guide).toHaveCount(0);
    await expect(page.getByTestId("session-listen-note")).toHaveCount(0);
  });
}

for (const size of [
  { width: 1400, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`Watch with Sound plays one pass and stops by itself, at ${size.width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await openShot(page, "session-neck-sweep", size);
    await page.waitForTimeout(1600);
    const watch = page.locator('[data-testid="practice-watch"]');
    const sound = page.locator('[data-testid="practice-sound"]');
    // Sound opens a menu (w3-setup E2); its check item holds the notes-aloud state.
    await expect(sound).toHaveAttribute("aria-haspopup", "menu");
    await sound.click();
    await expect(page.getByTestId("practice-notes-aloud")).toHaveAttribute("aria-checked", "true");
    await insideViewport(page, '[data-testid="practice-sound-menu"]', `Sound menu at ${size.width}px`, size);
    // Every row can be pressed: nothing (the neck's slot, the map) clips or covers it.
    expect(await notHitTestable(page, '[data-testid="practice-sound-menu"] [role^="menuitem"]')).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("practice-sound-menu")).toHaveCount(0);
    await expect(watch).toHaveAttribute("data-sound", "");
    await insideViewport(page, '[data-testid="practice-sound"]', `Sound at ${size.width}px`, size);
    expect(await notHitTestable(page, '[data-testid="practice-sound"]')).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ready-watch-sound-${size.width}.png` });

    const now = () => page.evaluate(() => {
      const note = window.__NECK__?.current?.getSnapshot().notes.find(n => n.kind === "now");
      return note ? [note.string, note.fret].join("/") : null;
    });
    const first = await now();
    expect(first).toBeTruthy();
    await watch.click();
    await expect(watch).toHaveAttribute("aria-pressed", "true");
    // Past the count-in: a note is NOW, the dots count, and it is still the ready screen.
    await expect(page.locator('[data-testid="practice-beats"] i[data-on]')).toHaveCount(1, { timeout: 5000 });
    // The sweep has moved from its first note; this follows playback even on a busy host.
    await expect.poll(async () => (await now()) ?? first, { timeout: 15_000 }).not.toBe(first);
    await expect(watch).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-testid="session-live"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready");
    // The input line says the app is playing it, not "Play a note to check."
    await expect(page.locator('[data-testid="session-listen-note"]')).toContainText("Playing it for you");
    await expect(page.locator('[data-testid="session-input-on"]')).toHaveCount(0);
    // Start take stays pressable while it plays: it stops the demo, then starts the Take.
    await expect(page.locator('[data-testid="session-big"]')).toBeEnabled();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mid-listen-${size.width}.png` });

    // One pass, then it stops itself and offers it again.
    await expect(watch).toHaveAttribute("aria-pressed", "false", { timeout: 40_000 });
    await expect(watch).toContainText("Watch again");
    await expect(page.locator('[data-testid="session-listen-note"]')).toHaveCount(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/after-listen-${size.width}.png` });
    await expect(page.locator('[data-testid="practice-now-tag"]')).toBeVisible();
    await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready");
  });
}

test("Start take during the demo stops it and starts the Take", async ({ page }) => {
  await openShot(page, "session-neck-sweep", { width: 1400, height: 900 });
  const watch = page.locator('[data-testid="practice-watch"]');
  await watch.click();
  await expect(watch).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="session-big"]').click();
  await expect(page.locator('[data-testid="session-live"]')).toBeVisible({ timeout: 10_000 });
  await expect(watch).toHaveCount(0);
});

test("Sound off: Watch is the silent preview again, and loops until stopped", async ({ page }) => {
  await openShot(page, "session-neck-sweep", { width: 1400, height: 900 });
  const sound = page.locator('[data-testid="practice-sound"]');
  await sound.click();
  const aloud = page.getByTestId("practice-notes-aloud");
  await aloud.click();
  await expect(aloud).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("practice-sound-menu")).toHaveCount(0);
  const watch = page.locator('[data-testid="practice-watch"]');
  await expect(watch).not.toHaveAttribute("data-sound", "");
  await watch.click();
  await expect(watch).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid="practice-beats"] i[data-on]')).toHaveCount(1, { timeout: 3000 });
  await watch.click();
  await expect(watch).toHaveAttribute("aria-pressed", "false");
});
