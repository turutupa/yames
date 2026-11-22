# Session 11's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S10.md`)

Written 2026-11-22 at about 09:30 by this machine's clock (PST), when session 11 stopped. A short
session: the newest `OWNER-UPDATES.md` entry (2026-11-22 09:30 PT) asked for two pieces of work on
branches, both dark, neither merged, then stop. That is done. **Nothing is running.**

- `coach` is delivery 3's code (45f23f0d) with docs on top; this session added only docs
  (`plans/tasks/coach/NEXT-LEGS-s11.md`, this file, a STATUS line). The owner's installer and APK are
  unchanged. No owner feedback and no answers to decisions 1, 2, 4 arrived during the session
  (`OWNER-UPDATES.md` has no entry below 2026-11-22 09:30).
- **`coach-adv` at 7ea2dafd**: the authored advice set with adv8's read closed, and a loaded model's
  yes / no relevance check in front of the card. Dark (`ADVICE_OFFERED` false).
- **`coach-c3d3b` at ba844500**: everything the app needs to offer the router (the download with
  its SHA-256 check, the pin, the selector's row in fifteen locales, `ROUTER_LANGS` = en, de, fr,
  zh-CN, the loader, the warm-up path's fixes). Dark (`ROUTER_OFFERED` false, the URL a placeholder).
- Dry runs at the stop (`git merge-tree --write-tree`): each branch merges clean into `coach`, and
  the two merge clean with each other.
- Nothing ran on the RTX. Nothing was uploaded. Nothing was refused by the permission mode or the
  policy (see "Refused").

## FOR SESSION 12, in order

1. **The owner's feedback** (OWNER-UPDATES below the 09:30 entry; the relay's messages): as
   `HANDOFF-S10.md` "FOR SESSION 11" item 1 says (a small fix leg on `coach`, its review, DGX gates,
   `installer-rtx.sh coach`, a dated entry under "Since this morning's build", a STATUS line, the
   bundle, a message to the relay `paseo-test-bb`).
2. **The owner's answers.** What each "yes" still needs is written per branch below.
3. **The RTX half, after 20:00 or on the owner's word**: for the router, b2d on Vulkan and the
   probe's Vulkan row with `--router … --llm-load` (commands: `progress/rt2.md`, `progress/rg1.md`);
   for the advice check, the latency measurement the reads ask for (below, "M2").
4. The older open items of `HANDOFF-S10.md` ("Open, in this order" 4 to 6), unchanged.

## `coach-adv` (7ea2dafd; worktree `~/yames-coach-adv`; `coach-advr` is the same commit, its worktree removed)

Legs: adv9a (a5350381..6cc5becf), adv9b (..49f9c813), adv9c in two halves (..47e45b90 the lookup,
..7ea2dafd the check). Notes: `progress/adv9.md`, `adv9b.md`, `adv9c.md`, `adv9c-check.md`,
`adv9c-fresh-prompt.md`. Briefs: `plans/tasks/coach/NEXT-LEGS-s11.md`.

**What it holds now**
- The small leg adv8's read asked for, all six items: the one-string buzz is refused by a class (a
  buzz or rattle at a named string, string group, region or part, with no fretting cue, or with the
  cue inside a contrast: "no matter how hard I press"); all 83 headings are the question the entry
  answers (How / Why / What / When / Where / Which / Whether; a data test holds the form, 56
  characters, no you / your / my / I); "shake" folds to vibrato only as "shake a note", never when
  a hand shakes; the body-state heading reworded; the stale comment; the layout scene measures and
  logs every longest heading at 1440 and 360 px. A snapping string is refused as repair.
- **The relevance check, dark**: `src/coach/ask/advice/relevance.ts` (its own prefix, twelve
  examples, grammar `root ::= "yes" | "no"`, parser), `relevanceCall.ts`, the wiring in
  `askAnswerers.ts` and `askModelTurn.ts`. `ADVICE_CHECK`: `"off"` (the card as found),
  `"when-model"` (ships: a stock model resident on a GPU backend → the check; none → the card as
  found), `"required"` (no card without a model's yes). A yes → the card; a no, a timeout at 2 s,
  `noModel`, an error, an unparseable answer, Stop, a language change → the honest "nothing for
  that" line. A resident router, a CPU build, a model too slow for tips, or the click sounding
  before any fast answer in this run: no check is sent. After two timeouts in a row or a median
  over 1 s the check is off for the app run. No Rust change, no `ipc.ts` change; the frozen choice
  prompt, its grammar and the registry untouched (`routerCatalogueVersion()` =
  `cv1-f62e7d931c557043`, pinned by a test). With `ADVICE_OFFERED` false nothing is sent and
  `dist/` holds no prompt, example, title or entry text (`node scripts/check-dist-advice.mjs`
  after a build).

**The numbers**
- The word lookup alone, at the head. Development sets (first / wrong): 74 of 83 / 8; 142 of 152 /
  5; 66 of 76 / 4; 148 of 166 / 6; `en-7` 138 of 166 / 14. Near misses that still get a card:
  `en-4` 2 of 60, `en-6` 1 of 61, `en-8` 12 of 80 (the eight unrelated: exams, a language, typing,
  Python, a run, maths, an interview, a poem; and four pitch or buzz symptoms), `en-9` 7 of 40.
- **Fresh `en-9`** (written from headings and answers alone, measured once after adv9a's freeze):
  technique 15 of 20 first, 3 wrong, 2 nothing; near misses 8 of 40 through: 1 misleading (low
  action told as "close to the frets … the low end" → "Where to place the fretting finger"; adv9c
  now refuses it), 2 dead spots answered as slides, 5 unrelated.
- **Fresh `en-10`** (the helper's prompt is kept in `adv9c-fresh-prompt.md`; measured once after
  adv9c's freeze): technique 15 of 20 first, 3 wrong, 2 refused by older guards; **repair or
  unanswerable 0 of 25 through**; everyday 4 of 15 through (taxes, chess, a steady hand when
  painting, typing faster).
- **The check, on the sets the owner's entry names** (adv9b, GB10 with CUDA, deadline 2 s, 191
  checks a model, 0 timeouts):

  | | Standard 4B | Studio 8B |
  |---|---|---|
  | `en-8`: of 13 near misses with a card, stopped | 12 | 10 |
  | the eight unrelated | 8 stopped | 7 (left: "best way to learn faster for exams") |
  | the misleading one-string buzz | no card (the rule class) | the same |
  | `en-7`: right-first answers lost (of 138) | 9 (6.5%) | 4 (2.9%) |
  | `en-7`: wrong headings stopped (of 14) | 7 | 7 |
  | `en-9`: near misses with a card, stopped (of 8) | 8 | 8 |
  | `en-9`: right-first lost (of 15) | 3 | 2 |
  | median / p90 / max ms | 39 / 40 / 206 | 63 / 69 / 336 |

  **A caveat on that table**: adv9c's stricter test found six of the prompt's twelve examples were
  near copies of fresh-set questions (one of `en-7`'s almost word for word). They were replaced,
  so the prompt changed; **`en-10` is the clean measurement**: the 4 everyday near misses with a
  card all stopped by both models; right-first lost 2 of 15 each; wrong headings stopped 2 of 3
  (4B), 0 of 3 (8B); median / p90 38 / 40 ms (4B), 62 / 64 ms (8B); 0 timeouts.
- A choice turn right after a check re-decodes its prefix: +0.3 s (4B), +0.45 s (8B); a check
  after a choice +0.15 / +0.2 s. No choice turn runs in this build (`MODEL_LANGS` empty).
- **With no model loaded (phones, Off, a CPU build, the router)** under `"when-model"` the set is
  as the lookup leaves it: `en-8`'s 12, `en-9`'s 7, `en-10`'s 4 everyday questions and `en-7`'s 14
  neighbouring headings still get a card. `"required"` shows none of them, and no advice at all
  there.

**Gates on the DGX at 7ea2dafd**: tsc (`coach-s11-adv-tsc`); vitest 53,821 passed, 19 skipped, 539
of 540 files (`coach-s11-adv-vitest`; the one is `TabStage.render.test.tsx`, which cannot load
through the `node_modules` link here, as on `coach`); layout `ask-tools`, `ask-help`, `ask` 52
passed (`coach-s11-adv-layout`); the build and the `dist/` check (`coach-advrc-build2`).

**Independent reads** (`/tmp/coach-orch/s11/`): `adv9a-review.md`, `adv9b-review.md`,
`adv9c-review.md`: each VERDICT: MERGE for the dark branch. The first two reads' findings were
fixed in adv9c; the third's are open (below).

**What a "yes" from the owner still needs**
- *Merge, still off*: `git merge --no-ff coach-adv` on `coach` (clean at the stop), then tsc,
  vitest, the build with `check-dist-advice.mjs`, the three Ask layout specs, the RTX gates of a
  delivery. Nothing visible changes.
- *Switch on in English*, in any form: the owner's word on HOW (`ADVICE_CHECK` `"off"` /
  `"when-model"` / `"required"`, and whether Standard may check: it loses 6.5% of right answers
  against Studio's 2.9%), and then, from `adv9c-review.md`:
  1. the run record reads a busy worker as a slow one (two questions asked while a report
     generates turn the check off for the run; it is not reset on a model change): MEDIUM;
  2. a contrast after the cue still saves a set-up symptom ("i press hard but the low e still
     buzzes"): MEDIUM; 3 and 4 (LOW): the pick / strum-hard cue lets hardware rattles rank;
     "never" cancels an ordinary clause;
  3. **M2, not measurable today**: the check on Vulkan on the RTX (and Metal) with the prefix
     cached and cold, queued behind a post-session report and behind a tip rephrase, and on a
     Vulkan build that runs on the CPU (`adv9c-check.md` has the steps and the bar); a runtime
     "layers on the GPU" signal from Rust (the compile-time backend is all the app knows);
  4. the click-jitter probe with checks firing while the click sounds (the stock models' own
     generating rows exist: `evals/coach/results/2026-11-22-router-groundwork.md`);
  5. a new fresh set (`en-7` to `en-10` are spent), with contrast, string-group and
     hardware-rattle questions in it (`en-10` has none);
  6. the older open points: guitar muting questions get "How to mute on bass" (the app does not
     know the instrument here); dead spots have no class; set-up symptoms are kept out only by the
     floor's margin (fret sprout 0.217 against 0.22); the "half" gate (stops nothing fresh);
     adv8's finding 5 (over-broad refusals, the safe direction); `check-dist-advice.mjs` is not
     wired into a gate.
- *Any other language*: its titles (now in question form), the seven newer entries, its own
  guards, fixtures and refit (`progress/adv4.md`, `adv7.md`, `adv8.md`), and the check's prompt
  in that language with its own measurement.

## `coach-c3d3b` (ba844500; worktree `~/yames-coach-c3d3b`; `coach-c3d3bu` is merged into it, its worktree removed)

Legs: c3d3b (Rust, the contract, the loader), c3d3bu (the row and its words), c3d3f and c3d3h (the
warm-up path, two rounds), c3d3g-rs and c3d3g-ui (the reads' findings). Notes: `progress/c3d3b.md`,
`c3d3bu.md`, `c3d3f.md`, `c3d3g-rs.md`, `c3d3g-ui.md`, `c3d3h.md`. The contract and the loader's
API as written for the row: `/tmp/coach-orch/s11/c3d3b-contract.md`, `c3d3b-loader.md` (also in
`progress/c3d3b.md`).

**What it holds now**
- **The download through the existing path with its SHA-256 check** (`models.rs`):
  `pinned_download_when(offered, …)`; the file lands in `models/router/model.bin` only after the
  size and the hash matched, with a marker recording the hash; a part, a wrong size, a wrong hash,
  a hand-placed file, a folder or a link there never load; `ROUTER_SHA256_CHECKED_BEFORE_LOAD`
  true. A test downloads from a local `file://` source through the same check, in its own temp
  dir, with no network.
- **The pin as constants** (`ROUTER_ARTIFACT`): `yames-router-1.7b-q8_0.gguf`, 1,834,426,208
  bytes, SHA-256 `ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d`, catalogue
  version `cv1-f62e7d931c557043` (computed from the snapshot d01b3b8c and from the branch: equal;
  pinned in Rust and in `routerPin.test.ts`). **The URL is an `.invalid` placeholder**, and a test
  holds that the router cannot be offered while it is. No upload was made; the file is still
  `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf`.
- **`ROUTER_OFFERED` false**: `ModelStatus.router` is null, nothing lists, downloads, loads or
  deletes the router (a direct `delete_models("router")` is refused), and the selector, Settings
  and Ask are today's (pinned snapshots written from the untouched selector; a layout scene).
- **The row**, offered through a test seam only: "Ask helper · Qwen3 1.7B · 1.8 GB"; "Only helps
  Ask pick the right answer for what you type. It writes nothing: tips and notes stay rule-made.";
  "Works with requests in English, German, French, and Simplified Chinese." States: not
  downloaded, downloading (bytes, Pause, Cancel, "checking the download"), paused, downloaded,
  waiting, loading, warming up, ready, unloading (up to 5 s), failed, no room, not on this device.
  In another app language the row says so, offers no Download and cannot be chosen; chosen there,
  the button reads "not used in this language". Settings lists its file with its own Remove and
  says "Ask helper loaded … tips, notes and reports: rule-made". Fifteen locales, each with a
  second reader. Pictures: `/tmp/coach-c3d3bu/shots/router-*.png`.
- **`ROUTER_LANGS = ["en", "de", "fr", "zh-CN"]`** (`zh-TW` and bare `zh` off; tests).
- **The loader** (`src/hooks/`): the router as its own stored choice (honoured at startup only
  when offered and whole on disk; otherwise as Off, the stored value left alone); the resident
  model named by its role, so a resident router is never taken for a stock tier after a webview
  reload (the fresh read's F5); Ask asks the router when it is chosen and ready, in its languages,
  and answers by the rules otherwise (the row's read found it was never asked: fixed).
- **The warm-up and hold path** (`coach.rs`, `commands.rs`, `coachLoader.ts`): the fresh
  end-to-end read session 8 asked for was made (`warm-read.md`: OFFERABLE AFTER F1, F5), F1 to F4
  and F6 fixed, re-read (`c3d3f-review.md`: one way to lose the owed warm-up left), fixed again
  with tests that hold the second actor on another thread and a mutant check, re-read again
  (`c3d3h-review.md`: the fixes hold, nothing new opened, three LOW left).

**Gates on the DGX at ba844500**: tsc (`coach-s11-rt-tsc`); vitest 53,404 passed, 10 skipped, 537
of 538 files (`coach-s11-rt-vitest`; the one is the same `TabStage.render.test.tsx`); the build
(`coach-s11-rt-build`); `npm run test:rust` 1,323 passed, 4 ignored (`coach-s11-rt-testrust`); the
`coach-llm` `coach::` suite with the b2d file 73 passed, four runs (`coach-c3d3h-rustllm0` to
`-rustllm3`); layout `coach-router`, `coach-model`, `settings`, `ask`: 81 of 82
(`coach-s11-rt-layout`, run beside the Rust and vitest jobs); the one, `ask.spec.ts` "the drawer
over a Session at 1024 x 768 … the picture keeps its frame" (970 x 250 against 963.7 x 248.4),
then passed 40 of 40 alone with `--repeat-each 10` (`coach-s11-rt-layout2`) and passed on
`coach-adv` and in the leg's own run: an intermittent under load, not chased.

**Independent reads** (`/tmp/coach-orch/s11/`): `warm-read.md`; `c3d3b-review.md` (MERGE; six
findings, five fixed); `c3d3bu-review.md` (MERGE; nine findings, fixed); `c3d3f-review.md` (SOUND
AFTER 1; fixed in c3d3h); `c3d3g-review.md` (MERGE; open); `c3d3h-review.md` (SOUND AFTER 1; open).

**What a "yes" from the owner still needs**
- *Merge, still dark*: `git merge --no-ff coach-c3d3b` on `coach` (clean at the stop), tsc,
  vitest, build, `gates-rust.sh`, the four layout specs, and on the RTX `gates-rtx.sh coach --rust`
  with those specs (it is Rust; the MMCSS code compiles only there). Nothing visible changes.
- *Offer it* (en, de, fr, zh-CN), in this order:
  1. **The owner's word, then the upload** of the GGUF as a Release asset (the relay's; no upload
     before), **the real URL** in `ROUTER_ARTIFACT`, `ROUTER_OFFERED = true`, and the three tests
     that assert the placeholder or "not offered" (`models.rs`, about :3184, :3237, :3463 at
     7cd8d546) turned round.
  2. **The open findings of the last two reads**, one small leg and one more read of the warm-up
     path (every round on it has found something):
     - `c3d3g-review.md` M1: a stock download pressed in the wizard (or its confirm dialog) while
       the router downloads is dropped with no message (`MainWindow.tsx` about :1478 passes
       `modelDownloading` alone; `useCoachDownload.ts` :236 refuses silently);
     - L3: Settings reads "No model downloaded — the coach uses short written tips" while the Ask
       helper is chosen and on disk; the tiers line says "Tips and reports both use the AI" under
       "Loading the Ask helper"; "Update brain" and "Download voices" read "Downloading…" during
       the router's download;
     - L1: no generation floor for router events in the frontend (a stale completion after a
       webview reload); L2: the settle step ties the checksum record to `model.bin` by size alone
       (compare the record's `partModified` too); L4: "pick the right answer" promises
       correctness: "pick an answer", fifteen locales;
     - `c3d3h-review.md` 1: a stale payer can still leave the router cold until the next hold
       (retry the wait and `warm_if_owed` once at the load's exit while cold and not held); 2: a
       load can return up to 5 s late holding the residency lock; 3: the per-tier and older-copy
       deletes lack `off_waiting`; and c3d3f's finding 4 (a panic inside the load skips the
       payment; paid at the next lower);
     - left by the legs: with the router chosen in an app language outside the four the loader
       still loads 1.8 GB that nothing uses; Ask's footer with the router chosen reads the plain
       local line (true, does not name the helper); `c3d3a.md`'s L4 (the capabilities' role reads
       "stock" during a switch; the worker now refuses a cold router, so nothing is asked);
       Remove during a router download does not wait for it (as the stock path).
  3. **The name**: "Ask helper" is the leg's choice ("Light" read as a smaller coach that also
     writes): the owner's call.
  4. **The RTX half** (after 20:00 or on the owner's word): b2d on Vulkan, the probe's Vulkan row
     with `--router … --llm-load`, and a re-run of the DGX probe rows on the changed warm-up path
     on a quiet machine (`plans/coach/tools/probe-rg1.sh`; the nine rows of 2026-11-22 are from
     before c3d3f and c3d3h; the changes add no compute, only orderings).
  5. A delivery's gates: the full layout suite, `--rust` on the RTX, the installer, the APK.

## Refused

Nothing was refused by the permission mode or the managed policy in this session, to the
orchestrator or to any agent that reported.

## Housekeeping

- Worktrees: `~/yames-coach-adv` (`coach-adv`) and `~/yames-coach-c3d3b` (`coach-c3d3b`) stay
  (unmerged work). Removed after their branches were merged into those two, clean: `-advr`,
  `-c3d3bu` (the branches `coach-advr`, `coach-c3d3bu` are kept). Still there from before:
  `-adv1` to `-adv4` (merged into `coach-adv`, can go), `-night`, `-base`.
- Marker files, review diffs and reports: `/tmp/coach-orch/s11/`. If `/tmp` is cleared, the reads'
  findings that matter are in this file and each leg's `progress/*.md`.
- `tests/e2e/probe.sh`'s GPU leg still calls sudo: not run, still to fix in the script.
