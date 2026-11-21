# Leg c3d2bd (c3d2b-data): the small router's training data on the frozen catalogue

Branch `coach-c3d2bd` (from `coach` bc2bc114). Logs `/tmp/coach-c3d2bd/`. No app behaviour changes
but B12. Brief: `plans/tasks/coach/NEXT-LEGS-s7.md` "c3d2b"; c3da sections 3 and 5 only (the wall).

## The prompt the router is trained on (B12, measured by `estimateTokens`)

- Tools and format **1142 of 1150** (`CHOICE_TOOLS_TOKENS`: c3c's 1150 kept over c5a1b's 1120; the
  advice line and `make_finisher(jam?): End today's Session on a jam` both in).
- The 21 cards **305 of 320** (`CHOICE_CARDS_TOKENS` 300 -> 320; `suggest_path`'s short "a Path" ->
  "which Path to try next").
- The whole prefix **1449 of 1470**.

## Merged first

`e73a9b55` (c3c's grammar: `{"answer":"advice"}`) and `coach-c5a1b` (7d741872, `make_finisher`).
Conflicts: `CHOICE_TOOLS_TOKENS` (1150 taken) and the parity manifest (both keys kept). The choice
grammar regenerated: equal to the auto-merged file. If c5a1b's review changes the tool's line, re-run
`render` (and the snapshot): no record changes.

## What changed in the data (c3da section 5, in its order)

1. Named-titles line on every record: NOT done. `namedTitles` reads Path titles only, in the app as in
   the renderer; widening it is an app change (out of scope). Open point for the orchestrator.
2. `which` 14% -> 8% (`C3D2B_MIX`), and the call for the same tool weighted up (play_exercise 4,
   find_edge / follow_path 3).
3. load_preset / load_jam: weights 4 each plus the two bare-name intents (3 each), over jam / preset
   names that vary per record: `TrainRecord.world` (2-5 names from each language's 12 + 12 in
   `wordings2/<lng>.json`, the eval world's three one time in five). The prompt's "Jams" / "Presets"
   lines and the runner's judgement both use them (`effectOf` / `evalHost` / `contextFor` /
   `choiceFactsFor` take an optional `WorldNames`; absent, the held-out world is unchanged).
4. set_tempo {bpm}: `tempo_bpm` weight 10, and `tempo_bare` ("120", "at 120") asked only where a tempo
   can be set.
5. none_unmeasured weight 28 of the "not a request" bucket, with 14 more wordings a language.
6. why_not_counted `what`: `card_metric_graded` weight 7.
7. voice_off weight 2 against the other on/off settings at 1, with 8 more wordings; `open_settings
   {section: devices}` as a navigation (`open_settings_devices`: "where are the audio device
   settings"); a change to a device stays "yours". Decision of this leg: show where, change nothing.
8. early_or_late's three intents weigh 1 (others 2); the 14 new cards have intents; contrast wordings
   for where_slipped / early_or_late, what_changed / improving, score_made_of / why_not_counted.
9. Mix: call 35, card 30, none 15 (cardNone 4, not a request 6, wrong screen 3, withheld 2), which 8,
   yours 7, advice 5.
10. Recipe: in the job lines below (3 epochs, epoch-2 snapshot where the config allows). The split
    stays c3d1's (5% per language x kind, whole wordings), as the brief asks.

Cards that read no Take (the 14 new ones) are judged as `runFactCard` does: the card anywhere but
during a Take (then none), for an ungraded player too. "advice" = c3d1's `none_technique` wordings
(aliased) plus `advice_practice`; theory questions stay none.

## Wordings

`evals/coach/train/wordings2/<lng>.json`, four sonnet helpers (en es pt-BR it / de nl fr pl / ru tr vi /
ja ko zh-CN zh-TW), 316-337 lines and 12 + 12 names a language; `node scripts/coach-train.mjs
check-wordings --lang <l>`: 0 rejected in all fifteen.

## The data (`evals/coach/train/`, seed 1, 700 a language as c3d1, its 5% split)

10,500 records: train 9,975, validation 525. `node scripts/coach-train.mjs stats` before / after
(`/tmp/coach-c3d2bd/stats-before.json`, `stats-after.json`; both count train + validation):

| kind | before | after |
|---|---|---|
| call | 3195 | 3675 |
| card | 2100 | 3150 |
| none | 2490 | 1575 |
| which | 1440 | 840 |
| yours | 1275 | 735 |
| advice | 0 | 525 |

Per tool (after; before in brackets where c3da named it): set_tempo 734 (464), of which {bpm} 474 (74);
set_setting 329 (503); load_jam 208 (74); load_preset 207 (72); make_finisher 210 (0); open_step 221;
show_scale 137; open_settings 133 (76); start_today 127; loop_bars 122; test_out 122; set_focus 119;
play_exercise 184 (152); swap_part 183; find_edge 91 (75); follow_path 90; open_path 73; go_to 72;
explain_screen 66; show_chord 66; set_minutes 61; set_goal 60; click_subdivision 60.
Cards: why_not_counted 540 (each `what` 33-56, was 17-30), pass_mark_ms 240, early_or_late 214 (630),
where_slipped 135, the other 17 cards 116-120 each. none_unmeasured 361 (87).
Every language: 700 = call 245, card 210, none 105, which 56, yours 49, advice 35.

Leak guard: **106 training texts dropped** (zh-CN 27, the rest 0-13); `trainData.test.ts`: 0 leaks.
Drops otherwise: reviewer-blocked wordings 25, `which` cut short where no ambiguous Path name exists
(ja / ko / zh: the bucket filled from Steps and Exercises).

## The blind readers (four sonnet readers, none of them a writer; 36 records a language, 540)

`sample --blind` (text, situation, tools shown, names; no answer), `blind-compare`
(`/tmp/coach-c3d2bd/blind-compare.json`): **382 of 540 agree exactly (70.7%); 158 disagree (29.3%).**
Settled, the data stands on all of them but two wordings:
- 90 are `which` (every sampled `which` record): the reader cannot see that a short Exercise or Step
  name ("low", "guide", 4弦の連鎖) matches several titles, because the prompt lists titles for Paths
  only. The runner is right; the prompt does not let a reader (or the model) see it. That is c3da's
  item 1, an app change: **open point for the orchestrator** (a "Exercises these words name" line).
- 55 are `none` decided by rule the readers did not apply: a Take running, an ungraded player, no
  Take on that screen, the tool withheld or not possible here, and none_unmeasured / theory
  questions read as a card (`why_not_counted pitch/tone` for "did my bend reach the note", "how did
  my tone colour sound") or as advice ("why does a dominant seventh create tension").
- 13 calls: argument wording (style / different), a tool the reader did not know from the example
  prompt, make_exercise for an Exercise's title, loop_bars where the runner accepts it as a door.
- Ambiguous wordings noted, not removed: ja / ko "強弱のつけ方、どう?" / "강약 조절은 어때?" (none_unmeasured,
  reads as advice); vi "thay phần 2 bằng kiểu khác" (style vs different).
Excluding `which`, the disagreement is 68 / 450 (15%), all upheld after reading.

## The snapshot and the three trainings (NOT submitted: the orchestrator picks)

Snapshot `~/scratch/yames-c3d/code/41e568ef/` (`git archive` of 41e568ef, `node_modules` linked to
the main checkout's; the tar beside it), laid out as c3d2's b5170fca. Rendered with `--check
--with-grammar` from that snapshot (jobs 1751 / 1752): **train 9,975, validation 525, 0 failing the
grammar or checkCall**, in `code/41e568ef/rendered/` and copied into each candidate's
`runs/<candidate>/data/`, so the pipeline skips its render stage. Later commits on the branch are
docs only.

```sh
job submit --name coach-c3d2b-b1c-06b-full --ram 16G --gpu 16G --est 8h --lock coach-c3d2b-b1c --cwd /home/dgx-delgado/scratch/yames-c3d/code/41e568ef -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/pipeline.sh b1c-06b-full-41e568ef /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/configs/b1c-06b-full.sh
job submit --name coach-c3d2b-b2c-17b-lora --ram 16G --gpu 12G --est 7h --lock coach-c3d2b-b2c --cwd /home/dgx-delgado/scratch/yames-c3d/code/41e568ef -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/pipeline.sh b2c-17b-lora-41e568ef /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/configs/b2c-17b-lora.sh
job submit --name coach-c3d2b-ac-4b-lora --ram 20G --gpu 24G --est 24h --priority low --lock coach-c3d2b-ac --cwd /home/dgx-delgado/scratch/yames-c3d/code/41e568ef -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/pipeline.sh ac-4b-lora-41e568ef /home/dgx-delgado/scratch/yames-c3d/code/41e568ef/evals/coach/train/env/configs/ac-4b-lora.sh
```

Where the numbers come from: B1 on b5170fca trained 2 epochs in 3.86 h (2,494 steps, 5.9 s/step,
11.2 GiB allocated); three epochs and rows ~8% longer (the prefix 1,337 -> 1,449 estimated tokens)
give ~6.3 h of training plus ~40 min of converts and validation (three snapshots). B2 on b5170fca:
7.15 s/step, 2,494 steps in 4.95 h, peak 6.5 GiB allocated / 7.0 reserved. A was never measured at
this length (c3d2's guess ~30 s/step, ~20 h); `--gpu 24G` is a guess for a 4B bf16 base with LoRA and
gradient checkpointing, read its `logs/train.log` peak after the first window. Each its own lock, so
the orchestrator decides whether they run side by side (`job state` for the GPU's room).
The held-out stage (HELDOUT=yes) uses the frozen CUDA eval binary as before; the new grammar's
`advice` alternative and `make_finisher` reach it as text.

## Gates

- B12: vitest choicePrompt / intents / grammar / evalCards / parity, 390 passed (job 1689).
- tsc on the DGX: pass (1707). vitest `src/coach/train src/coach/ask`: 2831 passed, 10 skipped (1725:
  the data test over all 10,500 records: 0 leaks, every answer the runner's, grammar and checkCall).
- RTX on 41e568ef (`gates-rtx.sh --summary 41e568ef`): tsc pass; full vitest 52,269 passed, 10
  skipped; build pass.
- render `--check --with-grammar` from the snapshot: 9,975 + 525, 0 failing (1751, 1752).

## Open points

- c3da item 1 (a titles line for Exercises / Steps, so `which` is readable): an app change, not done.
- Theory questions stay `none` (c3c's advice line names technique and practice only); decide if the
  prose model should take them.
- tr's helper used "çıta" for the pass mark in one `card_score_made_of` line (the app's own Turkish
  word, literally "bar"); left as the app says it.
- If c5a1b's review changes `make_finisher`'s line: re-render (and re-snapshot); no record changes.
- The stock re-measure on the new prompt and the trainings are c3d2b-train's.
