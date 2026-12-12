// Moves a player makes on many journeys, written once. Each waits on what the
// screen says, never on a fixed time.

/** The visible buttons' labels (aria-label | text). */
async function labels(d) {
  return (await d.buttons().catch(() => [])).map((b) => b.replace(/ \(disabled\)$/, ""));
}
// A button's text may carry its key on a second line ("Stop\nK"): match its first line.
const has = (list, re) => list.some((b) => b.split(" | ").some((part) => re.test(part.trim().split("\n")[0].trim())));

/**
 * Press the transport cluster's Next (its second slot, on a ready screen, a
 * timed step or a result): "session-skip", "session-move-on", or "session-big"
 * when Next is the accented action. Throws when there is none.
 */
export async function clickNext(d, timeoutMs = 10000) {
  const ok = await d.waitFor(`
    const live = (el) => el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
    let el = document.querySelector('[data-testid="session-skip"]');
    if (!live(el)) el = document.querySelector('[data-testid="session-move-on"]');
    // The kicker is drawn upper-case (innerText reads "NEXT"), with its key hints after it.
    if (!live(el)) { const big = document.querySelector('[data-testid="session-big"]'); el = big && /^next\\b/i.test((big.innerText || '').trim()) ? big : null; }
    // A running warm-up: "Next: <title> →" on the cluster's note line.
    if (!live(el)) el = document.querySelector('[data-testid="session-next-link"]');
    if (!live(el)) return false;
    el.click();
    return true;`, timeoutMs);
  if (!ok) throw new Error("no Next button (session-skip / session-move-on / session-big) to press");
}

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
    if (has(b, /^Start take/) || has(b, /^Just play$/)) return "take";
    if (has(b, TIMED_START) || has(b, /^Next$/)) {
      await clickNext(d);
      continue;
    }
    if (has(b, /^Next: .+$/)) {
      await d.clickText(/^Next: [^\n]+(\n|$)/);
      continue;
    }
    if (has(b, /^Finish the Session$/)) return "finish";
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
    await d.waitText(/Start take/, 30000);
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
// One number, one source (findings 2, 3, 6)
// ---------------------------------------------------------------------------

/**
 * A result screen's numbers by where they sit, in any language: the big
 * number and its metric (`session-moved`), the fact line by kind
 * (`coach-fact[data-kind]`), the coach's note's sentences, the bar strip's
 * cells (state, held) and its label.
 */
export async function resultNumbers(d) {
  return d.exec(`
    const root = document.querySelector('[data-testid="session-result"]') ?? document;
    const moved = root.querySelector('[data-testid="session-moved"]');
    const digits = (s) => (s ?? '').match(/\\d+/g)?.map(Number) ?? [];
    const facts = {};
    for (const f of root.querySelectorAll('.coach-fact')) facts[f.dataset.kind] = f.innerText.replace(/\\s+/g, ' ').trim();
    const note = [...root.querySelectorAll('.coach-note-head, .coach-note-line, .coach-note p')].map((p) => p.innerText.replace(/\\s+/g, ' ').trim()).filter(Boolean);
    const cells = [...root.querySelectorAll('.coach-bar')].map((c) => ({ n: Number(c.querySelector('span')?.innerText.replace(/\\D/g, '')), state: c.dataset.state, held: c.dataset.held !== undefined }));
    const kick = root.querySelector('.coach-bars-kick')?.innerText.replace(/\\s+/g, ' ').trim() ?? null;
    return {
      metric: moved?.dataset.metric ?? null,
      headline: digits(moved?.querySelector('.session-moved-value')?.innerText)[0] ?? null,
      headlineText: moved?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
      facts, note: [...new Set(note)], cells, kick,
    };
  `);
}

/** The extra-notes counts a note sentence states, by language ("1 extra note", "10 個", "3 notas de más"). */
export function extrasInSentence(text, lang = "en") {
  // The miss's lead says it as "notes I wasn't expecting" (finding 28's
  // review, item 1: without it the lead's count was never read).
  const re = {
    en: /(\d+) (?:extra notes?|notes? I wasn't expecting)/gi,
    es: /(\d+) notas? (?:de más|que no esperaba)/gi,
    ja: /(\d+)\s*個/g,
    it: /(\d+) note? (?:in più|che non mi aspettavo)/gi,
  }[lang] ?? /(\d+) (?:extra notes?|notes? I wasn't expecting)/gi;
  return [...String(text).matchAll(re)].map((m) => Number(m[1]));
}

/**
 * The scorer's window, from 1, when it is a stretch of the Take, and the extra
 * notes counted in it (its rate per four bars, back to a count: pass.rs
 * EXTRAS_PER_BARS), as `src/session/coachWords.ts` `judgedBars` /
 * `windowExtras` read them. Null when the window is the whole Take.
 */
export function judgedWindow(pass) {
  if (!pass || typeof pass.windowFromBar !== "number" || !(pass.windowBars >= 1)) return null;
  if (pass.windowFromBar === 0 && pass.windowBars >= pass.finishedBars) return null;
  const from = pass.windowFromBar + 1;
  const rate = pass.checks?.find((c) => c.metric === "extraNotes")?.measured;
  return { from, to: from + pass.windowBars - 1, extras: typeof rate === "number" ? Math.round((rate * pass.windowBars) / 4) : null };
}

/**
 * Findings 2 and 28's one right answer: one count of extra notes per stretch.
 * The headline (when it is the extra-notes number) is the count in the bars
 * the verdict judged when those are a stretch of the Take (named over it,
 * finding 28), else the Take's own count; the fact line gives the Take's own
 * count (`measures.extras` in the store); every count in the note is one of
 * the two, and in English says which ("in bars X to Y" / "in the whole Take").
 * `pass` is the stored `measures.pass`. Returns { ok, seen } for a check.
 */
export function extrasAgree(nums, extras, lang = "en", pass = null) {
  const win = judgedWindow(pass);
  const inWindow = win && win.extras !== null ? win.extras : extras;
  const seen = { store: extras, window: win, headline: nums.metric === "extraNotes" ? nums.headline : "(not the headline)" };
  const bad = [];
  if (nums.metric === "extraNotes" && nums.headline !== inWindow) bad.push(`headline ${nums.headline} vs ${inWindow}${win ? ` in bars ${win.from} to ${win.to}` : ""}`);
  const fact = nums.facts?.extras;
  if (fact) {
    const n = (fact.match(/\d+/g) ?? []).map(Number);
    seen.fact = fact;
    // "no extra notes" / "sin notas de más" carries no digit: right only when the count is 0.
    if (n.length ? !n.includes(extras) : extras !== 0) bad.push(`fact "${fact}"`);
  }
  const said = [];
  for (const l of nums.note) {
    for (const n of extrasInSentence(l, lang)) {
      said.push(n);
      if (n !== extras && n !== inWindow) bad.push(`note ${n}`);
      else if (lang === "en" && win && extras !== inWindow) {
        if (n === inWindow && !new RegExp(`bars ${win.from} to ${win.to}`, "i").test(l)) bad.push(`note "${l}": ${n} without its bars`);
        if (n === extras && !/whole Take/i.test(l)) bad.push(`note "${l}": ${n} not said to be the whole Take's`);
      }
    }
  }
  seen.note = said;
  return { ok: typeof extras === "number" && !bad.length, seen: { ...seen, bad } };
}

/**
 * Finding 3's one right answer: the strip's "N bars in a row held" counts the
 * cells it underlines as held, none of them slipped, and the note's "across N
 * bars" says the same N. English only (the label's words).
 */
export function heldAgrees(nums) {
  const label = /(\d+) bars in a row held/i.exec(nums.kick ?? "");
  const heldCells = nums.cells.filter((c) => c.held);
  const across = nums.note.map((l) => /across (\d+) bars/i.exec(l)?.[1]).filter(Boolean).map(Number);
  const bad = [];
  if (label && Number(label[1]) !== heldCells.length) bad.push(`label ${label[1]} vs ${heldCells.length} underlined`);
  if (heldCells.some((c) => c.state === "missed")) bad.push("a slipped bar underlined as held");
  if (label && nums.cells.some((c) => c.held && c.state !== "met")) bad.push(`underlined but drawn ${nums.cells.filter((c) => c.held && c.state !== "met").map((c) => `${c.n}:${c.state}`).join(",")}`);
  for (const n of across) if (label && n !== Number(label[1])) bad.push(`note says across ${n}`);
  return { ok: !bad.length, applies: !!label, seen: { kick: nums.kick, held: heldCells.map((c) => c.n), states: nums.cells.map((c) => `${c.n}${c.state[0]}`).join(" "), across, bad } };
}

/**
 * Finding 19's one right answer (English): one Take, one set of numbers. The
 * fact line's heard count is the store's whole Take; a fact is ticked only
 * when its own count meets the mark (heard / due against the notes-heard mark,
 * extras per four bars against the extra-notes mark); and when the big number
 * is measured on fewer bars than the Take (a rate, or the extra notes counted
 * in those bars, finding 28), the words over it name those bars ("Measured on
 * bars 3 to 6") and the heard and extras facts say "in the whole Take".
 * `row` is the stored Take, `marks` the Exercise's passBars.
 */
export function oneTakeAgrees(nums, row, marks = []) {
  const m = row?.facts?.measures ?? {};
  const bad = [];
  const heard = nums.facts?.heard ?? "";
  const counts = (heard.match(/(\d+) of (\d+)/) ?? []).slice(1).map(Number);
  if (counts.length && (counts[0] !== m.heard || counts[1] !== m.expected)) bad.push(`heard fact ${counts.join("/")} vs store ${m.heard}/${m.expected}`);
  const mark = (metric) => marks.find((b) => b.metric === metric);
  const heardMark = mark("notesHeard");
  if (heardMark && /✓/.test(heard) && m.expected > 0 && m.heard / m.expected < heardMark.min) bad.push(`"${heard}" ticked under ${heardMark.min}`);
  const extras = nums.facts?.extras ?? "";
  const extrasMark = mark("extraNotes");
  if (extrasMark && /✓/.test(extras) && m.barsPlayed > 0 && (m.extras * 4) / m.barsPlayed > extrasMark.max) bad.push(`"${extras}" ticked over ${extrasMark.max} in four bars`);
  const pass = m.pass;
  const win = judgedWindow(pass);
  // Every big number, extra notes included (finding 28: "10 extra notes", the
  // whole Take's, sat under "4 extra notes in bars 1 to 4" and over a pass
  // mark it was not judged against; this check skipped extra notes, so it passed).
  // evennessHold is read over the window's last bars (`checkBars`): its own test.
  if (win && nums.metric && nums.metric !== "evennessHold") {
    // `headlineText` is the whole `session-moved` block: the words over the number included.
    const named = new RegExp(`bars ${win.from} to ${win.to}`, "i").test(nums.headlineText ?? "");
    if (!named) bad.push(`the big number's bars (${win.from} to ${win.to}) not named`);
    if (nums.metric === "extraNotes" && win.extras !== null && nums.headline !== win.extras) bad.push(`big extra-notes number ${nums.headline} vs ${win.extras} in bars ${win.from} to ${win.to}`);
    if (heard && !/whole Take/i.test(heard)) bad.push(`heard fact "${heard}" does not say whole Take`);
    if (m.extras > 0 && extras && !/whole Take/i.test(extras)) bad.push(`extras fact "${extras}" does not say whole Take`);
  }
  if (!win && nums.metric === "extraNotes" && typeof m.extras === "number" && nums.headline !== m.extras) bad.push(`big extra-notes number ${nums.headline} vs the Take's ${m.extras}`);
  return { ok: !bad.length, seen: { headline: nums.headlineText, facts: nums.facts, window: win, bad } };
}

/**
 * The evenness the app should show for a stored Take: its first evenness
 * check's measured value, else the headline's, else the pooled figure
 * (src/session/progress.ts `evennessOf`), as a whole percent.
 */
export function evennessOfRow(row) {
  if (!row?.caught) return null;
  const f = row.facts ?? {};
  const check = f.measures?.pass?.checks?.find((c) => c.metric === "timingEvenness");
  const v = typeof check?.measured === "number" ? check.measured
    : f.headlineMetric === "timingEvenness" && typeof f.headlineValue === "number" ? f.headlineValue
    : f.measures?.evenness;
  return typeof v === "number" ? Math.round(v * 100) : null;
}

/** Every "N% even" / "evenness was N%" on a page (English). */
export function evennessOnPage(text) {
  const t = String(text).replace(/\s+/g, " ");
  return [...t.matchAll(/(\d+)\s*%\s*even\b|evenness (?:was|of|at) (\d+)\s*%/gi)].map((m) => Number(m[1] ?? m[2]));
}

// ---------------------------------------------------------------------------
// The neck on a ready screen (finding 5)
// ---------------------------------------------------------------------------

/**
 * Where the 3D neck is drawn against the ready screen's boxes, once the
 * camera has settled. Reads the stage's controller (`window.__NECK__`, which
 * the app exposes for the e2e): the rectangle it last framed the neck on, the
 * slot's rectangle now, and every dot's projected place; and the DOM boxes of
 * the BEAT row, the Watch / Sound controls and the coach's note. `ok` is the
 * one right answer: the neck is framed on its slot (1 px), no dot falls below
 * the BEAT row, and the framed neck overlaps none of the controls or the note.
 */
export async function neckPlacement(d, w) {
  // The scene's own settle (2.5 s glide) and the 350 ms / 1.2 s refits: wait on state, the
  // framed rect staying the same for 1.5 s, up to 8 s.
  await d.execAsync(
    `const done = arguments[arguments.length - 1];
     const c = window.__NECK__?.current; if (!c) return done(null);
     let last = JSON.stringify(c.lastRect), since = Date.now(); const t0 = Date.now();
     const tick = () => { const now = JSON.stringify(c.lastRect);
       if (now !== last) { last = now; since = Date.now(); }
       if (Date.now() - since > 1500 || Date.now() - t0 > 8000) return done(true);
       setTimeout(tick, 100); };
     tick();`,
  ).catch(() => null);
  await w.settle(3000);
  return d.exec(`
    const c = window.__NECK__?.current;
    const root = document.querySelector('[data-testid="session-take"]');
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width || r.height ? { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) } : null; };
    const rect = (r) => r ? { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.left + r.width), bottom: Math.round(r.top + r.height) } : null;
    const over = (a, b) => !!(a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1);
    const slot = box(root?.querySelector('.practice-neck-slot'));
    const foot = box(root?.querySelector('.practice-neck-foot'));
    const beats = box(root?.querySelector('[data-testid="practice-beats"]'));
    const ctl = [...(root?.querySelectorAll('.practice-foot-end button') ?? [])].map((b) => ({ label: b.innerText.trim().split('\\n')[0], box: box(b) })).filter((x) => x.box);
    const note = box(root?.querySelector('.coach-note'));
    if (arguments[0]) {
      // The software run draws the board and its labels inside the slot as SVG.
      // Inspect the rendered elements; the camera projection belongs to the 3D path.
      const svg = root?.querySelector('.practice-neck-slot [data-testid="neck-fallback"] svg[role="img"]');
      const visibleBox = (el) => {
        for (let p = el; p; p = p.parentElement) {
          const style = getComputedStyle(p);
          if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return null;
        }
        const r = box(el);
        return r && r.right > r.left && r.bottom > r.top ? r : null;
      };
      const inside = (a, b) => !!(a && b && a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1);
      const drawn = visibleBox(svg);
      const board = visibleBox(svg?.querySelector(':scope > rect'));
      const labels = [...(svg?.querySelectorAll('.neck-fallback-num text') ?? [])]
        .filter((el) => /^[0-9]+$/.test(el.textContent.trim()) && inside(visibleBox(el), drawn))
        .map((el) => el.textContent.trim());
      const markers = [...(svg?.querySelectorAll('[data-testid="fret-dot"]') ?? [])]
        .map(visibleBox);
      const overlaps = [{ label: 'BEAT row', box: beats }, ...ctl, { label: 'coach note', box: note }]
        .filter((control) => over(drawn, control.box)).map((control) => control.label);
      const mode = c?.mode ?? 'none';
      const ok = mode === 'fallback' && inside(drawn, slot) && inside(board, drawn) && labels.length > 0
        && markers.length > 0 && markers.every((r) => inside(r, drawn)) && !!beats && !overlaps.length;
      return { mode, phase: root?.dataset.phase ?? null, drawn, board, slot, beats, controls: ctl, note, labels, markers, overlaps, ok };
    }
    const framed = rect(c?.lastRect ?? null);
    let now = null; try { now = rect(c?.frameRect()); } catch {}
    let dots = [];
    try { dots = c ? c.getSnapshot().notes.map((n) => ({ s: n.string, f: n.fret, p: c.project(n.string, n.fret) })).filter((x) => x.p).map((x) => ({ s: x.s, f: x.f, y: Math.round(x.p.y), r: Math.round(x.p.r) })) : []; } catch {}
    const drift = framed && now ? Math.max(...['left', 'top', 'right', 'bottom'].map((k) => Math.abs(framed[k] - now[k]))) : null;
    const dotBelow = foot ? dots.filter((x) => x.y + x.r > foot.top + 1) : [];
    // The board as drawn: every string at frets 0 to 7 through the camera (the part on screen at 800 px).
    const pts = [];
    if (c) for (let s = 0; s <= 6; s++) for (const f of [0, 1, 3, 5, 7]) { let p = null; try { p = c.project(s, f); } catch {} if (p && isFinite(p.x) && isFinite(p.y)) pts.push(p); }
    const drawn = pts.length ? { left: Math.round(Math.min(...pts.map((p) => p.x))), right: Math.round(Math.max(...pts.map((p) => p.x))),
      top: Math.round(Math.min(...pts.map((p) => p.y))), bottom: Math.round(Math.max(...pts.map((p) => p.y))) } : null;
    const overlaps = [];
    if (over(drawn, beats)) overlaps.push('BEAT row');
    for (const x of ctl) if (over(drawn, x.box)) overlaps.push(x.label);
    if (over(drawn, note)) overlaps.push('coach note');
    const mode = c?.mode ?? 'none';
    return { mode, phase: root?.dataset.phase ?? null, framed, now, drift, drawn, slot, foot, beats, controls: ctl, note, dots: dots.length, dotBelow, overlaps,
      ok: mode === '3d' ? drift !== null && drift <= 1 && !dotBelow.length && !overlaps.length : null };
  `, [w.appEnv.GALLIUM_DRIVER === "llvmpipe"]);
}

// ---------------------------------------------------------------------------
// Ask
// ---------------------------------------------------------------------------

/**
 * The coach model menu at Ask's foot (Ask must be open): its text, then put away
 * with Escape. Language-free: the Ask helper's row is found by "1.7B".
 */
export async function modelMenu(d) {
  await d.exec(`document.querySelector('[data-testid="ask-panel"] button[aria-haspopup="menu"]')?.click(); return true;`);
  await d.waitFor(`return !!document.querySelector('[role=menu]')`, 5000);
  const text = await d.exec(`return document.querySelector('[role=menu]')?.innerText ?? ''`);
  await d.exec(`const m = document.querySelector('[role=menu]'); (m?.querySelector('[role^=menuitem]') ?? m ?? document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true;`);
  await d.waitFor(`return !document.querySelector('[role=menu]')`, 2000);
  return text;
}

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
    if (has(b, /^Next$/)) {
      await clickNext(d);
      continue;
    }
    if (has(b, /^Next: .+$/)) {
      await d.clickText(/^Next: [^\n]+(\n|$)/);
      continue;
    }
  }
  const text = await d.text();
  throw new Error(`could not reach the recap; buttons: ${(await labels(d)).join(" ; ").slice(0, 600)}\n${text.slice(0, 600)}`);
}
