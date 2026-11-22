/**
 * The proactive card of this app run, shared by the places that show it:
 * Progress (the card itself) and the rail and the phone's tab bar (the dot).
 *
 * `useCompanionWatch` runs once, in MainWindow, beside the Session's own
 * hook: when the stored Takes, the Paths, grading or the coach's keys change
 * (never per beat: none of them changes during a Take), it works out what is
 * on offer (a milestone of the last Session, the weekly look-back, the
 * plateau question) and asks the one-card budget (`cardBudget.ts`) which one this run
 * shows. Everything is kept in memory: nothing here writes to the store.
 *
 * The dot (DESIGN 6.6): the look-back, or a plateau question, is waiting on
 * Progress. No count, no notification. Gone once Progress has shown the card
 * this run (`markCompanionSeen`); being seen is not stored (c4a1b), so a
 * plateau question can return on the next app open until the player hides it.
 * A milestone (mso1) and a week's look-back (lb2) are recorded once their card
 * is on screen (`CompanionCard`), so neither is offered on a later open, and
 * the dot goes with them.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { PathDoc } from "../paths/format";
import type { PlayerProgress } from "../session/progress";
import { cardForThisRun, type CardOffer } from "./cardBudget";
import { plateausNow, type Plateau } from "./nudges";
import { coachKeyStates, coachStored, loadCoachStored, lookBackSaid, milestoneSaid, subscribeCoachStored } from "./store";
import { lookBack, lookBackSaidId, type LookBack } from "./weekly";
import { milestoneSaidId, milestonesNow, type Milestone } from "./milestones";
import { rememberPaths } from "./pathSuggest";
import type { Weekday } from "../session/totals";

export type CompanionState = {
  /** The card this run shows, or null. */
  card: CardOffer | null;
  /** The look-back as the watch computed it (no long view: milestones need Progress's read). */
  look: LookBack | null;
  /** The newest plateau now, graded only. */
  plateau: Plateau | null;
  /** The newest milestone of the last Session (`milestones.ts`), graded only. */
  milestone: Milestone | null;
  /** Progress has shown the card this run. */
  seen: boolean;
};

const EMPTY: CompanionState = Object.freeze({ card: null, look: null, plateau: null, milestone: null, seen: false });
let state: CompanionState = EMPTY;
const listeners = new Set<() => void>();
/** Plateau episodes answered this run (memory only). */
const answered = new Set<string>();

function publish(next: CompanionState): void {
  if (
    next.card === state.card &&
    next.look === state.look &&
    next.plateau === state.plateau &&
    next.milestone === state.milestone &&
    next.seen === state.seen
  )
    return;
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function companionState(): CompanionState {
  return state;
}

export function useCompanion(): CompanionState {
  return useSyncExternalStore(subscribe, companionState);
}

/** The dot on the Progress entry: a card waits there and Progress has not shown it this run. */
export function useProgressDot(): boolean {
  const s = useCompanion();
  return s.card !== null && !s.seen;
}

export function markCompanionSeen(): void {
  if (state.card && !state.seen) publish({ ...state, seen: true });
}

/** A plateau question was answered (any of its three buttons): not asked again this run. */
export function answerPlateau(key: string): void {
  answered.add(key);
}

export function plateauAnswered(key: string): boolean {
  return answered.has(key);
}

/**
 * The look-back's offer key (the budget's id for it): the week's id, from
 * calendar fields, so a time-zone change mid-run (a new `start` in ms for the
 * same week) does not take the card on screen away (lb2 review, L2).
 */
export const weeklyKey = (look: Pick<LookBack, "start">): string => `weekly@${lookBackSaidId(look)}`;

/** The offers and the card, pure (the watch's body, for tests). */
export function companionFor(
  progress: PlayerProgress,
  paths: readonly PathDoc[],
  graded: boolean,
  weekStart: Weekday,
  now: number,
  /**
   * The milestone or look-back card this run already granted (its `key`):
   * kept while it is on offer, though it is now said (else the record would
   * take it away under the player's eyes).
   */
  keep: string | null = null,
): { look: LookBack | null; plateau: Plateau | null; milestone: Milestone | null; offers: CardOffer[] } {
  // Each week's look-back is shown once (leg lb2): none while `coach.lookBacks`
  // is not read (still loading, or unreadable), and none for a week whose card
  // was put on screen before (`lookBackSaid`), unless it is this run's card.
  const week = coachKeyStates().lookBacks === "read" ? lookBack({ progress, paths, spans: null, now, weekStart, graded, goal: coachStored().goal }) : null;
  const look = week && (weeklyKey(week) === keep || !lookBackSaid(coachStored().lookBacks, lookBackSaidId(week))) ? week : null;
  const plateau = plateausNow(progress, paths, now, graded).find((p) => !answered.has(p.key)) ?? null;
  // The newest milestone of the last Session (c4b3); the others are not queued.
  // Said once, ever (leg mso1): none while `coach.milestones` is not read (still
  // loading, or unreadable), and none whose card was put on screen before; an
  // older one of the same Session does not step up in its place.
  const newest = coachKeyStates().milestones === "read" ? (milestonesNow(progress, paths, now, graded)[0] ?? null) : null;
  const milestone = newest && (newest.key === keep || !milestoneSaid(coachStored().milestones, milestoneSaidId(newest))) ? newest : null;
  const offers: CardOffer[] = [];
  if (milestone) offers.push({ kind: "milestone", key: milestone.key });
  if (look) offers.push({ kind: "weekly", key: weeklyKey(look) });
  if (plateau) offers.push({ kind: "plateau", key: plateau.key });
  return { look, plateau, milestone, offers };
}

/**
 * MainWindow's `blocked` (c4b2's review, L8): the Session's view, any phase of
 * a run but "idle" (a count-in, a Take, the recap: the shell's `holdNudges`
 * rule), or the wizard. Whatever the view, nothing recomputes while a run is on.
 */
export function companionBlocked(at: { inSession: boolean; phase: string; wizardOpen: boolean }): boolean {
  return at.inSession || at.phase !== "idle" || at.wizardOpen;
}

/**
 * MainWindow's one call. `blocked`: a Session runs, or the wizard is open:
 * nothing proactive is offered then (DESIGN 6.6), and nothing is spent.
 */
export function useCompanionWatch(
  progress: PlayerProgress,
  paths: readonly PathDoc[],
  graded: boolean,
  weekStart: Weekday,
  blocked: boolean,
): void {
  const stored = useSyncExternalStore(subscribeCoachStored, coachStored);
  const states = useSyncExternalStore(subscribeCoachStored, coachKeyStates);
  useEffect(() => {
    void loadCoachStored().catch(() => {});
  }, []);
  // The asked Path suggestion reads the loaded Paths from here (memory only).
  useEffect(() => {
    rememberPaths(paths);
  }, [paths]);
  useEffect(() => {
    if (blocked) return;
    const now = Date.now();
    const keep = state.card?.kind === "milestone" || state.card?.kind === "weekly" ? state.card.key : null;
    const { look, plateau, milestone, offers } = companionFor(progress, paths, graded, weekStart, now, keep);
    const card = cardForThisRun(offers, stored, states, now);
    const same = card !== null && state.card !== null && card.kind === state.card.kind && card.key === state.card.key;
    const keptMilestone = milestone && state.milestone && milestone.key === state.milestone.key ? state.milestone : milestone;
    publish({ card: same ? state.card : card, look, plateau, milestone: keptMilestone, seen: same ? state.seen : false });
  }, [progress, paths, graded, weekStart, blocked, stored, states]);
}

/** Tests only. */
export function resetCompanion(): void {
  state = EMPTY;
  answered.clear();
  listeners.clear();
}
