/**
 * The rule-made answerers Ask's text box tries after the command router and
 * before the model (DESIGN 5.3; leg c2cb), plugged as one into t1b2b's slot
 * (`setAskNextAnswerer`) while the panel is mounted. In order:
 *
 * 1. **tuning** (English): a question about tuning gets one plain sentence,
 *    that the app has no tuner and did not check it (the owner's decision 9),
 *    so no card, help entry or Path passage that mentions tuning answers it;
 * 2. **cards** (English): c2b1b's `typedCardAnswerer`;
 * 3. **help** (English): an entry of the help set (`helpMatch.ts`);
 * 4. **search** (every language): the nearest passage of the player's Paths
 *    (`answerSearchFor`, c2ca), quoted byte for byte with its Step; never for
 *    a symptom question in English (`searchRefuses`, leg e2fc);
 * 5. **advice** (dark, leg adv2): an authored general-advice entry
 *    (`advice/lookup.ts`), only while `adviceOffered()` and in a calibrated
 *    language; with the switch off it answers nothing and loads nothing.
 *
 * Each is synchronous and writes its own turns (the player's first) before it
 * returns, as the slot requires; none writes anything when it does not answer.
 * A command never reaches them (the router answered it first). Nothing here
 * runs during a Take: Ask is not mounted then.
 */
import type { FactCard } from "../../coach/ask/cards";
import { helpCard, helpKey, TUNING_KEY } from "../../coach/ask/help";
import { asksAboutTuning, matchHelp } from "../../coach/ask/helpMatch";
import { answerSearchFor, type SearchAnswer } from "../../coach/ask/search";
import { adviceFor, isSymptomQuestion, type AdviceAnswer } from "../../coach/ask/advice/lookup";
import { fixedDoNoteName } from "../../paths/theory";
import { readWarmupNoteNames } from "../../coach/warmupNoteNames";
import { matchWarmupScaleQuestion } from "./warmupScaleQuestion";
import { normalizeQuestion } from "../../coach/ask/match";
import { adviceCheck, advicePlan } from "../../coach/ask/advice/relevance";
import { adviceOffered } from "../../coach/ask/advice/advice";
import type { CoachContext } from "../../coach/context";
import type { PathDoc } from "../../paths/format";
import { variantIndexOf } from "../../session/take";
import { line } from "../../coach/tools/types";
import { typedCardAnswerer } from "./askCards";
import { answerAdviceChecked, modelTurnWanted, relevanceWanted } from "./askModelTurn";
import { appendAskTurn, askTurnId, settleAskTurn } from "./askStore";
import { askToolContext, askToolHost } from "./askTools";

/** Which engine answered a typed sentence (for the table test and the log). */
export type TypedEngine = "warmupScale" | "warmupNoteNames" | "tuning" | "card" | "help" | "search" | "advice";

export function isEnglish(language: string): boolean {
  return language === "en" || language.startsWith("en-");
}

function write(said: string, card: FactCard): void {
  if (said.trim()) appendAskTurn({ id: askTurnId(), kind: "user", text: said.trim() });
  appendAskTurn({ id: askTurnId(), kind: "card", card });
}

// Accept only affirmative preference clauses. An unrelated second sentence or a
// qualification such as “for choir” must not become a warm-up preference.
function isNoteNamePreferenceClause(clause: string): boolean {
  const words = clause
    .replace(/\bfixed do(?: solfege| solfa)? do re mi\b/, "fixed do")
    .replace(/\binstead of letter names(?: (?:like )?c d e)?\b/, "").replace(/\s+/g, " ").trim()
    .replace(/^(?:can|could|would) you /, "").replace(/^please /, "")
    .replace(/^(?:for|in|during) (?:all )?(?:my |our |the )?(?:guitar )?warm ?ups? /, "")
    .replace(/ (?:for|in|during) (?:all )?(?:my |our |the )?(?:guitar )?warm ?ups?$/, "")
    .replace(/^(?:i (?:prefer to |like to |want to )|always )/, "");
  const request = /^(?:i (?:use|prefer|like|want)|use|give(?: me)?|show(?: me)?|display|write|label|name) (.+)$/.exec(words);
  if (!request) return false;
  const style = request[1].replace(/^(?:the |my )?(?:notes?|note names|pitches) (?:in|as|using|with) /, "");
  return /^(?:fixed do(?: solfege| solfa)?(?: note names| notation)?|do re mi)$/.test(style);
}

function offerWarmupNoteNames(text: string, language: string): boolean {
  if (!isEnglish(language)) return false;
  const clauses = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[.!?]+/).map(normalizeQuestion).filter(Boolean);
  if (!clauses.some((clause) => /\bfixed do\b/.test(clause)) || !clauses.every(isNoteNamePreferenceClause)) return false;
  appendAskTurn({ id: askTurnId(), kind: "user", text: text.trim() });
  appendAskTurn({ id: askTurnId(), kind: "warmupNoteNames", state: "offer" });
  return true;
}

function answerWarmupScale(text: string, language: string): boolean {
  if (!isEnglish(language)) return false;
  const notes = matchWarmupScaleQuestion(text);
  if (!notes) return false;
  appendAskTurn({ id: askTurnId(), kind: "user", text: text.trim() });
  const id = askTurnId();
  appendAskTurn({ id, kind: "warmupScale", notes: null });
  void readWarmupNoteNames().then(
    (style) => settleAskTurn(id, { id, kind: "warmupScale", notes: style === "fixed-do" ? notes.map(fixedDoNoteName) : notes }),
    () => settleAskTurn(id, { id, kind: "warmupScale", notes, preferenceUnavailable: true }),
  );
  return true;
}

/** 1. A question about tuning (English): the one sentence, and nothing else answers it. */
export function answerTuning(text: string, language: string): boolean {
  if (!isEnglish(language) || !asksAboutTuning(text)) return false;
  write(text, { ...helpCard(line(TUNING_KEY)), uncertain: true });
  return true;
}

/** 3. A help entry (English), when the question names exactly one. */
export function answerHelp(text: string, language: string): boolean {
  if (!isEnglish(language)) return false;
  const id = matchHelp(text);
  if (!id) return false;
  write(text, helpCard(line(helpKey(id))));
  return true;
}

/** The variant played on screen, where there is one: search quotes its own words. */
function playedOf(ctx: CoachContext | null): { exerciseId: string; variantId: string } | null {
  const exercise = ctx?.exercise;
  if (!exercise) return null;
  const at = variantIndexOf(exercise, ctx?.variantSeed);
  const variant = at === null ? undefined : exercise.variation?.variants?.[at];
  return variant ? { exerciseId: exercise.id, variantId: variant.id } : null;
}

/** The search answer as Ask's card: where it is, then the passage, labelled "From the Path · Step N". */
export function searchCard(found: SearchAnswer, paths: readonly PathDoc[]): FactCard {
  const path = paths.find((p) => p.id === found.hit.pathId);
  const step = path?.steps.find((s) => s.id === found.hit.stepId);
  const intro = path && step ? [line("help.search.from", { step: step.title, path: path.title })] : [];
  return { shape: "search", lines: [...intro, line("ask.card.path.quote", { text: found.hit.text })], source: found.source };
}

/**
 * Leg e2fc (the end-to-end run's finding 1): a question that reports an unwanted sound (a buzz, a dead or
 * choked note; the advice lookup's own `isSymptomQuestion`, read on the text as `adviceRoute` reads it) is
 * never answered with a Path passage: the nearest passage shares "barre" or "chord" with it and says nothing
 * about a buzz, and the buzz may be the instrument's. English only: the symptom words are English.
 */
export function searchRefuses(text: string, language: string): boolean {
  return isEnglish(language) && isSymptomQuestion(normalizeQuestion(text).replace(/\?/g, "").trim());
}

/** What search finds for `text`, as Ask's card and the passage's words; null for nothing (writes nothing). */
export function findSearch(text: string, language: string): { card: FactCard; passage: string } | null {
  // Before anything is read: a symptom question gets no passage on any path (the chain's, the model turn's).
  if (searchRefuses(text, language)) return null;
  const host = askToolHost();
  if (!host) return null;
  let paths: readonly PathDoc[];
  try {
    paths = host.paths();
  } catch {
    return null;
  }
  // A throw in search (a malformed pack) is no passage, not a broken turn: the slot used to catch it.
  try {
    const ctx = askToolContext();
    const found = answerSearchFor(text, { language, paths, progress: ctx?.progress ?? null, played: playedOf(ctx) });
    return found ? { card: searchCard(found, paths), passage: found.hit.text } : null;
  } catch {
    return null;
  }
}

/** 4. Search of the player's Paths, in the player's language. */
export function answerSearch(text: string, language: string): boolean {
  const found = findSearch(text, language);
  if (!found) return false;
  write(text, found.card);
  return true;
}

/**
 * An authored general-advice entry as Ask's card (leg adv2): the entry's words
 * quoted, labelled "General advice · not from your playing", its source
 * `authored` so a press on the label says we wrote it, never a model. Its
 * title, the question the entry answers, is the card's heading (adv8), so a
 * near match reads as the answer to another question. Its caveat (adv13), when
 * the entry carries one, is drawn under the heading and above the words.
 */
export function adviceCard(answer: string, title?: string, caveat?: string): FactCard {
  const card: FactCard = { shape: "help", lines: [line("ask.card.advice", { text: answer })], source: { kind: "general", authored: true } };
  const titled = title && title.trim() !== "" ? { ...card, title: line("ask.card.advice", { text: title.trim() }) } : card;
  return caveat && caveat.trim() !== "" ? { ...titled, caveat: line("ask.card.advice", { text: caveat.trim() }) } : titled;
}

/** The entry the lookup found and its card. */
export type FoundAdvice = { entry: AdviceAnswer; card: FactCard };

/** The authored entry for `text` and its card; null for none (the switch off, an uncalibrated language, below the floor). */
export function findAdviceEntry(text: string, language: string): FoundAdvice | null {
  const entry = adviceFor(text, language);
  return entry ? { entry, card: adviceCard(entry.answer, entry.title, entry.caveat) } : null;
}

/** The authored entry for `text` as Ask's card; null for none (the switch off, an uncalibrated language, below the floor). */
export function findAdvice(text: string, language: string): FactCard | null {
  return findAdviceEntry(text, language)?.card ?? null;
}

/**
 * 5. An authored general-advice entry (dark: `adviceOffered()`), after search
 * and before the honest line. Leg adv9b (`ADVICE_CHECK`): where a model could
 * check it, the entry is shown only on the model's yes (`answerAdviceChecked`,
 * which answers the turn either way); under "required" with no model the
 * chain goes on to the honest line.
 */
export function answerAdvice(text: string, language: string): boolean {
  // The switch first, by itself: `adviceFor` would say no anyway, but this lets the build drop the
  // relevance check's prompt (its example headings and questions) with the switch off.
  if (!adviceOffered()) return false;
  const found = findAdviceEntry(text, language);
  if (!found) return false;
  const plan = advicePlan(adviceCheck(), relevanceWanted(language));
  if (plan === "nothing") return false;
  if (plan === "check") {
    answerAdviceChecked(text, language, found);
    return true;
  }
  write(text, found.card);
  return true;
}

/** The engines, in order. Each answers (true, its turns written) or passes. */
function engines(language: () => string): ReadonlyArray<[TypedEngine, (text: string) => boolean]> {
  const cards = typedCardAnswerer(language);
  return [
    ["tuning", (text) => answerTuning(text, language())],
    ["warmupNoteNames", (text) => offerWarmupNoteNames(text, language())],
    ["warmupScale", (text) => answerWarmupScale(text, language())],
    ["card", cards],
    ["help", (text) => answerHelp(text, language())],
    // Where the model chooses for this language, a passage ends the turn only when the model says
    // none (NEXT-LEGS-s7 c3c; c3da section 5 (d)): the model's turn searches itself, after the router.
    ["search", (text) => !modelTurnWanted(language()) && answerSearch(text, language())],
    // Dark (leg adv2, `ADVICE_OFFERED`): with the switch off `answerAdvice` answers nothing and reads nothing.
    ["advice", (text) => !modelTurnWanted(language()) && answerAdvice(text, language())],
  ];
}

/** Which engine answered `text`, having written its turns; null when none did (the model or the plain statement is next). */
export function answerByRules(text: string, language: () => string): TypedEngine | null {
  for (const [name, answer] of engines(language)) {
    if (answer(text)) return name;
  }
  return null;
}

/** The chain as t1b2b's slot takes it (`setAskNextAnswerer`): synchronous, true when one answered. */
export function typedRuleAnswerer(language: () => string): (text: string) => boolean {
  return (text) => answerByRules(text, language) !== null;
}
