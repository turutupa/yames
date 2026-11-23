// Moves a player makes on many journeys, written once. Each waits on what the
// screen says, never on a fixed time.

/** The visible buttons' labels (aria-label | text). */
async function labels(d) {
  return (await d.buttons().catch(() => [])).map((b) => b.replace(/ \(disabled\)$/, ""));
}
const has = (list, re) => list.some((b) => b.split(" | ").some((part) => re.test(part.trim())));

/** Wait until the Session screen is up (its Exit). */
export async function inSession(d, timeoutMs = 30000) {
  const ok = await d.waitFor(`return !!document.querySelector('[data-testid="session-exit"]')`, timeoutMs);
  if (!ok) throw new Error("the Session screen did not open");
}

const TIMED_START = /^Start (warm-up|the jam|the finisher|the ramp|your turn)/;

/**
 * From wherever the Session is, move on until a Take's ready screen ("take"),
 * the recap ("recap") or a screen with Finish the Session ("finish").
 * Timed blocks are skipped; a result is moved on from.
 */
export async function nextTakeOrRecap(d, w, { maxMoves = 12 } = {}) {
  for (let i = 0; i < maxMoves; i++) {
    await w.settle(4000);
    const text = await d.text();
    const b = await labels(d);
    if (/SESSION DONE/i.test(text)) return "recap";
    if (has(b, /^Start(?: take)?, \d+ BPM/) || has(b, /^Just play$/)) return "take";
    if (has(b, TIMED_START) || /not graded/i.test(text) && has(b, /^Skip$/)) {
      await d.clickText(/^Skip$|^Next: /);
      continue;
    }
    if (has(b, /^(Move on|Next: .+)$/)) {
      await d.clickText(/^(Move on|Next: .+)$/);
      continue;
    }
    if (has(b, /^Finish the Session$/)) return "finish";
    if (has(b, /^Skip this$/)) {
      await d.clickText(/^Skip this$/);
      continue;
    }
    // Something is still drawing; the settle above waited for a still page.
  }
  return "stuck";
}

/** Skip whatever is left and finish: returns the recap's text. */
export async function finishSession(d, w, { maxMoves = 16 } = {}) {
  for (let i = 0; i < maxMoves; i++) {
    const text = await w.settle(4000);
    if (/SESSION DONE/i.test(text)) return text;
    const b = await labels(d);
    if (has(b, /^Finish the Session$/)) {
      await d.clickText(/^Finish the Session$/);
      continue;
    }
    if (has(b, /^(Move on|Next: .+)$/)) {
      await d.clickText(/^(Move on|Next: .+)$/);
      continue;
    }
    if (has(b, /^Skip this$/)) {
      await d.clickText(/^Skip this$/);
      continue;
    }
    if (has(b, /^Skip$/)) {
      await d.clickText(/^Skip$/);
      continue;
    }
  }
  const text = await d.text();
  throw new Error(`could not reach the recap; buttons: ${(await labels(d)).join(" ; ").slice(0, 600)}\n${text.slice(0, 600)}`);
}
