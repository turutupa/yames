/**
 * "Make this my finisher" (TOOLS 2.2, DESIGN 8 Jam's row; leg c5a1b): one of
 * the player's jams as the end of today's Session. The last tool of the
 * catalogue.
 *
 * `make_finisher { jam? }`: the jam by the player's words, or the jam on the
 * Jam screen when left out. A `confirm` tool: it stores a choice, so it waits
 * for a press. Reached by a proposal (a typed command, a chip, the model) and
 * by the Jam screen's own "Make this my finisher" button, whose press is the
 * press (`containers/coach/finisherPress.ts` confirms the proposal it gets).
 *
 * What the press does: `coach.finisher` = `{ jamId, title, day }` through the
 * key's one writer (`session/finisherToday.ts`), for that day's plan only.
 * The planner reads it as an input: on a plan with a finisher slot (twenty
 * minutes) the last block is that jam, ungraded, instead of its own finisher.
 * A finisher passes nothing and is never graded. A plan shorter than twenty
 * minutes has no slot, and the receipt says so.
 *
 * The receipt carries an Undo, `undo_make_finisher`, the app's own tool: it
 * puts back exactly what the press replaced (another jam, or none), and only
 * while the key still holds what the press wrote.
 *
 * Never while a Take runs (the runner), nor while a jam take is being written
 * (here), nor in a Session (`outsideSession`).
 */
import type { CoachContext } from "../context";
import { MAX_QUERY, outsideSession, sessionOpen } from "./go";
import type { CoachToolHost, FinisherNow } from "./host";
import { matchByTitle } from "./resolve";
import {
  argString,
  defineConfirmTool,
  line,
  notWiredYet,
  refuse,
  takeRunning,
  type ConfirmTool,
  type Line,
  type ProposeResult,
  type Refusal,
  type ToolResult,
} from "./types";

/** The minutes a plan needs for a finisher slot (`planner.ts`' `FINISHER_MINUTES`; a test holds the two equal). */
export const FINISHER_SLOT_MINUTES = 20;

/** Where the tool is offered: Jam (the jam on screen) and Today (a jam by name). */
const FINISHER_SCREENS: ReadonlySet<string> = new Set(["jam", "today"]);

/** Offered outside a Session, on Jam or Today. Never during a Take (the runner checks that first). */
export function finisherWhen(ctx: CoachContext): boolean {
  return outsideSession(ctx) && FINISHER_SCREENS.has(ctx.screen);
}

/** A jam take is being written: a Take here (review chip1b M2). A read that throws counts as yes. */
function jamTake(host: CoachToolHost): boolean {
  try {
    return host.jamTakeRunning();
  } catch {
    return true;
  }
}

type Chosen = { jamId: string; title: string };

/** The jam the call names, or the one on the Jam screen; or why there is none. */
function jamOf(query: string | undefined, host: CoachToolHost, ctx: CoachContext): Chosen | Refusal {
  const jams = host.jams();
  if (query !== undefined && query.trim() !== "") {
    const found = matchByTitle(query, jams, (jam) => jam.name);
    if ("none" in found) return refuse("notFound", "coachTools.why.notFound.jam", { query });
    if ("several" in found) {
      return refuse("notFound", "coachTools.why.which", { query }, {
        choices: found.several.map((jam) => ({
          label: line("coachTools.choice.jam", { jam: jam.name }),
          call: { tool: "make_finisher", args: { jam: jam.name } },
        })),
      });
    }
    return { jamId: found.found.id, title: found.found.name };
  }
  const onScreen = ctx.screen === "jam" ? ctx.jam?.jam : undefined;
  // The jam must be one of the library's: an unsaved draft has nothing to come back to.
  const saved = onScreen ? jams.find((jam) => jam.id === onScreen.id) : undefined;
  if (!saved) return refuse("notFound", "coachTools.why.finisher.noJam");
  return { jamId: saved.id, title: saved.name };
}

function todayNow(host: CoachToolHost): FinisherNow | null | "unknown" {
  try {
    const now = host.finisherToday();
    return now === "notWiredYet" ? "unknown" : now;
  } catch {
    return "unknown";
  }
}

const makeFinisher = defineConfirmTool<Chosen>({
  name: "make_finisher",
  kind: "confirm",
  audience: "player",
  // The first sentence is what the model reads (`choicePrompt.shortNote`): kept short for DESIGN 5.5's budget.
  note: "Make a jam the last part of today's Session. Left out: the jam on the Jam screen. Stored for today only; never graded.",
  args: [
    {
      name: "jam",
      type: { kind: "query", maxLength: MAX_QUERY },
      optional: true,
      note: "The jam, as the player named it. Left out: the jam on the Jam screen.",
    },
  ],
  when: finisherWhen,
  propose(args, host, ctx): ProposeResult<Chosen> {
    if (host.sessionActive()) return sessionOpen();
    if (jamTake(host)) return refuse("notNow", "coachTools.why.notNow.take");
    const chosen = jamOf(argString(args, "jam"), host, ctx);
    if ("ok" in chosen) return chosen;
    const now = todayNow(host);
    if (now !== "unknown" && now?.jamId === chosen.jamId) {
      return refuse("notNow", "coachTools.why.finisher.already", { jam: chosen.title });
    }
    const replaces = now !== "unknown" && now !== null ? now.title : null;
    return {
      ok: true,
      line: replaces
        ? line("coachTools.propose.makeFinisherReplaces", { jam: chosen.title, before: replaces })
        : line("coachTools.propose.makeFinisher", { jam: chosen.title }),
      resolved: chosen,
    };
  },
  commit({ jamId, title }, host): ToolResult {
    if (host.sessionActive()) return sessionOpen();
    if (jamTake(host)) return refuse("notNow", "coachTools.why.notNow.take");
    // Re-read at the press: a jam deleted since the proposal is not chosen.
    if (!host.jams().some((jam) => jam.id === jamId)) {
      return refuse("refused", "coachTools.why.refused.proposal", {}, { detail: "the jam is not there any more" });
    }
    const minutes = host.minutes();
    const token = String(Date.now());
    const asked = host.makeFinisher(jamId, title, token);
    if (asked === "notWiredYet") return notWiredYet("make_finisher");
    const done =
      minutes >= FINISHER_SLOT_MINUTES
        ? line("coachTools.receipt.makeFinisher", { jam: title })
        : line("coachTools.receipt.makeFinisherShort", { jam: title, minutes, slot: FINISHER_SLOT_MINUTES });
    const later = asked.then(
      (outcome): Line =>
        outcome === "saved" ? done : outcome === "unchanged" ? line("coachTools.why.finisher.already", { jam: title }) : line(`coachTools.why.finisher.${outcome}`),
      (): Line => line("coachTools.why.finisher.failed"),
    );
    return {
      ok: true,
      receipt: line("coachTools.receipt.makeFinisherDoing", { jam: title }),
      later,
      undo: { tool: "undo_make_finisher", args: { at: token } },
    };
  },
});

type UndoResolved = { token: string };

/** `make_finisher`'s Undo: the app's own, reached only through the receipt's issued Undo. */
const undoMakeFinisher = defineConfirmTool<UndoResolved>({
  name: "undo_make_finisher",
  kind: "confirm",
  audience: "app",
  note: "Put today's finisher back as it was before make_finisher's press.",
  args: [{ name: "at", type: { kind: "appId", maxLength: 20 }, note: "The press's token (ms)." }],
  when: (ctx) => !takeRunning(ctx),
  propose(args) {
    const token = argString(args, "at") ?? "";
    if (!/^\d+$/.test(token)) return refuse("refused", "coachTools.why.refused.proposal", {}, { detail: "not an undo of a finisher" });
    return { ok: true, line: line("coachTools.propose.undoMakeFinisher"), resolved: { token } };
  },
  commit({ token }, host): ToolResult {
    if (jamTake(host)) return refuse("notNow", "coachTools.why.notNow.take");
    const asked = host.undoFinisher(token);
    if (asked === "notWiredYet") return notWiredYet("make_finisher");
    const later = asked.then(
      (outcome): Line => (outcome === "undone" ? line("coachTools.receipt.undoMakeFinisher") : line(`coachTools.why.finisher.undo.${outcome}`)),
      (): Line => line("coachTools.why.finisher.undo.failed"),
    );
    return { ok: true, receipt: line("coachTools.receipt.undoMakeFinisherDoing"), later };
  },
});

export const FINISHER_TOOLS: readonly ConfirmTool[] = [makeFinisher, undoMakeFinisher];
