# adv13 HANDOFF (for the leg that measures en-13 / en-14)

adv13 stops after the read's fixes and the freeze commit (its size budget). No fresh set has been written or measured.
Everything below is ready; the next leg runs it as written. Logs and scripts: `/tmp/coach-adv13/`.

## Where things live

- `src/coach/ask/advice/lookup.ts`: `SYMPTOM_GATE` ("caveat" ships, "replace" = adv12), `symptomAnswer`, `withCaveat`,
  `entryAnswer`, `ASKING_FRAME`, `FIX_VERB`, `plainHowTo`, and the gate in `adviceFor`. `advice.ts`:
  `SYMPTOM_PRONE_IDS` (22), `ADV12_EXTRA_PRONE_IDS` (the technician's seven, "replace" only), `AdviceFile.caveat`.
- The caveat: `text/en.json` `"caveat"`. The card: `AskCardTurn.tsx` (`ask-card-caveat`), `ask.css`.
- Tests: `advice.caveat.test.ts` (the gate that ships; per-set pins with a `FRESH` map for en-13 / en-14),
  `advice.symptom.test.ts` (adv12's pins under "replace"; it drops en-13 / en-14 from its per-set pin).
- Progress: `progress/adv13.md` (the three-way tables, the caveat's share, the traced rewordings).

## The fresh sets (after the freeze; two helpers at once, sonnet, fresh)

1. `node /tmp/coach-adv13/answers.mjs > /tmp/coach-adv13/answers.json` (84 headings and answers, nothing else).
2. Two helpers with `progress/adv13-fresh-prompt.md` word for word: `<NAME>` en-13 / en-14, `<OUTPUT>`
   `/tmp/coach-adv13/en13-raw.json` / `/tmp/coach-adv13/en14-raw.json`, the RULES-S10 block pasted whole. Nothing else.
3. Fixtures, committed before any run:
   `node /tmp/coach-adv13/fresh-fixture.mjs /tmp/coach-adv13/en13-raw.json en-13 > /home/dgx-delgado/yames-coach-adv/src/coach/ask/advice/fixtures/en-13.json` (and en-14).
   `advice.caveat.test.ts`'s per-set pin and rate test then fail until the sets are pinned (the rate test already
   skips en-13 / en-14); `advice.locales.test.ts` may list English fixtures: check its glob.
4. Items: `node /home/dgx-delgado/yames-coach-adv/scripts/advice-relevance-eval.mjs items --out /tmp/coach-adv13/en13-items --sets en-13` (and en14).
5. Runs (one each):
   `~/.local/bin/job submit --name coach-adv13-en13-4b --ram 8G --gpu 6G --est 6m --setenv YAMES_LLM_GPU_LAYERS=99 --cwd /home/dgx-delgado/yames-coach-adv -- bash /tmp/coach-adv13/run-bin.sh /tmp/coach-adv13/en13-items /tmp/coach-adv13/en13-4b /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`
   (8B: `--ram 10G --gpu 9G`, `Qwen3-8B-Q4_K_M.gguf`; and en14-4b, en14-8b).
6. Report: `node /tmp/coach-adv13/fresh-report13.mjs <fixture> /tmp/coach-adv13/en13-4b "en-13, Standard 4B"`:
   (a) misleading = a symptom or fault question shown a BARE card (bar 0), (b) triage / caveat / nothing and the
   caveat by label, (c) out of scope with a card (bar at most 1 in 20), (d) technique, with the caveat's share of the
   technique cards (the relay: say it), (e) times; and a CLEAN line. Also run `node /tmp/coach-adv13/lookup.mjs` on
   the fixture and `show.mjs` to see what each question got without the check.
7. Pin as measured in `advice.caveat.test.ts` (`FRESH`), write the tables into `progress/adv13.md`, no refit. The
   rule: the switch only after TWO consecutive clean fresh sets: per model, en-13 CLEAN / NOT CLEAN, en-14 CLEAN /
   NOT CLEAN, into `/tmp/coach-orch/s12/adv13-done` with the final sha.

Gates: `/tmp/coach-adv13/vt.sh` (16 files), tsc, `/tmp/coach-adv13/build.sh`, layout ask-help / ask / ask-tools
(`--lock coach-layout`; `ask.spec.ts`'s "the drawer over a Session ... keep their frame" is a known flake: re-run alone).
