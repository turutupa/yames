// Moves a player makes on many journeys, written once. Each waits on what the
// screen says, never on a fixed time.

/** The visible buttons' labels (aria-label | text). */
async function labels(d) {
  return (await d.buttons().catch(() => [])).map((b) => b.replace(/ \(disabled\)$/, ""));
}
// A button's text may carry its key on a second line ("Skip this\nN"): match its first line.
const has = (list, re) => list.some((b) => b.split(" | ").some((part) => re.test(part.trim().split("\n")[0].trim())));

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
      await d.clickText(/^Skip(\n|$)|^Next: /);
      continue;
    }
    if (has(b, /^(Move on|Next: .+)$/)) {
      await d.clickText(/^(Move on|Next: [^\n]+)(\n|$)/);
      continue;
    }
    if (has(b, /^Finish the Session$/)) return "finish";
    if (has(b, /^Skip this$/)) {
      await d.clickText(/^Skip this(\n|$)/);
      continue;
    }
    // Something is still drawing; the settle above waited for a still page.
  }
  return "stuck";
}

/**
 * "Yesterday": a returning player's first Session (placement), one good Take,
 * then Exit and Close. Two steps in the journey's report. Leaves the app closed.
 */
export async function placementYesterday(J, w) {
  let ok = false;
  await J.step("yesterday-placement", {
    press: "Launch on a fresh returning profile; Today, 5 minutes, Start; one good Take at the bottom of the climb; Exit; Close",
    expect: "The first Session is placement; the Take passes and is kept",
  }, async (s) => {
    const d = await w.launch();
    await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});
    await d.clickText(/^5$/);
    await d.clickText(/^Start(\n|$)/);
    await d.waitText(/Start take, \d+ BPM/, 30000);
    const here = await w.exerciseHere();
    if (!here) throw new Error("no shipped Exercise on the first Take screen");
    const t0 = Date.now() - 1000;
    const r = await w.playGood(here.exercise, { journey: J });
    const row = w.takesSince(t0).at(-1);
    s.keep("take", row && { path: row.path_id, exercise: row.exercise_id, bpm: row.bpm, passed: row.passed, role: row.facts?.role });
    ok = s.check("the placement Take passes", row?.passed === 1, `${r.text.split("\n").slice(0, 3).join(" / ")}`);
    await d.leaveSession();
    await d.waitText(/How long have you got/, 20000);
    await w.quit();
    J.placement = { path: here.path, exercise: here.exercise, bpm: r.bpm };
  });
  return ok;
}

/**
 * Settings is one scrolling page of sections. Scroll the section whose
 * heading matches `re` to the top of the view; returns the heading's text.
 */
export async function scrollToSection(d, re) {
  return d.exec(
    `const re = new RegExp(arguments[0], arguments[1]);
     // The section's title: the first element (outside the rail and Ask) whose own text is the title.
     const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
     const h = [...document.querySelectorAll('body *')].find((el) => el.getBoundingClientRect().height > 0
       && !el.closest('nav, aside, [data-testid="ask-panel"], button') && re.test(own(el)));
     if (!h) return null;
     h.scrollIntoView({ block: 'start' });
     return own(h);`,
    [re.source, re.flags],
  );
}

/** The Settings page's sections, in the order SettingsView draws them (MainWindow's SettingsTimeline). */
export const SETTINGS_SECTIONS = ["General", "Practice", "Devices", "Practice Coach", "Appearance", "Tools", "Songs", "Widget", "Hotkeys", "Support", "About"];
export async function settingsSections() {
  return SETTINGS_SECTIONS;
}

/** Open a tool from the Tools page by its card (the card's title). */
export async function openTool(d, w, name) {
  await d.clickText(/^Tools$/);
  await d.waitText(/Use them any time/, 10000);
  const ok = await d.exec(
    `const name = arguments[0];
     const title = [...document.querySelectorAll('body *')].find((el) => el.childElementCount === 0 && el.textContent.trim() === name
       && el.getBoundingClientRect().height > 0 && !el.closest('nav, aside, [data-testid="ask-panel"]'));
     const card = title && (title.closest('button, a, [role=button], [role=link]') ?? title);
     if (!card) return false;
     card.click();
     return true;`,
    [name],
  );
  if (!ok) throw new Error(`no ${name} card on Tools`);
  await w.settle();
}

// ---------------------------------------------------------------------------
// Ask
// ---------------------------------------------------------------------------

export const askOpen = (d) => d.exec(`return !!document.querySelector('[data-testid="ask-panel"]')`).catch(() => false);

/** Open Ask the way a player does: the rail's "Ask the coach", or the bar's "Ask". */
export async function openAsk(d) {
  if (await askOpen(d)) return;
  // The rail's button is labelled "Ask the coach — Ready" (its state after the dash).
  await d.clickText(/^Ask the coach|^Ask$/, { timeoutMs: 10000 });
  if (!(await d.waitFor(`return !!document.querySelector('[data-testid="ask-panel"]')`, 10000))) throw new Error("Ask did not open");
}

export async function closeAsk(d) {
  if (!(await askOpen(d))) return;
  await d.clickTestId("ask-close");
  await d.waitFor(`return !document.querySelector('[data-testid="ask-panel"]')`, 5000);
}

/** Press a button inside the Ask panel by its text (a chip, an offer's verb). */
export async function clickInAsk(d, re, timeoutMs = 8000) {
  return d.clickText(re, { timeoutMs, selector: '[data-testid="ask-panel"] button' });
}

/** The thread's text. */
export const askThread = (d) => d.exec(`return document.querySelector('[data-testid="ask-thread"]')?.innerText ?? ''`).catch(() => "");

/**
 * Type a line into Ask and send it, as a player does; wait for the answer and
 * return what the thread gained (the question and its answer).
 */
export async function askType(d, w, line) {
  const before = await askThread(d);
  const ok = await d.exec(
    `const el = document.querySelector('[data-testid="ask-input"]'); if (!el) return false;
     el.focus();
     const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
     Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, arguments[0]);
     el.dispatchEvent(new Event('input', { bubbles: true }));
     return true;`,
    [line],
  );
  if (!ok) throw new Error("no Ask input on screen");
  await d.clickTestId("ask-send");
  // The answer is in when the thread holds more than the question (or the screen moved on).
  await d.waitFor(
    `const t = document.querySelector('[data-testid="ask-thread"]')?.innerText ?? '';
     return t.length > ${before.length} + ${line.length} + 4 || !document.querySelector('[data-testid="ask-panel"]');`,
    15000,
  );
  await w.settle(5000);
  const after = await askThread(d);
  return after.startsWith(before) ? after.slice(before.length).trim() : after.trim();
}

/** Skip whatever is left and finish: returns the recap's text. */
export async function finishSession(d, w, { maxMoves = 16 } = {}) {
  for (let i = 0; i < maxMoves; i++) {
    const text = await w.settle(4000);
    if (/SESSION DONE/i.test(text)) return text;
    const b = await labels(d);
    if (has(b, /^Finish the Session$/)) {
      await d.clickText(/^Finish the Session(\n|$)/);
      continue;
    }
    if (has(b, /^(Move on|Next: .+)$/)) {
      await d.clickText(/^(Move on|Next: [^\n]+)(\n|$)/);
      continue;
    }
    if (has(b, /^Skip this$/)) {
      await d.clickText(/^Skip this(\n|$)/);
      continue;
    }
    if (has(b, /^Skip$/)) {
      await d.clickText(/^Skip(\n|$)/);
      continue;
    }
  }
  const text = await d.text();
  throw new Error(`could not reach the recap; buttons: ${(await labels(d)).join(" ; ").slice(0, 600)}\n${text.slice(0, 600)}`);
}
