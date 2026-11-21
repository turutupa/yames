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

## Status

(filled in below as the steps land)
