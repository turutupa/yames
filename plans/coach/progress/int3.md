# int3: the three waiting branches merged in order (session 9)

Branch `coach-int3` from `coach` at e3b2e40b. No feature added, no review finding fixed.
Brief: `plans/tasks/coach/NEXT-LEGS-s9.md` "int3". Logs `/tmp/coach-int3/`.

## Merges (each `--no-ff`, tsc on the DGX queue after each)

| # | Branch | Merge commit | Conflicts, and whose hunks were kept | tsc |
|---|---|---|---|---|
| 1 | coach-pol3b (2ec63c0f) | 820a17d3 | none (36 files). | coach-int3-tsc1: pass |
| 2 | coach-c3d3a (5051a40f, the go file's sha) | 2c43e314 | none. `model.ts` auto-merged: c3ce's `PROSE_MODELS` and c3d3a's router role both in. Manifest auto-merged (`set_coach_hold`, `setCoachHold`), then regenerated (035f57cf, job coach-int3-parity): adds only c3d3a's `newHoldSeq`. The same run rewrote `locale-keys.en.json` with 1,766 keys added since t2bb (a snapshot no leg commits): not committed. | coach-int3-tsc2: pass |

| 3 | coach-pg1 (47e5a6e5, the go file's sha) | bef606ad | none. `model.ts` auto-merged: `PROSE_MODELS`, the router role and `choiceFactsFrom` all in. `evals/`, `choicePrompt.ts`, `src/coach/train`, `coach-train.mjs` equal to pg1's (train.jsonl byte-equal, not regenerated); `coach-eval.mjs` differs from pg1's only by c3cd's `prose-try` mode, already on coach. | covered by tsc4 |
| 4 | coach at 689d58ce (orchestrator's change: inst3, wiz1, relay-revamp) | c99a1999 | none. `engine.rs` and `callback_priority.rs` equal to coach's. Manifest auto-merged; regenerated (coach-int3-parity2): no change. | coach-int3-tsc4: pass |

**The choice prefix after merge 4 is byte-identical to the training snapshot `~/scratch/yames-c3d/code/d01b3b8c/`**:
`/tmp/coach-int3/same-prompt.sh` (job coach-int3-same-prompt) renders `coach-eval.mjs prompt` and `requests --part all`
from both trees and `cmp`s them: prompt SAME, requests 1,245 lines each SAME. Outputs in `~/scratch/yames-int3/same-prompt/`
(nothing from the held-out set was read).

After merge 2: `ROUTER_OFFERED` (`src-tauri/src/models.rs`) = false; `ROUTER_LANGS` (`src/coach/ask/routerModel.ts`) = `[]`.

## Gates

- DGX, `cargo test --features coach-llm --lib coach::` with `YAMES_TEST_ROUTER_GGUF=~/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf`
  at 973267d8 (script `/tmp/coach-int3/rustllm.sh`): **61 passed**, 0 failed (coach-int3-rustllm). pg1 touches no Rust, so it holds for the head after merge 3.

- DGX at 5a7068ab: the same suite again **61 passed** (coach-int3-rustllm2); `npm run test:rust` **1,288 passed**, 4 ignored
  (coach-int3-testrust); `smooth.spec.ts` alone, `--workers=2`: **18 passed** (coach-int3-smooth); vitest trainData,
  choicePrompt, model, routerModel: 161 passed (coach-int3-vt3).
- RTX at 5a7068ab (`gates-rtx.sh --summary 5a7068ab`), all PASS: tsc; vitest 53,249 passed, 10 skipped; build; rust-lib
  1,287 passed, 4 ignored; layout `--shards 2` over the brief's specs plus `reminder firstrun`: 217 + 214 passed.

**Gated head: 5a7068ab** (this file's commit after it is docs only). `coach` has since moved by c6b's docs merge
(d16b8478, docs only: TESTING.md, plans/): not merged here.

## Earlier notes

- pg1 when `/tmp/coach-orch/s9/pg1-go` appears; then the choice prefix against `~/scratch/yames-c3d/code/d01b3b8c/`.
- Gates: `gates-rtx.sh coach-int3 --rust --shards 2 ...` (brief), smooth.spec.ts and `coach-llm` `coach::` on the DGX.
