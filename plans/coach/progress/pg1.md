# Leg pg1: the choice prompt says what the runner knows

Branch `coach-pg1` (from `coach-c3d2bt` 26cdf30b). Logs `/tmp/coach-pg1/`. Brief: `NEXT-LEGS-s8.md` "pg1".
Training-side leg: nothing under `evals/coach/heldout/` is opened; of `c3da.md` sections 3 and 5 only.

## 1. The audit: every fact the runner reads, and where the prompt shows it

Sources: `tools/run.ts` (`checkCall`, `checkContext`), each tool's `when` / `run` / `propose`
(`tools/{go,today,practice,play,settings,read,make,finisher}.ts`), the cards' gate (`runFactCard`,
`ask/intents.ts`; mirrored by `train/generate.ts` `judgeCard`), `commandFacts` (`ask/router.ts`: the
prompt's "Tools here" is exactly `when(ctx)` per tool), the eval world (`evalWorld.ts` `contextFor`,
`evalHost`, `effectOf`). "Prompt" = the prefix (format, tools, cards) and the context lines
(`choicePrompt.ts` `choiceContext`). Status: **shown**, **fixed here**, or **listed** (with why).

| # | Fact the runner reads | Read by | Where the prompt shows it | Status |
|---|---|---|---|---|
| 1 | A Take running (`run.phase` playing / listening) | `checkContext` (every tool), every card | `Session: playing/listening`; "Tools here" empty of all but none | shown |
| 2 | The screen, Session open (`ctx.screen`, `inSession`, `outsideSession`) | every tool's `when` | `Screen:`, `Session:`, "Tools here" | shown |
| 3 | `host.sessionActive()` (re-read inside most tools) | outsideSession family | `Session:` (the eval world and the app keep it equal to the context) | shown |
| 4 | The tool withheld (not in this prompt's list) | the data's "withheld" bucket | the prefix's tool list and "Tools here" | shown |
| 5 | **The jam loaded on the Jam screen, saved** (`ctx.jam`, in `host.jams()`) | `make_finisher` with no `jam` (`finisher.ts` `jamOf`): the jam, or `finisher.noJam` | nowhere | **fixed here**: `Jam loaded: <name>` / `Jam loaded: none` on Jam and Today |
| 6 | Path titles the words match (`resolvePath`) | open_path, set_focus, follow_path, a `path` arg | "Paths these words name" (`namedTitles`) in the eval and the data; **the app never sent it** | **fixed here** (the app sends it; one matcher for all three lines) |
| 7 | **Step titles the words match** (`resolveStep`; scope: the open Path, else every Path) | open_step, test_out | nowhere | **fixed here**: "Steps these words name" |
| 8 | **Exercise titles the words match** (`resolveExercise`, every Path, Level warm-ups too) | play_exercise, find_edge | nowhere | **fixed here**: "Exercises these words name" |
| 9 | The open Path (step scope, `pathsAt` / `ctx.path`) | open_step, test_out with a number | `Path:`, `Step N:` | shown |
| 10 | Jam / preset names (`host.jams()`, `host.presets()`) | load_jam, load_preset, make_finisher {jam} ("which" on two) | `Jams:`, `Presets:` | shown |
| 11 | Grading off (`ctx.grading`) | the cards' `ungradedPlayer` | `Grading:` | shown |
| 12 | **An ungraded Session run** (`run.ungraded` set: `ungradedPlayer` true while grading is "on") | every Take card (none) | nowhere in the app's prompt (`Grading: on`) | **fixed here** (app): `Grading: off` when `ungradedPlayer(ctx)`; the eval world has no such run |
| 13 | A last Take of this Exercise (`ctx.lastTake`, `variantKnown`) | `cardAboutLastTake` | `Session: result` (the data and the eval world: result = a Take just measured) | shown (by the phase) |
| 14 | The Take's verdict measured (passed / below the pass mark) vs unmeasured | `measuredTake` cards (where_slipped, early_or_late, what_changed, pass_mark_distance) | nowhere | listed: the eval world always has a measured Take on result; the app's other cases are rare (no verdict) and the card says itself it has nothing |
| 15 | The Exercise open (`ctx.exercise`), its purpose / howTo / cues, graded or not | cards (`score_made_of`, readsNoTake cards), `find_edge` `notGradable` | `Exercise:` | shown (the readsNoTake cards answer anyway; `notGradable` refusals are dropped from the data) |
| 16 | Today's plan, its parts (`host.plan()`) | swap_part, start_today (`noPlan`) | `Today's parts:` | shown |
| 17 | A part's swap candidates (`host.swapOptions`) | swap_part {to}: none / which | nowhere | listed: the candidates are computed per part, unbounded in tokens; "which" from them is not drawn by the data (only name intents feed "which") |
| 18 | Minutes, focus, goal, a setting's value, followed or not (already so) | set_minutes, set_focus, set_goal, set_setting, follow_path: `already...` | `Today: N minutes`, `Followed Paths:`; the rest nowhere | shown or not needed: "already" keeps the call as the answer (`generate.ts` `ALREADY`) |
| 19 | Followed count at the cap (four) | follow_path `refused.cap` | `Followed Paths:` (count it) | shown; a refusal: dropped from the data |
| 20 | The tempo now (`host.tempo()`, `run.bpm`) | set_tempo | `Tempo: N bpm` | shown |
| 21 | **The Exercise's rungs in a Session** (`snapToRung`; a bpm far from the rung gives choices) | set_tempo {bpm} in a Session: `rungFar` (which) | nowhere | listed: the data never draws it (a call-bucket record judged "which" is discarded); a rungs line costs ~15 tokens on every Session record; next prompt change if the held-out misses show it |
| 22 | Count-in only on beat / drill / jam / setlist / songs | set_setting countIn `notNow.here` | `Screen:` (the rule itself is not in the prompt) | listed: a rule, not a fact; the data teaches it (wrong-screen none) |
| 23 | `host.loopAsk` (bars inside the tune, the Session's own loop) | loop_bars | nowhere ("Tools here" says yes everywhere outside a Take) | listed: the eval world's host is not wired (every loop accepted); the app's answer comes from the runner's state; c3da / the data treat it as a door |
| 24 | A song loaded (`ctx.song`) | show_bars `when` | "Tools here" (show_bars only with a song) | shown (the eval world has no songs) |
| 25 | Today's finisher already this jam (`host.finisherToday`) | make_finisher `finisher.already` | nowhere | listed: the eval host has none ("unknown"); a refusal of a right request, rare |
| 26 | A jam take being written (`host.jamTakeRunning`) | make_finisher, make_exercise | nowhere | listed: unreachable: the app starts no model turn during a jam take (`askModelTurn.ts`) |
| 27 | Progress (Takes) for test_out `nothingToTest`, a start bpm | test_out, play_exercise / find_edge (the line only) | nowhere | listed: the eval world keeps no Takes; refusals dropped from the data |
| 28 | The make generator loaded | make_exercise | nowhere | listed: a loading state, not a choice |
| 29 | `host.sounding()`, the instrument | `stops` in a proposal, drawings | not needed | never changes accept / refuse |
| 30 | `host.view()` vs `ctx.screen` (set_tempo, countIn) | set_tempo, set_setting | `Screen:` | shown (equal in the eval world and the app) |

## 2. The prompt changes

(filled in as the work lands)
