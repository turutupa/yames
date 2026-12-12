/**
 * A looser English help matcher, model off (leg w3-askoff): a typed question
 * to one of the help entries (`help.ts` HELP, words in `help.json`) by the
 * entry's own names, stems and a small table of player words ("attempt" for
 * a Take, "course" for Paths, "how long is today", "how do I change the
 * tempo"), where `helpMatch.ts`'s strict matcher (which other paths use, and
 * which this does not change) wants an exact question shape.
 *
 * Only when exactly one entry clearly wins: every name found in the question,
 * a name inside a longer one dropped ("tempo" inside "clean tempo", "path"
 * inside "path page"), and one entry left. A question about the player's own
 * Take or numbers ("what does 85% even mean", "why did I fail") is the cards'
 * and gets null here; this runs after them. A question about the screen on
 * view ("what does this screen do", "what is this page") is that screen's
 * entry (`here`, `helpForScreen`'s answer).
 *
 * English only. Pure: no React, no store, no i18n.
 */
import { HELP, type HelpId } from "./help";
import { normalizeQuestion } from "./match";

/**
 * Each entry's words, as regex alternatives over the normalised text (lower
 * case, no punctuation): `help.ts`'s names where they are safe, and the
 * player's words for the same thing. From what each entry explains
 * (`help.json`), nothing it does not. `strong`: app words and phrases that
 * name the entry anywhere in a question ("metronome", "pass mark", "how do I
 * change the tempo"). `weak`: everyday words that name it only when the
 * question asks what the word is ("what is a path", "what are steps"), never
 * inside a topic question ("what are the steps to a barre chord").
 */
const WORDS: Partial<Record<HelpId, { strong?: string; weak?: string }>> = {
  "screen.today": {
    strong: "today s plan|todays plan|plan for today|daily plan|how long is today|how many minutes( is| is it| today)?|session length|length of (the |my |today s )?session|today (screen|page|tab)|home (screen|page)",
    weak: "today|home",
  },
  "screen.paths": { strong: "learning paths?|paths (screen|page|list|tab)|list of paths|which path|choose a path|pick a path", weak: "paths?|courses?|lessons?|curriculum" },
  "screen.path": { strong: "path page|path s page|subscribe|subscribed|subscription|unsubscribe" },
  "screen.step": { strong: "step page|step s page|technique notes|find my edge" },
  "screen.sessionReady": { strong: "ready screen|watch button|watch mode" },
  "screen.sessionResult": { strong: "result screen|results screen|results? page" },
  "screen.sessionTimed": { strong: "timed (part|block|step)|against the clock" },
  "screen.sessionRecap": { strong: "recap|session recap|session summary|end of (the )?session" },
  "screen.progress": { strong: "progress (screen|page|tab)|stats|statistics|practice history", weak: "progress" },
  "screen.tools": { strong: "tools (hub|tab|screen|page)", weak: "tools" },
  "screen.metronome": { strong: "metronome|click track" },
  "screen.drill": { strong: "drill (screen|page|tab|mode)|speed trainer|speed ramp|tempo ramp", weak: "drills?" },
  "screen.setlist": { strong: "setlists?|set list|set lists" , weak: "routines?" },
  "screen.jam": { strong: "jam (screen|page|tab|mode)|backing track|backing band|jamming", weak: "jams?|band" },
  "screen.songs": { strong: "songs (screen|page|tab)|song library|guitar pro|musicxml|tab files?", weak: "songs?" },
  "screen.settings": { strong: "settings|preferences" },
  "screen.modelSelector": { strong: "coach model|language model|llm|ai model|model selector|model picker", weak: "models?|brain" },
  "screen.ask": { strong: "ask panel|ask tab|coach panel|chat", weak: "ask" },
  "word.take": { strong: "graded take", weak: "takes?|attempts?" },
  "word.step": { weak: "steps?" },
  "word.level": { weak: "levels?" },
  "word.rung": {
    strong:
      "rungs?|tempo ladder|(change|set|raise|lower|adjust|pick|choose|move|lift|drop) (the )?(tempo|speed)|(tempo|speed) (go|goes|going) (up|down)|slow (it|this|that|the tempo|things) down|speed (it|this|that|the tempo|things) up|slower button|faster button|slower and faster",
    weak: "ladder|slower|faster",
  },
  "word.passMark": { strong: "pass marks?|passing marks?|how (do|can) i pass|what (does it take|do i need) to pass" },
  "word.cleanTempo": { strong: "clean tempos?|clean speed" },
  "word.review": { strong: "spaced review|spaced repetition|(exercises?|it|this|they) comes? back|coming back", weak: "reviews?" },
  "word.parked": { strong: "parked|parking" },
  "word.benchmark": { strong: "benchmarks?" },
  "word.grading": { strong: "grading|graded|ungraded|just play mode", weak: "grades?" },
  "word.notFair": { strong: "not fair|unfair|marked not fair" },
  "word.listen": { strong: "listen switch|listen button|listen mode", weak: "listen|listening" },
  "word.toolRuns": { strong: "tool runs?|tools runs?" },
  "word.myExercises": { strong: "my exercises|my own exercises|own exercises|custom exercises?|make (my own|an) exercise" },
  "word.notebook": { strong: "notebook" },
  "word.variant": { strong: "variants?|variations?" },
  "word.countIn": { strong: "count ?ins?|counting in|count off" },
  "word.loop": { strong: "looping|loop a bar|loop bars", weak: "loops?" },
  "word.testOut": { strong: "test(ing)? out|skip a step|skip ahead" },
  "word.warmUp": { strong: "warm ?ups?|warming up|finishers?" },
};

type Lexicon = { id: HelpId; strong: RegExp | null; weak: string | null };

/** Only ids `help.ts` has: a removed entry drops out here rather than answering with words that are gone. */
const LEXICON: readonly Lexicon[] = HELP.flatMap((e) => {
  const w = WORDS[e.id];
  if (!w) return [];
  return [{ id: e.id, strong: w.strong ? new RegExp(`\\b(${w.strong})\\b`, "g") : null, weak: w.weak ?? null }];
});

/** The shapes that ask what a word is: only there does a weak word name an entry. */
function asksWhatIs(s: string, w: string): boolean {
  const W = `(a |an |the )?(${w})`;
  return [
    new RegExp(`^(what|who) (is|are) ${W}( for| about| in (yames|this app|the app))?$`),
    new RegExp(`^what (does|do) ${W} (mean|do)$`),
    new RegExp(`^(what is )?(the )?(meaning|definition) of ${W}$`),
    new RegExp(`^(define|explain) ${W}$`),
    new RegExp(`^how (does|do) ${W} work$`),
    new RegExp(`^(${w})$`),
  ].some((re) => re.test(s));
}

/** A question, as opposed to a command or a remark. */
const ASKS = /^(what|whats|how|where|why|when|which|who|explain|define|tell me (about|what|how)|help (with|on|me with)|meaning of|is there|can i|do i|does|should i)\b/;
/** About the player's own Take or numbers: the cards' (DESIGN: a number about the player is never in an entry). */
const ABOUT_MY_TAKE = /\b\d+\b|\bpercent\b|^(why|how) (did|was|were|am) i\b|^(was|were|did|am) i\b|\bmy (take|takes|score|result|timing|grade|clean tempo|pass mark)\b|\bi (failed|passed|was|did)\b/;
/** "This screen": the screen on view. */
const HERE =
  /^(what (is|does|do) (this|the) (screen|page|view)( do| for| about)?|what is this( for)?|what can i do (here|on this (screen|page))|where am i|how does this (screen|page) work|what am i looking at|explain this (screen|page)|what is (on )?this (screen|page)( for)?)$/;

const LEAD = /^(so|ok|okay|hey|hi|um|uh|and|but|sorry|please|quick question|coach|yames)\s+/;
const TAIL = /\s+(in yames|in this app|in the app|on yames|exactly|again|please|then|for me|anyway|even)$/;

function strip(text: string): string {
  let s = normalizeQuestion(text).replace(/\?/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i += 1) {
    const before = s;
    s = s.replace(LEAD, "").replace(TAIL, "").trim();
    if (s === before) break;
  }
  return s;
}

export type HelpOffFacts = {
  /** The entry for the screen on view (`helpForScreen`), for "what does this screen do". */
  here?: HelpId | null;
};

/**
 * The one help entry a typed English question asks about, or null (none, or
 * two entries as likely). Model off, after the router, the cards and the
 * strict matcher.
 */
export function matchHelpOff(text: string, facts: HelpOffFacts = {}): HelpId | null {
  const asked = /[?？]/.test(text);
  const s = strip(text);
  if (!s || s.split(" ").length > 14) return null;
  if (HERE.test(s)) return facts.here ?? null;
  if (!asked && !ASKS.test(s)) return null;
  if (ABOUT_MY_TAKE.test(s)) return null;
  const hits: Array<{ id: HelpId; from: number; to: number }> = [];
  for (const { id, strong, weak } of LEXICON) {
    if (strong) for (const m of s.matchAll(strong)) hits.push({ id, from: m.index ?? 0, to: (m.index ?? 0) + m[0].length });
    if (weak && asksWhatIs(s, weak)) hits.push({ id, from: 0, to: s.length });
  }
  // A name inside a longer one is the longer one's ("tempo" in "clean tempo").
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.from <= h.from && o.to >= h.to && o.to - o.from > h.to - h.from));
  const ids = new Set(kept.map((h) => h.id));
  return ids.size === 1 ? [...ids][0] : null;
}
