# Session 10's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S9.md`)

Kept current by session 10's orchestrator as it works. Started 2026-11-22 04:00 (this machine's clock,
PST) on `coach` at 1d2fdfb6. Where this and `HANDOFF-S9.md` differ, this wins.

**The day:** the owner tests the morning build (installer and APK from `revamp` at 0a831f20). Feedback
arrives in `~/yames-coach-design-out/OWNER-UPDATES.md` (below the 2026-11-22 04:00 entry) and by
message; it outranks everything but a running gate. **A second delivery is due by 17:00 PT**: gated
head (full layout suite included), bundle, STATUS line, the installer (`installer-rtx.sh coach`), a
dated "Since this morning's build" section at the top of `TEST-TOMORROW.md`, a message to the relay
(the peer session whose name starts with `paseo-test`) with the installer's name and SHA-256. If
nothing that changes the app landed: say so, no rebuild.

## How session 10 runs

- Rules for every agent: `plans/tasks/coach/RULES-S10.md`. Briefs: `plans/tasks/coach/NEXT-LEGS-s10.md`.
- Marker files: `/tmp/coach-orch/s10/` (`<leg>-code`, `<leg>-done`, `<leg>-review.md`).
- **The RTX between 08:00 and 20:00: only what a delivery needs** (the owner is using that PC). Legs
  gate on the DGX. `gates-rtx.sh` and `installer-rtx.sh` are the orchestrator's.
- Nothing of ours changes `src-tauri/src/detect/`, `src-tauri/src/score/`, the detect bench, the
  detection baselines, the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` /
  `YAMES_VERIFY_SOFT_RISE`, `engine.rs`'s stream setup or `callback_priority.rs`.
- `tests/e2e/probe.sh`'s GPU leg uses passwordless sudo: **not to be run again**; a thing to fix in
  the script (make the GPU leg refuse instead of calling sudo).

## State (04:30; newer than the 04:20 section below where they differ)

**Gates on e510a24e so far:** DGX tsc, vitest 53,283 passed / 10 skipped, build: PASS
(`coach-s10-gates-e510`); `smooth.spec.ts` 18 passed (`coach-s10-smooth-e510`); `test:detect`
PASS (`coach-s10-detect-e510`: test:rust 1,308; rust:detect 1,312; bench 15; grading 29; pitch 8;
dsp 1; highbpm 3; detect:check 1,653 gated metrics, 0 worse, 0 better, 0 missing); RTX shard 1: 398 passed, 1 failed = `grading.spec.ts:190`, one of
the five known Windows-only ones; shards 2 to 4 queued (about 20 minutes each).

**Nothing is merged yet beyond relay-revamp** (no merge into the main checkout while
`coach-s10-detect-e510` runs there). Ready or nearly:

| Leg | Branch / head | State | Next |
|---|---|---|---|
| win2 | `coach-win2` 1d14d097 (code 8a29789d) | done; DGX: tsc, 181 layout tests of the five specs, 80 of the other contrast specs. Ivory's `--accent-ink-on-tint` #624706 → #5e4405 (the one app change); four specs made true for both machines; `rtx-gate.ps1` resolves a sha with `& git.exe` | RTX jobs queued behind the shards: `coach-s10-rtx-tools` (the fixed scripts copied), `coach-rtx-1d14d097-sync` + `-layout` (the five specs), `coach-s10-rtx-selfco` (a gate at e510a24e while HEAD is elsewhere: the self-checkout). All PASS → merge. `progress/win2.md` |
| c3d3d | `coach-c3d3c` 88d88b07 | LOW A, B, C fixed in `coach.rs`; test:rust 1,309, coach-llm 65; **review: MERGE** (`/tmp/coach-orch/s10/c3d3d-review.md`), three LOW test notes and a NIT sent back to the same agent | `c3d3d-code2` + `c3d3d-review2.diff` → a short re-read (resume the reviewer) → merge (dark: `ROUTER_OFFERED` false) → `gates-rust.sh` |
| pol5 | `coach-pol5` | items 1 to 3 at 30f9e1a5: **review: MERGE**, four LOW sent to the leg (`pol5-review.md`); items 4 to 6 in progress | `pol5-code2` + `pol5-review2.diff` → reviewer → merge → gates with its layout specs |
| adv1 | `coach-adv1` 3f2f920a | **done**: 76 English entries in `src/coach/ask/advice/` (`ADVICE_OFFERED = false`), two sonnet reads (adversary: 9 found, 8 fixed; teacher: 17 found, 30 reworded), a fact-check of the seven sentences naming app features (all true: `/tmp/coach-orch/s10/adv1-facts.md`); the orchestrator read all 76 | stays on its branch |
| adv2 | `coach-adv2` (from adv1) | running: the lookup (the search's BM25, a floor fitted on `fixtures/en.json`), the Ask wiring, the card's true source line (new string, fifteen locales), layout scenes | `adv2-code` → reviewer on `adv2-review.diff` → `adv2-done`; stays on its branch |
| adv3 | `coach-adv3` (from adv1) | running: fourteen locale files + a second reader each + held-out fixtures per locale | `adv3-done`; then one branch `coach-adv` = adv2 + adv3 merged, gated, **not merged into `coach`** until the owner says yes |
| rt2 | `coach-rt2` | waits for the LoRA (07:00 to 08:00); b1d's Vulkan eval queued on the RTX behind the shards (`coach-rt2-*`), must be done before 07:00 | `/tmp/coach-orch/s10/rt2-b2d.md`, `rt2-vulkan.md` → merge (results files) → STATUS line |

**Reading of OWNER-UPDATES item 4 (told to the relay at 04:15, no answer needed):** b1d already
passes the gate in en and zh-CN in the chain, so the router's groundwork is on: c3d3c merged dark,
then (after the LoRA is scored, for the better of the two) the probe with `--router … --llm-load` on
a quiet DGX (`progress/c3d3d.md` has the commands), the Vulkan numbers, and the cost of loading it
beside Standard and Studio. RTX-side groundwork that is not a delivery's waits until after 20:00.

**The relay** is the peer session `paseo-test-bb` (the newer of the two `paseo-test-*`).

## State (04:20)

- **`coach` = e510a24e**: `relay-revamp` (a3fb8f9b) merged `--no-ff`; the tree is identical to
  a3fb8f9b (`git diff e510a24e relay-revamp` is empty), which the relay gated (RTX tsc, vitest
  53,283, build, rust-lib 1,307; DGX detect:check 0 worse / 0 better, test:rust 1,308).
- **Gates submitted on e510a24e:**
  - RTX: `coach-rtx-e510a24e-sync`, `-layout-1..4` (the full layout suite in four shards;
    `bash plans/coach/tools/rtx/gates-rtx.sh --summary e510a24e`).
  - DGX: `coach-s10-gates-e510` (tsc, vitest, build; log lines `PASS …`), `coach-s10-detect-e510`
    (`npm run test:detect`, which starts with `test:rust`), `coach-s10-smooth-e510` (`smooth.spec.ts`
    alone).
- **Legs** (worktree `~/yames-coach-<leg>`, branch `coach-<leg>`):

| Leg | What | State |
|---|---|---|
| adv1 | the authored general-advice set: design + English entries + two reads | launching |
| adv2 | its lookup, the Ask wiring, tests, layout scenes | waits for `/tmp/coach-orch/s10/adv1-format` |
| adv3 | its fourteen locales | waits for `adv1-done` |
| win2 | the five Windows-only layout failures, `rtx-gate.ps1` | launching |
| pol5 | the reviews' LOW notes a tester could meet | launching |

  The advice branches **stay unmerged** (dark, switch off) until the owner says yes.
- **The router:** `coach-pg1-b2d-17b-lora` trains until about 07:00 to 08:00; score it with
  `plans/coach/progress/rt1.md` section D, then a STATUS line. Nothing offered, nothing uploaded.
  Groundwork (merge `coach-c3d3c` after its LOW A and C, the Vulkan run, the cost beside Standard and
  Studio, the probe with `--router … --llm-load`) only if a model reaches the gate in at least two
  languages. b1d already passes in en and zh-CN in the chain: see "Open questions" before starting.

## Refused (things the permission mode or the policy declined)

(none)

## Questions for the owner

(none yet beyond TEST-TOMORROW.md's "Decisions for you")
