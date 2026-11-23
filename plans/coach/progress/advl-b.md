# advl-b: the advice set's text for ja, ko, ru, tr, vi, zh-CN, zh-TW (staged, nothing reaches the app)

Session 12, 2026-11-22. Branch `coach-advl-b` from `coach` at 4c036738. Sister leg advl-a: de, es, fr, it, nl,
pl, pt-BR (its own staging files; no shared file touched).

## Where the text went: staging, and why

`src/coach/ask/advice/text/staging/<lng>.json`, one per language, checked by
`src/coach/ask/advice/advice.staging.b.test.ts`. Not in place, for three reasons:

1. An entry English alone has (the seven of adv7 and the triage entry) would need its `asks` in the locale file:
   `advice.locales.test.ts` holds every entry a locale has to two to twelve asks, and asks are the guards' leg.
2. A title is not inert: `lookup.ts` folds each entry's title into its index terms (`entryTerms`,
   `phrasings`), so a heading added in place changes that language's lookup before its guards and fixtures exist.
3. The locale files are built into `dist/` as lazy chunks; the staged words must not be.

`advice.ts` globs `./text/*.json` only, which does not reach the subfolder, so nothing in the app imports a
staged file (the test asserts it). `ADVICE_LANGS`, `EN_ONLY_IDS`, `TITLES_OWED` and every shipped test are untouched.

Staged file shape: `lng`; `caveat` (one sentence); `caveatShared` (the clause the caveat and the triage entry's
last sentence share character for character, at least 60% of the caveat: the English test's "says the same
thing", made checkable); `entries`: all 83 ids in English order, each `{ title }`, plus `answer` for exactly the
eight ids the locale file lacks (`practice.firstWeeks`, `chords.power`, `picking.fingerstyle`,
`technique.scales`, `reading.theory`, `bass.ghostNotes`, `bass.slap`, `fretting.handsOrInstrument`), so every
answer has one home. The move into place (a later leg): titles into the locale file, the eight entries with their
asks, the caveat; then drop the staged file.

The test per language: every English id in order; an answer exactly where the locale lacks one; each heading
non-empty, trimmed, no ending punctuation, no digit, a question word or the language's how-to form, no first or
second person, nothing about tuning, not English, Chinese in its own script, no duplicate, within the bound
(ru/tr/vi 72 characters, ja/ko 30 letters, zh 24); each new answer within the locale bound (the triage entry's
scaled as English's 130 to 60), no digit or exclamation mark, ending in a full stop, translated; the caveat one
sentence holding `caveatShared`, as does the triage answer.

## How the text was made

Per language a sonnet translator (`/tmp/coach-advl-b/translator-brief.md`), then a separate sonnet reader told it
is a native-speaking guitar and bass teacher, given only the English and the translation
(`/tmp/coach-advl-b/reader-brief.md`); corrections applied by the leg. Tables: `/tmp/coach-advl-b/<lng>/`.

## Per language

All seven done: every heading in question form, the eight missing entries, the caveat; read and corrected.

| lng | reader's corrections applied | longest heading |
|---|---|---|
| ja | 2 (sweep picking named in full; the triage's fretting-hand clause names the buzz) | 23 letters: エコノミーピッキングとスウィープピッキングとは |
| ko | 3 (recordSelf, syncopation headings; slap answer) + caveat opens 문제가 | 20 letters: 코드를 바꾸는 동안 스트럼하는 손은 무엇을 할까 |
| ru | 3 headings (triage heading made the "hands or instrument" question; bends; основные тона) | 60 characters: Что виновато в дребезге или глухой ноте: руки или инструмент |
| tr | 3 (losingClick, dynamics headings; slap answer) | 54 characters: Cızırtının ya da ölü notanın nedeni el mi enstrüman mı |
| vi | 8 (five headings incl. off beat; firstWeeks, scales, slap answers) | 55 characters: Nên so sánh tiến bộ với những người chơi giỏi hơn không |
| zh-CN | 6 (speed.tension; slap/pop; 维修店 in triage, caveat, shared clause) | 17 letters: 嗡响或哑音是手的问题还是乐器的问题 |
| zh-TW | 10 (pocket, 節拍器, 跳弦, 死音, solo, slap/pop; 再怎麼輕彈 in triage, caveat, shared clause) | 17 letters: 什麼是 pocket、如何彈在拍子前後 |

Notes for the leg that moves them: the checks first mistook 小调音阶 for tuning, 문제가 for first person, a
bare "lên dây" for tuning and a player's loanword (slap, pocket) for English; fixed in the test, and the readers
were told so. zh-CN says 小调的音阶 and zh-TW 大調和小調的音階 (written around the old check; both natural, left).
The vi reader judged the headings against the English only, not against the vi answers. The three new-entry
words to confirm with a player: ja ブリッジミュート (the ja file's own word), ru «pocket» in Latin, zh 鬼音.

## Gates (DGX queue)

- tsc: `coach-advl-b-tsc`, `coach-advl-b-tsc2` exit 0.
- Named vitest, `coach-advl-b-vt`: staging.b (36), advice data (103), advice locales (75), i18n songs-wave,
  coverage, locales: 6 files, 231 passed.
- Full vitest, `coach-advl-b-vtall`: 550 files passed, 54184 tests; the one failure is the known
  `TabStage.render.test.tsx`, which cannot load through the `node_modules` link.
- Build `coach-advl-b-build` exit 0; `check:dist-advice` (`coach-advl-b-distadv`) exit 0, but it checks nothing
  while `ADVICE_OFFERED` is true. So `dist/` was grepped for one staged heading per language: none present
  (a ko fragment matched an unrelated first-chords string, so the full ko heading and the ko caveat clause were
  grepped: absent). Control: an existing ja answer is in `dist/assets/ja-*.js`, as it should be.

## What each language still owes before it can be switched on

The staged words moved into place; asks for the eight new entries; its own guards (refusals, symptom route and
caveat gate's forms) and frames; fixtures and a refit; the relevance check's prompt in that language with its own
measurement; two consecutive clean fresh question sets under both models.
