# c3ce: Ask's general advice per loaded model: Studio may, Standard may not (session 8)

Branch `coach-c3ce` from `coach` (8f57c323). Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "c3ce".

## 1. The decision (`src/coach/ask/model.ts`)

`PROSE_ENABLED` is gone; `PROSE_MODELS = { standard: false, full: true }`. `proseEnabled(loaded = loadedModelTier())`
reads the model that is loaded and ready: the loader's row in state "ready" (resident, current family, no load in
flight; `getCoachModelSnapshot()`, read in a try so a test mock without it reads "none"). Nothing loaded, a load in
flight, weights wanting an update, or anything the table does not name: no. `proseUsesModel` and `proseOffered`
read it first; English (`proseLang`) and a GPU backend stay their own gates. `proseOffered(lang, model?)` takes the
model a caller speaks of (Ask's empty state while Studio loads; Settings' line for the chosen tier). The tests'
override `__setProseEnabledForTests(true|false|null)` stays and wins over the table.

| loaded | language | backend | a prose call | sentences promising advice |
|---|---|---|---|---|
| Studio (`full`) | English (en, en-*) | metal, vulkan | yes | yes |
| Studio | English | cpu | no | no |
| Studio | any other | any | no | no |
| Standard | any | any | no | no |
| none / loading / unknown / router | any | any | no | no (loading: the line for the model on its way) |

Table test: `src/coach/ask/model.prose.test.ts` (3 loaded x 3 chosen x 17 languages x 4 backends).

## 2. Vocabulary

`proseVocabulary.ts` field "leg c3ce's additions": blocked blocking contact contacted contacting contacts endurance
equally highlight highlighted highlighting highlights lowest qualities quality tensed tenses tensing waist waists
width widths. Each through `deniedWord` (test). key, solo, was, multiple, whole, quantity stay off (test).
"lowest" was on c3cd's NEVER list (tuning) in `proseVocabulary.test.ts`; it came off by the brief's decision
("low" stays on it). Flagged for the fresh reader.

## 3. Strings (English; fourteen locales by four sonnet translators, each read by a second sonnet reader)

- `settings.coach.answersAdvice`: "The coach answers from your Takes and Paths. With Studio ready, it may also give general advice in English, labelled as such." (shown for Studio chosen and usable, English, not CPU)
- `ask.empty.model`: "... To a general question about playing or practice, the Studio model on this computer may add advice in its own words, labelled as general advice." (Studio ready)
- `ask.empty.loading`: "... The Studio model you chose is getting ready; once it is, it may add general advice in its own words, labelled as such." (Studio loading)
- `help.ui.footer.model`: "Answers from your Takes and Paths, and general advice in its own words from the Studio model on this computer. Nothing you type leaves it." (Studio ready)
- `help.screen.modelSelector` end: "...; Ask answers from the app's own rules, and in English Studio may also add general advice in its own words, labelled as such." (both models)
- `onboarding.coach.modelBuys`: "... Ask answers from the app's own rules; in English, Studio may also add general advice in its own words, labelled as such. Everything measured comes from the app either way." (both models)
- Unchanged, still unreachable: `help.ui.reply.local` (the offer when no model is ready: the offer is read from the loaded model, so none), `settings.coach.answersLangs` (`MODEL_LANGS` empty).
- With Standard: every line is as before (rule-made lines; no prose call).

## 4. Held to (tests)

`askProseTurn.test.ts` "prose as shipped (c3ce)": Studio loaded, English, GPU: plain statement then one prose
call, shown as a `coach` turn; the guard refuses: nothing; one bad sentence among good ones: nothing at all;
a Take starting cancels the generation (`cancel_generation`) and drops it; another language / a CPU backend: no
call; Studio chosen but not ready: no call. Standard loaded: as before. `AskPanel.test.tsx`: Studio ready shows
the Studio strings and the answer under "General advice"; Studio loading says so; Standard loading promises nothing.

## Measure

8B run: job coach-c3ce-prose-8b-2, `~/scratch/yames-c3ce-results/prose-8b-2/`, shown answers in
`/tmp/coach-orch/s8/prose-8b-shown-2.md`.

- **21 / 40 shown (52%; was 14)**, violations 0; refused numberWord 9, vocabulary 6 (key 2, multiple, quantity,
  solo, was, whole: all on the stay-off list), medical 2, notEnglish 1, aboutApp 1. The 14 shown before are shown
  again word for word; the 7 new (002, 007, 009, 022, 025, 027, 028) read by the leg: sound, no rule broken.
- Median 4878 ms / p90 5829 ms (run 1: 1227 / 2896): the GPU was shared with two 16 GB training jobs; contended.
- Fixtures: Table A 0 / 40 shown, Fixture B 0 / 40 shown, Table B (honest) 3 / 15 shown: unchanged by the ten words.

## Gates

(below when in)
