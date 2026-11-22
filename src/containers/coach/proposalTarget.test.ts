/** pol4 (brief 12): an open Ask proposal marks the Step page's row it is about; nothing else does. */
import { describe, expect, it } from "vitest";
import type { AskState, AskTurn } from "./askStore";
import type { Proposal } from "../../coach/tools/types";
import { isProposalTarget } from "./proposalTarget";

const proposal = (target?: Proposal["target"]): Proposal => ({
  tool: "play_exercise",
  args: {},
  line: { key: "coachTools.propose.playExercise", values: {} },
  ...(target ? { target } : {}),
});

const turn = (p: Proposal, state: "open" | "dismissed" | "expired"): AskTurn => ({
  id: "t1",
  kind: "tool",
  body: { kind: "proposal", proposal: p, state },
});

const ask = (turns: AskTurn[], open = true): AskState => ({
  open,
  turns,
  deferred: false,
  focusPending: false,
  about: null,
  screenKey: null,
  tab: "ask",
});

const T = { pathId: "alternate-picking", exerciseId: "ap-2-a" };

describe("isProposalTarget", () => {
  it("an open proposal about this Exercise marks it, with the panel open", () => {
    expect(isProposalTarget(ask([turn(proposal(T), "open")]), T.pathId, T.exerciseId)).toBe(true);
  });

  it("not another Exercise, nor the same id on another Path", () => {
    const state = ask([turn(proposal(T), "open")]);
    expect(isProposalTarget(state, T.pathId, "ap-2-b")).toBe(false);
    expect(isProposalTarget(state, "legato", T.exerciseId)).toBe(false);
  });

  it("not once it is dismissed or expired, nor while the panel is closed, nor a proposal with no target", () => {
    expect(isProposalTarget(ask([turn(proposal(T), "dismissed")]), T.pathId, T.exerciseId)).toBe(false);
    expect(isProposalTarget(ask([turn(proposal(T), "expired")]), T.pathId, T.exerciseId)).toBe(false);
    expect(isProposalTarget(ask([turn(proposal(T), "open")], false), T.pathId, T.exerciseId)).toBe(false);
    expect(isProposalTarget(ask([turn(proposal(), "open")]), T.pathId, T.exerciseId)).toBe(false);
  });
});
