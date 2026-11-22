# int3: the three waiting branches merged in order (session 9)

Branch `coach-int3` from `coach` at e3b2e40b. No feature added, no review finding fixed.
Brief: `plans/tasks/coach/NEXT-LEGS-s9.md` "int3". Logs `/tmp/coach-int3/`.

## Merges (each `--no-ff`, tsc on the DGX queue after each)

| # | Branch | Merge commit | Conflicts, and whose hunks were kept | tsc |
|---|---|---|---|---|
| 1 | coach-pol3b (2ec63c0f) | 820a17d3 | none (36 files). | coach-int3-tsc1: pass |
| 2 | coach-c3d3a (5051a40f, the go file's sha) | 2c43e314 | none. `model.ts` auto-merged: c3ce's `PROSE_MODELS` and c3d3a's router role both in. Manifest auto-merged (`set_coach_hold`, `setCoachHold`), then regenerated (035f57cf, job coach-int3-parity): adds only c3d3a's `newHoldSeq`. The same run rewrote `locale-keys.en.json` with 1,766 keys added since t2bb (a snapshot no leg commits): not committed. | coach-int3-tsc2: pass |

After merge 2: `ROUTER_OFFERED` (`src-tauri/src/models.rs`) = false; `ROUTER_LANGS` (`src/coach/ask/routerModel.ts`) = `[]`.

## Next

- pg1 when `/tmp/coach-orch/s9/pg1-go` appears; then the choice prefix against `~/scratch/yames-c3d/code/d01b3b8c/`.
- Gates: `gates-rtx.sh coach-int3 --rust --shards 2 ...` (brief), smooth.spec.ts and `coach-llm` `coach::` on the DGX.
