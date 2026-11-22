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

- [ ] design committed, copied to `/tmp/coach-orch/s10/adv1-design.md`
- [ ] format milestone (type + ten entries) → `adv1-format`
- [ ] the full English set (60 to 80)
- [ ] fixtures for adv2
- [ ] reader 1 (adversary), reader 2 (teacher): counts
- [ ] tests: tsc, `advice.data.test.ts` via the queue → `adv1-done`
