# Session 7's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section and `HANDOFF-S6.md`)

Kept current by session 7's orchestrator as it works. Newer than `HANDOFF-S6.md`; where they differ,
this wins. Started 2026-11-21 09:30 by this machine's clock, on `coach` at delivery 2a (54c8aad9).
Last update: 13:10. Delivered: **2b** and **2c** (`STATUS.md`).

## How session 7 runs (what changed in the method)

- Briefs: `plans/tasks/coach/NEXT-LEGS-s7.md` (one section per leg, and the table of shared files).
  A prompt is: the rules block (`/tmp/coach-orch/s5/RULES-INLINE.md`), `code-leg-prompt.md`, the
  leg's section, "beside you", "what the orchestrator will check". Fix legs get the review file as
  their work list and **my decision on each finding in the prompt** (the reviewer says what is wrong;
  the orchestrator says what to build).
- **Gates run on the RTX** (`bash plans/coach/tools/rtx/gates-rtx.sh <branch> [--rust] [--paths]
  [--no-node] [--shards N] [specs…]`, then `job wait <name>`, then `--summary <sha8>`): tsc 0.2 min,
  vitest 5.9, build 0.3, a layout shard 2.5 to 5. The DGX's queue has six slots and other accounts'
  jobs plus the training hold three or four of them: legs waited 20 to 30 minutes per gate there all
  morning. Tell every leg to gate on the RTX. One clone there (`C:\yt-coach\repo`): the queue's lock
  `coach-rtx` keeps one branch's jobs together. `smooth.spec.ts` cannot be gated there (two scenes
  fail on that machine only); the probe runs there from a second checkout
  (`probe-rtx.sh build <sha8>`, then `runs <sha8> p1`).
- **Start the reviewer when the leg's code is committed, not when its gates end** (the diff is what
  is read): it saved an hour per leg.
- **Two rules of this build are word lists over free text, and both ping-ponged** (the typed
  never-list for grades: four rounds; the prose guard: its first review showed 16 of 28 bad answers
  getting through). What ended it: decide which failure is HIGH (a wrong refusal of a musical line;
  a rule-breaking text SHOWN) and which is LOW (a missed refusal: no tool can change a grade; a
  refused honest answer: the player keeps the plain statement), build the narrow / refuse-on-doubt
  version, give the fix leg the reader's own lines as a second fixture, and have the next reader
  write fresh lines and judge by those priorities. A reader who can RUN lines (`node
  scripts/coach-eval.mjs try --file F`) finds ten times what a reader who traces by hand finds.
- The owner's four 1k decisions were already built (chip1, rem2, nf1, hd1). The relay's answers to
  session 6 are this session's mso1, inst1, tc3 / tc4 (fatigue), rtx3.

## State (worktree `~/yames-coach-<leg>`; check `git branch --no-merged coach`, `job ls`)

| Leg | State | Next |
|---|---|---|
| **merged and delivered** | mso1, rtx3, rtx4, ho2 (2b); tc3 + tc3b, pol3a (2c) | – |
| rules1 (+ c, **d**; worktree `-rules1`) | rules1d built and gated on the RTX (0 wrong refusals on 1,060 lines; 24 requests pass on, listed in `progress/rules1d.md`); **fourth reader running** → `/tmp/coach-orch/rules1d-review.md` (told: MERGE unless a HIGH = an ordinary musical line, question or advice request refused) | merge (shares `commands/*.json` and `router.ts` with c5a1b: the second resolves), `ask ask-tools ask-typed ask-cards`; its MEDIUM / LOW list goes to pol3b |
| c5a1b (+ **c5a1bb running**) | review `c5a1b-review.md`: H1 Jam's receipt row never went away; M2 a due review in the last slot was replaced silently (decision: the jam replaces only the planner's own finisher block); M3 unsaved jam (decision: refuse, "Save your changes to this jam first") | short re-read of the planner and `finisherToday` hunks, merge, parity manifest, then **ho3** merges |
| c3c (+ **c3cb running**) | grammar commit `e73a9b55` (frozen); review `c3c-review.md`: the guard showed 16 of 28 bad answers (decision in c3cb's prompt: a character-set grammar or allow-list first, refuse on doubt; wording that promises prose where none comes) | re-read with fresh rows (shown violations must be 0), merge, `ask ask-tools ask-help coach-settings firstrun` |
| inst1 (+ b, **inst1c running**) | re-read `inst1b-review.md`: M-1 a failed launch read plus W1's Next overwrote a stored bass; the Bass receipt in two sentences | I read inst1c's small diff (since 8a60ade6), merge, `reminder today-line firstrun coach-settings settings short-window phone-learning` |
| hear1 (+ **hear1b**) | hear1b gates eight starters in `src/ipc.ts` on the preview's hold (null when no preview: same tick); **re-reader running** → `/tmp/coach-orch/hear1b-review.md` | fix if asked, merge, `ask-make ask-make-phone my-exercises short-window jam`; the probe's pairs are not owed (no Rust) unless the re-read says the `set_jam` check sits on a per-beat path |
| ho3 | done, branch `coach-ho3` (part 3: 345 items, fifteen languages: the 14 newer cards, `make_finisher`, "advice"); carries merges of `e73a9b55` and `coach-c5a1b` | merge after c5a1b and c3c are in |
| c3d2bd | running: B12 (cards' share 320), c3da's ten data changes, records for the new cards / tools / "advice", the render into `~/scratch/yames-c3d/<sha8>`, three `job submit` lines (not submitted) | pick the size (below), submit the training with its own lock, then the table against stock on parts 1, 2 and 3 |
| tc4 | running: the tip lines tc3's review left (attack / touch claims, every `low_confidence` line, `check_in`, M2 to M5), `interventions.ts`' fatigue entries | a reader on its keys file, merge, `tool-coach` |
| pol3b | not launched (after c5a1b and hear1 merge: `useSessionRun.ts`) | brief in NEXT-LEGS-s7; add: `mso1-review.md` L1 to L6, `pol3a-review.md` L1 to L6, `pol3a-HANDOFF.md` (brief 12, 15b, A4, A6 L5, A10 L5, A11, C13), it "asticella" for the pass mark in about 12 `ask.json` strings, rules1d's MEDIUM / LOW, hear1b's L2 |
| c3d3 | not started | the app loads the router (Rust, R, probe; warm the context once after load; optional download, SHA-256, a Release asset: the relay confirms before the first upload) |
| c6b | not launched | docs, last (`c6b-docs.md`) |
| training | B2 (1.7B LoRA) running since 07:10, est 9 h (about 16:30); A (4B LoRA, est 22 h) queued behind it on the same lock | `~/scratch/yames-c3d/runs/<candidate>/RESULT.md`; `tabulate.mjs --all`; commit the table; choose B1's or B2's recipe for the retrain (B1: 0.6B full fine-tune, 0.07 s, wrong action 1.6%, right tool 78.7% chain) |
| quiet-machine runs | the probe: paid on the RTX (rtx4). `smooth.spec.ts`: passed alone on the DGX in c3c's run (18 of 18, job 1683, load unknown) | the e2e probe (Linux only) on a quiet DGX |

## Questions with the owner (in STATUS 2b; none blocks a leg)

The wizard's first step has no bass option (an untouched Next there is treated as not chosen); the
weekly look-back's lines are not stored (does "said once" cover them); from inst1b: the question
shows until answered (add "Not now"?), "Guitar" stores electric guitar (ask electric or acoustic?).
