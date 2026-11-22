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
