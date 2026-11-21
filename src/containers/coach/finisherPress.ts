/**
 * The Jam screen's "Make this my finisher" (DESIGN 3.6 and 8, mock 09; leg
 * c5a1b): an accent-tonal button with a verb, under Jam's stage, while the
 * band is stopped. Its press IS the press: it runs `make_finisher` through the
 * runner (`runCoachTool`, which checks the context: never during a Take, never
 * in a Session) and confirms the proposal it gets at once, so the jam is
 * stored exactly as a proposal's press would store it. The receipt is said in
 * the button's place, with the runner's own Undo (`runCoachUndo`) for
 * `UNDO_MS`. Nothing here runs without a press.
 *
 * One record: there is one button on screen. A press on another jam replaces
 * the record (the earlier press's Undo goes with it, retired).
 */
import { askToolContext, askToolHost, UNDO_MS } from "./askTools";
import { confirmCoachTool, retireUndo, runCoachTool, runCoachUndo } from "../../coach/tools/run";
import { line, type Line, type ToolCall, type ToolResult } from "../../coach/tools/types";

export type FinisherPress =
  /** The store has not answered yet: the receipt says the app is at it, and Undo waits. */
  | { state: "settling"; jamId: string; receipt: Line; undo: ToolCall | null }
  /** Done; Undo offered until `until`. `note`: an Undo refused for now (a jam take), still offered. */
  | { state: "live"; jamId: string; receipt: Line; undo: ToolCall | null; until: number; note?: Line }
  /** Nothing more to press: the receipt or the refusal as it ended. */
  | { state: "said"; jamId: string; receipt: Line };

let record: FinisherPress | null = null;
const listeners = new Set<() => void>();

function tell(next: FinisherPress | null): void {
  record = next;
  for (const fn of [...listeners]) fn();
}

export function subscribeFinisherPress(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function finisherPressNow(): FinisherPress | null {
  return record;
}

const isRefusalLine = (l: Line) => l.key.startsWith("coachTools.why.");

/** A result's `later`: the receipt as it turned out, and the Undo only when there is something to undo. */
function settle(jamId: string, result: ToolResult & { ok: true }, now: () => number): void {
  const undo = result.undo ?? null;
  if (!result.later) {
    tell({ state: "live", jamId, receipt: result.receipt, undo, until: now() + UNDO_MS });
    return;
  }
  tell({ state: "settling", jamId, receipt: result.receipt, undo });
  void result.later.then((settled) => {
    // A newer press owns the row now.
    if (record?.state !== "settling" || record.undo !== undo || record.jamId !== jamId) {
      if (undo) retireUndo(undo);
      return;
    }
    if (isRefusalLine(settled)) {
      if (undo) retireUndo(undo);
      tell({ state: "said", jamId, receipt: settled });
      return;
    }
    tell({ state: "live", jamId, receipt: settled, undo, until: now() + UNDO_MS });
  });
}

/**
 * The press on "Make this my finisher" for the jam on screen (`jamId`). The
 * runner resolves the jam from the context (the Jam screen's) and checks
 * everything a proposal's press checks.
 */
export function pressMakeFinisher(jamId: string, now: () => number = Date.now): void {
  if (record?.state === "settling") return;
  if (record?.state === "live" && record.undo) retireUndo(record.undo);
  const host = askToolHost();
  const ctx = askToolContext();
  if (!host || !ctx) {
    tell({ state: "said", jamId, receipt: line("coachTools.why.notWiredYet", { tool: "" }) });
    return;
  }
  const outcome = runCoachTool({ tool: "make_finisher", args: {} }, host, ctx);
  if (!outcome.ok) {
    tell({ state: "said", jamId, receipt: outcome.line });
    return;
  }
  // The button's press is the press: the proposal is confirmed as it is minted.
  const result = "proposal" in outcome ? confirmCoachTool(outcome.proposal, host, ctx) : outcome;
  if (!result.ok) {
    tell({ state: "said", jamId, receipt: result.line });
    return;
  }
  settle(jamId, result, now);
}

/** Whether the record's Undo is offered at `now`. */
export function finisherUndoLive(r: FinisherPress | null, now: number): boolean {
  return !!r && r.state === "live" && !!r.undo && now < r.until;
}

/** The press on the receipt's Undo. */
export function pressFinisherUndo(now: () => number = Date.now): void {
  const r = record;
  if (!r || r.state !== "live" || !r.undo || now() >= r.until) return;
  const host = askToolHost();
  const ctx = askToolContext();
  if (!host || !ctx) return;
  const result = runCoachUndo(r.undo, host, ctx);
  if (!result.ok) {
    // Not now (a jam take being written): still offered for the rest of its time.
    if (result.why === "notNow") tell({ ...r, note: result.line });
    else tell({ state: "said", jamId: r.jamId, receipt: result.line });
    return;
  }
  tell({ state: "said", jamId: r.jamId, receipt: result.receipt });
  if (result.later) {
    void result.later.then((settled) => {
      if (record?.state === "said" && record.jamId === r.jamId && record.receipt === result.receipt) {
        tell({ state: "said", jamId: r.jamId, receipt: settled });
      }
    });
  }
}

/** Forget the record (the jam started playing, or another jam is on screen): its Undo is spent. */
export function dropFinisherPress(): void {
  if (!record) return;
  if (record.state === "live" && record.undo) retireUndo(record.undo);
  tell(null);
}

/** Tests only. */
export function resetFinisherPressForTests(): void {
  record = null;
  listeners.clear();
}
