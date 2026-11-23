/**
 * The router MODEL (leg c3d3a; not `router.ts`, the typed-command router): a
 * 0.6B model trained for one job, Ask's choice step under the choice grammar,
 * on one version of the tool catalogue. Loaded alone, as a third local
 * option, by the same worker as Standard and Studio.
 *
 * Pure: no IPC here (the eval bundle may import it). Three things:
 *
 * - `routerCatalogueVersion()`: the version of what the router learns, computed
 *   from the choice prompt's tool and card lines and the full choice grammar,
 *   exactly what `coach-eval.mjs prompt` writes for training. A change to the
 *   prompt or the grammar moves it by itself; a router that learnt another
 *   version is never asked (Rust refuses it too: `coach::model_may`).
 * - `ROUTER_LANGS`: the languages Ask asks the router in, filled from a
 *   measurement (en, de, fr, zh-CN), read only while a router is resident.
 * - `modelMay(use, caps)`: THE answer to "is a model ready that may do this?"
 *   for every caller in the frontend. A router resident is, for everything but
 *   Ask's choice, exactly no model: the template stands, nothing is sent.
 *
 * Rust's `ROUTER_OFFERED` decides whether anything lists, downloads or loads
 * the router; the selector's row and its words are leg c3d3b's.
 */
import type { CoachCapabilities, CoachGenKind } from "../../ipc";
import { COACH_TOOLS, toolCatalogue } from "../tools/registry";
import { choicePrefix } from "./choicePrompt";
import { EVAL_CARDS } from "./evalCards";
import { choiceGrammar } from "./grammar";

// ---------------------------------------------------------------------------
// The catalogue version
// ---------------------------------------------------------------------------

/**
 * 64 bits of a string, as 16 hex digits: two 32-bit FNV-1a lanes over the
 * UTF-16 code units, the second seeded differently and mixed with the unit's
 * position. A version tag, not a security hash: it only has to change when
 * the text changes, and be the same wherever it is computed (the app and the
 * eval bundle run this one function).
 */
export function versionHash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    a = Math.imul(a ^ unit, 0x01000193);
    b = Math.imul(b ^ unit ^ ((i & 0xffff) << 16), 0x01000193);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return hex(a) + hex(b);
}

/** The text the version is the hash of: what the router is trained on. */
export function routerCatalogueText(): string {
  const catalogue = toolCatalogue(COACH_TOOLS);
  return `${choicePrefix(catalogue, EVAL_CARDS)}\u0000${choiceGrammar(catalogue, EVAL_CARDS)}`;
}

let versionMemo: { cards: readonly unknown[]; version: string } | null = null;

/**
 * The tool catalogue version a router learns: `cv1-` and the hash of the
 * choice prefix and the full (un-narrowed) choice grammar, as the training
 * renders them. Memoised for the app run (the cards are fixed at build).
 */
export function routerCatalogueVersion(): string {
  if (!versionMemo || versionMemo.cards !== EVAL_CARDS) {
    versionMemo = { cards: EVAL_CARDS, version: `cv1-${versionHash(routerCatalogueText())}` };
  }
  return versionMemo.version;
}

// ---------------------------------------------------------------------------
// The switch
// ---------------------------------------------------------------------------

/**
 * The languages Ask asks the router in. A language goes on only from a
 * measured run (right tool at least 90% in the chain, wrong action under 2%),
 * one entry each; nothing else changes. English, German, French and
 * Simplified Chinese passed with the 1.7B router b2d (`/tmp/coach-orch/s10/
 * rt2-b2d.md`; owner entry 2026-11-22 09:30), and on Vulkan on the PC.
 * Offered (Rust's `ROUTER_OFFERED`) in English only, the owner's word of
 * 2026-11-22 23:35 (English first for the coach): de, fr and zh-CN passed
 * their measurement and stay unoffered until the owner asks for them. Dark
 * (not offered), the list is the four measured languages, read by nothing.
 */
export const ROUTER_LANGS: readonly string[] = ["en", "de", "fr", "zh-CN"];

/** Tests only: a switch other than `ROUTER_LANGS`. Never set by the app. */
let routerLangsOverride: readonly string[] | null = null;

export function __setRouterLangsForTests(langs: readonly string[] | null): void {
  routerLangsOverride = langs;
}

export function routerLangs(): readonly string[] {
  return routerLangsOverride ?? ROUTER_LANGS;
}

/** Whether `lang` (i18next's code) is on for the router: the code or its base language. */
export function routerLangOn(lang: string, langs: readonly string[] = routerLangs()): boolean {
  if (langs.length === 0) return false;
  return langs.includes(lang) || langs.includes(lang.split("-")[0]);
}

// ---------------------------------------------------------------------------
// What the resident model may be asked
// ---------------------------------------------------------------------------

/** One thing a caller wants of the resident model. */
export type ModelUse =
  | { kind: "generate"; gen: CoachGenKind }
  | { kind: "choice" }
  | { kind: "prose" };

export type RoleCaps = Pick<CoachCapabilities, "modelResident"> & Partial<Pick<CoachCapabilities, "modelRole" | "routerCatalogue" | "routerCold">>;

/** The resident model's role: null with nothing resident; "stock" from an older Rust side that does not say. */
export function residentRole(caps: RoleCaps | null | undefined): "stock" | "router" | null {
  if (!caps || !caps.modelResident) return null;
  return caps.modelRole ?? "stock";
}

/**
 * THE question "is a model ready that may do this?", the frontend's half of
 * Rust's `coach::model_may`. Nothing resident: nothing. A stock model:
 * everything. The router: Ask's choice only, and only when the version it
 * learnt is this app's (`routerCatalogueVersion()`). Speed, language and the
 * Take are each caller's own further clauses; this is only "may".
 */
export function modelMay(use: ModelUse, caps: RoleCaps | null | undefined, appVersion?: string): boolean {
  const role = residentRole(caps);
  if (role === null) return false;
  if (role === "stock") return true;
  if (use.kind !== "choice") return false;
  // Its warm-up owed (held or cancelled): not asked until it is warm.
  if (caps?.routerCold === true) return false;
  const learnt = caps?.routerCatalogue ?? "";
  return learnt !== "" && learnt === (appVersion ?? routerCatalogueVersion());
}
