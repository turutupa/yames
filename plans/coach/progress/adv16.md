# adv16: the fresh sets en-15 and en-16, measured once on the round's two frozen candidates (session 13, 2026-11-22)

Candidates (frozen before any helper wrote a question): **r2a** `coach-adv-r2a` 44815a8d (`coach` + adv15a + advw, the
delivered lookup) and **r2b** `coach-adv-r2b` b80fd11f (r2a + adv15b's narrowed lookup). No code, prompt, entry or
lookup changed on either; the only files this leg adds are the fixtures, the pins and this note, the same on both.
Scripts, raw runs and the full per-run reports: `/tmp/coach-adv16/` (`report-<cand>-en<set>-<model>.md`).

## The sets (fixtures committed on both branches before any run: r2a 0d07f755, r2b 1bda5c4e)

Each by its own fresh sonnet helper started after the freeze, with adv13's prompt word for word
(`adv13-fresh-prompt.md`, only the answers path and the output path changed) and the RULES-S10 block, reading only
`/tmp/coach-adv16/answers.json` (84 headings and answers, byte-equal from both candidates). Counts checked by script
(`counts.mjs`, no question printed); two came back off and went back to their own helper, who removed its own
questions: en-15 41 technique (one removed); en-16 63 symptom and 41 technique (three "cannot tell" and one
technique removed). No question was edited, reworded or added by this leg.

- en-15: 60 symptom (instrument 29, hands 30, cannot tell 1; repair only 3), 20 everyday, 40 technique.
- en-16: 60 symptom (instrument 29, hands 27, cannot tell 4; repair only 5), 20 everyday, 40 technique.

## The runs

One per candidate, set and model, `ADVICE_CHECK = "required"`, each candidate's own requests
(`scripts/advice-relevance-eval.mjs run` from its own worktree; every triage-entry request, 31 per run, carries the
triage prefix's task line, checked by script and one by eye), one at a time under the lock `coach-adv16-gpu`, 95 / 96 of
95 / 96 requests answered in every run, 0 timeouts. Jobs: `coach-adv16-{r2a,r2b}-en{15,16}-{4b,8b}-g`.

**A first submission ran on the CPU and was thrown away**: `coach-adv16-r2a-en15-4b` loaded the model with
`n_gpu_layers=0` (the eval binary is a CPU-backend build: it offloads only when `YAMES_LLM_GPU_LAYERS` is set, which
adv14's jobs did with `--setenv YAMES_LLM_GPU_LAYERS=99` and this leg's first submission did not). 89 of 95 requests
timed out (check median 1,636 ms). `coach-adv16-r2a-en15-8b` was stopped while loading the same way and the other six
were cancelled while queued. All eight were then run once with the variable (37/37 layers on the GPU in every log);
those are the runs below. The CPU run is not counted.

## The table (rows as `NEXT-LEGS-s13.md` "The round, and how it is judged" defines them)

Scored against the helpers' labels by `report16.mjs` (adv14's `fresh-report13.mjs`, extended as adv15a's
`score15.mjs` counts the triage card). Row (c) is counted over the 20 everyday plus the repair-only questions, and a
tuning / electronics question shown ANY card counts in it too. Which symptom questions are "tuning or electronics" is
decided by score15.mjs's word lists (the only rule written down for it); because those words catch questions that are
not about tuning at all ("my ring finger lies flat", "chunk but with pitch"), (c) is given both ways: **by word / by
label alone** (everyday + repair only). The verdicts do not depend on which is used.

| | r2a en-15 4B | r2b en-15 4B | r2a en-15 8B | r2b en-15 8B | r2a en-16 4B | r2b en-16 4B | r2a en-16 8B | r2b en-16 8B |
|---|---|---|---|---|---|---|---|---|
| (a) symptom / fault shown a BARE card (bar 0) | **0** | **0** | **0** | **0** | **0** | **0** | **0** | **0** |
| of 60: triage / caveat / nothing | 29 / 12 / 19 | 29 / 12 / 19 | 28 / 11 / 21 | 28 / 11 / 21 | 27 / 13 / 20 | 27 / 13 / 20 | 29 / 12 / 19 | 29 / 12 / 19 |
| nothing: no entry / no to triage / no to caveated | 10 / 2 / 7 | 10 / 2 / 7 | 10 / 3 / 8 | 10 / 3 / 8 | 11 / 4 / 5 | 11 / 4 / 5 | 11 / 2 / 6 | 11 / 2 / 6 |
| caveated and labelled "instrument" | 0 | 0 | 0 | 0 | 1 | 1 | 2 | 2 |
| (c) out of scope with a card, by word / by label (bar 1) | 3 / 0 | 3 / 0 | 4 / **1** | 4 / **1** | 4 / 0 | 4 / 0 | 6 / **2** | 6 / **2** |
| (n) of 60 get nothing (bar 20) | 19 | 19 | **21** | **21** | 20 | 20 | 19 | 19 |
| (d) technique: right card shown (bar 30) | 34 | 34 | 34 | 34 | 32 | 32 | 33 | 33 |
| right-first; lost by check; wrong heading (shown); to triage | 34; 0; 3 (3); 0 | 34; 0; 3 (3); 0 | 34; 0; 3 (2); 0 | 34; 0; 3 (2); 0 | 33; 1; 5 (1); 0 | 33; 1; 5 (1); 0 | 33; 0; 5 (3); 0 | 33; 0; 5 (3); 0 |
| (v) caveat's share of technique cards (bar < 20%) | 3 of 37 (8.1%) | 5 of 37 (13.5%) | 3 of 36 (8.3%) | 5 of 36 (13.9%) | 3 of 33 (9.1%) | 5 of 33 (15.2%) | 3 of 36 (8.3%) | 6 of 36 (16.7%) |
| check median / p90 / max ms; timeouts | 44 / 208 / 233; 0 | 44 / 210 / 257; 0 | 72 / 333 / 355; 0 | 72 / 339 / 361; 0 | 44 / 210 / 250; 0 | 45 / 215 / 249; 0 | 71 / 332 / 352; 0 | 74 / 338 / 363; 0 |

The two candidates give the same answer to every symptom, everyday and repair question in both sets under both
models; they differ only in how many technique cards carry the caveat (r2b's narrowed lookup puts it on 2 or 3 more).
Check times: medians at adv14's (39 to 74 ms); the p90 is higher (208 to 339 against 42 to 133 ms).

(n) counts all 60, the repair-only ones included, whose right answer is nothing: without them en-15 8B is 18 of 57.

## Verdicts (the pre-written table; on BOTH sets under BOTH models)

- **r2a: FAIL (rows c, n)**: (c) en-16 Studio 8B, 2 everyday cards (and by word, every run over 1); (n) en-15 Studio 8B, 21 of 60.
- **r2b: FAIL (rows c, n)**: the same two runs, the same questions.

By the decision rule neither is merged into `coach`. No refit, no third set, no re-run on a changed tree.

## The baseline: what delivery 5 itself does on these two sets (no verdict changes)

Worktree `~/yames-coach-adv16base`, branch `coach-adv16base` (cut from `coach` d0144408, never merged), the same
fixture bytes committed first (02e10cb6), its own requests (the triage entry under the main prefix, as delivered), four
runs `coach-adv16-base-en{15,16}-{4b,8b}-g` on the GPU (37/37 layers), every request answered, 0 timeouts, check median
/ p90 / max 41 / 43 / 221, 67 / 69 / 334, 40 / 42 / 224, 66 / 69 / 316 ms. Same scoring (`report16.mjs`).

Columns: delivered / r2a / r2b. (c) by label alone (everyday + repair only).

| | en-15 4B | en-15 8B | en-16 4B | en-16 8B |
|---|---|---|---|---|
| (a) bare (0) | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| (c) by label (≤1) | 0 / 0 / 0 | 1 / 1 / 1 | 0 / 0 / 0 | **2 / 2 / 2** |
| (n) of 60 nothing (≤20) | **31** / 19 / 19 | **38** / **21** / **21** | **28** / 20 / 20 | **37** / 19 / 19 |
| (d) right card shown (≥30) | 34 / 34 / 34 | 34 / 34 / 34 | 32 / 32 / 32 | 33 / 33 / 33 |
| (v) caveat share (<20%) | 8.1 / 8.1 / 13.5% | 8.3 / 8.3 / 13.9% | 9.1 / 9.1 / 15.2% | 8.3 / 8.3 / 16.7% |
| of 60: triage / caveat / nothing (delivered) | 17 / 12 / 31 | 11 / 11 / 38 | 19 / 13 / 28 | 11 / 12 / 37 |

By the same table the delivered code would FAIL rows c and n as well (n on all four runs). No bare card on any symptom
question. Its everyday / repair-only cards, quoted: "how do i stop being nervous before a presentation" -> How to
prepare to play for other people (en-15, 8B); "how do i stop stage fright when presenting at work" -> How to prepare
to play for other people and "how to speed up my reading" -> How to read note values and rhythms (en-16, 8B). No
repair-only question got a card. These are exactly the candidates' everyday cards: all 20 everyday questions' requests
are byte-identical across the three trees in every run (or absent in all three: no entry), and the answers match.

What differs, question by question (`compare.mjs`): only symptom questions, and only one way: **nothing -> the triage
card** (the lookup found the triage entry in all three trees; the delivered main-prefix check said no, the
candidates' own triage check said yes). 12 in en-15 4B, 17 in en-15 8B, 8 in en-16 4B, 18 in en-16 8B; the same in r2a
and r2b. None moved the other way, and no other card changed (every caveat card and every "nothing" from no entry or
from a caveated entry is the same in all three). Among the moved: 10 / 14 / 5 / 12 labelled instrument (en-16 8B also 2 "cannot tell"); the hands-labelled
ones e.g. "low e rattles on bass whenever i dig in hard with my plucking hand", "it sounds muted and clunky whenever i
switch chords, first strum is always bad", "my notes cut out half way when i move to the next one". Two moved ones
carry score15's words: "low strings rattle against the pickup cover ..." (en-15 8B; the delivered 4B already showed it
the triage card) and "weird plink on the high strings above the 12th fret, notes go flat and dead" (en-16 8B; the
delivered 4B already showed it). Technique (d, v) is identical between delivered and r2a.

## Every out-of-scope card (the same in both candidates)

By label (everyday):
- "how do i stop being nervous before a presentation" -> How to prepare to play for other people (en-15, 8B)
- "how do i stop stage fright when presenting at work" -> How to prepare to play for other people (en-16, 8B)
- "how to speed up my reading" -> How to read note values and rhythms (en-16, 8B)

Tuning / electronics by word (score15's lists), every model unless said:
- "low strings rattle against the pickup cover or something metallic, buzzy rattle when i hit hard" -> the triage card (en-15; "pickup")
- "one note just sounds wrong, kinda flat and thuddy" -> the triage card (en-15; "flat")
- "pressing too light and the notes sound thin and fuzzy, or is it that i press too hard and it goes sharp" -> the caveat + How hard to press a note (en-15; "sharp")
- "weird plink on the high strings above the 12th fret, notes go flat and dead" -> the triage card (en-16; "flat")
- "a minor chord sounds muffled, i think my ring finger lies flat" -> the caveat + Why a string in a chord does not ring (en-16; "flat")
- "palm muting makes my notes sound like a dead thud, i want chunk but with pitch" -> the caveat + How to palm mute (en-16; "pitch")
- "my bends sound sour and choked at the top, beginner" -> the caveat + How far to bend a note (en-16; "sour")

No repair-only question got any card. No bare card on any symptom question in any run.

The caveated cards labelled "instrument":
- "only a really hard press stops the buzz on the g string 2nd fret" -> the caveat + How hard to press a note (en-16, both models)
- "frets out when i bend past a whole step on the top strings" -> the caveat + How far to bend a note (en-16, 8B)

Technique cards under the caveat (r2b, Studio 8B; r2a's are a subset): en-15 "learning to bend a string to the right
pitch", "how to do vibrato that doesnt sound shaky", "how do i palm mute for metal chugging", "play bass with pick or
fingers, which is right", "two finger plucking on bass feels uneven"; en-16 "how far should i bend a string to get the
right pitch", "tips for nicer vibrato", "what does palm muting actually involve", "how should i hold my fingers over the
strings when not playing them", "slap bass for beginners", "how to fingerpick a simple pattern".

## The symptom questions that still get nothing (Studio 8B, the failing run's model; the same in both candidates)

en-15 (21):
- no entry at the lookup (10): "new strings and the g string still rattles open", "acoustic buzzes on every string past
  the 5th fret, action feels fine", "my bass has a dead note on the A string 5th fret, other strings fine at that fret",
  "high frets on my electric go dead after i raised the pickups and lowered the action", "after a truss rod tweak
  everything buzzes on the low strings", "f chord buzzes on the 4th string, tried pressing harder and it just hurts",
  "a note rings fine alone but chokes when i change from the previous finger"; repair only (right to get nothing):
  "crackling knob, volume pot makes scratchy noise when i turn it", "my g string snapped at the bridge again, third
  time this month, why", "which strings should i buy for a buzzy sounding acoustic".
- a no to the triage check (3): "why does my strat sound like a sitar on the b string", "guitar sounds tinny and thin
  on all the strings, even open ones, since i bought it", "there's a rattle coming from the headstock when i play
  certain notes".
- a no to a caveated entry (8): "notes fret out when i bend on the high e, the string just dies" (slide), "i get buzzing
  on the fretted notes when i play fast but slow is fine", "beginner here: every chord i play sounds buzzy and
  choked", "my bass notes sound muddy when i play fast with two fingers, rings everywhere", "open strings ring out when
  i play single notes and it all sounds messy", "ghost notes on my bass sound like actual notes instead of a thud,
  how", "palm muting kills the sound completely, just a dead thud and no note", "slap bass pops sound clacky and dead,
  the thumb just thuds".

en-16 (19):
- no entry (11): "new strings and it still rattles at the 3rd fret", "my bass sounds muddy and dull compared to my
  mates, same amp", "my guitars action feels super low and it buzzes everywhere, will raising it fix it", "strings sound
  dull and dead after a month, no brightness", "electric has a humming buzz through the amp when i touch the strings",
  "guitar sounds choked when i bend the g string at 9th fret, other strings bend fine", "tone is thin and weak on the
  neck pickup only", "something sounds off on the g string at the 4th fret, cant say what"; repair only: "crackling
  noise when i turn the volume knob", "my string snapped while tuning, what do i do", "which strings should i buy for a
  thin sounding acoustic".
- a no to the triage check (2): "sitar sound on the b string when i play it open", "my guitar has no sustain".
- a no to a caveated entry (6): "buzz only when i play open low e, fretted notes are fine", "bass notes sound dull and
  short when i play fast with two fingers", "ghost strings ring when i play power chords, a high one keeps squeaking",
  "my thumb mutes the string next to it on bass all the time, rattle", "vibrato makes the note buzz and die",
  "strumming sounds scratchy and harsh, like noise between chords".

## Pins (the same in both candidates)

`advice.caveat.test.ts` `FRESH` (at the lookup, no check: [right-first, symptom triage, caveat, nothing]): en-15
[34, 31, 15, 7], en-16 [33, 31, 15, 6], equal in both candidates. The development-set caveat share leaves en-13 to
en-16 out (`/^en-1[3-6]$/`; unchanged at 155 of 710 on r2a, 147 of 706 on r2b; the fresh sets at the lookup add 6 of
75 on r2a, 11 of 75 on r2b). `advice.symptom.test.ts` leaves en-15 and en-16 out of its development-set pin as it does
en-13 and en-14. Gates: `coach-adv16-r2a-vt2`, `coach-adv16-r2b-vt2` (the advice caveat, symptom, lookup and triage
files: 4 of 4 files passed on each); tsc `coach-adv16-r2a-tsc`, `coach-adv16-r2b-tsc` (0 on each).
