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
import { finisherPlaceOf } from "../../session/planner";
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
    const unsaved = unsavedOnScreen(found.found.id, ctx);
    return unsaved ?? { jamId: found.found.id, title: found.found.name };
  }
  const onScreen = ctx.screen === "jam" ? ctx.jam?.jam : undefined;
  if (!onScreen) return refuse("notFound", "coachTools.why.finisher.noJam");
  // The jam must be one of the library's: a draft never saved has nothing to come back to (review L1).
  const saved = jams.find((jam) => jam.id === onScreen.id);
  if (!saved) return refuse("notNow", "coachTools.why.finisher.draft");
  return unsavedOnScreen(saved.id, ctx) ?? { jamId: saved.id, title: saved.name };
}

/**
 * The jam on Jam's stage with edits not saved (review M3): the runner plays
 * the library's copy, so choosing it now would store a version the player is
 * not hearing. Refused, with what to do.
 */
function unsavedOnScreen(jamId: string, ctx: CoachContext): Refusal | null {
  const here = ctx.screen === "jam" ? ctx.jam : undefined;
  return here && here.unsaved === true && here.jam.id === jamId ? refuse("notNow", "coachTools.why.finisher.unsaved") : null;
}

/**
 * Whether today's plan plays a finisher (c5a1bb, review M1 / M2; c5a1bc, H1):
 * the planner's own decision (`finisherPlaceOf`), on today's plan and on the
 * plan at `FINISHER_SLOT_MINUTES`, so the tool and Today's footnote cannot
 * disagree. `slot`, it ends with the band, which the jam takes the place of;
 * `short`, under `FINISHER_SLOT_MINUTES` and the plan at twenty does end with
 * the band, so "choose 20 minutes" is true; `noSlot`, neither (an empty plan
 * too, review L-b). A plan the host cannot draw is `noSlot` at any length
 * (c5a1bc review LOW-1, pol3b): "the last part of your Session" is said only
 * of a plan that was checked, and "choose 20" never unchecked.
 */
type Slot = "slot" | "short" | "noSlot";
const PROPOSE: Record<Slot, string> = {
  slot: "coachTools.propose.makeFinisher",
  short: "coachTools.propose.makeFinisherShort",
  noSlot: "coachTools.propose.makeFinisherNoSlot",
};
const PROPOSE_REPLACES: Record<Slot, string> = {
  slot: "coachTools.propose.makeFinisherReplaces",
  short: "coachTools.propose.makeFinisherShortReplaces",
  noSlot: "coachTools.propose.makeFinisherNoSlotReplaces",
};
function slotToday(host: CoachToolHost): Slot {
  // Unchecked, nothing is promised: `noSlot` ("it plays on a day the plan
  // has the band's place") is true whatever the plan turns out to be.
  const byMinutes: Slot = "noSlot";
  const none = { minutes: FINISHER_SLOT_MINUTES, steps: [] };
  try {
    const plan = host.previewPlan({});
    if (plan === "notWiredYet") return byMinutes;
    const place = finisherPlaceOf(plan, () => {
      try {
        const twenty = host.previewPlan({ minutes: FINISHER_SLOT_MINUTES });
        return twenty === "notWiredYet" ? none : twenty;
      } catch {
        return none;
      }
    });
    return place === "minutes" ? "short" : place;
  } catch {
    return byMinutes;
  }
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
  note: "End today's Session on a jam. Left out: the jam on the Jam screen. Stored for today only; never graded.",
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
    // A finisher whose jam was deleted since is no finisher (the plan drops it): nothing to say it replaces (review L5).
    const before = now !== "unknown" && now !== null ? host.jams().find((jam) => jam.id === now.jamId) : undefined;
    const replaces = before ? before.name : null;
    // The proposal says what the receipt will (review M1): no "last part of today's Session" on a plan without one.
    const minutes = host.minutes();
    const slot = slotToday(host);
    const key = replaces ? PROPOSE_REPLACES[slot] : PROPOSE[slot];
    return {
      ok: true,
      line: line(key, {
        jam: chosen.title,
        ...(replaces ? { before: replaces } : {}),
        ...(slot === "short" ? { minutes, slot: FINISHER_SLOT_MINUTES } : {}),
      }),
      resolved: chosen,
    };
  },
  commit({ jamId, title }, host, ctx): ToolResult {
    if (host.sessionActive()) return sessionOpen();
    if (jamTake(host)) return refuse("notNow", "coachTools.why.notNow.take");
    // Edited since the proposal and not saved: not the version the press would store (review M3).
    const unsaved = unsavedOnScreen(jamId, ctx);
    if (unsaved) return unsaved;
    // Re-read at the press: a jam deleted since the proposal is not chosen.
    if (!host.jams().some((jam) => jam.id === jamId)) {
      return refuse("refused", "coachTools.why.refused.proposal", {}, { detail: "the jam is not there any more" });
    }
    const minutes = host.minutes();
    // Read before the write: whether the plan ends with the band does not depend on which jam is the finisher.
    const slot = slotToday(host);
    const token = String(Date.now());
    const asked = host.makeFinisher(jamId, title, token);
    if (asked === "notWiredYet") return notWiredYet("make_finisher");
    const done =
      slot === "short"
        ? line("coachTools.receipt.makeFinisherShort", { jam: title, minutes, slot: FINISHER_SLOT_MINUTES })
        : slot === "noSlot"
          ? line("coachTools.receipt.makeFinisherNoSlot", { jam: title })
          : line("coachTools.receipt.makeFinisher", { jam: title });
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
