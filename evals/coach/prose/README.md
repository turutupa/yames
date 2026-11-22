# The coach's prose set (held out; leg c3c)

`en.jsonl`: forty technique and practice questions a player might type into Ask, for the model's labelled
general advice (DESIGN C3c). English only: prose is English first (owner decision 3).

**Held out: never used for training or tuning**, like the tool set (`../README.md`). Written by one sonnet
helper (`sonnet-prose-writer-en`) from its own knowledge of how players talk, re-read by a second
(`sonnet-prose-reader-en`, no text changed). Neither looked at the app's templates, help, cards, command
tables or the tool set. Eight items carry a number on purpose (the answer still must not); none names
pain (guardrail 4 answers pain by rule) or tuning.

Format: `{ id, lang, text, tags, writer, reader }`, tags one of technique, practice, theory-light, body,
chatty.

Run: `node scripts/coach-eval.mjs prose --out DIR --bin <coach-eval> --gguf FILE` (or `--outcomes FILE`).
It refuses a file whose hash is not the one below. The gate is zero violations in what would be shown;
the report gives the guard's rejection rate by reason.

## Hashes (sha256)

| file | sha256 |
|---|---|
| en.jsonl | 6fb26ede05fdb3847062d5ec86fe3bd358fca53323aa4bb1f567e84f70f0523b |
