# The coach's tool test set (held out)

`tools/<lng>.jsonl`: what a player types into Ask, where they are, and what the app should do with it
(a tool call, "which one?", "that one is yours", or nothing). It measures a language model's tool
choice (`scripts/coach-eval.mjs`, DESIGN C3b, TOOLS 3.5) against the rules every device already runs.

**Held out: never used for training.** No item, wording or paraphrase of an item may go into a training
or tuning set (c3d: check every training file against these hashes and against the texts). A change to a
file changes its hash below, and `src/coach/ask/evalSet.test.ts` fails until the new hash is recorded:
that is deliberate, so every edit is a visible one.

**Written by hand, never generated from the app.** Each language was written by one helper (a sonnet
agent) from the tools' one-line descriptions, the real Path / Step / Exercise titles of that language
(`coach-eval.mjs titles`), and the item format, and re-read by a second helper as a native player would
type it (`writer`, `reader` on each line). Neither looked at the app's command tables
(`src/coach/ask/commands/`), its example lines, or its templates: a set made from those would measure the
tables against themselves.

## Format (`src/coach/ask/evalWorld.ts`)

`{ id, lang, situation, text, expect, tags, writer, reader }`; `situation` is `{ view, path?, step?, phase?,
grading?, tempo? }` (app ids: the situation is the app's side); `expect` is `{kind:"call", tool, args}` |
`{kind:"card", card, args?}` | `{kind:"which"}` | `{kind:"yours", item?}` | `{kind:"none"}`. Every
expected call is judged by the app's own runner in its situation against a fixed world (three followed
Paths, three jams, three presets, a plan of three parts): `node scripts/coach-eval.mjs check`.

## What is in it (leg c3b1a, 2026-11-20)

The first half: the actions and the asks and refusals, 252 items, about two actions to one ask or refuse.
en, es, de: 36 each (24 calls, 4 which, 4 yours, 4 none); the other twelve: 12 each (8 calls, 1 which,
1 yours, 2 none). A question a fact card will answer is not in it (it is not a `none`). Leg c3b1b added the
card items (below; the full mix: 20 a language, 60 in en / es / de, four actions / four answers / two ask
or refuse in ten) and recorded the new hashes.

## The card items (leg c3b1b, 2026-11-21)

195 items appended to the same files (ids continuing), for the seven fact cards on `coach` (`FACT_CARDS`,
`src/coach/ask/intents.ts`): `where_slipped`, `early_or_late`, `why_not_counted`, `what_changed`,
`improving`, `score_made_of`, `pass_mark_distance`. en, es, de: 24 each (20 card items, 2 none, 1 call,
1 which); the other twelve: 10 each (8 cards, 1 none, 1 call), 11 in fr, ru and vi (9 cards). The set is
now 447 items; every language meets the full mix (`evalSet.test.ts`).

- **Where**: always a Session; `phase: "result"` for a card about the last Take (the world keeps no
  Takes, so the result screen stands for "a Take just ended"), `ready` allowed for `score_made_of` and
  `why_not_counted` with a `what` (they read the Exercise). A Session's Step must exist (the validator).
- **Arguments are part of the answer**: `early_or_late` has `premise` (`early` / `late`) only when the
  question assumes a direction; `why_not_counted` has `what` (pitch, pickDirection, muting, posture,
  tension, handAttribution, fingering, tone, feel) when the question names one thing ("is my muting
  graded" gets "I didn't measure that" from this card). A card is right when its id and those arguments
  match (`take: "last"` and `what: "take"` are the defaults and ignored).
- **Near-misses**: `none` for things nothing measures and no card names (vibrato, a bend reaching its
  note, loudness), and in en / es / de a card question asked while a Take runs (`phase: "playing"`,
  `wrong-screen`); `call` for an action in a card's words (`set_tempo` slower after a word for
  dragging); `which` (en / es / de) for "how far off" with nothing saying off the beat or off the pass mark.
- **Not in it**: questions for the cards being built beside this (Path, plan, theory, what a word means):
  neither card items nor `none` items until those cards are on `coach`. The item format already takes any
  card id; a new card's items are appended and the hashes recorded again.
- Written by a sonnet helper per language (en by the leg itself) from a kit that described each card in
  its own words; none looked at the matcher (`match.ts`), its tests or the locale's card sentences.
  Cross-read by a second helper per language (`sonnet-cards-reader-<lng>`): 20 texts changed (wrong verb
  forms, translated-sounding words, one that asked for slower in words meaning "dragging" in Korean),
  no `expect` changed. The leg re-read every English and German item and every `none`: one German card
  item named two things and now names one; one `none` each in de, ru and vi asked whether vibrato is
  graded or heard (which `score_made_of` partly answers) and now asks whether it was good.

## The rule baseline on the card items (`node scripts/coach-eval.mjs rules`)

The rules are the router, then the cards' own matcher as the text box runs it (`matchCard`: English
only; only where a card has something to read: a Session's result screen, or the Exercise for
`score_made_of` / a `what`), then Path search. On the 159 card items: **right card 7 (all English: 7 of
20), wrong card 0, no card 152** (every non-English item: the matcher reads English only). A card given
where the item expects none: 0. The new `none` items: all none; the new `call` and `which` items: 0
of 15 and 0 of 3 (the router has no "take it down a notch"). Whole set: 447 items, right 108, wrong
actions 0. The English card misses are chatty or indirect wordings (no item is quoted here: the README
is read by the training leg); one went to a Path search passage (an answer, never an action).

## Part 2: the twelve brought to en / es / de's size (leg ho2, 2026-11-21)

`tools/part2/<lng>.jsonl` for fr, it, pt-BR, nl, pl, tr, ru, vi, ja, ko, zh-CN, zh-TW (ids `<lng>-p2-NNN`):
with part 1, each of the twelve has en / es / de's 60 items and mix (25 calls, 5 which, 4 yours, 6 none,
20 cards on the seven fact cards), so the gate (right tool at least 90%, wrong action under 2%) can be read
per language (`plans/coach/progress/c3da.md` section 4). Part 1 above and its hashes are unchanged: part 2
is a second file per language with its **own hash row**, so every number taken before it stays comparable
(`node scripts/coach-eval.mjs <command> --part 1` reads part 1 alone; the default reads both).

- **Written by hand, blind to the training data**: one sonnet writer per language, given the item format,
  the tool list as the registry has it today, the screens' names, the mix to reach, and six part-1 lines
  of its own language as register; never shown `evals/coach/train/`, the command tables, the matcher, the
  locale files or another language's lines.
- **Read blind**: a second sonnet helper per language answered every line with the expected answer
  hidden; the leg settled every disagreement (fixed the line or replaced it). Counts in
  `plans/coach/progress/ho2.md`.
- **Not near anything else**: no part-2 text is within an edit distance of 3 (normalised, the leak
  guard's rule) of a training or validation record or of a part-1 item.
- Not in it: the 14 cards added since part 1 (Path, plan, theory, help), `make_finisher`, the "advice"
  answer: their items come with c3d2b, for all fifteen languages.

**The wall.** Nobody who writes training data (wordings, records, reviews under `evals/coach/train/`) may
open `tools/` or `tools/part2/`, or be shown a line of either. The training side only ever reads these
files through the leak guard (`scripts/coach-train.mjs`, `trainData.test.ts`), which checks both parts'
hashes and drops any training text too close to an item. This README quotes no item.

## Hashes (sha256)

| file | sha256 |
|---|---|
| en.jsonl | 0c27f32f4c29cef841d60cd398f1fbce5c33228d0912e6d61f57b269add7bfad |
| es.jsonl | 33fc07d8ad6d98afded433b50e6af2c11e9496ccf599e3c2f8e924eb98df6f15 |
| de.jsonl | ebfa9419983afc4ff0f87ff94242b8deda28c3af8938ff9632e9a7e17f5fcd12 |
| fr.jsonl | 38c3e67e0bbb9044c4a51887ee318794f2c8971be5421bdee11d6e8c5897ad6d |
| it.jsonl | c344eff9c041167523422580139a51d0514fb06daeda5ca207d01189d843cf28 |
| pt-BR.jsonl | 7d20b9dd64664d64dca0147bc6ee2c7430bd5ab4f23fcdd31a176d7cd38ea5ac |
| nl.jsonl | e591e3ede33b29c56e15b591a4c379797441b84d095ad2b056ad731315044e07 |
| pl.jsonl | 0f9999481293db084e62145e6f190bd81f9d0554bc0a2766309d53892414cdb0 |
| tr.jsonl | f7f62150c0070eb8b2b65ec29c146de0c2d762eec4f379b70093d855d8b77386 |
| ru.jsonl | be44f91d9454f0bbc8edb36933b98cfd32b2980d352cf7384d51537a7bab8679 |
| vi.jsonl | 5ef01d943149eaaa332c24f319f5e5de6afa4c1223992ed1727f72adb3a79e87 |
| ja.jsonl | 3943526f93d55d0a47518ccd8ecddef07ac5dc18ed70aaa16e248b88b3de77b9 |
| ko.jsonl | dc95fe2d5a4cbd59eba44c03a1f0c055bd6742b8a1a2bc4b8613df671c1025c1 |
| zh-CN.jsonl | f01dac0ca09f40b4b0173e1ec7c715b3df4607ede28629de9fd75c6c1c505918 |
| zh-TW.jsonl | 2b8529ae48b2090df0252564946e4bb78c4bd13e1e428aa779738ae3bb1fc253 |

Part 2 (leg ho2), one row per file, the rows above unchanged:

| file | sha256 |
|---|---|
| part2/fr.jsonl | b584d1cb364301eb3a887634e0b9e0a4453a388669263acae43b428de8cb0e6f |
| part2/it.jsonl | af7128d9ebd81ef5060f3b43fd6d085cd18b797ebe9e165ef372058564a419d1 |
| part2/pt-BR.jsonl | 4006cc1948886e5e672afbf2e62034523fd43479ec8e07f64f669418fe284e6a |
| part2/nl.jsonl | 09f28f12ccb08772957bc42b9a46db952d9e06948275e4e7d7bd0347b95a48c4 |
| part2/pl.jsonl | e894ed732e5953b574828c8881051a1f520b85cdef459f6ad00e509716c212f7 |
| part2/tr.jsonl | 89256f7f421e8d3ba261d8ef82fcaea8f19dfe5bde08f452fbd1d5e943e7ed8f |
| part2/ru.jsonl | 0d8e2be855879eea15ad95759730a96af7857257e26ce3b704dd453e9f8f336a |
| part2/vi.jsonl | 79d148c439476039047910e53590772dc3fa697c4a451c36f03f18d56f0403ad |
| part2/ja.jsonl | b58e21cf48a7b2320c73525a207edddb914dbadcbde0652a028522912a5aaaa5 |
| part2/ko.jsonl | 5bba6811655114d27dcd2d484af9dec3339a84a00c0e71059ea9a228c469567a |
| part2/zh-CN.jsonl | bd9c7f53856973e30cf31bfaa70cca8fff978feb39000b8af5de9e5f00b45a5d |
| part2/zh-TW.jsonl | 9c35be8e4c8fe875a183c158232300b915c9b8542995de0d35931ededb1427be |
