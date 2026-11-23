/**
 * The coach's note (DESIGN 3.6, 4.1, 4.2): one thing said as a headline, where
 * it comes from, and its evidence inside it.
 *
 * The note is drawn from parts, not decided here: the Session chooses what to
 * say (`SessionCoach.tsx`, from `takeNote()`), this only lays it out by the
 * rules the mocks fix.
 *
 * - The coach's colour is on the glyph and the 3 px left rule, nowhere else,
 *   and the rule never turns red or green whatever the grade.
 * - A question chip is a neutral 1 px outline with a leading "?"; a play chip
 *   is the same outline with a triangle. Neither changes the Session.
 * - The bar strip sits inside the note; rounds of the tune are set apart and a
 *   slipped bar carries a cross as well as its colour.
 * - The fact line has a check (measured), a cross (not met) or a dash (could
 *   not tell). A dash is never red and never counts.
 * - Text wraps; 12 px is the floor; nothing is `nowrap` but a number with its unit.
 */
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import type { FactItem, Mark, NoteStrip } from "../../coach/takeNote";
import { SourceLine } from "../../coach/blocks/CoachBlocks";
import type { BlockSource } from "../../coach/blocks/resolve";
import { AskableText, CoachGlyph } from "./CoachLine";
import type { AskHandler } from "./askStore";
import "../../styles/coach-blocks.css";
import "../../styles/coach.css";

export function CoachNote({
  headline,
  source,
  children,
  live,
  testId,
  kind,
  onAsk,
  cue,
}: {
  /** The trigger of the Path's cue the headline is, when it is one (for tests and styles). */
  cue?: string;
  /** The one thing: an order before a Take, the finding after it. */
  headline: ReactNode;
  /** Where the headline's words come from, said under it. */
  source?: BlockSource;
  children?: ReactNode;
  /** A result: read out politely when it lands. */
  live?: boolean;
  testId?: string;
  /** What the note is about, for styles and tests: "ready", "result", "ungraded". */
  kind?: string;
  /** Ask the coach about the headline (never during a Take: the Session passes none then). */
  onAsk?: AskHandler;
}) {
  return (
    <section className="coach-note" data-testid={testId} data-kind={kind} data-cue={cue} aria-live={live ? "polite" : undefined}>
      <p className="coach-note-head">
        <CoachGlyph />
        <span>
          <AskableText onAsk={onAsk} testId="coach-note-ask">
            {headline}
          </AskableText>
        </span>
      </p>
      {source && <SourceLine source={source} />}
      {children}
    </section>
  );
}

/**
 * A quiet line under the headline. `extra` lines step aside in a short window
 * (under 760 px of height the note is its headline and chips, so Start stays
 * on screen).
 */
export function NoteLine({ children, extra, testId }: { children: ReactNode; extra?: boolean; testId?: string }) {
  return (
    <p className="coach-note-line" data-extra={extra ? "" : undefined} data-testid={testId}>
      {children}
    </p>
  );
}

/**
 * One thing to try, under a finding (DESIGN 4.2): "Next time: {cue}", with
 * where the words come from on its own line. The finding above says where
 * and which way; this is the Path author's suggestion, and says so.
 */
export function NoteCue({ label, say, source, testId }: { label: string; say: string; source: BlockSource; testId?: string }) {
  return (
    <div className="coach-note-cue" data-testid={testId}>
      <p className="coach-note-line">
        <span className="coach-note-cue-label">{label}</span> <b>{say}</b>
      </p>
      <SourceLine source={source} />
    </div>
  );
}

const MARK_GLYPH: Record<Exclude<Mark, "none">, string> = { check: "✓", cross: "✗", dash: "–" };

/** The evidence in words: each fact with its mark, on one wrapping line. */
export function FactLine({ facts, render }: { facts: readonly FactItem[]; render: (fact: FactItem) => string }) {
  const { t } = useTranslation();
  if (facts.length === 0) return null;
  return (
    <p className="coach-facts" data-testid="coach-facts">
      {facts.map((fact, i) => (
        <span key={fact.kind} className="coach-fact" data-mark={fact.mark} data-kind={fact.kind}>
          {i > 0 && (
            <span className="coach-fact-sep" aria-hidden="true">
              ·
            </span>
          )}
          {fact.mark !== "none" && (
            <>
              <span className="coach-fact-mark" aria-hidden="true">
                {MARK_GLYPH[fact.mark]}
              </span>
              <span className="sr-only">{t(`session.note.mark.${fact.mark}`)} </span>
            </>
          )}
          {render(fact)}
        </span>
      ))}
    </p>
  );
}

/**
 * The Take bar by bar, inside the note. One cell a bar played; a round of the
 * tune is a group, set apart from the next; the stretch that counted for a
 * pass is underlined; the bars the result's number was measured on are
 * bracketed above, with a label in words (e2e finding 24).
 */
export function NoteBars({ strip, label, onAsk }: { strip: NoteStrip; label: string; onAsk?: AskHandler }) {
  const { t } = useTranslation();
  if (strip.cells.length < 2) return null;
  const held = strip.held;
  const inHeld = (n: number) => !!held && n >= held.from && n < held.from + held.count;
  // The bars the result's number was measured on (e2e finding 24): a bracket
  // over them, a label in words, and each one says so to a screen reader.
  const measured = strip.measured;
  const measuredEdge = (n: number): "start" | "end" | "both" | "" | undefined => {
    if (!measured || n < measured.from || n > measured.to) return undefined;
    if (measured.from === measured.to) return "both";
    return n === measured.from ? "start" : n === measured.to ? "end" : "";
  };
  const rounds: Array<typeof strip.cells> = [];
  for (const cell of strip.cells) {
    const last = rounds[rounds.length - 1];
    if (last && last[0].round === cell.round) last.push(cell);
    else rounds.push([cell]);
  }
  return (
    <div className="coach-bars" data-testid="coach-bars">
      <p className="coach-bars-kick">
        <span>{t("session.result.barsTitle")}</span>
        <span aria-hidden="true"> · </span>
        <span>{label}</span>
        {measured && (
          <>
            <span aria-hidden="true"> · </span>
            <span className="coach-bars-measured" data-testid="coach-bars-measured">
              <span className="coach-bars-bracket" aria-hidden="true" />
              <span aria-hidden="true">{t("session.note.strip.measured")}</span>
              <span className="sr-only">{t("session.result.judgedBars", { from: measured.from, to: measured.to })}</span>
            </span>
          </>
        )}
      </p>
      <ol className="coach-bars-row" data-measured={measured ? "" : undefined}>
        {rounds.map((round) => (
          <li key={round[0].round} className="coach-bars-round" style={{ flexGrow: round.length }}>
            <ol>
              {round.map((c, i) => {
                const said = t(
                  c.state === "met"
                    ? "session.result.barHeld"
                    : c.state === "missed"
                      ? "session.result.barSlipped"
                      : "session.result.barThin",
                  { n: c.n },
                );
                const edge = measuredEdge(c.n);
                const named = edge === undefined ? said : t("session.result.barMeasured", { bar: said });
                // The bracket carries on across the gap to the next round when the stretch does.
                const bridge = (edge === "" || edge === "start") && i === round.length - 1;
                return (
                  <li
                    key={c.n}
                    className="coach-bar"
                    data-state={c.state}
                    data-held={inHeld(c.n) ? "" : undefined}
                    data-measured={edge}
                    data-bridge={bridge ? "" : undefined}
                    data-spot={c.spot ? "" : undefined}
                    aria-label={onAsk ? undefined : named}
                  >
                    <span aria-hidden="true">
                      {c.state === "missed" && <span className="coach-bar-x">×</span>}
                      {c.n}
                    </span>
                    {/* Ask about this bar: a button over the cell, which keeps its size. */}
                    {onAsk && (
                      <button
                        type="button"
                        className="coach-bar-ask"
                        aria-label={named}
                        onClick={(e) => onAsk({ about: said, from: e.currentTarget })}
                        data-testid={`coach-bar-ask-${c.n}`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A chip: a question ("?") or something that plays in place (a triangle). */
export type NoteChip = {
  kind: "ask" | "play";
  label: string;
  onClick: () => void;
  testId?: string;
  expanded?: boolean;
};

export function NoteChips({ chips }: { chips: readonly NoteChip[] }) {
  if (chips.length === 0) return null;
  return (
    <div className="coach-chips">
      {chips.map((chip) => (
        <button
          // By its test id where it has one: a chip whose words change while it
          // plays ("Hear bar N", c5b2) stays the same button, and keeps the focus.
          key={chip.testId ?? chip.label}
          type="button"
          className="coach-chip"
          data-kind={chip.kind}
          onClick={chip.onClick}
          data-testid={chip.testId}
          aria-expanded={chip.expanded}
        >
          <span className="coach-chip-lead" aria-hidden="true">
            {chip.kind === "ask" ? (
              "?"
            ) : (
              <svg width="9" height="10" viewBox="0 0 9 10" fill="currentColor">
                <path d="M0 0l9 5-9 5z" />
              </svg>
            )}
          </span>
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Two equal answers, nothing pre-selected, kept with the Take: an ungraded
 * Take's "did they?" (DESIGN 4.4).
 */
export function NoteAnswer({
  question,
  answer,
  onAnswer,
  labels,
}: {
  question: string;
  answer: "yes" | "notYet" | undefined;
  onAnswer: (answer: "yes" | "notYet") => void;
  /** Other words for the two answers ("Yes" / "No"); the default is "Yes" / "Not yet". */
  labels?: { yes: string; notYet: string };
}) {
  const { t } = useTranslation();
  return (
    <div className="coach-answer" role="group" aria-label={question} data-testid="coach-heard">
      <span className="coach-answer-q">{question}</span>
      {(["yes", "notYet"] as const).map((value) => (
        <button
          key={value}
          type="button"
          className="coach-chip coach-answer-btn"
          aria-pressed={answer === value}
          onClick={() => onAnswer(value)}
          data-testid={`coach-heard-${value}`}
        >
          {labels ? labels[value] : t(value === "yes" ? "session.note.ungraded.yes" : "session.note.ungraded.notYet")}
        </button>
      ))}
    </div>
  );
}
