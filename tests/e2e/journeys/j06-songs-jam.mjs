// Songs and Jam: a song attempt and its verdict as the coach's note; a jam
// made today's finisher (from Jam's coach row and from Ask), Today's finisher
// row at 20 and at 10 minutes, "Remove from today" and its Undo.
import { AppWorld, linesFrom } from "./harness.mjs";
import { askType, closeAsk, openAsk, openTool } from "./flows.mjs";

const playing = async (d) => !!(await d.invoke("get_state").catch(() => ({}))).isPlaying;
const has = (d, id) => d.exec(`return !!document.querySelector('[data-testid="${id}"]')`).catch(() => false);

export default {
  name: "songs-jam",
  title: "Songs and Jam: a song attempt's verdict, a jam made today's finisher, Today's finisher row, Remove from today and Undo",
  covers: "Songs library (an included song), play a passage with the input on, \"How that went\"; Jam: save, \"Make this my finisher\" (coach row) with receipt and Undo, the same from Ask; Today at 20 and 10 minutes; Remove from today; Undo",
  minutes: 6,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w) {
    w.seedReturning();
    w.size = [1280, 960];
    const d = await w.launch({ ready: /How long have you got/ });
    await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});

    // The tools' Listen first (it stays a check of the tools' switch); Songs has
    // its own since finding 21, pressed on Songs below.
    await J.step("input-on", {
      press: "Tools → Metronome; Listen (on)",
      expect: "\"Listening\" on the transport: the tools' input is on, and stays on in the tools",
    }, async (s) => {
      await openTool(d, w, "Metronome");
      await d.clickTestId("transport-listen", 10000);
      const ok = await d.waitFor(`return /Listening/.test(document.querySelector('[data-testid="transport-listen"]')?.innerText ?? '')`, 10000);
      s.check("Listen reads Listening", ok);
    });

    await J.step("songs-library", { press: "Songs", expect: "The library: songs that came with Yames (\"Included\"), Import a song" }, async (s) => {
      await openTool(d, w, "Songs");
      const t = await w.settle();
      s.check("the library lists the songs that came with Yames", /Ode to Joy/.test(t), linesFrom(t, /^SONGS$/i, 6));
    });

    // Finding 21 (songlisten): Songs has the tools' Listen switch. The tools'
    // Listen ended on leaving for Songs (it is the tools' coach session); the
    // Songs switch is off until the guitarist presses it on Songs.
    await J.step("songs-open", { press: "Open \"Ode to Joy (Beethoven)\" (and its part, if asked); Listen (on)", expect: "The tab, the transport; Listen on Songs, off until pressed, then \"Listening\"" }, async (s) => {
      await d.clickText(/^Ode to Joy/);
      await d.clickText(/^Choose|^Lead|^Guitar|Rhythm/, { timeoutMs: 4000 }).catch(() => {});
      await d.waitFor(`return !/Laying out the music/.test(document.body.innerText)`, 20000);
      await w.settle();
      s.check("a Listen switch on Songs", await has(d, "transport-listen"));
      const before = await d.exec(`return document.querySelector('[data-testid="transport-listen"]')?.getAttribute('aria-checked') ?? null`).catch(() => null);
      s.check("off until the guitarist presses it", before === "false", before);
      await d.clickTestId("transport-listen", 10000);
      const ok = await d.waitFor(`return /Listening/.test(document.querySelector('[data-testid="transport-listen"]')?.innerText ?? '')`, 10000);
      const input = await d.exec(`return document.querySelector('[data-testid="transport-listen"]')?.innerText?.trim() ?? null`).catch(() => null);
      s.keep("transportInput", input);
      s.check("the input is on for the song (the switch reads Listening)", ok, input);
    });

    await J.step("songs-attempt", {
      press: "Play; the guitarist plays for about 10 s; Stop",
      expect: "Nothing from the coach while it plays; on Stop \"How that went\" with the verdict as a coach note and \"Back to the tab\"; the summary names bars, BPM and notes landed; the sentence says nothing about the rest the marks do not show; the part menu is closed",
    }, async (s) => {
      await d.clickText(/^Play$/, { timeoutMs: 8000 });
      await w.env.waitFor(() => playing(d), "the song", 15000).catch(() => {});
      const during = await w.player.noodle(10, { everyMs: 300 }).then(() => d.exec(`return document.querySelector('[data-testid="tool-coach-line"]')?.innerText ?? null`));
      s.keep("coachWhilePlaying", during);
      await s.shot("playing");
      await d.clickText(/^Stop$/, { timeoutMs: 8000 });
      const ok = await d.waitText(/How that went|Listening back/, 20000).then(() => true, () => false);
      await d.waitFor(`return !/Listening back/.test(document.body.innerText)`, 20000);
      const t = await w.settle();
      s.check("the verdict comes as \"How that went\"", ok, linesFrom(t, /How that went/, 4));
      // Finding 29 item 3: "Go again" became "Back to the tab" on purpose (the
      // press goes back to the tab; SongReview.tsx says why). The verdict's
      // one way on is that button, and the fix's own button when there is one.
      s.check("Back to the tab is offered", /Back to the tab/.test(t));
      // Finding 29 item 4: the part menu (opened by "Guitar" above) is put away.
      s.check("the part menu is not open over the verdict", !(await d.exec(`return !!document.querySelector('.songs-track-pop')`).catch(() => false)));
      s.keep("verdict", linesFrom(t, /How that went/, 8));

      // Finding 29 item 1: one attempt, one set of numbers, each named — the
      // speed in BPM (the loop button's unit), never a bare "100%".
      const sub = await d.exec(`return document.querySelector('.songs-review-sub')?.innerText?.trim() ?? null`).catch(() => null);
      s.check("the summary names its numbers: bars, BPM, notes landed", typeof sub === "string" && /^Bars? [\d–]+ at \d+ BPM — \d+ of \d+ notes landed$/.test(sub), sub);
      s.check("no bare percentage beside the notes landed", typeof sub === "string" && !/\d\s?%/.test(sub), sub);

      // Finding 29 item 2: the sentence only says the rest held when the
      // marks outside its bars say so; "most of the passage" when most is ✕;
      // no count of a single go; no "bars … that keeps".
      const marks = await d.exec(`
        const tabs = [...document.querySelectorAll('[data-testid="songs-review-tab"]')];
        const whole = tabs.sort((a, b) => b.querySelectorAll('.songs-review-bar').length - a.querySelectorAll('.songs-review-bar').length)[0];
        if (!whole) return null;
        return [...whole.querySelectorAll('.songs-review-bar')].map((bar) => {
          const cols = [...bar.querySelectorAll('.songs-review-col[data-mark]')].map((c) => c.getAttribute('data-mark')).filter((m) => m !== 'extra' && m !== 'notAssessed');
          return { bar: Number(bar.querySelector('.songs-review-barno')?.innerText ?? NaN), scored: cols.length, missed: cols.filter((m) => m === 'missed').length, wrong: cols.filter((m) => m === 'missed' || m === 'early' || m === 'late').length };
        });`).catch(() => null);
      const said = await d.exec(`return document.querySelector('[data-testid="songs-note"] .coach-note-head')?.innerText?.trim() ?? null`).catch(() => null);
      s.keep("verdictSentence", said);
      s.keep("verdictMarks", marks);
      if (typeof said === "string" && Array.isArray(marks) && marks.length > 0) {
        const named = said.match(/bars? (\d+)(?:–(\d+))?/);
        const from = named ? Number(named[1]) : NaN;
        const to = named ? Number(named[2] ?? named[1]) : NaN;
        const outside = marks.filter((m) => m.scored > 0 && !(m.bar >= from && m.bar <= to));
        const restHolds = outside.length > 0 && outside.every((m) => m.wrong * 2 < m.scored);
        const scored = marks.reduce((n, m) => n + m.scored, 0);
        const missed = marks.reduce((n, m) => n + m.missed, 0);
        const missedOutside = outside.reduce((n, m) => n + m.missed, 0);
        s.check("\"the rest holds up\" only when the bars outside it did", !/rest hold|rest held/i.test(said) || restHolds, { said, outside });
        // Only a consistent miss's sentences (the other kinds have no "most of
        // the passage" to say); the app checks "the rest held" first. This
        // journey plays one go, so the pass on screen is the whole attempt.
        const consistentMiss = /[Yy]ou lost|: gone on|keeps going missing|came apart in|went missing/.test(said);
        if (consistentMiss && !restHolds && missedOutside > 0 && missed * 2 > scored) {
          s.check("most of the passage missed: the sentence says so", /Most of the passage went missing/.test(said), { said, missed, scored });
        }
        s.check("no count of a single go, no \"1 times\"", !/\b1 of 1 go\b|\b1 times\b/.test(said), said);
        s.check("no \"bars … that keeps\"", !/bars [\d–]+ that keeps/.test(said), said);
      }
    });

    // Finding 21's last rule: a Session begun from Songs does not keep the
    // microphone on. Listen on Songs, start today's Session from Ask, leave it,
    // come back to Songs: the switch is off and nothing reads "Listening".
    const listenWord = () => d.exec(`const b = document.querySelector('[data-testid="transport-listen"]'); return b ? (b.getAttribute('aria-checked') + ' ' + b.innerText.trim()) : null`).catch(() => null);
    await J.step("songs-session", {
      press: "On Songs, Listen (on); Ask, type \"start today\", Start; then Exit (Leave); Songs again",
      expect: "The Session starts; after it, back on Songs, Listen is off (\"Listen\", not \"Listening\")",
    }, async (s) => {
      if (!/^true/.test((await listenWord()) ?? "")) await d.clickTestId("transport-listen", 10000).catch(() => {});
      s.keep("listenBefore", await listenWord());
      await openAsk(d);
      const said = await askType(d, w, "start today");
      s.keep("offer", said.slice(-200));
      await d.clickTestId("ask-proposal-go", 8000);
      const started = await d.waitFor(`return !!document.querySelector('[data-testid="session-exit"]')`, 20000);
      s.check("the Session starts from Songs", started);
      await closeAsk(d).catch(() => {});
      await s.shot("in-session");
      await d.leaveSession();
      await d.waitText(/How long have you got/, 15000).catch(() => {});
      await openTool(d, w, "Songs");
      await d.waitFor(`return !/Laying out the music/.test(document.body.innerText)`, 20000);
      const t = await w.settle();
      const after = await listenWord();
      s.keep("listenAfter", after);
      s.check("back on Songs the input is off", after === null || /^false/.test(after), after);
      s.check("nothing reads Listening", !/\bListening\b/.test(t), linesFrom(t, /Listening/, 1));
    });

    await J.step("jam-open", { press: "Tools → Jam", expect: "Jam with the band stopped; the coach row" }, async (s) => {
      await openTool(d, w, "Jam");
      const t = await w.settle();
      s.keep("finisherControl", { make: await has(d, "jam-finisher-make"), row: await has(d, "jam-finisher") });
      s.keep("top", linesFrom(t, /JAM|New jam/, 4));
    });

    await J.step("jam-save", { press: "Save (if the jam is not saved yet)", expect: "\"Saved\"; with a saved jam open and the band stopped, \"Make this my finisher\" at the end of the coach row" }, async (s) => {
      if (!(await has(d, "jam-finisher-make"))) await d.clickText(/^Save$/, { timeoutMs: 5000 }).catch(() => {});
      const ok = await d.waitFor(`return !!document.querySelector('[data-testid="jam-finisher-make"]')`, 8000);
      s.check("Make this my finisher is offered on a saved jam", ok);
      J.jamName = await d.exec(`return document.querySelector('[data-testid="jam-finisher"]')?.innerText ?? null`);
    });

    await J.step("jam-make-finisher", {
      press: "Make this my finisher",
      expect: "\"(jam) is today's finisher: the last part of your Session, not graded.\" with Undo (10 s); the row then shows \"Today's finisher\"",
    }, async (s) => {
      await d.clickTestId("jam-finisher-make", 8000);
      const ok = await d.waitFor(`return !!document.querySelector('[data-testid="jam-finisher-receipt"]')`, 8000);
      const t = await w.settle(3000);
      s.check("the receipt", ok, linesFrom(t, /today's finisher/i, 2));
      s.check("Undo is offered", await has(d, "jam-finisher-undo"));
      s.keep("receipt", await d.exec(`return document.querySelector('[data-testid="jam-finisher-receipt"]')?.innerText ?? null`));
    });

    await J.step("jam-ask-make-finisher", {
      press: "Ask; type \"make this my finisher\", Send",
      expect: "Already the finisher: \"(jam) is today's finisher already.\" (or an offer with the button \"Make this my finisher\")",
    }, async (s) => {
      await openAsk(d);
      const said = await askType(d, w, "make this my finisher");
      s.keep("thread", said);
      s.check("Ask knows the jam on screen", /finisher/i.test(said), said.slice(0, 300));
      await closeAsk(d);
    });

    await J.step("today-20", {
      press: "Today; 20 minutes",
      expect: "The plan's last row is the jam: \"Finisher · not graded\", \"… the jam you chose to finish on today.\"",
    }, async (s) => {
      await d.clickText(/^Today$/);
      await d.waitText(/How long have you got/, 10000);
      await d.clickText(/^20$/);
      const t = await w.settle();
      s.check("a finisher row", /Finisher · not graded/i.test(t), linesFrom(t, /Finisher/i, 3));
      s.check("its reason names the jam", /the jam you chose to finish on today/.test(t), linesFrom(t, /chose to finish/, 1));
    });

    await J.step("today-10", {
      press: "10 minutes",
      expect: "\"…, today's finisher, comes at 20 minutes: choose 20 to play it.\" with \"Remove from today\" beside it",
    }, async (s) => {
      await d.clickText(/^10$/);
      const t = await w.settle();
      s.check("the line says the finisher comes at 20", /today's finisher, comes at 20 minutes/.test(t), linesFrom(t, /comes at/, 1));
      s.check("Remove from today beside it", (await d.buttons()).some((b) => /Remove from today/i.test(b) || /^Remove .* from today's Session/.test(b)));
    });

    await J.step("today-remove", {
      press: "20 minutes; on the finisher's row \"Remove from today\"",
      expect: "The row goes; \"Removed (jam) from today's Session. The jam itself is kept.\" with Undo for 10 s",
    }, async (s) => {
      await d.clickText(/^20$/);
      await w.settle();
      // Its words are upper-cased by CSS at 20 minutes; its accessible name says which jam.
      await d.clickText(/^Remove from today$|^Remove .* from today's Session/i);
      const ok = await d.waitFor(`return !!document.querySelector('[data-testid="today-finisher-removed"]')`, 8000);
      const t = await w.settle(3000);
      s.check("the receipt", ok && /The jam itself is kept\./.test(t), linesFrom(t, /Removed/, 1));
      s.check("the finisher row is gone", !/Finisher · not graded/i.test(t));
      s.check("Undo", await has(d, "today-finisher-remove-undo"));
    });

    await J.step("today-undo", { press: "Undo", expect: "\"Today's finisher is back as it was.\" and the row is back" }, async (s) => {
      await d.clickTestId("today-finisher-remove-undo");
      const t = await d.waitText(/back as it was/, 8000).then(() => w.settle(), () => d.text());
      s.check("the Undo's receipt", /Today's finisher is back as it was\./.test(t), linesFrom(t, /back as it was/, 1));
      s.check("the row is back", /Finisher · not graded/i.test(t));
    });

    await J.step("close", { press: "Close", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
