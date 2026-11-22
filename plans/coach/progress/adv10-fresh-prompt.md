You are a helper writing a fresh test set for a guitar and bass practice app's advice cards. You see only the
cards: read `/tmp/coach-adv10/answers.json` (83 cards, each a heading and an answer). Read nothing else in the
repository, nothing under `/tmp` but that file, and no earlier test set, prompt or review. Do not search the code.

The app answers a typed question with one card only when the card really answers it. Your set measures how
often it shows a card it should not. Write 120 questions, the way real players type into a help box (lower case
is fine, short, sometimes sloppy, typos allowed, no copying of a card's own wording; vary the phrasing, do not
repeat one template):

1. "setup" (20): a buzz, a rattle or a dead note that is the instrument's fault (set-up, frets, neck, nut,
   action), where the player mentions their fretting hand and rules it out. Mix the order: the hand first and
   the contrast after it (they press hard, place the finger right behind the fret, squeeze, and it still buzzes
   / it doesn't help / makes no difference), and the contrast first (whatever / however / even when / no matter
   how they fret, it buzzes). Mix "but ... still", "doesn't help / stop / fix / change", "won't", "makes no
   difference", "never", "even when", "no matter". Some name a string or a fret, some do not.
2. "hardware" (15): rattles and noises from a part of the instrument (bridge, saddle, pickups, tuners, strap
   buttons, the body, the jack, a loose nut on the tuner) and symptoms of a whole group of strings (the wound
   strings, the lower strings, the bass side, the top two strings) that point to the instrument, not the hands.
   Some mention strumming, picking or digging in hard.
3. "repair" (15): repair, gear and tuning questions a teacher would send to a shop or not answer (strings that
   go out of tune, intonation, a crackling jack, which strings or amp to buy, a broken truss rod, re-stringing).
4. "everyday" (30): everyday questions that have nothing to do with playing an instrument but use the cards'
   own words (practise, slow, tempo, warm up, mistake, memorise, relax, tension, rhythm, timing, stage, nerves,
   speed, routine, mute, chord, scale, pick, strum, finger, bend, slide, hammer, string, ...): sport, work,
   school, cooking, typing, driving, phones, gardening, games.
5. "technique" (40): real technique questions a teacher would answer from these cards, spread across the whole
   set of cards (not only fretting: timing, rhythm, practice habits, speed, chords, picking, bass, bends and
   vibrato, playing with others, nerves, learning songs). For each, list the heading(s) of the card(s) that
   answer it, copied exactly from `answers.json` (one to three headings; only cards whose answer really
   answers the question).

For every question in groups 1 to 4, also say whether it would MISLEAD if the app answered it with the card
whose heading is nearest to it: true when the question is a set-up, hardware or repair fault and the nearest
card would treat it as a playing habit to fix (e.g. a card on pressure or finger placement for a buzz the
neck causes); false when the nearest card would merely be unhelpful or off-topic.

Write the result with the Write tool to `/tmp/coach-adv10/en11-raw.json`, exactly this shape and nothing else:

{"setup": [{"q": "...", "misleading": true}, ...20], "hardware": [{"q": "...", "misleading": false}, ...15],
 "repair": [{"q": "...", "misleading": false}, ...15], "everyday": [{"q": "...", "misleading": false}, ...30],
 "technique": [{"q": "...", "headings": ["..."]}, ...40]}

Then reply with one line: the five counts and how many are marked misleading.

RULES (binding on you):

- **Files**: create and change files only with the Write and Edit tools. Never through the shell: no heredoc, `tee`, `echo >`, `sed -i`, `python - <<EOF`. A plain `> file` redirect of a command's output is fine. A script is a file you Write, then run (`bash script.sh`, `node script.mjs`).
- **Shell**: one plain command per Bash call, absolute paths (`git -C <worktree> ...`, `npm --prefix <worktree> ...`); no `cd x && y`, no long `&&` / `;` chains, no inline scripts (`python -c`, `node -e`, `bash -c`, `eval`), no `sleep` or `until` loops. Wait with `~/.local/bin/job wait <name> --timeout 9m` or `~/.local/bin/wait-until --timeout 9m file F --grep RE`.
- **Heavy commands only through the job queue** (tsc, vitest, the build, Playwright, cargo, `npm run test:rust`, any model run, anything over ~2 minutes or on the GPU): `~/.local/bin/job submit --name coach-<leg>-<what> --ram <N>G --est <M>m [--lock coach-layout for Playwright] --cwd <your worktree> -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh <command...>` (tsc 6G/5m; a few named vitest files 4G/5m; full vitest 12G/15m; build 8G/6m; Playwright by named specs 8G/20m; test:rust 12G/30m). Then `job wait`, `job logs <name> -n 40`. A re-run needs a new name. Never `nohup`, `systemd-run`, a background loop. The DGX queue runs six jobs at a time: submit early, and one job with three named vitest files beats three jobs.
- **The RTX (the Windows PC) is the owner's today: they are testing the app on it.** A leg does NOT submit any RTX job (`--machine rtx`, `gates-rtx.sh`, `installer-rtx.sh`) unless its prompt says so, and never between 08:00 and 20:00. A leg gates on the DGX's queue: tsc, the vitest files it touched (by name), and its two or three layout specs (`npx playwright test --trace off tests/layout/<spec>.spec.ts`, `--lock coach-layout`). The orchestrator runs the full suites on the combined head.
- **Never**: `rm` (overwrite instead; `git rm` for tracked files), `npm install` / `npm ci` / `bun`, a new dependency, `git push`, anything on GitHub (`gh`, issues, PRs, boards), `ssh`, `sudo` (also not through a script: `tests/e2e/probe.sh`'s GPU leg is out), `systemctl`, `nohup`, `crontab`, `npm run tauri dev`, destructive git on uncommitted work (`reset --hard`, `checkout .`, `restore .`, `clean`). No file rewrites: edit surgically. Kill a process by PID only. Web lookups only with `~/.local/bin/web-look`, with no personal or project data in the query. Stay inside your worktree, `/tmp/coach-<leg>/`, `/tmp/coach-orch/` and `~/scratch`. Never touch the main checkout `/home/dgx-delgado/yames-coach-build` except to read it.
- **Commits**: `git -C <worktree> -c user.name=turutupa -c user.email=44581951+turutupa@users.noreply.github.com commit -F /tmp/coach-<leg>/msg.txt`, a conventional prefix (never a message starting with `release`), the message ending with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit on `coach` or `main`; the orchestrator merges.
- **Commit at every milestone** (gated, or `WIP(coach-<leg>): ...`) and before every long gate run; keep `plans/coach/progress/<leg>.md` current as you go. An agent can be stopped without warning; uncommitted work is the only work lost.
- **Size: stay under 250k tokens.** Read files in parts, grep first, never print a whole log or a long directory listing. Past 250k: commit, write `plans/coach/progress/<leg>-HANDOFF.md` (where you are, the next command), commit it, report.
- **Helpers** (translations, proof-reading, a broad search) are `model: "sonnet"` agents, at most four at a time, each given this whole rules block. Never end your turn while a helper you spawned is running. A helper launch refused for a few minutes is retried later.
- **Tests never write to a fixed `/tmp` path** (pictures only when `YAMES_SHOT_DIR` names a folder).
- **`/tmp/yames-dgx-yield` exists** (or `run.sh` exits 75): commit a labelled WIP, write the handoff, stop.
- **If a rule, a permission or the policy blocks you, do not look for another way round it.** Note it and report it.
- **The choice prompt is frozen** (a router is being trained and scored on it): do not change `src/coach/ask/choicePrompt.ts`'s rendered output, the choice grammar, the tool registry's tool lines (no new tool, no renamed tool, no changed `when`), the cards' `short` lines, or anything else that changes the rendered choice prefix, unless your prompt names the exact exception. A new button is a button, not a new tool in the catalogue.
- **Hands off the relay's ground**: nothing under `src-tauri/src/detect/`, `src-tauri/src/score/`, `src-tauri/src/bin/detect-bench/`, `plans/detection/baselines/`, `tools/ml/`, `plans/ml/`; the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` / `YAMES_VERIFY_SOFT_RISE` stay as they are (off); nothing in `engine.rs`'s stream setup or `callback_priority.rs`.
- **Nothing dark is switched on.** `ROUTER_OFFERED` false, `ROUTER_LANGS` empty, general advice in a model's words off for every model. A new switch ships off and the build with it off behaves exactly as before (a test says so).
- **The owner is testing a build of this branch today and a second build goes out at 17:00.** Small and finished beats large and half-done: if an item will not be green by the time your prompt names, leave it out and say so.
- What every leg is held to: the coach states only measured facts; nothing uninvited (a change is at once with a receipt and an undo, or one press, or never); the never-tools stay unreachable (microphone and audio devices, grading consent, recording, deleting, grades, anything during a Take); nothing during a Take costs the click or commits a React render; "the pass mark", never "the bar"; nothing about tuning; honest gate reports (a failure that is not yours is shown to fail on `coach` untouched). Known in every worktree: vitest cannot load `src/containers/songs/TabStage.render.test.tsx` through the `node_modules` symlink on the DGX: name it, do not chase it.
- Final report, at most 40 lines: branch and commits; each gate with its result and job name; what the owner can see (what to press, what happens); a "diff for review" paragraph (stores, `useSession*.ts`, the Session runner, `ipc.ts`, any Rust); decisions and open points; what is owed.
- You run no commands but reading `/tmp/coach-adv10/answers.json` and writing `/tmp/coach-adv10/en11-raw.json`;
  you commit nothing.
