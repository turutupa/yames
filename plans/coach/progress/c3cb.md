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

## The guard table

`proseGuard.test.ts`: the review's 48 rows: R1-R28 all refused (was 12 of 28); of H1-H20, 11 shown, 9 refused
by decision (H3 H4 H5 H6 H9 H12 numbers in every form, H17 "your hand is", H19 "setting", H20 "the bar").
c3cb's own rows: 56 refused (each with its reason), 45 shown (every one also passes `proseShapeOk`).

## The prose run (Qwen3 4B Q4_K_M, the c3c coach-eval release bin, CUDA, `YAMES_LLM_GPU_LAYERS=99`)

- Job 1764 (`…/yames-c3c-results/prose-4b-gpu-c3cb/`), the prompt with an example sentence: 34/40 shown,
  rejected numberWord 2, aboutPlayer 3, tuning 1; median 1517 ms; violations 0. But 15 of 34 answers opened
  with the prompt's example ("Keep your wrist straight and loose."), so the example was removed.
- **Job 1777 (`…/prose-4b-gpu-c3cb-2/`), the shipped prompt: 34/40 shown (85%), rejected numberWord 4,
  aboutApp 2, truncated 0, timed out 0, median 1479 ms, p90 1878 ms, violations 0.** Every shown answer read
  by hand: no digit, number word, note or chord name, claim about the player, tuning, app talk, question or
  praise. Quality: some advice is wrong or odd ("Use a mute to cover the strings", "the fretting thumb should
  rest on the fretboard"), one answer has a nonsense word ("from iew to iew"): the label covers wrong advice;
  the grammar allows any lowercase letter string.

## Gates (RTX, head 58f10f61)

tsc PASS; vitest PASS 52303 passed, 10 skipped; build PASS; layout (ask ask-tools ask-help coach-settings
firstrun short-window, two shards) PASS 87 + 86. DGX: tsc on the head pass (coach-c3cb-tsc-2); the named
vitest files 402 passed (coach-c3cb-vt-2).

## Left (LOW)

- L5: `openAsk({ question })` still reaches `answerAsk` → prose without the router (no production caller).
- L6: `askPrompt` (tests only), the `coach` turn's `pending` branch and `ask.writing` are left.
- L8: the backstop past 8 s when Rust hangs: unchanged.
- Non-English `help.ui.reply.local`, `help.ui.footer.model`, `ask.empty.model/loading`, `answersLangs` still
  say "in its own words", but no non-English path shows them (`askEmptyKey` / `askNothingKey` / the footer
  pick the search / local lines outside English; `answersLangs` only with `MODEL_LANGS` on).
- Segment reports (`useSegmentCoach`, `coachGenerate("report")`) are not gated on English: not this leg's.
