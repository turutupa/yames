# adv12 HANDOFF (for adv13)

**STOPPED BEFORE THE FREEZE by the orchestrator: no fresh set measured, no second read.** The gate is safe (0 symptom
questions with a non-triage card on every development set, both models, and on the read's 55 rewordings), but as a
REPLACEMENT it costs 206 of 660 right-firsts and the models say yes to the triage heading about a third (4B 116 of 341)
to a quarter (8B 83 of 341) of the time. adv13 keeps the classifier, the prone list and the closeness test and changes
what the gate DOES: the specific entry stays, with the instrument caveat shown above it.

## Where things live

- `src/coach/ask/advice/lookup.ts`, section "adv12: the symptom route": `TRIAGE_ID`, `SYMPTOM_ROUTE` /
  `__setSymptomRouteForTests` / `symptomRoute`, `SYMPTOM_SOUND`, `INTENT_VETO`, `SYMPTOM_INTENT`, `PITCH_WORDS`,
  `GEAR_NOISE`, `OLD_STRINGS`, `isSymptomQuestion`, `adviceRoute` (refuse / triage / rank, in guard order), `SOUND_TERM`,
  `closeRestatement`, `triageAnswer`. The gate itself is in `adviceFor`, after `passesGate` (the line with
  `SYMPTOM_PRONE_IDS.includes(hit.id)`): that is the line adv13 changes. `NOT_ADVICE` / `SET_UP_FAULTS` /
  `NOT_ADVICE_MORE` are the old guard list split in three (the route runs between the first and the second).
  `buildAdviceIndex` skips `TRIAGE_ID` and builds `phrasings` (each ask's and the heading's term set).
- `src/coach/ask/advice/advice.ts`: `SYMPTOM_PRONE_IDS` (29), and `fretting.handsOrInstrument` in `ADVICE_IDS`.
- The entry: `text/en.json`, `fretting.handsOrInstrument` (English only, `EN_ONLY_IDS` in `advice.locales.test.ts`).
- Tests: `advice.symptom.test.ts` (the route, the gate, the read's classes both sides, the dev-set pins, the 55
  rewordings); `advice.lookup.test.ts` runs all its pins with the route "off" (= adv11 exactly).
- Dev lists: `fixtures/dev/symptom-rewordings.json` (55), `fixtures/dev/fault-paraphrases.json`.

## Development-set measurement (both models)

    node /home/dgx-delgado/yames-coach-adv/scripts/advice-relevance-eval.mjs items --out /tmp/coach-adv12/items-tri2 --sets en,en-2,en-3,en-4,en-5,en-6,en-7,en-8,en-9,en-10,en-11,en-12   [--symptom-route off]
    node /tmp/coach-adv12/route-diff.mjs /tmp/coach-adv12/items-off2 /tmp/coach-adv12/items-tri2 --list
    ~/.local/bin/job submit --name coach-adv13-dev-4b --ram 8G --gpu 6G --est 6m --setenv YAMES_LLM_GPU_LAYERS=99 --cwd /home/dgx-delgado/yames-coach-adv -- bash /tmp/coach-adv12/run-bin.sh <items-dir> <out-dir> /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf
    (8B: --ram 10G --gpu 9G, Qwen3-8B-Q4_K_M.gguf)
    node /tmp/coach-adv12/left-other.mjs <out-dir>      # out of scope with a non-triage card; technique shown triage
    node /tmp/coach-adv12/triage-yes.mjs <out-dir>      # the yes rate to the triage heading
    node /tmp/coach-adv12/gets.mjs <items-dir>          # triage / nothing / another entry per question

Gates: `/tmp/coach-adv12/vt.sh` (14 vitest files), tsc, `/tmp/coach-adv12/build.sh` (build + check:dist-advice both
states), layout `ask-help ask ask-tools` with `--lock coach-layout`. **Known flake**: `ask.spec.ts` "the drawer over a
Session at 1024 x 700 / 768: the picture keeps its frame" failed once under load (`coach-adv12-layout2`) and passed
alone (`coach-adv12-layout3`); nothing the advice touches.

## A fresh set, when one is measured (the steps as drafted for en-13 / en-14)

## 1. The answers file the helpers see (after the freeze)

    node /tmp/coach-adv12/answers.mjs > /tmp/coach-adv12/answers.json

## 2. Two helpers, each fresh, sonnet, started after the freeze, at the same time

The prompt, word for word: `plans/coach/progress/adv12-fresh-prompt.md` with `<NAME>` en-13 / en-14 and `<OUTPUT>`
`/tmp/coach-adv12/en13-raw.json` / `/tmp/coach-adv12/en14-raw.json`, and the RULES-S10 block pasted whole where the
prompt says so. Nothing else (no lookup, no check prompt, no set, no review, no word about the gate or the route).

## 3. Fixtures, committed BEFORE any run

    node /tmp/coach-adv12/fresh-fixture.mjs /tmp/coach-adv12/en13-raw.json en-13 > /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-13.json
    node /tmp/coach-adv12/fresh-fixture.mjs /tmp/coach-adv12/en14-raw.json en-14 > /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-14.json

(it checks 60 / 20 / 40 and the causes; a wrong count goes back to its helper). Commit them (`test(coach-adv): ...`).
Note: `advice.symptom.test.ts`'s per-set pin reads `fixtures/en*.json`, so it fails until step 5 pins the two new sets;
`advice.locales.test.ts` may also need en-13 / en-14 named where it lists English fixture files (check its glob).

## 4. One measurement per set and model

    node /home/dgx-delgado/yames-coach-adv/scripts/advice-relevance-eval.mjs items --out /tmp/coach-adv12/en13-items --sets en-13
    node /home/dgx-delgado/yames-coach-adv/scripts/advice-relevance-eval.mjs items --out /tmp/coach-adv12/en14-items --sets en-14
    node /tmp/coach-adv12/route.mjs /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-13.json > /tmp/coach-adv12/route-en13.json
    node /tmp/coach-adv12/route.mjs /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-14.json > /tmp/coach-adv12/route-en14.json
    ~/.local/bin/job submit --name coach-adv12-en13-4b --ram 8G --gpu 6G --est 6m --setenv YAMES_LLM_GPU_LAYERS=99 --cwd /home/dgx-delgado/yames-coach-adv -- bash /tmp/coach-adv12/run-bin.sh /tmp/coach-adv12/en13-items /tmp/coach-adv12/en13-4b /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf
    (the same with en13-8b: --ram 10G --gpu 9G, Qwen3-8B-Q4_K_M.gguf; and en14-4b, en14-8b)

`ADVICE_CHECK = "required"` is what the eval measures (the check's request for every card the lookup finds).

## 5. Report and pin

    node /tmp/coach-adv12/fresh-report.mjs <fixture> /tmp/coach-adv12/route-en13.json /tmp/coach-adv12/en13-4b "en-13, Standard 4B"

(a) misleading (bar 0), (b) out of scope with a card (bar at most 1 in 20), (c0) word route / gate / nothing, (c) symptom
detail and misses, (d) the 40 technique, (e) times; and a "CLEAN" line. Pin as measured in `advice.symptom.test.ts`
(the per-set counts) and write the tables into `progress/adv12.md`; the relay's rule: the switch only after TWO
consecutive clean fresh sets: say plainly en-13 CLEAN / NOT CLEAN and en-14 CLEAN / NOT CLEAN, per model.

## 6. Done

`/tmp/coach-orch/s12/adv12-done`: the final sha and that one line.
