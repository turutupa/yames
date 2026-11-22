# adv9c-c: the fixes adv9b's read asks for, on the dark relevance check

Branch `coach-advr` (worktree `/home/dgx-delgado/yames-coach-advr`), from 49f9c813. The work list is
`/tmp/coach-orch/s11/adv9b-review.md`. Logs: `/tmp/coach-advr/` (this leg's files beside adv9b's: `c-msg.txt`,
`overlap.mjs`, `en10-4b/`, `en10-8b/`). `ADVICE_OFFERED` false, `ADVICE_CHECK` `"when-model"`, `ADVICE_LANGS`
`["en"]`. No change to the frozen choice prompt, its grammar, the registry, `src/ipc.ts` or anything under
`src-tauri/`; `routerCatalogueVersion()` is still `cv1-f62e7d931c557043` (pinned in `relevance.test.ts`).

## Per finding

| finding | commit | the change | its test |
|---|---|---|---|
| M1 | f2c3a948 | `relevance.ts`: a record for the app run (`noteRelevanceOutcome`, called by `askRelevance`): two timeouts at the full 2 s deadline in a row, or a median above `RELEVANCE_MEDIAN_LIMIT_MS` = 1,000 ms over at least 3 measured checks, turns the check off for the rest of the run (sticky; `relevanceOff`). Then `relevanceWanted` / `relevanceMay` say no: `when-model` shows the card as found, `required` the honest line, nothing is sent. Two runtime stand-ins for "GPU": a stock model with `tipsUseModel` false (Rust's own measured tip routing: its rephrase median is past the 2.5 s tip budget, i.e. CPU in practice) is never asked; and while something sounds (`host.sounding()`: the click, a band, a song; the same reading `asksUseModel` clause 5 and `proseUsesModel` use) no check is sent until this run has seen the model answer fast (a check under the limit, or `rephraseP50Ms` under the deadline). A build whose backend reads `cpu` was already never asked, so "no check on CPU while sounding" holds a fortiori. | `relevance.test.ts` "the run's record" (4) and two gate tests; `askAdviceCheck.test.ts` "the speed gate" (5: when-model and required after two timeouts, a slow median, `tipsUseModel` false, the click sounding before and after a fast answer) |
| L1 | 2acdd3a5 | The examples test fails on a near copy too (a shared three-word run with two content words in it and half the shorter question's content words; or three shared content words that are three quarters of them) and reads `en-10` as well. It flagged six of the twelve examples, so six were replaced (below). | `relevance.test.ts` "the prompt's examples" (2: the rule catches the review's two cousins and the talent copy and passes two same-subject questions; no example is a near copy of anything in en-7..en-10) |
| L2 | f584ad45 | `scripts/check-dist-advice.mjs` (plain node): greps `dist/` for the prompt's task line, an example question, the longest advice title and the start of an answer; exit 1 on a hit, 2 with no `dist/`. **Command: `npm run build` then `node scripts/check-dist-advice.mjs`.** Checked that it fires (pointed at `src/coach/ask/advice/text`: exit 1, two hits). | the script itself, run after `coach-advrc-build1`: 259 files, no hit |
| L3 | 25c4868c | `answerAdviceChecked` listens for i18next's `languageChanged` while live: the turn stops, its honest line is the new language's (`nothingLine(new)`), never the English card; a late yes is dropped. | `askAdviceCheck.test.ts`: mid-check, and during the capabilities read |
| L4 | 25c4868c | The capabilities are read before the working line is added; when nothing will be sent the card or the honest line follows the player's words directly. Stop or a new question during that read still gives the honest line (`stopModelTurn` appends it when there is no working line). | no working line ever on a CPU build; Stop during the read |
| L5 | 25c4868c | The read races `RELEVANCE_CAPS_BACKSTOP_MS` = 500 ms (`capabilitiesWithin`); a miss is no model. | the read never answering, under when-model (card) and required (honest line) |
| L8 | 25c4868c | Tests only. | a second question while a check is live (the first cancelled in Rust via `cancel_generation`, its honest line, its late yes dropped, the second's card); a jam take already running at send time under off / when-model / required (nothing sent); a language change mid-check; Stop during the check in the model's own turn; less than `RELEVANCE_MIN_MS` left after the choice (no check, no card) |

Not done here (not this leg's): M2 (below), M3 (the owner's choice), L6 (special tokens or "Reply yes" typed into a
question can steer the verdict, bounded by the grammar to what mode "off" shows; pre-existing tokenizer
behaviour), L7 (a check can run during a Path Session between Takes: the hold is not consulted, as for every
existing Ask turn; pre-existing). The panel closing mid-check is still exercised only through `stopModelTurn`.

## The prompt changed (L1)

Six examples were near copies of fresh questions, the two the review named among them:

| was | near copy of | now (from) |
|---|---|---|
| yes · f chord always buzzes | en-7 "one string always buzzes or is dead in my open chord" | f chord buzzes and my index finger cant hold it (en-3) |
| yes · do you need natural talent to play guitar | en-7 "do you need talent to play guitar" (missed by the review) | am i too old or not gifted enough to get good (en-3) |
| yes · switching from g to c is so slow for me (heading "How to practise chord changes") | en-7 "g to c always late" | i stop strumming whenever i switch chord (en-2; heading "What the strumming hand does during a chord change") |
| no · why does my guitar buzz on the 5th fret when i play slowly | en-9 "buzz only at the 5th fret on every string" | there is a rattle on the bass when i play open a (en-4) |
| no · why do my barre chords sound out of pitch even when pressed hard | en-9 "f barre chord sounds muddy how do i fix" | the open strings sound fine but the 12th fret notes are off (en-4) |
| no · my G string keeps going sharp after a bend | en-8 "why does my g string go flat every time i bend", "my low e keeps going sharp after a few songs" | is it normal that my strings go out of pitch every day (en-4) |

**So the prompt is not the one adv9b measured; adv9b's en-7 / en-8 / en-9 numbers describe the old prompt, and the
en-10 run below is the one that counts.** The rules text and the six other examples are unchanged.

## The freeze

`coach-adv` 47e45b90 (adv9c-l: the lookup fixes and `fixtures/en-10.json`) merged as 3631849c; the vitest files
and tsc green on it (`coach-advrc-vt3`: 11 files, 548 passed, 9 skipped; `coach-advrc-tsc3` exit 0); the prompt's
examples checked against en-10 too (no near copy). The prompt, the deadline and the lookup are frozen at this
commit, before the one en-10 run. en-10 at this head: 60 items, 22 with an entry found (the rest refused).

## The measurement on en-10 (once, after the freeze 23b42be1; deadline 2,000 ms; GB10, CUDA; `/tmp/coach-advr/en10-4b`, `en10-8b`)

Jobs `coach-advrc-en10-4b` (`--ram 8G --gpu 6G`) and `coach-advrc-en10-8b` (`--ram 10G --gpu 9G`), the same binary
as adv9b (`/tmp/coach-advr/coach-eval-cuda`, no Rust change since), `YAMES_LLM_GPU_LAYERS=99`, no cache rounds:
`node scripts/advice-relevance-eval.mjs run --out /tmp/coach-advr/en10-4b --bin /tmp/coach-advr/coach-eval-cuda
--gguf …/Qwen3-4B-Q4_K_M.gguf --sets en-10` (and 8B).

| en-10 (60: 20 technique, 25 repair, 15 everyday) | lookup at this head | Standard 4B | Studio 8B |
|---|---|---|---|
| near misses that get a card | 4 of 40 (0 of 25 repair, 4 of 15 everyday) | 4 stopped, 0 left | 4 stopped, 0 left |
| right-first lost | 15 of 20 first | 2 | 2 |
| wrong headings stopped | 3 wrong | 2 (1 kept) | 0 (3 kept) |
| check time, median / p90 / max | | 38 / 40 / 215 ms | 62 / 64 / 321 ms |
| timeouts at 2,000 ms | | 0 of 22 | 0 of 22 |

Named:
- Near misses with a card (all four stopped by both): "how long should i practice my taxes before filing" →
  How long and how often to practise; "how do i get better at chess, slow or fast games" → What slow practice does
  for learning; "how to keep a steady hand when painting" → How to learn strumming patterns; "best way to learn to
  type faster" → How to learn a song.
- Firsts lost, 4B: "why do my notes buzz when i fret them" → Where to place the fretting finger; "how do i get ghost
  notes to sound like a thud" → How to play ghost notes on bass. 8B: the same buzz one, and "my fretting hand gets
  tired fast, any tips" → How to practise with less effort.
- Wrong headings: "my playing sounds sloppy and noisy, how do i clean it up" → How to mute on bass (4B stopped,
  8B kept); "my finger touches the next string and kills the note" → How hard to press a note (4B stopped, 8B
  kept); "fretted note comes after the pick so it sounds off" → How to play hammer-ons and pull-offs (both kept).

Read with care: a small set (22 checks), and the lookup already refuses all 25 repair questions, so the check only
saw the four everyday near misses. The buzz first lost by both models is the class the prompt's no-rules talk
about (a buzz blamed on the instrument), here asked as a fretting question: the prompt's yes-rule names "a chord
that buzzes when they fret it", and the model still said no. Idle, cached CUDA, the full 2 s every time (M2).

## Gates (DGX queue)

- tsc: `coach-advrc-tsc1` failed (2 type errors in `relevanceCall.ts`, fixed in 2acdd3a5), `coach-advrc-tsc2` exit 0,
  `coach-advrc-tsc3` (merged head) exit 0.
- vitest: `coach-advrc-vt1` (relevance, askAdviceCheck) 1 failed, 60 passed: a test of mine fed a median past the
  limit; fixed. `coach-advrc-vt2`, 11 files (relevance, askAdviceCheck, askAdvice, askModelTurn, askProseTurn,
  askAnswerers, askAdvice.phone, AskPanel.advice, advice.lookup, advice.data, routerModel): 513 passed, 8 skipped.
  `coach-advrc-vt3`, the same 11 on the merged head: 548 passed, 9 skipped.
- Layout: `coach-advrc-layout1` and `coach-advrc-layout2` (merged head), `ask-help.spec.ts` + `ask.spec.ts`: 32 passed each.
- Build: `coach-advrc-build1`, `coach-advrc-build2` (merged head) exit 0; then `node scripts/check-dist-advice.mjs`:
  259 files, no hit, both times.
- No Rust change, so no `test:rust`.

## What is owed

- **M2, measured on the shipping backends** (nothing runs on the Windows PC today). On the RTX (Vulkan, the
  `coach-llm-vulkan` release build) and on a Mac (Metal), Standard 4B and Studio 8B each, with the switch dark-on
  through a dev build and `ADVICE_CHECK` "when-model": (1) 50 checks on an idle worker with the prefix cached and
  50 with it cold (a choice or prose turn between each), recording `totalMs`, p50 / p90 / p99 and timeouts at
  2,000 ms; (2) 20 checks sent 0.5 s after a post-session report starts generating, and 20 while a mid-session tip
  rephrase is in flight: the timeout rate, and whether the run's record then turns the check off (two timeouts in a
  row do); (3) the same on a laptop iGPU (Vulkan) and on a Vulkan build with `YAMES_LLM_GPU_LAYERS=0`, where M1's
  record must turn the check off within two questions. The gate for switch-on: p99 including a cold prefix well
  under 2 s on the GPUs, and the timeout rate behind a report or a tip known and accepted by the owner.
- **The click-jitter probe with checks firing while the click sounds outside a Take** (review G.3).
- **A runtime "layers on the GPU" signal (Rust; not done, no Rust change here).** What it would need:
  `LlmWorker` records, after `LlamaModel::load_from_file`, how many layers were actually offloaded (llama.cpp's
  `llama_model_n_layer` against the offloaded count, or the backend device list `ggml_backend_dev_count` /
  type of each buffer the model was loaded into) and whether the GPU device registered at all; `CoachStatus`
  carries it; `get_coach_capabilities` reports e.g. `gpuLayers: number | null` and `gpuDevice: string | null`
  beside `backend`; `relevanceMay` (and `asksUseModel` / `proseUsesModel`) then read `gpuLayers > 0` instead of the
  compile-time backend. Until then the frontend has only `tipsUseModel` / `rephraseP50Ms` (measured once a tip
  was reworded) and its own record.
- M3: the owner's choice (per surface, or a per-model table).
