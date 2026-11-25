# Locale keys translated without a read-back

Since the owner's word of 2026-11-22 23:35 ("English first"): a new or changed sentence is written in
English with care and gets an English read; the other fourteen locales get a plain translation in the same
commit so the parity tests pass, with no read-back. Every such key is listed here (key, commit) for ONE batch
read at the end of a later wave. A wording defect that exists only in a language other than English is also
listed here, not fixed in a leg.

## Keys (namespace:key · commit · leg)

| key | commit | leg | English |
|---|---|---|---|
| `session:result.barMeasured` | 6e9513a8 | r24 | the accessible name of a marked cell on the result's strip ("Bar 2: held, measured") |
| `session:note.strip.measured` | 6e9513a8 | r24 | the strip heading's word after the bracket mark: "measured" |
| `session:session.paths.playedNoClean` (all plural forms) | bd37e917, a5395a53 | r25 | "{{count}} take. No clean tempo yet: it needs {{need}} bars in a row at the pass mark." |
| `session:session.paths.playedNoCleanBest` (all plural forms, new) | bd37e917, a5395a53 | r25 | "... it needs {{need}} bars in a row at the pass mark, your best is {{best}}." |
| `session:session.practice.playAlong` | c3a28c88 | beginner play-along | "Play along (ungraded)" |
| `session:session.practice.stopPlayAlong` | c3a28c88 | beginner play-along | "Stop play-along" |
| `session:session.practice.playAlongPlain` | pending | beginner play-along | "Play along" on an already ungraded Ready screen |
| `notebook:notebook.warmupNames.title` | 726ddba9 | warm-up note names | "Warm-up note names" |
| `notebook:notebook.warmupNames.letters` | 726ddba9 | warm-up note names | "Letter names (C, D, E)" |
| `notebook:notebook.warmupNames.fixedDo` | 726ddba9 | warm-up note names | "Fixed-do solfège (Do, Re, Mi)" |
| `notebook:notebook.warmupNames.useFixedDo` | 726ddba9 | warm-up note names | "Use fixed-do solfège" |
| `notebook:notebook.warmupNames.forget` | 726ddba9 | warm-up note names | "Forget this preference" |
| `notebook:notebook.warmupNames.unavailable` | 726ddba9 | warm-up note names | "Your warm-up note preference couldn’t be read." |
| `notebook:notebook.warmupNames.notSaved` | 726ddba9 | warm-up note names | "Your warm-up note preference couldn’t be saved. Try again." |
| `session:session.practice.warmupOpeningNotes` | 726ddba9 | warm-up note names | "Opening notes · {{notes}}" |
| `ask:ask.warmupNames.offer` | 726ddba9 | warm-up note names | "I can show fixed-do note names in your warm-ups." |
| `ask:ask.warmupNames.remember` | 726ddba9 | warm-up note names | "Remember this for my warm-ups" |
| `ask:ask.warmupNames.skip` | 726ddba9 | warm-up note names | "Skip" |
| `ask:ask.warmupNames.saved` | 726ddba9 | warm-up note names | "I’ll use fixed-do note names in your warm-ups." |
| `ask:ask.warmupNames.skipped` | 726ddba9 | warm-up note names | "Preference dismissed." |
| `ask:ask.warmupNames.saving` | 726ddba9 | warm-up note names | "Saving…" |
| `ask:ask.warmupNames.already` | 726ddba9 | warm-up note names | "Your warm-ups already use fixed-do note names." |

Legs of the same night with no new or changed key: cpuchk, router, flaky.

## Notes on other languages (not fixed)

- nl, pl, ru, tr, de, es, it render "the pass mark" in the two r25 keys with the word their existing strings
  use for it (the old "the bar" term of `cleanMeans`; German "Messlatte" is the glossary's term).
- zh-CN and zh-TW render "take" as 遍 in the r25 keys (as their neighbours do); fr uses "vous" (the existing
  register).
- r24's two keys were translated by the leg's own agent, plainly, not by a translator helper.
