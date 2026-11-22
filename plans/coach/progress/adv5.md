# adv5: one gated branch of the authored general advice

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`): adv1 (English entries), adv2 (lookup and
Ask wiring), adv3 (fourteen locales), adv4 (recall), and `coach` as of f88c2351.

## What the branch holds, and what switching it on needs

1. 76 authored entries, `src/coach/ask/advice/text/<lng>.json` for en and fourteen locales, each a lazy chunk.
2. The lookup (`lookup.ts`): BM25 on the asks, floor 7.0/0.22 or 4.5/0.36, `adviceRefuses` (tuning, pain, a card's question, `notAdvice`) before ranking.
3. Ask's wiring: rule engine 5 (after search, before the honest line) and the model's "advice" choice (the same lookup on the player's words, never the model's words).
4. **Dark**: `ADVICE_OFFERED = false`, `ADVICE_LANGS = ["en"]`; with it off nothing is loaded and nothing changes (tests say so).
5. Recall (adv4): test set 120/152 first, 4 wrong, 0 near misses through (78.9 %, two under the design's 80 %); second test set 50 first (65.8 %).
6. To switch it on: the owner's yes; then `ADVICE_OFFERED = true` for English.
7. A locale joins `ADVICE_LANGS` only with: its own `notAdvice` guard (the regexes are English), its own floor tuning, its fixtures passing (`fixtures/<lng>.json`), and a refit like adv4's.
8. The words are fetched when the app starts and on a language change (`MainWindow`), and again on Ask's mount; with the switch off neither loads anything.
9. Each locale's answers name app places by the locale's own UI labels (`advice.locales.test.ts` reads them from the locale files).
10. Nothing touches the choice prompt, grammar or tool registry.

## Merges

- `coach-adv3` (4692310d): no conflicts. One test overlap after the merge: adv3's "fixtures for each of the fourteen and nothing else besides English" failed on adv4's `en-2.json` / `en-3.json`; the check now leaves out `en-<n>` sets. adv4's asks bound (2 to 12) and adv3's locale checks both kept.
- `coach` (f88c2351): no conflicts. `askModelTurn.ts` auto-merged: the advice branch in `choose()` (adv2) and pol5's `const jams = once(() => host.jams())` / `jamNames: namesById(jams)` both present, byte for byte as on each side (`git diff coach -- src/containers/coach/askModelTurn.ts` shows only adv2's lines).

## App names per locale (step 3)

Checked the seven answers that name a place (`practice.recordSelf`, `practice.littleTime`,
`metronome.subdivisions`, `metronome.countIn`, `speed.build`, `songs.learn`, `jam.backingTrack`) in all
fourteen against `shell.json` nav and `transport.countIn` and `session.json` `today.title`. adv3's
"Tempo-Training" (de) and "Rampa de tempo" (es) are the UIs' own labels. Fixed in place (15 edits):

- pl 2: count-in "Odliczanie" to the UI's "Odliczenie"; "Ekran Dzisiaj" (Today read as the adverb).
- ru 3: inflected tab names ("в Песнях", "в Темповой тренировке") to the quoted labels «Песни», «Джем», «Метроном», «Темповая тренировка».
- tr 2: "sayım" to "giriş sayımı"; "Bugün ekranı".
- de, es, fr, it, nl, pt-BR, ko 1 each: Today marked as a screen ("Der Bildschirm Heute", "La pantalla Hoy", "L'écran Aujourd'hui", "La schermata Oggi", "Het scherm Vandaag", "A tela Hoje", "오늘 화면").
- zh-TW 1: 「今天」 quoted as zh-CN has it.
- ja, vi, zh-CN: none. The Session word matches each UI's own ("Session", "sesión", "séance", "练习" …) everywhere.

Done directly rather than by helpers: a script (`/tmp/coach-adv5/check-names.mjs`) listed every answer
against the labels, and only fifteen sentences needed a change.

## Review adv2, findings 4 and 5

- 4: `MainWindow` primes on start and on a language change (`primeAdvice`, a no-op with the switch off).
  The rule chain stays synchronous; no await was added anywhere. A bounded await on the "nothing" path
  was not taken: it would make `answerTyped` hold a turn across a later send or a Take, for a race that
  priming at start removes.
- 5: `askAdvice.test.ts` "a second send while the first's advice choice is pending supersedes it";
  `AskPanel.advice.test.tsx` (off: nothing loaded; on in `de`: nothing; on: `en` loaded). The QUESTIONS
  golden thread from `coach` was not added (not asked for here).

## Gates

On the DGX queue, head d399b550 (code; this note is docs only):

- tsc: `coach-adv5-tsc2` exit 0 (also `coach-adv5-tsc1` on the two merges).
- Touched files: `coach-adv5-vfiles` 7 files, 229 passed, 3 skipped.
- Full vitest `npm run test`: `coach-adv5-vitest` 537 of 538 files, 53497 passed, 13 skipped; the one
  failing file is `src/containers/songs/TabStage.render.test.tsx`, which cannot load through the
  worktree's `node_modules` symlink ("Denied ID .../alphatab/dist/font/Bravura.woff2?url"), the known one.
- Build: `coach-adv5-build` exit 0. `dist/` holds no entry text: no hit for "Short and often beats long
  and rare" (en) nor for "Темповая тренировка» даёт" (ru) anywhere in `dist/`.
- Layout `ask-help`, `ask`, `ask-tools`: `coach-adv5-layout` 50 passed, 2 failed, both
  `ask.spec.ts:150` "the drawer over a Session at 1024 x 768 ... the picture keeps its frame" (ember and
  manuscript; 965x249 against 970x250, the hero caught mid-resize) while the full vitest ran beside it.
  Re-run alone, `coach-adv5-layout2`: `ask.spec.ts` 24 of 24 passed. Nothing in this leg touches a
  stylesheet or that screen's shape (the only shell change is one effect in `MainWindow`).
