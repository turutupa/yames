# adv1: the authored general-advice set (design, then the English entries)

Branch `coach-adv1`, worktree `/home/dgx-delgado/yames-coach-adv1`, from `coach` at 5a0a7300.
Brief: `plans/tasks/coach/NEXT-LEGS-s10.md` "adv1". Status at the bottom.

## The design (the contract adv2 and adv3 build on)

**1. Files.** Everything lives in one new folder, `src/coach/ask/advice/`, outside `src/locales/`:

| File | What |
|---|---|
| `advice.ts` | the type, the ids (`ADVICE`, in order), the switch `ADVICE_OFFERED`, the languages list, the lazy loader |
| `text/en.json` (later `text/<lng>.json`, adv3) | each entry's words in one language: `{ "lng", "entries": { "<id>": { "asks": [...], "answer": "..." } } }` |
| `fixtures/en.json` | held-out phrasings (`questions: [{ q, expect: [ids] }]`) and near misses (`none: [...]`) for adv2's floor, the shape of `searchData/fixtures/` |
| `advice.data.test.ts` | the data tests (shape, ids, length, the banned words) |
| `README.md` | the rules every entry keeps (below), for writers, translators and readers |

Why not `src/locales/<lng>/advice.json` like the help set: every file there is loaded eagerly into
i18next for every player (so the switch off would still change the bundle and the key space), and
`i18n.locales.test.ts` / `i18n.coverage.test.ts` would fail until all fifteen languages exist and
until something calls `t()` on each key. The search does not go through i18n either: it quotes the
pack's words as a parameter (`ask.card.path.quote` with `{{text}}`). The advice card does the same.

**2. The entry.**
```ts
type AdviceId = (typeof ADVICE_IDS)[number];        // "practice.slowFirst", "<topic>.<name>"
type AdviceTopic = "practice" | "metronome" | "rhythm" | "chords" | "picking" | "fretting"
  | "technique" | "speed" | "songs" | "ear" | "reading" | "jam" | "bass" | "mind";
type AdviceEntry = { id: AdviceId; topic: AdviceTopic; see?: readonly AdviceId[] };  // advice.ts
type AdviceText = { asks: readonly string[]; answer: string };                      // text/<lng>.json
```
- `asks`: two to six questions as a player types them, in that language (adv3 writes natural
  phrasings, not word-for-word translations, and may have a different count). Never shown; they are
  the search terms. `answer`: the words shown, two to four sentences, at most 60 words (English).
- `see`: related entries. Metadata only in this leg: nothing renders it (no button, no chip).
- No numbers in an answer (no digit at all), no note names: nothing that could read as a measurement.

**3. The switch.** `export const ADVICE_OFFERED = false` in `advice.ts`, read only through
`adviceOffered()`, with `__setAdviceOfferedForTests(on | null)` as the seam (the `PROSE_MODELS` /
`ROUTER_LANGS` pattern). Off: nothing reads the entries, the text is never loaded (the loader is a
lazy `import.meta.glob`, so the words are a chunk of their own that the app never fetches), and Ask
answers exactly as on `coach` in every path (model Off, a model on, phone). adv2's test says so.
`ADVICE_LANGS = ["en"]`: the languages whose lookup has been calibrated on fixtures; a language
joins only with its own fixtures passing (adv3 provides the words; the fixtures for another
language are an open point).

**4. Where an answer shows, switch on.**
- (a) No model ready, and phones: the rule chain becomes tuning → cards → help → search (the
  Paths) → **advice** → the honest line (`askNothingKey`). Paths first, as DESIGN 5.3 says for
  "technique in general" ("the nearest Path passage first; then general advice"): the player's own
  Path is more specific than a general answer.
- (b) A model ready and its choice is `advice`: the same lookup on the player's question; the
  model's words are never shown, and with the switch on no prose call is made for it. No match:
  the working line goes and the honest line stands, as today.
- Both: a card (`shape` of help's card), its source `{ kind: "general" }`, label "General advice ·
  not from your playing" (exists). **New string needed (adv2):** `ask.source.general` today says
  "written by the model on this computer"; an authored entry needs its own explanation, e.g. "General
  advice: written for the app about playing in general, not from your playing." (a new source kind
  or a flag; adv2's call).
- Never: during a Take (Ask is not mounted), for a question `asksAboutTuning` or `asksAboutPain`
  catches (those keep their fixed sentences, and the lookup checks both itself before ranking), and
  for a command (the router answered it first).

**5. When nothing matches well.** The honest line Ask has today, never the nearest weak entry.
The lookup is the search's own machinery (`tokenize`, BM25, the `SearchFloor` shape: a score and a
strength, both over one of two pairs), each entry one document: its asks counted several times (as
a Step's title is) plus its answer once. The floor is chosen as `SEARCH_FLOOR` was: on
`fixtures/en.json`, **the pair that lets none of the near misses through and keeps the most
held-out questions first**; start from `SEARCH_FLOOR`'s values and refit (the collection is smaller,
so idf runs higher). If no pair keeps at least 80% of the held-out questions first with zero misses
through, adv2 reports it and the switch stays off regardless. The near misses cover tuning, set-up
and repair, the body and pain, gear, the player's own numbers ("what is my clean tempo", "am I
rushing"), the app's commands, theory the app works out, and unrelated questions.

**6. What adv2 gets, and when.** The format milestone: `advice.ts` (type, ids, switch, loader) and
`text/en.json` with at least ten real entries, committed, sha in `/tmp/coach-orch/s10/adv1-format`.
After that the type and the file locations do not change; entries are only added or reworded
(ids may be added, never renamed after the milestone without a line here). `fixtures/en.json` lands
with the full set.

## The rules every entry keeps (also in `src/coach/ask/advice/README.md`)

1. Never a claim about this player, said or implied: no "you rush", no "since your changes pull
   ahead", no "your stiff hand", no "again", no "still". It answers the question as asked and
   speaks of players in general ("a change that arrives late usually means the fingers leave late").
   "You" only as the imperative's subject in a general instruction ("play it slower than you need").
2. Nothing the app would have had to measure; no numbers presented as the player's (no digits).
3. No instrument set-up or repair (action, saddle, truss rod, intonation, string gauge as a fix), no
   body, health or stretching advice beyond "stop if it hurts and see someone qualified", **no
   tuning**, no gear shopping.
4. "The pass mark", never "the bar" in that sense; the app's own names (Metronome, Drill, Setlist,
   Jam, Songs, Paths, Today, Session, Take, Step, clean tempo, count-in, loop, Listen); naming a
   place promises no result.
5. A teacher's register: plain, short (two to four sentences, at most 60 words), one idea, no hype,
   no exclamation marks, nothing a good teacher would call wrong or folklore.
6. Text only: an entry never tells the app to do anything and offers no button.

## Status

- [x] design committed (6dc43e4e), copied to `/tmp/coach-orch/s10/adv1-design.md`
- [x] format milestone: 7f5068c5 (type, switch, loader; 40 entries) → `adv1-format`. The type and the
  file locations have not changed since.
- [x] the full English set: **76 entries**, 14 topics.
- [x] `fixtures/en.json` for adv2: 76 held-out questions (each entry reached at least once), 42 near
  misses (tuning, set-up, body and pain, gear, the player's own numbers, commands, help words,
  theory, unrelated).
- [x] two fresh sonnet readers, different briefs, on all 76:
  - reader 1, the rules' adversary: **9 entries found**, 8 fixed (fretting.pressure "pull notes
    sharp" read as tuning; metronome.why "when you drift"; technique.syncHands; speed.tension and
    mind.tired body advice and a presupposed tension; fretting.stretches "never force a reach";
    mind.nerves breathing; practice.recordSelf hype; metronome.countIn "that bar"). Not taken: "Jam
    does not record a take": the help set says it does (`help.entry.word.take`).
  - reader 2, the teacher: **17 entries found** (plus minor notes on ~20 more); fixed 30 entries in
    all (slow-first now answers "slow or full speed"; plateau drops "rest helps"; triplet counting;
    economy picking and sweep; palm-mute direction; slides contradicted itself; bursts now "slightly
    faster than clean", not "faster than the passage allows"; songs.learn no longer "hardest first";
    reading.rhythm "in most music"; jam.mistakes folklore line cut; mind.talent overgeneralisation
    cut). Its five missing topics (rushing/dragging, a beginner's first plan, fingerpicking, ghost
    notes/slap, "am I improving") left out: rushing and "am I improving" are the player's own
    measurements (the cards answer them), the other three are an open point for a later set.
  - the data test then caught one more ("your hand" in rhythm.rests), fixed.
- [x] tests: `advice.data.test.ts` 89/89 (job coach-adv1-vt2), tsc green (coach-adv1-tsc2) → `adv1-done`

## For adv2 and adv3

- adv2: the lookup checks `asksAboutTuning` / `asksAboutPain` itself before ranking; the floor is set
  on `fixtures/en.json` (zero `none` through); the source explanation `ask.source.general` says "written
  by the model", so an authored card needs its own explanation string; `see` is not rendered.
- adv3: `text/<lng>.json` per locale, same ids in the same order, natural `asks` (two to six), answers
  under the README rules; no digits; the 60-word bound is English's (scale it for the locale test).
  Another language is answered only once `ADVICE_LANGS` names it, which needs its own fixtures.
