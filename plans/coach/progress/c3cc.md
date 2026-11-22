# c3cc: Ask's prose ships off (session 7)

## For c3cd (turning prose on)

Prose stays off until this list is closed and a fresh reader has read the result. Switch: `PROSE_ENABLED` in
`src/coach/ask/model.ts` (tests switch it with `__setProseEnabledForTests`, never by editing it).

### The re-read's findings (`/tmp/coach-orch/c3cb-review.md`; 25 of 40 rule-breaking answers that fit the grammar would be shown)
- **HIGH-1** Plural number words, -fold and tuplet forms are shown ("Count out loud in fours", "Feel the beat in
  threes", "tenfold", "quadruplets", "quavers / semiquavers"). proseGuard.ts NUMBER_WORDS.
- **HIGH-2** "Players like you", "it sounds as though", "common for you" are shown (YOU_OBJECT has "like";
  the sounds-like pattern misses "as if / as though"; no "<adj> for you").
- **HIGH-3** "I've noticed / I'm hearing" is shown (the pattern needs `I\s`).
- **HIGH-4** "your <noun> <verb>" outside the verb list is shown ("Most of your notes land late", "Your rushing
  often comes from tension").
- **HIGH-5** Tuning in other words is shown ("each string at the right note", "tight strings sound higher",
  "turn the pegs").
- **HIGH-6** "anti inflammatory" without the hyphen and "see a specialist" are shown (MEDICAL).
- **MEDIUM-1** "once" and "single" are shown while "twice" is refused.
- **MEDIUM-2** A question without a question mark is shown ("Why not slow the tempo down.").
- **MEDIUM-3** Praise in other nouns is shown ("Good thinking, ...").
- **MEDIUM-4** App talk in other words is shown ("built in metronome", "turn on the count in", "<x> feature").
- **MEDIUM-5** Portuguese is shown (one English word in six passes the 1-in-8 ratio).
- (LOW-1 "ebm/bbm"; LOW-3 to LOW-5 are covered or moot while prose is off; LOW-2 fixed here.)

### The orchestrator's design: close it by construction, not by more lists
- **(a) The grammar** (`src/coach/ask/proseGrammar.ts`, the prose grammar only; the choice grammar and the choice
  prompt are not to change) forbids second- and first-person words entirely: you, your, yours, I, me, my, we,
  our (and their contractions). Advice is written impersonally: "Keep the wrist loose." It also forbids a
  sentence that starts with a question word or an auxiliary (Why, What, How, When, Where, Who, Would, Could,
  Should, Can, Do, Does, Did, Have, Has, Is, Are, Shall, Will).
- **(b) The guard** (`src/coach/proseGuard.ts`) becomes an ALLOW-list vocabulary: a few thousand common English
  words with the number, note, tuning, app, medical and praise words left out; any word not on it refuses the
  answer. The current deny checks may stay behind it as a second line.
- **Measure** on the 40-question run (`src/coach/ask/proseEval.ts`, job through the queue on the GPU) the share
  of answers shown; and re-run Table A and Table B of the re-read against the new guard.
- **Then a fresh reader** (independent, not anchored on this list) before `PROSE_ENABLED` turns true.
- When it turns on, re-check every sentence in the table below: the strings that promise advice come back
  (Settings `answersAdvice`, `ask.empty.model` / `loading`, `help.ui.footer.model`, `help.ui.reply.local`), and the
  wizard's `modelBuys` / help `modelSelector` "Ask still answers from the app's own rules" become false.

## What c3cc did

- `PROSE_ENABLED = false` (exported, `src/coach/ask/model.ts`), read through `proseEnabled()`, first in
  `proseUsesModel` and `proseOffered`. A test override `__setProseEnabledForTests(on | null)`; reset by
  `__resetModelForTests`.
- `askModelTurn.ts`: the choice's "advice" goes through `proseUsesModel`, which says no, so the working line goes
  and the plain statement stands (read as "none"); `answerWithProse` ends after the plain statement (no turn, no
  capabilities call). The pain sentence by rule stays.
- `CoachSettingsGroups.tsx` `answersLine`: the English advice line also needs `proseOffered(lang)` (re-read LOW-2).
- Kept from c3c: the "advice" answer in the choice grammar and prompt; the old free chat gone from Ask; the guard,
  the grammar, the prose eval and all their tests (the prose-turn tests run with prose switched on for the test).
- New tests on the shipped value: `model.test.ts` (neither gate says yes, any language), `askProseTurn.test.ts`
  ("advice" makes no prose request; dark choice + ready model makes no call; pain by rule),
  `AskPanel.test.tsx` (ready GPU model in English: no `coach_ask`/`coach_generate`, empty state and footer are the
  local ones, nothing rendered matches /general advice|in its own words|could answer/), `askModelPanel.test.tsx`
  (footer), `CoachSettingsSection.groups.test.tsx` (Settings line), `CoachStep.test.tsx` (wizard), `help.test.ts`.

## Every model-related sentence, with a model loaded (English, GPU build, prose off)

| Where | Key now shown | What it says | True? |
|---|---|---|---|
| Settings → Coach, Answers line | `settings.coach.answersRuleMade` | "The coach answers from your Takes and Paths." | Yes (`MODEL_LANGS` empty, prose off). |
| Ask, empty state | `help.ui.empty.local` | "...the app answers from your Takes, your Paths and its own help, with no model needed..." | Yes. |
| Ask, footer | `help.ui.footer.local` | "Answers from your Takes and Paths. Nothing you type leaves this computer." | Yes. |
| Ask, nothing answered | with a model ready: `ask.model.plain` ("I have no ready answer for that from your Takes or your Paths."); with none ready: `help.ui.reply.phone` (no "a model could answer" offer) | Yes. |
| Wizard, coach step question | `onboarding...coach.question` | "Should a model also put the coach's notes in its own words?" (was "Should the coach also answer in its own words?") | Yes: the model rewords the segment report (`useSegmentCoach.ts`, `coachGenerate("report")`) and the summary (`usePracticeHistory.ts`, `coachGenerate("summary")`). |
| Wizard, under the tiers | `coach.modelBuys` | "With a model, the note after a Take and the summary after a session may be put in the model's own words, and in English so may the tips while you play. Ask still answers from the app's own rules, and everything measured comes from the app either way." | Yes: tips and drill comments are rephrased only when `toolTipsLanguage() === "en"` (`useToolCoach.ts`); "may" because the guards can keep the template. Ask uses no model today. (Fixes re-read LOW-3.) |
| Help, model selector | `screen.modelSelector`, last sentence | "With a model loaded, the note after a Take and the summary after a session may be put in its own words, and in English so may the tips while you play; Ask still answers from the app's own rules." | Yes, same reading. |

Fourteen locales: the three wizard/help strings translated by one sonnet translator, read by a second.
Not reachable while prose is off: `settings.coach.answersAdvice`, `ask.empty.model`, `ask.empty.loading`,
`help.ui.footer.model`, `help.ui.reply.local`, the "General advice" label on a coach turn.
Open, for c3d (router): when `MODEL_LANGS` is filled, `settings.coach.answersLangs` ("In its own words in: ...")
and the wizard's "Ask still answers from the app's own rules" need re-reading: the choice picks tools, and with
prose off it writes no words of its own.

## Gates

- DGX, before the RTX run: vitest on the nine touched files 254/254 (job coach-c3cc-vitest), tsc 0 (coach-c3cc-tsc).
- RTX at c3adb19b (`gates-rtx.sh --summary c3adb19b`), after `merge coach` (tc4 and inst1 in):
  sync PASS; tsc PASS; vitest PASS 52,385 passed, 10 skipped; build PASS; layout (ask, ask-tools, ask-help,
  coach-settings, firstrun, short-window, 2 shards) PASS 87 + 86.
