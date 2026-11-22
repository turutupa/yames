/**
 * What `scripts/coach-train.mjs` bundles (esbuild, as `coach-eval.mjs` bundles
 * `evalEntry.ts`). Pure re-exports; the script does the files.
 */
export { localizePack, readOverlay } from "../../paths/strings";
export { PATH_SCHEMA_VERSION } from "../../paths/format";
export { COACH_TOOLS } from "../tools/registry";
export { checkCall } from "../tools/run";
export { FACT_CARDS } from "../ask/intents";
export { EVAL_LANGUAGES, parseSetFile } from "../ask/evalWorld";
export { languageData, generateLanguage, splitValidation, countRecords, countBy, mergeWordings, checkWordings, DEFAULT_MIX, CARD_MIX, C3D2B_MIX, PG1_MIX } from "./generate";
export { LeakGuard } from "./leakage";
export { renderRecord } from "./render";
export { namedFacts, namedTitles, choicePrefix, CHOICE_TOOLS_TOKENS, CHOICE_CARDS_TOKENS, CHOICE_PREFIX_TOKENS, CHOICE_CONTEXT_TOKENS } from "../ask/choicePrompt";
export { estimateTokens } from "../context";
export { toolCatalogue } from "../tools/registry";
export { EVAL_CARDS } from "../ask/evalCards";
export { commandTableFor } from "../ask/commandTable";
export { gbnfToRegExp } from "./gbnf";
