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

## Status

(filled in below as the steps land)
