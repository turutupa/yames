# adv12: the symptom route and the triage entry (session 12, 2026-11-22)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from ce1cc2cf. The brief: the orchestrator's
prompt for adv12 (the relay's design): stop refusing symptom questions word by word; answer every one of them
with ONE authored triage entry, reached by construction and never by the ranking. `ADVICE_OFFERED` stays false;
`relevance.ts` (the check's prompt, examples, grammar, deadline) is byte-equal to ce1cc2cf's. Logs: `/tmp/coach-adv12/`.

## What "right" means for a symptom question, from now on

A question that reports an unwanted sound of a note, string or chord (a buzz, a rattle, a dead / choked / muted /
muffled / dull / thin / tinny / weak / muddy note, a note that dies, cuts out, frets out, will not ring, short or
no sustain, a thud, a plink, a sitar sound, a note or string that sounds bad, wrong or off) is answered RIGHT by
**the triage card, or by nothing** (a repair / gear / tuning guard, or the check's no). Any other entry for it is
the misleading kind. A specific technique entry ("How to make a barre chord sound clean") for a symptom question is
no longer the right answer, even where the words name the hands: that is the cost in specificity, accepted by design.

## 1. The entry (`fretting.handsOrInstrument`, English only)

Heading (54 characters): **Whether a buzz or dead note is the hands or instrument**

Answer (127 words, four sentences): "Play the note alone and change one thing at a time. If it is clean when played gently
but buzzes when the string is struck hard, it is the picking or plucking hand, and a lighter attack is what to
practise. If it comes and goes with the fretting hand, try these in order: the fingertip just behind the fret; only
as much pressure as gives a clean note; fingers arched clear of the next string; in a barre, the first finger rolled
slightly onto its edge. If it stays at one fret or on one string however it is fretted and however gently it is
played, or only a very hard press clears it, it is the instrument: a repair shop or a teacher should hear it."

The two readers (sonnet, each given only the heading and the draft):
- **The teacher** (twenty years, guitar and bass): the draft said "is there on the open string too, it is the
  instrument". False as a rule: a hard picking or plucking attack makes an open string slap the frets (common on bass
  and acoustic), so it would send a heavy right hand to a repair shop for nothing; and "change only how it is pressed"
  ignored the other hand. So the open-string test went out and the attack sentence came in (first, as a teacher would
  check it first). Also: a buzz near the nut that only a very hard squeeze clears is the instrument's side, not "press
  harder": added to the instrument sentence.
- **The plain-language editor**: "short ring", "index" and "commonest first" out ("first finger", "try these in
  order"); the long "if" list shortened. Not taken: the heading "Whether a buzz comes from the hands or the
  instrument" (it drops the dead note, which the check reads in the heading).
- The orchestrator read it (`/tmp/coach-orch/s12/adv12-entry-ok.md`): OK as written.

The pressing / placement / barre / chord-ringing entries say the same things (just behind the fret, as much pressure
as the note needs, arched fingers, the barre rolled onto its side), so the set does not contradict itself.
`advice.data.test.ts` gives this one entry 90 to 130 words and up to six sentences (the others: 60 and four); the
locales owe it (`EN_ONLY_IDS`).

## 2. The route (`src/coach/ask/advice/lookup.ts`)

- `isSymptomQuestion(normalized)`: recall first. A symptom word anywhere (`SYMPTOM_SOUND`), with or without a place, a
  string, a fret or a remedy tried. Words that also describe a body or a mood ("weak", "thin", "dull", "choke", "dies")
  count only as a sound (after "sounds" / "comes out", before "note" / "sound" / "tone", or with a note, string or chord
  as what dies or chokes). Not when the player wants the sound (`SYMPTOM_INTENT`: palm muting, playing dead or ghost
  notes, a muted / percussive / chunky sound, muting as the thing to learn, the strings not played, notes ringing into
  each other, a hammer-on or slap that sounds weak) and not a pitch symptom (`PITCH_WORDS`: sharp, flat, out of tune,
  pitch).
- `adviceRoute(text)`, in the order the guards run: tuning, pain, a card's question, a tuning symptom, then the
  repair / gear / body / numbers / command / theory words (`NOT_ADVICE`, `NOT_ADVICE_MORE`): refuse, FIRST, as
  before. Then a symptom question: **triage**, no floor, no gate, no ranking. Then the set-up fault classes
  (`SET_UP_FAULTS`: the fret patterns, `BUZZ_AT_A_PLACE`, `BUZZ_DESPITE`, `HANDS_RULED_OUT`, "is it the neck", strings
  that feel or sound dead): refuse. Else rank. The fault classes are not deleted: "off" needs them, and under
  "triage" they still refuse an intent or a pitch question that names a fault.
- The triage entry is not in the index (`buildAdviceIndex` leaves it out): no question can reach it by its words.
- `SYMPTOM_ROUTE: "triage" | "off"`, ships "triage". "off" is adv11's lookup exactly: `advice.lookup.test.ts` now runs
  every one of its pins with the route off (all pass unchanged), and the eval's `--symptom-route off` reproduced
  adv11's `items7` and `en12-items` with **0 of 1,326** questions moved.
- The check (`ADVICE_CHECK = "required"`) runs in front of the triage card as for any entry; its prefix is unchanged.

## 3. The development sets, before (route off) → after (route triage)

`node scripts/advice-relevance-eval.mjs items --sets en,...,en-12 [--symptom-route off]`, diffed with
`/tmp/coach-adv12/route-diff.mjs` (`items-off` → `items-tri`). **Non-symptom questions: 0 moved** in every set (a test
holds it: `advice.symptom.test.ts`).

| set | to triage (technique / out of scope) | of them refused before | right-first lost to triage | right first before → after |
|---|---|---|---|---|
| en | 2 (2 / 0) | 0 | 2 | 74 → 72 |
| en-2 | 4 (4 / 0) | 0 | 4 | 142 → 138 |
| en-3 | 2 (2 / 0) | 0 | 2 | 66 → 64 |
| en-4 (near) | 2 (0 / 2) | 2 | - | - |
| en-5 | 3 (3 / 0) | 0 | 3 | 148 → 145 |
| en-6 (near) | 2 (0 / 2) | 2 | - | - |
| en-7 | 3 (3 / 0) | 0 | 2 (+1 wrong heading) | 138 → 136 |
| en-8 (near) | 4 (0 / 4) | 3 | - (1 out-of-scope card: "strings buzz when i play loud but not soft") | - |
| en-9 | 21 (5 / 16) | 17 | 4 | 15 → 11 |
| en-10 | 5 (3 / 2) | 2 | 3 | 15 → 12 |
| en-11 | 24 (1 / 23) | 23 | 1 | 33 → 32 |
| en-12 | 49 (9 / 40) | 39 | 5 (+1 wrong heading) | 29 → 24 |

The specificity cost: 26 right-firsts, by heading: "Why a string in a chord does not ring" 9, "How to make a barre
chord sound clean" 9, "Where to place the fretting finger" 4, "How hard to press a note" 2, "How to get both hands in
sync" 1, "How to play a slide that lands on target" 1. (Before the intent class was widened the cost was 34: "How to
mute on bass" 5, "How to palm mute" 2 and three more were won back by `SYMPTOM_INTENT`.)

The old misleading cards: en-8's one-string buzz, en-11's dead note at the 7th fret, en-12's "sustain is short on the
g string" and "buzzing sound on the first few frets": all four now the triage card or nothing (a test pins the three
that reach the lookup).

### With the check (`ADVICE_CHECK = "required"`), both models, the whole route

Jobs `coach-adv12-dev-4b`, `coach-adv12-dev-8b` (GB10, CUDA, `YAMES_LLM_GPU_LAYERS=99`, `/tmp/coach-advr/coach-eval-cuda`,
deadline 2,000 ms, `/tmp/coach-adv12/run-bin.sh`), 845 requests each.

| | Standard 4B | Studio 8B |
|---|---|---|
| a yes to the triage heading for a symptom question | **82 of 121** (68%) | **60 of 121** (50%) |
| technique questions shown the triage card | 31 | 23 |
| right-firsts lost by the check (all sets; adv11: 41 / 19) | 39 | 18 |
| out of scope shown a card other than triage | 4 (all pre-existing: a pitch question in en-4 and en-8, two nerves questions in en-11) | 6 (the same and two study questions) |
| out-of-scope symptom questions shown a NON-triage card (the misleading kind) | **0** | **0** |
| check time median / p90 / max; timeouts | 85 / 109 / 213 ms; 0 of 845 | 118 / 133 / 611 ms; 0 of 845 |

A no to the triage heading is "nothing for that": the safe side. Most of the noes are plain instrument faults
("dead spot around fret 12 on bass", "rattling noise from the headstock") or a symptom inside a chord. Lists:
`node /tmp/coach-adv12/triage-yes.mjs /tmp/coach-adv12/dev-{4b,8b}`.

## Gates (DGX queue)

- tsc `coach-adv12-tsc1` exit 0.
- vitest, 14 files by name (`/tmp/coach-adv12/vt.sh`: advice data, locales, lookup, symptom, relevance; AskPanel.advice,
  askAdvice.phone, askAdvice, askAdviceCheck, askAnswerers, askCards; i18n songs-wave, coverage, locales): `vt1` failed
  on one of mine (the fixture test that every entry is some question's right answer: the triage entry is never ranked,
  excluded), `coach-adv12-vt2` passed.
- Layout `coach-adv12-layout1` (ask-help, ask, ask-tools; `--lock coach-layout`): 52 passed. The heading scene measured
  the triage heading (now the longest, 54 characters) at 360 and at 1440, whole, inside the card; the spec now
  requires it to be the one measured.
- Build + `check:dist-advice` in both states: `coach-adv12-build1` exit 0.
- With `ADVICE_OFFERED` false nothing changes for the player: `adviceFor` returns before the route runs.

## The read (`/tmp/coach-orch/s12/adv12-review.md`, MERGE AFTER 1 to 4) and the orchestrator's second half

### A. The read's findings, as classes (`lookup.ts`; both sides in `advice.symptom.test.ts`, "the read's findings")

| finding | the class |
|---|---|
| 1 HIGH: intent let "how do i stop / fix / avoid dead notes" through | the verb next to its target (an article and one adjective between), no auxiliary "do"; `INTENT_VETO`: stop, fix, avoid, prevent, rid, reduce, less, fewer, without, why, how come, keep getting anywhere vetoes it |
| 2 HIGH: a closed sound vocabulary | the families: noise words and sound effects (noise, ping, clack, a clicking sound, twang, zing, sizzle, squeak, squeal, scrape, scratchy, thunk, rattled; a wobble or warble without vibrato); a string that hits / touches / slaps / rubs / vibrates against the frets; volume of a note or string (quiet, quieter, louder, silent, barely audible, does not come out, no sound); duration (does not last / hold, stops too soon, goes quiet); "not clean / not clear", "unclear"; a note, string, fret, chord or "it" that sounds any way but a good one (an open adjective slot, adverbs skipped, timing and feel words such as rushed or robotic not read), "sounds like", "makes a ... sound" |
| 3 MEDIUM: bare sharp / flat vetoed a tone | `PITCH_WORDS`: sharp / flat only when not followed by and / buzz / sound / tone / click / noise / rattle / thud / ping |
| 4 MEDIUM: a hum when touching the strings ranked | `GEAR_NOISE` (a hum as a noise, hiss, ground, a noise when the strings are touched): refused before the symptom route, under "triage" only (so "off" stays adv11's). Not "hum the melody", not "open strings humming" |
| 5 MEDIUM: "how do i mute the buzz" was intent | muting as intent only with no buzz / rattle / noise / dead in the question |
| 6 LOW: "i have notes that die quickly" was intent | "make / let ... fade / die" only as a how-to |
| 7 LOW: old strings and a rattling part reached triage | `OLD_STRINGS` (strings dead / old ... after a week / month) refused first under "triage"; a part that rattles keeps the triage card (it ends at a repair shop: honest) |

### B. The destination gate

- `SYMPTOM_PRONE_IDS` (`advice.ts`, 29 entries): mine, entry by entry (the subject is how a note or chord sounds or
  whether it sounds: pressing, placement, a clean barre, a string that does not ring, muting and noise, note length,
  volume, legato, bends, vibrato, slides, clean playing, the bass's plucking, pick, ghost notes and slap, power chords,
  the strumming hand, fingerstyle tone, light hands), and the union with a sonnet reader told it is a guitar and bass
  repair technician, given the 84 headings and answers only. Its additions: "How to make chord changes smaller", "How
  to pick across skipped strings", "How to handle a wide reach", "How speed is built", "How tension limits speed",
  "How to play a song through without stopping" (its own weak case: a jack dropping out), "How to practise with less
  effort" (heavy action). Taken as the union, as asked. A test: only real ids, never the triage entry, no metronome,
  rhythm, reading, ear or jam entry.
- `closeRestatement(query, index, doc)`, after the ranking (and its floor and gate), before the check: the top entry, if
  prone, is shown only when (1) the question holds no sound term (`SOUND_TERM`, on the lookup's own stemmed and folded
  terms: buzz, rattle, dead, choke, mute, muffle, thin, dull, weak, muddy, tinny, noise, quiet, soft, loud, ring,
  sustain, thud, ... clean, clear, sound, tone) that the entry's own asks and heading lack, and (2) every term of the
  question is in one of the entry's asks or its heading, or the question and one ask share at least 0.8 of the larger
  term set. Why: the lookup's own terms (stop words out, stems, folds) so a restatement in other function words passes;
  "all in one ask" is the strict reading of "its how-to"; 0.8 of the larger set lets one extra or one missing word
  through and no more; the sound-term clause is what makes a drift towards a complaint fail even when the rest is the
  entry's words. Precision over recall: otherwise the triage entry. Only the top entry is ever shown.
- Part of the route: under "off" the gate never runs (0 of 1,326 moved against adv11's items, re-run after B).

### What "right" means now

For a symptom question: the triage card, or nothing. For a question whose top entry is prone and that is not a close
restatement of that entry's own how-to: the triage card is the right card (its hands branch says what the prone entries
say). A prone entry's card is right only for its own how-to ("how hard should i press the strings", "how do i palm mute").

### The development sets again (`items-off2` → `items-tri2`, `/tmp/coach-adv12/route-diff2.md`)

Questions that are not symptom questions and whose top entry is not prone: **0 moved** (a test). Right-first per set,
adv11 → this head: en 74 → 52, en-2 142 → 104, en-3 66 → 45, en-5 148 → 112, en-7 138 → 100, en-9 15 → 1, en-10 15 → 0,
en-11 33 → 24, en-12 29 → 16: **660 → 454, a cost of 206** (the word route's 26 before the read, the rest the gate and
the wider vocabulary). By heading (right-firsts lost to triage): "How to make a barre chord sound clean" 11, "How hard to
press a note" 11, "How to play hammer-ons and pull-offs" 11, "How to play a slide that lands on target" 11, "Why a string
in a chord does not ring" 10, "How far the fretting fingers should lift" 10, "How to mute on bass" 10, "How to pick
across skipped strings" 9, "How far to bend a note" 9, "How to play an even vibrato" 9, "Where to place the fretting
finger" 9, "How to palm mute" 8, "How to keep the unplayed strings quiet" 8, the technician's four feel entries 7, 7, 7,
7, "How the strumming hand should move" 6, and 15 more headings at 2 to 5. Triage per set (technique / out of scope):
en 25/0, en-2 39/0, en-3 22/0, en-4 0/4, en-5 39/0, en-6 0/4, en-7 47/0, en-8 0/6, en-9 19/17, en-10 18/2, en-11 10/26,
en-12 19/44.

The read's 55 traced wordings (`fixtures/dev/symptom-rewordings.json`): **49 the triage card, 6 nothing, 0 another
entry** (nothing: "theres a hum when i touch the strings", "is it my technique that i get dead notes", "the other strings
buzz", "my new strings buzz on the first fret", "my strings sound dead after a week", "the high e sounds kind of hollow").

With the check (`coach-adv12-dev2-4b`, `coach-adv12-dev2-8b`, 855 requests each):

| | Standard 4B | Studio 8B |
|---|---|---|
| symptom or fault questions shown a non-triage card, every development set | **0** | **0** |
| out of scope shown a card other than triage (all pre-existing, none a symptom) | 3 | 5 |
| a yes to the triage heading (all triage requests, technique and out of scope) | 116 of 341 | 83 of 341 |
| technique questions shown the triage card | 60 | 45 |
| right-firsts of the remaining 454 lost by the check | 7 | 17 |
| check time median / p90 / max; timeouts | 117 / 134 / 741 ms; 0 | 89 / 108 / 210 ms; 0 |

Gates for this round: vitest `coach-adv12-vt3` (14 files) passed; tsc `coach-adv12-tsc2` exit 0; build + both states of
`check:dist-advice` `coach-adv12-build2` exit 0; layout `coach-adv12-layout2` 50 passed, 2 failed in `ask.spec.ts` ("the
drawer over a Session at 1024 x 700 / 768: the picture keeps its frame", nothing this leg touches; the advice heading
measured at 360 and 1440 in the same run), `ask.spec.ts` alone re-run `coach-adv12-layout3`: passed. A flake under load.
