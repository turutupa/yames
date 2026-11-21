# c3cb: the c3c review's fixes (prose guard, wording)

Branch `coach-c3c` (same worktree). Logs `/tmp/coach-c3c/`, jobs `coach-c3cb-*`. Work list: `/tmp/coach-orch/c3c-review.md`.

## Structural: the prose call has its own grammar (no Rust change)

`AskRequest.grammar` is honoured in prose mode (`coach.rs` `infer`: the grammar is taken for any mode; c3a's
`sample_step`), so `proseRequest` and the eval's `proseRequestFor` now send `PROSE_GRAMMAR`
(`src/coach/ask/proseGrammar.ts`): one to three sentences, each a capital word then two or more words, a full
stop; ASCII letters, single spaces, ", "; hyphen only between parts of 2+ letters; apostrophe only in a
contraction ('s 't 're 'll 'd 'm 've); no capital mid-sentence but "I"; no one-letter word but "a", "I", a
first "A". The choice grammar and its prompt are untouched (e73a9b55).

`proseShapeOk` (proseGuard.ts) holds the same shape after the model, as the last check (reason `shape`), so
the guard also refuses what the grammar could not write whatever path a text came by. The c3c capitalising of
sentence starts is gone (the grammar forces capitals; a lower-case start is refused).

## The list-and-shape checks (proseGuard.ts)

- numbers: `\p{N}` (①, ½, ², Ⅳ); number words from one, ordinals first..twelfth and beyond, twice, half,
  double, triple(t), dozen, couple, pair; Roman-shaped words ("mix", "vi").
- notes: every part of a hyphen / en / em dash / slash word; lowercase and capital letter + m / b / maj /
  min / dim / aug / sus; "A"/"a" followed by a verb or conjunction; solfège (not inside a contraction).
  L3: "a sharp attack", "a key idea", "a position where", "Embrace", "Ample" now pass.
- the player: `speaksOfPlayer` ("you" as a subject unless after if / when / as / once / until / while / so
  that / before / after / unless / where, before a modal, or an object); "your X is / tends / seems ...";
  "I heard / think", "based on", "last take / session".
- tuning: tune*, intonation, any "pitch", "sounds / is / too ... sharp / flat".
- the app: settings, menu, button, screen, tab, icon, window, page, panel, drawer, notebook, path(s); "press /
  hit play / start / stop / record"; "tap" except "tap your foot"; "click" except "the / a / each click".
- medical (PAIN over the answer plus drugs, ice, doctor...), praise ("Great question", "Sure,"), links
  without a scheme, not English (es/fr/de/it/pt function words, or under one English function word in eight).
- "the bar": kept refused as before (H20 by design); "pass mark" too.

## Gates, wording

- proseUsesModel: never on a CPU build; the prose median gates from three samples (L4).
- `proseOffered(lang)` (English, backend not cpu, median not slow): Ask's empty state, reply offer and footer.
- Settings: `settings.coach.answersAdvice` in English when a usable model is chosen.
- 14 locales: `modelBuys`, `help modelSelector`'s last sentence: the model writes only in English for now;
  `answersAdvice` added (sonnet translator, second reader: no changes).
- L1: the pain sentence is an `app` turn. L7: the prompt names no instrument. L6: useCoachPanel doc.

## Status

See the final report for the model run and the gates.
