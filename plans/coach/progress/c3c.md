# c3c: prose, labelled general advice, English first

**Grammar commit: `e73a9b55`** (tsc, the six vitest files, the Rust precheck of the fixture: pass): the "advice" alternative and the choice prompt's text as they ship. After it
the prompt's text and the grammar's alternatives do not change in this leg.

Branch `coach-c3c`. Logs `/tmp/coach-c3c/` and `/home/dgx-delgado/scratch/jobq/<id>-coach-c3c-*.log`.

## Milestone 1: the grammar hunk (alone)

- `grammar.ts`: `CHOICE_ANSWERS` gains `"advice"` (now none / which / yours / advice). The choice carries
  no text: `{"answer":"advice"}` only (a test tries `{"answer":"advice","text":…}`: refused).
- `choicePrompt.ts`: one line before "none" (whose "anything else" would otherwise take it):
  `{"answer":"advice"} for a general technique or practice question no card or tool answers`.
  `CHOICE_TOOLS_TOKENS` 1100 -> 1150 (the tools and format measured 1125 with the line; room for one more
  tool's line). The cards' share (300) is unchanged; the whole prefix is at most 1450.
- `choice-grammar.gbnf` regenerated (the `answer` rule only).
- Until milestone 2, `readChoice` reads "advice" as `none` (as the eval's `modelAnswer` does), so nothing
  the player sees changes. The eval's `modelAnswer` still reads "advice" as none (a `none` item answered
  "advice" scores right); the router's training data has no "advice" records yet (c3da 5.9 asks ~5%).

## Milestone 2: the prose turn

"One model call a turn" (DESIGN 5.5) is now **one choice and at most one prose call, inside the same 8 s**.

- `src/coach/proseGuard.ts` (new): `proseOk(text)` rejects any `\p{Nd}`; number words from three up and
  units (bpm, percent, %, hz, cents, ms, half, quarter) and Roman degrees; a note or chord name (a letter
  A-G alone, with # ♯ b ♭, with a quality or slash bass when capital, plurals "Cs", "am" unless next to
  "I", "a"/"A" unless a sentence-start or lowercase article before a lowercase non-musical word, "key of
  a"); `bannedClaimsIn(text, true)`; claims about the player (you're rushing, you sound, your last take,
  I noticed, great job…); "the bar" and "pass mark"; any tune/tuning/intonation; markup, links; a
  non-Latin letter; empty; over 600 characters. Keeps the first three sentences; the whole text is
  checked. `asksAboutPain(text)`. Tests: 69 rejected rows, 42 shown rows, a construction test over every
  letter A-G and its forms, 13 pain / 8 not-pain lines (`proseGuard.test.ts`).
- `src/coach/ask/prosePrompt.ts` (new): byte-identical prefix (≤ 900), the passage in context (≤ 450).
- `model.ts`: `ModelChoice` gains `advice`; `proseLang`, `proseUsesModel` (resident, tier not Off,
  English, prose median ≤ 8 s, not on CPU while sounding), `proseRequest`, `readProse` (only `answered` +
  the guard), `askModelProse`, `PROSE_MIN_MS` 1500.
- `askModelTurn.ts`: (choice path, still dark) pain by rule; the rule-made answer is the Path passage
  when search finds one, else the plain statement, and the passage ends the turn only when the model says
  none (`askAnswerers` skips search where the model turn is wanted); "advice" → one prose call with the
  time left; the working line covers both; the same cancels. `answerWithProse`: the same prose step
  where the choice is dark but a model is ready (English).
- `useCoachPanel.ts` `answerAsk`: **the old free chat (`coach_generate` kind chat) is no longer called
  from Ask.** A ready model in English → `answerWithProse`; anything else → the plain statement.
- `askEmpty.ts`, `AskPanel.tsx` footer: outside English no model is offered or promised (it writes
  nothing there). This changes the non-English wording with the selector on Off too (the old line
  promised words a model would no longer write).
- `ask.model.pain` "Stop, rest, and see someone who can look at it." in 15 locales (sonnet translator,
  second reader changed nl, fr, ru, pl).
- `evals/coach/prose/en.jsonl` (40 items, writer + reader helpers, hash in its README) and
  `node scripts/coach-eval.mjs prose --out DIR (--bin B --gguf G | --outcomes F)` (a subcommand rather
  than `--mode prose`, as the script's modes are subcommands).
- Guard additions from the run: talk about the app (`aboutApp`: "settings in Yames", "the app's
  features"), a capital at each sentence's start, and the text shown read again for a note.
- Strings removed (no longer shown): `ask.reply.nothing`, `help.ui.empty.searchLoading`,
  `help.ui.empty.searchModel`, `help.ui.reply.searchLocal`, in fifteen locales; named in
  `localeKeys.test.ts`'s DELIBERATELY_REMOVED.

## The prose run (Qwen3 4B Q4_K_M, `coach-eval` release bin of 2026-11-20, CUDA, `YAMES_LLM_GPU_LAYERS=99`)

`/home/dgx-delgado/scratch/yames-c3c-results/prose-4b-gpu/` (job 1588), re-scored with the final guard in
`…/prose-4b-gpu-r2/` (job 1616): **33 / 40 shown, 0 violations in what is shown**, rejected 7 (digit 3,
aboutApp 2, bannedClaim 1, notEnglish 1), truncated 0, timed out 0, median 1821 ms, slowest tenth from
2231 ms. Rejection rate 17.5%: prose is worth showing. Quality is uneven (one shown answer gives wrong
palm-muting advice: the label "General advice · not from your playing" is what covers that). The same
run with every layer on the CPU (job 1546, the bin's default here): 40 / 40 timed out at 8 s, so on a
CPU backend a prose call is effectively never answered in time; the turn ends on the rule-made answer.

## Gates

- tsc pass (coach-c3c-tsc-4; tsc-5 after the last commits: see the report). Build pass (coach-c3c-build).
- Rust: no Rust source changed; `the_generated_choice_grammar_passes_the_precheck` pass on the new fixture
  (coach-c3c-rust-precheck). The whole `npm run test:rust` was not run (no Rust change).
- vitest full (coach-c3c-vitest, 1589): 52253 passed, 6 failed: the known `TabStage.render.test.tsx`;
  four proseGuard rows and the i18n coverage test, both fixed in the next commits (the run started
  between edits; named re-runs 1617, 1627 pass); `useSessionRun.listen.test.tsx` (load: passes alone,
  1627). Second full run on the head (coach-c3c-vitest-2, 1643): 52259 passed, 10 skipped, the one
  failing file the known `TabStage.render.test.tsx`.
- tsc on the head pass (coach-c3c-tsc-5).
- Layout `ask ask-tools smooth` (1591): 43 passed, 14 failed, all 30 s timeouts under a queue of six
  heavy jobs (ask drawer opening, ask-tools scroll) and the four smooth long-task tests. Re-run of ask and
  ask-tools, two workers (1647): 39 passed. smooth alone, one worker (1683): 18 passed.
- No new scene: the shot harness has no `coach_ask` mock (c3b2a's open point); phones never have prose.
