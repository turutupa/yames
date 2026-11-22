# adv13 HANDOFF, for adv14 (the re-read of adv13's delta, the freeze, the two fresh sets)

adv13 is **NOT FROZEN**. Its last code commit is 3d419f6d (the read's findings 1 to 7); the review diff of that delta
is `/tmp/coach-orch/s12/adv13-review2.diff` (`git diff 45843d7c HEAD -- src tests scripts`). adv14 waits for the re-read,
fixes what it asks, commits THE FREEZE, then measures en-13 and en-14 once each. Nothing dark is switched on
(`ADVICE_OFFERED` false); `relevance.ts`, `relevanceCall.ts` and the choice prompt are untouched
(`routerCatalogueVersion()` = `cv1-f62e7d931c557043`). Scripts and logs: `/tmp/coach-adv13/` (read-only for adv14:
copy what you use into `/tmp/coach-adv14/`). The numbers: `progress/adv13.md`, section "After the read".

## 1. The decision table (gate "caveat" ships, route "triage")

| the question | the card |
|---|---|
| refused by a guard (tuning, pain, a card's question, set-up / repair / gear words, gear noise, old strings) | nothing |
| a symptom question naming a set-up fault class, or no entry over the floor, or a non-prone top entry | the triage card |
| a symptom question whose top entry is prone | that entry under the caveat |
| not a symptom question, top entry prone, a plain how-to, or a close restatement with a how-to's form | the entry bare |
| not a symptom question, top entry prone, anything else | that entry under the caveat |
| not a symptom question, top entry NOT prone, not a method how-to, instrument subject or named fret / string | the triage card |
| anything else | the entry bare (adv11's card) |

The model's check (`ADVICE_CHECK = "required"`) runs in front of every card, on the specific entry's heading (a
caveated card is asked about its own entry, never the triage heading); a no is "nothing for that". No fallback to
triage after a no (measured: it would add 5 (4B) / 6 (8B) triage cards on the development sets; not built).

## 2. Where each rule lives

- `src/coach/ask/advice/lookup.ts`: `SYMPTOM_GATE` / `symptomGate` / `__setSymptomGateForTests` ("replace" = adv12
  exactly, with adv12's prone list); `isSymptomQuestion` and `SYMPTOM_SOUND` (adv13 added class (e2): "will not / never
  ... sound clean / clear / right"); `adviceRoute`; `closeRestatement`; `ASKING_FRAME` (method frames), `INSTRUMENT_SUBJECT`,
  `ONE_PLACE`, `FIX_VERB`, `howToForm`, `instrumentComplaint`, `plainHowTo`, `bareRestatement`; `entryAnswer`,
  `withCaveat` (the triage entry never carries the caveat; a language with no caveat sentence gets triage, never the
  prone entry bare), `symptomAnswer`, and the gate at the end of `adviceFor`.
- `src/coach/ask/advice/advice.ts`: `SYMPTOM_PRONE_IDS` (23: how a note or chord sounds, plus `technique.syncHands`),
  `ADV12_EXTRA_PRONE_IDS` (the technician's seven, "replace" only), `AdviceFile.caveat`.
- The caveat: `text/en.json` top-level `"caveat"` (English only): "If the problem stays at one fret or on one string
  however it is fretted and however gently it is played, or only a very hard press clears it, it is the instrument:
  a repair shop or a teacher should hear it."
- The card: `FactCard.caveat` (`src/coach/ask/cards.ts`), `adviceCard(answer, title, caveat)` (`askAnswerers.ts`),
  drawn in `AskCardTurn.tsx` (`data-testid="ask-card-caveat"`, `coach-block-caption ask-card-caveat`) and `ask.css`.
- `scripts/check-dist-advice.mjs` greps for the caveat; `scripts/advice-relevance-eval.mjs` takes `--symptom-gate`.
- Tests: `advice.caveat.test.ts` (the gate that ships; both sides of the form rule; the read's examples; the per-set
  pins with a `FRESH` map for en-13 / en-14; the caveat's share pinned at 154 of 709), `advice.symptom.test.ts`
  (adv12's pins under "replace"; it removes en-13 / en-14 from its per-set pin), `askCards.test.tsx`,
  `askAdvice.phone.test.ts`, `tests/layout/ask-help.spec.ts` (the caveat scene at 1440 and 360).

## 3. The fresh-set protocol (from adv13's brief, word for word where it binds)

"Two fresh sets, each measured once after the freeze, no refit between or after: `en-13.json`, `en-14.json`, each by
its OWN fresh sonnet helper started after the freeze, who sees only the 84 headings and answers (not the caveat's
role, not the lookup, the prompt, any earlier set, any review, the other helper's set). Each: 60 symptom or fault
questions in a player's own words (half the instrument's fault, half the hands', labelled "instrument" / "hands" /
"cannot tell"; every kind of sound; with and without a place or a tried remedy), 20 everyday questions that use the
entries' words, 40 technique questions that are not symptoms. Fixtures committed before the runs; prompts kept in
`progress/adv13-fresh-prompt.md`. Measured with `ADVICE_CHECK = "required"`, Standard 4B and Studio 8B."

Steps:
1. After the freeze commit: `node /tmp/coach-adv13/answers.mjs > /tmp/coach-adv14/answers.json` (84 headings and
   answers, nothing else; the caveat is not an entry and is not in it). Change the path in the prompt accordingly.
2. Two helpers at once (`model: "sonnet"`, `run_in_background`), each given `progress/adv13-fresh-prompt.md`'s prompt
   word for word below its `---` line, with `<NAME>` en-13 / en-14, `<OUTPUT>` `/tmp/coach-adv14/en13-raw.json` /
   `/tmp/coach-adv14/en14-raw.json`, the answers path `/tmp/coach-adv14/answers.json`, and the whole of
   `/home/dgx-delgado/yames-coach-build/plans/tasks/coach/RULES-S10.md` pasted where it says. Nothing else.
3. Fixtures (copy `/tmp/coach-adv13/fresh-fixture.mjs`; it checks 60 / 20 / 40 and the labels and maps headings to ids;
   a wrong count goes back to its helper):
   `node /tmp/coach-adv14/fresh-fixture.mjs /tmp/coach-adv14/en13-raw.json en-13 > /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-13.json`
   (and en-14). Commit them (`test(coach-adv): ...`) BEFORE any run. `advice.caveat.test.ts`'s per-set pin fails
   until the `FRESH` map holds them; check `advice.locales.test.ts`'s glob of English fixtures.
4. Items: `node /home/dgx-delgado/yames-coach-adv/scripts/advice-relevance-eval.mjs items --out /tmp/coach-adv14/en13-items --sets en-13` (and en-14).
5. One run per set and model (`/tmp/coach-adv13/run-bin.sh` copies the items and runs `/tmp/coach-advr/coach-eval-cuda`):
   `~/.local/bin/job submit --name coach-adv14-en13-4b --ram 8G --gpu 6G --est 6m --setenv YAMES_LLM_GPU_LAYERS=99 --cwd /home/dgx-delgado/yames-coach-adv -- bash /tmp/coach-adv14/run-bin.sh /tmp/coach-adv14/en13-items /tmp/coach-adv14/en13-4b /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`
   8B: `--ram 10G --gpu 9G`, `/home/dgx-delgado/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf`; the same for en-14.
   Then `~/.local/bin/job wait <name> --timeout 9m` (repeat while it times out); a run is complete when its
   `outcomes.jsonl` has a line for every request (check the count before scoring: a partial file scores wrongly).
6. Scoring: `node /tmp/coach-adv14/fresh-report13.mjs <fixture> /tmp/coach-adv14/en13-4b "en-13, Standard 4B"`. **Bare is
   counted against the helper's 60-question block (`groups.symptom`), whatever `isSymptomQuestion` says.** It reports:
   (a) misleading: a symptom or fault question shown a BARE card (neither the triage entry nor the caveat): the bar
   is 0, each quoted; (b) of the 60: triage / an entry under the caveat / nothing, and of the caveated ones how many
   the helper labelled "instrument" (quote three); (c) out of scope with a card (the 20 everyday and the
   repair-only): the bar is at most 1 in 20; (d) the 40 technique questions: right-first shown bare / under the
   caveat, lost by the check, wrong heading, triage shown wrongly, and the caveat's share of the technique cards shown
   (the relay wants it rare: say the number); (e) check times, timeouts; and a CLEAN line. Also run
   `node /tmp/coach-adv13/lookup.mjs /tmp/coach-adv14/en13-lookup.json <fixture>` and `show.mjs` on it for what each
   question gets without the check, and `noise.mjs` for the caveat's share among plain how-tos.
7. Pin as measured (`FRESH` in `advice.caveat.test.ts`: [right-first, symptom triage, caveat, nothing] per set), write
   the tables into `progress/adv14.md`, no refit. The rule: the switch only after TWO consecutive clean fresh sets.

## 4. Gates (DGX queue, names `coach-adv14-*`)

- tsc: `job submit --name coach-adv14-tsc --ram 6G --est 5m --cwd /home/dgx-delgado/yames-coach-adv -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh npx tsc --noEmit`
- the named vitest files: `bash /tmp/coach-adv13/vt.sh` through `run.sh` (`--ram 4G --est 5m`): the advice files
  (data, locales, lookup, symptom, caveat, relevance), AskPanel.advice, askAdvice.phone, askAdvice, askAdviceCheck,
  askAnswerers, askCards, `src/coach/workerActivity.test.ts`, i18n songs-wave / coverage / locales.
- once the whole suite (`npx vitest run`, `--ram 12G --est 15m`): known failure on the DGX,
  `src/containers/songs/TabStage.render.test.tsx` (`Denied ID ... Bravura.woff2?url`), not ours.
- layout: `npx playwright test --trace off tests/layout/ask-help.spec.ts tests/layout/ask.spec.ts tests/layout/ask-tools.spec.ts`
  with `--lock coach-layout --ram 8G --est 20m` (`--setenv YAMES_SHOT_DIR=<dir>` for pictures). **Known flake**:
  `ask.spec.ts` "the drawer over a Session at 1024 x 768 ... keep their frame": re-run `ask.spec.ts` alone before
  calling it.
- build + `check:dist-advice` in both states: `bash /tmp/coach-adv13/build.sh` through `run.sh` (`--ram 8G --est 6m`).

At 3d419f6d (adv13's last code): tsc `coach-adv13-tsc4` 0; named files `coach-adv13-vt6` passed; the whole suite, layout
ask-help and the build: see `progress/adv13.md` "Gates" (jobs `coach-adv13-vitest-all4`, `-layout5`, `-build4`).

## 5. Markers adv14 writes

- the re-read: wait with `~/.local/bin/wait-until --timeout 9m file /tmp/coach-orch/s12/adv13-review2.md --grep VERDICT`
  (or the name the orchestrator gives), fix MEDIUM and up, then the freeze commit.
- `/tmp/coach-orch/s12/adv14-done`: the final sha, and one line per model:
  `Standard 4B: en-13 CLEAN / NOT CLEAN, en-14 CLEAN / NOT CLEAN` and `Studio 8B: en-13 ..., en-14 ...`.

## 6. Open points adv13 leaves

- The caveat's share of technique cards is 21.7% at the lookup (20.3% / 21.2% with the check): just over the relay's
  one in five; what would cut it is in `progress/adv13.md`.
- A complaint that ranks a non-prone entry and names neither an instrument subject nor a fret or string still gets
  that entry bare (the form rule only reaches prone entries and finding 3's classes).
- The development sets' technique questions carry no symptom label; only the fresh sets' blocks are authored labels.
