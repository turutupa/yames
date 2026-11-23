# strfix (session 14, 2026-11-22): three sets of untrue or off-rule strings

Branch `coach-strfix` from `coach` 93f58ce7.

1. **Tool runs no longer keeps Sessions** (since tr22, 8a030ce7). `help.entry.screen.progress`
   and `help.entry.word.toolRuns` in fifteen locales now say "in the tools with Listen on" and
   that a Session's Takes are on Progress under their Exercise (30 strings; ru agreement fixed
   after the read-back). `help.test.ts` checks both English lines. `TOOLS_PARITY.md` rows on
   `save_session` (former lines 1327 and 1417) carry a dated note; history left as written.
2. **Italian "take" is masculine**: 110 strings across nine `src/locales/it/*.json` files;
   `src/containers/coach/itTakeGender.test.ts` (the test lives there, not under `src/coach/`)
   now sweeps every Italian locale file with a pattern list and one listed false friend.
3. **German "Messlatte" / "Latte": not changed.** The premise does not hold: Messlatte IS the
   German pass-mark word the rename leg chose (`plans/COACH_I18N_BRIEF.md` glossary:
   "Messlatte (chip: Latte)"; commit f9ca56bd), it is used in about 99 German strings, and
   `src/test/parity/passMarkWord.test.ts` requires /latte/i in every German string whose English
   says "pass mark" (its header: "asticella, the high-jump crossbar, as de Messlatte, es listón,
   pl poprzeczka, ru планка"). German's bar of music is "Takt", and no pass-mark string uses it.
   Replacing it would coin a new term in ~99 strings against the glossary and that test: a
   decision for the owner, not a string fix. Open point for the orchestrator.

Gates: see the final report (jobs coach-strfix-tsc, coach-strfix-vitest, coach-strfix-build).
