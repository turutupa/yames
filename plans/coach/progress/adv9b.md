# adv9b: a loaded model's yes / no relevance check in front of the advice card, dark

Branch `coach-advr` (worktree `/home/dgx-delgado/yames-coach-advr`), from `coach-adv` a5350381; adv9a's
`coach-adv` (head named in `/tmp/coach-orch/s11/adv9a-done`) merged before the freeze. Logs: `/tmp/coach-advr/`.
`ADVICE_OFFERED` stays false, `ADVICE_LANGS` stays `["en"]`. The frozen choice prompt, its grammar, the
registry and the cards' `short` lines are untouched; `routerCatalogueVersion()` is `cv1-f62e7d931c557043`
and pinned by `relevance.test.ts`. No Rust change, no `ipc.ts` change.

## What was built

| file | what |
|---|---|
| `src/coach/ask/advice/relevance.ts` | `ADVICE_CHECK` (`"off"` / `"when-model"` (ships) / `"required"`), `advicePlan`, the prompt `RELEVANCE_PREFIX`, `RELEVANCE_GRAMMAR` (`root ::= "yes" \| "no"`), `relevanceRequest` (mode `choice`: greedy, 48 tokens at most; `catalogueVersion: null`, so a resident router answers `noModel` in Rust too), `readRelevance` (only an `answered` "yes" / "no"), `relevanceMay` (a stock model resident, a GPU backend, a tier, English), `RELEVANCE_DEADLINE_MS` = 2,000 |
| `src/coach/ask/advice/relevanceCall.ts` | `askRelevance`: `coachAsk`, never throws; a rejection or the wrapper's backstop is "none" |
| `src/containers/coach/askAnswerers.ts` | the advice engine reads the switch first (so the build drops the prompt), then `advicePlan(adviceCheck(), relevanceWanted(lang))`: card / check / nothing (`required` with no model: the chain goes on to the honest line) |
| `src/containers/coach/askModelTurn.ts` | `relevanceWanted` (computer, English, a stock tier chosen and ready, no Take / count-in / jam take), `nothingLine` (what `answerAsk` would say), `answerAdviceChecked` (the player's words, the existing "Looking for more… Stop" line, then the card on a yes, the honest line on anything else; capabilities re-read: the router, a CPU build or nothing resident is "no model", so `when-model` shows the card as it is and `required` the honest line); `Live.onStop` (Stop or a new question turns the check's working line into the honest line, not nothing); the model's own choice of "advice" (dark) checks the entry with what is left of its 8 s, at most 2 s, and a no lets the working line go as no entry does |
| `src/coach/ask/advice/relevanceEval.ts`, `scripts/advice-relevance-eval.mjs` | the eval (below) |
| tests | `relevance.test.ts` (11), `askAdviceCheck.test.ts` (26), one line in `askAdvice.test.ts` (its model-choice block runs with the check off) |

The pending state is the existing model working line (`ask-model-working`, mock 11), no new state, so no
new layout scene. With `ADVICE_OFFERED` false nothing is sent (a test), and the build holds no prompt, no
example question, no title and no entry text (`dist/` grep: none).

## The prompt (heading only; the Rust side adds its fixed system text, `Entry: <heading>` and `Question: <words>`)

Every example's question comes from a development set (`en-2`, `en-3` yeses; `en-4`, `en-6` noes); a test
holds that none is in `en-7`, `en-8` or `en-9`. The full text is `RELEVANCE_PREFIX` in `relevance.ts`:
a task line; "Reply yes when reading the entry would help the player with what they asked" (a question
about the entry's subject, or a complaint about their own playing, practice or feelings the subject deals
with); "Reply no when" not about playing music, about the instrument rather than the playing (tuning that
will not hold, notes out of pitch however played, intonation, broken strings, neck, frets, string height,
gear, amps, repairs), or another technique / problem; "Reply with one word: yes or no"; 12 examples
(6 yes, 6 no).

## Development (dev sets only; `--forced` pairs each dev near miss with the ranking's first entry, no floor)

| run | model | firsts lost (of 430) | wrong stopped (of 23) | dev near misses through stopped | forced stopped (of 116) | median / p90 ms |
|---|---|---|---|---|---|---|
| dev1 (strict) | 4B | 57 | 6 | 4 of 4 | 95 | 80 / 104 |
| dev1 (strict) | 8B | 32 | 6 | 4 of 4 | 107 | 122 / 142 |
| dev2 (chosen wording) | 4B | 30 | 6 | 4 of 4 | 95 | 178 / 197 (GPU shared) |
| dev2 | 8B | 6 | 0 | 4 of 4 | 94 | 203 / 262 (GPU shared) |
| dev2 + first sentence | 4B / 8B | 31 / 8 | 6 / 4 | 4 of 4 | 98 / 98 | about the same |
| dev3 ("reply no only when clearly") | 4B / 8B | 31 / 6 | 5 / 0 | 4 of 4 | 90 / 91 | (dropped: no better) |
| dev4 = frozen, adv9a merged | 4B | 34 | 5 | 3 of 3 | 96 | 78 / 101 |
| dev4 = frozen | 8B | 11 | 1 | 3 of 3 | 95 | 63 / 130 |

The first sentence of the answer did not measure better, so the context is the heading alone.

## The measurement (once, after the freeze commit 9f1b047a, deadline 2,000 ms; `/tmp/coach-advr/fresh-4b`, `fresh-8b`)

| set | lookup at this head | Standard 4B | Studio 8B |
|---|---|---|---|
| en-8 near misses through | 13 of 80 | 12 stopped, 1 left | 10 stopped, 3 left |
| en-8 the eight unrelated (exams, language, typing, Python, run, maths, interview, poem) | 8 through | 8 stopped | 7 stopped ("best way to learn faster for exams" left) |
| en-8 the misleading one ("fret buzz on just the b string") | refused by adv9a's buzz class | - | - |
| en-8 the rest (5) | | 4 stopped; left "notes get sharper the higher i play on the neck" | 3 stopped; left the same and "strings buzz when i play loud but not soft" |
| en-7 right-first lost | 138 of 166 first | 9 (6.5 %) | 4 (2.9 %) |
| en-7 wrong heading stopped | 14 wrong | 7 | 7 |
| en-9 near misses through | 8 of 40 | 8 stopped | 8 stopped |
| en-9 right-first lost | 15 of 20 first | 3 | 2 |
| en-9 wrong heading stopped | 3 wrong | 0 | 1 |
| check time, median / p90 / max | | 39 / 40 / 206 ms | 63 / 69 / 336 ms |
| timeouts at 2,000 ms | | 0 of 191 | 0 of 191 |

Named (from `summary.md` in each folder):
- 4B, en-7 firsts lost: "finger stays put between two chords…", "should i use the same stroke when changing
  string direction", "everything i play is the same volume, sounds flat", "my fingers fly off the strings
  after each note", "my bends are always flat", "lost in the song while playing with others what now", "what
  should a beginner bassist play over chords", "what is a ghost note", "am i too old to learn".
- 8B, en-7 firsts lost: "everything i play is the same volume, sounds flat", "bass notes keep ringing and
  sound muddy", "what should a beginner bassist play over chords", "do real bass players use a plectrum, is it
  cheating".
- en-9 firsts lost: "how to mute strings on power chords" (both), "my fingers fly off the fretboard when i
  play fast" (both), "how do i stop hitting the string i skipped" (4B).
- en-7 wrong stopped (both, the same 7): "my playing sounds messy and noisy…" → power chords, "how do i get better
  at hearing notes…" → singing, "does singing make me a better player" → judging progress, "jam with a band for
  the first time" → after a wrong note, "i play too much when jamming…" → how hard to press, "make my bass line
  punchier…" → roots, "how to build a habit of picking up the guitar" → how speed is built.

### What a choice turn costs next to a check (the worker keeps ONE decoded prefix; GB10, CUDA)

| | 4B total (prompt) ms | 8B total (prompt) ms |
|---|---|---|
| choice after a choice (cached) | 140 (8) | 1,158 (7) |
| choice right after a check | 433 (307) | 1,602 (448) |
| check after a check (cached) | 42 (5) | 62 (4) |
| check right after a choice | 182 (145) | 268 (209) |

So a choice after a check pays about 0.3 s (4B) / 0.45 s (8B) to re-decode its prefix, and a check after a
choice about 0.15 / 0.2 s. In this build no choice turn runs (`MODEL_LANGS` empty), so only the check's own
prefix is ever resident while Ask is used; prose and tips are separate prefixes as before. No Rust change.

### The deadline

2,000 ms: the slowest check seen was 1.1 s on a busy GPU (dev2a), 0.34 s on a quiet one; a cold prefix adds
0.15-0.3 s. A check queued behind a report or a tip generation can time out: then the honest line.

## With no model loaded (phones, Off, a CPU build, the router)

`when-model` shows the card as the lookup finds it, so these still get one: en-8's 13 (the eight unrelated:
exams, a language, typing, Python, a run, maths, an interview, a poem; and "why does my g string go flat every
time i bend", "my open chords sound off even though every string is in pitch", "my high e string keeps snapping
at the bridge", "strings buzz when i play loud but not soft", "notes get sharper the higher i play on the
neck"), en-9's 8 ("notes die out at the 7th fret on the a string", "strings sit really close to the frets and
buzz on the low end", "sustain dies quickly on one note, d on the g string", "how do i warm up before a 10k
run", "tips to memorise my exam notes fast", "how do i stop making mistakes in excel", "best way to mute a group
chat", "how long to practise driving before my test"), and en-7's 14 wrong headings. `required` would show
none of them, and no advice at all on a phone.

## Commands

```sh
node scripts/advice-relevance-eval.mjs items --out DIR --sets en-7,en-8,en-9
bash plans/coach/tools/run.sh cargo build --release --manifest-path src-tauri/Cargo.toml --features coach-llm-cuda-eval --bin coach-eval
  # env CUDACXX=/usr/local/cuda/bin/nvcc CUDA_PATH=/usr/local/cuda CUDAARCHS=121; copied to /tmp/coach-advr/coach-eval-cuda
YAMES_LLM_GPU_LAYERS=99 node scripts/advice-relevance-eval.mjs run --out DIR --bin /tmp/coach-advr/coach-eval-cuda \
  --gguf <Qwen3-4B or 8B Q4_K_M> --sets en-7,en-8,en-9 --cache-rounds 10    # dev: --sets en,en-2,en-3,en-5,en-4,en-6 --forced en-4,en-6
```

## Gates (DGX queue)

- tsc: `coach-advr-tsc1`, `-tsc2`, `-tsc3` exit 0.
- vitest, 11 files (relevance, askAdviceCheck, askAdvice, askAnswerers, askModelTurn, askProseTurn,
  AskPanel.advice, askAdvice.phone, advice.lookup, advice.data, routerModel): `coach-advr-vt3` 489 passed,
  8 skipped; `coach-advr-vt4` on the head, the same 489 passed, 8 skipped. `coach-advr-vt2` failed once on advice.data's
  seam test (the eval named the switch's seam under src/), fixed by the script turning it on itself.
- Layout: `coach-advr-layout` (`ask-help.spec.ts`, `ask.spec.ts`) 32 passed.
- Build: `coach-advr-build2` exit 0; `dist/` holds no relevance prompt, example, title or entry text.
- No Rust change, so no `test:rust`.

## Open points

- Standard 4B loses 6.5 % of the right answers on en-7 (9 of 138) against Studio's 2.9 %. A per-model table
  (as `PROSE_MODELS`) would let Studio check and Standard show the card as it is, or not answer: the owner's call.
- A no ends on the honest line, never on the prose step, even where Studio may write prose (`PROSE_MODELS`, off).
- The check leaves wrong headings that are near the subject (7 of 14 on en-7), as the lookup's own notes judged them.
