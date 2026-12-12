/**
 * The model-off sentence rules (leg w3-askoff; DECISIONS.md "Session"): a few
 * everyday sentences that, with no coach model, would otherwise get the
 * fallback, matched to what Ask already does for them.
 *
 * - `tempo`: a complaint about the tempo ("this is too fast", "slow it down",
 *   "too slow"). Where the tempo can be set, Ask offers the existing Slower /
 *   Faster proposal; elsewhere the tempo help entry (`offer` says which).
 * - `start`: the bare start phrases ("start", "start the take", "go"), and in
 *   any language the command table's start verb typed alone
 *   (`isStartVerbAlone`). Never "start recording", "I started yesterday",
 *   "play the G chord".
 * - `next`: "what next", "what now", "next?" (the forms `pathMatch.ts`'s
 *   PLAN_NEXT does not already take: "what's next", "what do I do next").
 * - `begin`: Today's what-should-I-do family ("what should I learn", "where do
 *   I start").
 * - `try`: "how do I get faster", "how can I improve this" (the forms
 *   `pathMatch.ts`'s TRY does not already take: "any tips", "what should I
 *   try").
 * - `whyFail` / `loopSlipped`: "why did I fail", "loop the bars I messed up".
 * - `backTo`: "go back to 70", "back to Today" (the router keeps "back" out of
 *   commands; these two shapes name a tempo or a screen).
 *
 * English only, except the bare start verb, which reads each language's
 * command table. The rules run after the router and the cards, model off
 * only; what each kind does where is phase 2's wiring.
 *
 * Pure: no React, no store, no i18n.
 */
import { phraseKey, type CommandTable } from "./commandTable";
import { normalizeQuestion } from "./match";

export type OffPlace = "today" | "sessionReady" | "sessionResult" | "elsewhere";

export type OffFacts = {
  /** Where the player is. */
  place: OffPlace;
  /** The tempo can be set here now (a Session between Takes with a rung that way, or a tempo screen). */
  tempoSettable: boolean;
};

export type OffRule =
  /** `offer`: true where the tempo can be set (the Slower / Faster proposal); false: the tempo help entry. */
  | { kind: "tempo"; direction: "slower" | "faster"; offer: boolean }
  | { kind: "start" }
  | { kind: "next" }
  | { kind: "begin" }
  | { kind: "try" }
  /**
   * "go back to 70" / "back to Today": the router's tables keep "back" out of commands
   * (`notCommand`, so "go back" is never a move); model off, English, these two shapes are
   * the tempo or the screen named.
   */
  /** "why did I fail", "why didn't I pass": on a result, the card that says what held the Take back. */
  | { kind: "whyFail" }
  /** "loop the bars I messed up": on a ready screen or result, the loop the Session itself offers. */
  | { kind: "loopSlipped" }
  | { kind: "backTo"; bpm: number }
  | { kind: "backTo"; screen: "today" | "paths" | "progress" };

const LEAD = /^(ok|okay|hey|hi|so|um|uh|coach|please|yames)\s+/;
const TAIL = /\s+(please|then|for me|a bit|a little|thanks|thank you|ok)$/;

function strip(text: string): string {
  let s = normalizeQuestion(text).replace(/\?/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i += 1) {
    const before = s;
    s = s.replace(LEAD, "").replace(TAIL, "").trim();
    if (s === before) break;
  }
  return s;
}

/**
 * A complaint about the tempo: about the thing on screen now, never a past
 * Take ("I was too fast yesterday", "was I too fast"), a number ("is 60 bpm
 * too slow"), a general question ("why so fast": the plan-tempo card) or later.
 */
const TOO_FAST =
  /^((this|it|that) (is|feels|seems) |(this|it|that) )?(way |much |a bit |a little |kind of |kinda |just )?(too fast|too quick)( for me)?$|^(slow (it|this|that|things) down|can you slow (it|this|that) down|could you slow (it|this|that) down|how (do|can) i slow (it|this|that) down)$/;
const TOO_SLOW =
  /^((this|it|that) (is|feels|seems) |(this|it|that) )?(way |much |a bit |a little |kind of |kinda |just )?too slow( for me)?$|^(speed (it|this|that|things) up|can you speed (it|this|that) up|could you speed (it|this|that) up|how (do|can) i speed (it|this|that) up)$/;

/** The bare start phrases (English). "start" / "play" alone are the command table's too: `isStartVerbAlone`. */
const START = /^(start|start it|start the take|start take|start a take|start playing|go|lets go|let us go|begin|play|ready go)( now)?$/;
/** "What next?" — the forms PLAN_NEXT (`pathMatch.ts`) does not take. */
const NEXT = /^(what next|next|what now|whats next|what do i do now|now what)$/;
/** Today's "what should I do?" */
const BEGIN =
  /^(what should i (do|learn|practi[cs]e|play|work on)( today| now| first| next)?|where (do|should) i (start|begin)|what do i do first|what (do|can) i (learn|practi[cs]e)( today)?|what to (do|practi[cs]e|learn)( today)?)$/;
/** "How do I get faster?" — the forms TRY (`pathMatch.ts`) does not take. */
const TRY =
  /^(how (do|can|could|would) i (get|become) (faster|better|quicker|cleaner|more even)( at (this|it|this exercise))?|how (do|can|could) i improve( (this|it|at this|on this|this exercise))?|how (do|can) i (do|play) (this|it) better|tips|any advice|give me (a tip|some tips|advice)|what can i do better)$/;

/** "why did I fail", "why didn't I pass (that)", "what went wrong". */
const WHY_FAIL = /^(why did i (fail|not pass|miss the pass mark)( that| it| this| the take)?|why (did|was) (that|it|the take|my take) (fail|not pass|a fail)|what went wrong|why not a pass)$/;
/** "loop the bars I messed up", "loop where I slipped", "loop the part I missed". */
const LOOP_SLIPPED =
  /^(loop|repeat) (the |that )?(bars?|part|bit|spot|place|section) (that )?(i|where i) (messed up|missed|slipped|got wrong|fluffed|flubbed)( on)?$|^(loop|repeat) (where|what) i (messed up|slipped|missed|got wrong)$|^(loop|repeat) (my|the) (mistakes?|slips?)$/;
/** "go back to 70", "back to 70 bpm"; "back to today", "go back to the paths". */
const BACK_BPM = /^(go |take me |can we go |let s go )?back to (\d{2,3})( bpm)?$/;
const BACK_SCREEN = /^(go |take me |can we go )?back to (the )?(today|home|paths|path list|progress)( screen| page)?$/;

/**
 * The model-off rule a typed English sentence asks, or null. Run after the
 * router and the cards (so "slower", "what's next" and "any tips" are theirs).
 */
export function matchOffRule(text: string, facts: OffFacts): OffRule | null {
  const s = strip(text);
  if (!s) return null;
  if (TOO_FAST.test(s)) return { kind: "tempo", direction: "slower", offer: facts.tempoSettable };
  if (TOO_SLOW.test(s)) return { kind: "tempo", direction: "faster", offer: facts.tempoSettable };
  // A question is never the bare start ("start?" asks; it does not play the Take).
  if (START.test(s) && !/[?？]/.test(text)) return { kind: "start" };
  if (NEXT.test(s)) return { kind: "next" };
  if (BEGIN.test(s)) return { kind: "begin" };
  if (TRY.test(s)) return { kind: "try" };
  if (WHY_FAIL.test(s)) return { kind: "whyFail" };
  if (LOOP_SLIPPED.test(s)) return { kind: "loopSlipped" };
  const bpm = BACK_BPM.exec(s);
  if (bpm) return { kind: "backTo", bpm: Number(bpm[2]) };
  const screen = BACK_SCREEN.exec(s);
  if (screen) {
    const named = screen[3];
    return { kind: "backTo", screen: named === "today" || named === "home" ? "today" : named === "progress" ? "progress" : "paths" };
  }
  return null;
}

/**
 * Is this text exactly the command table's start verb (polite words around
 * allowed: "start please", "bitte starten", "开始")? Any language with a table.
 */
export function isStartVerbAlone(text: string, table: CommandTable | null | undefined): boolean {
  // A question is never the bare start ("start?", "开始？").
  if (!table || /[?？]/.test(text)) return false;
  const squeeze = (s: string) => (table.noSpaces ? s.replace(/\s+/g, "") : s);
  let s = phraseKey(text.replace(/[.!¿¡。！、,，…]+/g, " "));
  const polite = [...(table.polite ?? [])].map((w) => squeeze(phraseKey(w))).filter(Boolean).sort((a, b) => b.length - a.length);
  s = squeeze(s);
  for (let i = 0; i < 3; i += 1) {
    const before = s;
    for (const p of polite) {
      if (table.noSpaces) {
        if (s.startsWith(p) && s.length > p.length) s = s.slice(p.length);
        if (s.endsWith(p) && s.length > p.length) s = s.slice(0, -p.length);
      } else {
        if (s.startsWith(`${p} `)) s = s.slice(p.length + 1);
        if (s.endsWith(` ${p}`)) s = s.slice(0, -(p.length + 1));
      }
    }
    s = s.trim();
    if (s === before) break;
  }
  return (table.verbs.start ?? []).some((v) => squeeze(phraseKey(v)) === s);
}
