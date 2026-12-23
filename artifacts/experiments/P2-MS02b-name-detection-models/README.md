---
id: P2-MS02b
title: "Which small model best finds Indian names and addresses, on the browser's WASM runtime?"
status: PRE-REGISTERED
date: 2026-12-24
related_adr: ["ADR-0016 §2.1 (D3 choice is open)", "ADR-0019"]
---

# P2-MS02b — choosing the D3 candidate

> **The corpus, the split, the decoding and the marks below were written and committed before any model was
> scored.** Loading was tried first, and nothing else. This spike selects a candidate for QG-03. It adopts
> no model.

## Question

Of three pinned models, which finds Indian names best at a tolerable false-alarm rate, and is any of them
good enough to rely on alone?

| Candidate | Size | Kind |
|---|---|---|
| `knowledgator/gliner-pii-edge-v1.0` | 45.8 MB | zero-shot, English |
| `knowledgator/gliner-pii-small-v1.0` | 82.7 MB | zero-shot, English |
| `plingampally/meridianpii-hi-v2` | 58.0 MB | fixed labels; Hindi, Hinglish, Indian English |

The dossier's `gliner_multi_pii-v1` is 349 MB in INT8. It is not tested: it exceeds the 200 MB gate alone.

## Hypothesis

MeridianPII is best on Hindi and Hinglish, and close to the GLiNER models on English. None reaches 98%.

## Method

- **Runtime:** ONNX Runtime Web 1.29.0, WASM, one thread, in Node. It is the extension's runtime, but it
  is **not** a browser cell, and fills none in the feasibility matrix.
- **Corpus:** written for this spike. Common Indian given names and surnames from several regions are
  combined at random, so any match with a real person is chance. Names, surnames and sentence shapes are
  split: **the held-out half shares none of them with the development half.**
- **Held-out:** 50 names in each of five forms: Title Case, lower case, CAPITALS, Hinglish sentences, and
  Hindi in Devanagari; 50 addresses; 120 clean interface labels.
- **A name counts as found only if every word of it is flagged.** Half a name is a leak.
- **Threshold:** for each model, the lowest one whose false-alarm rate on the **development** labels is
  ≤ 5%. It is then used unchanged on the held-out half.
- Tokenisers are written in JavaScript from each `tokenizer.json`. They are checked by decoding their
  output back to the input, not against the original library.

## Marks, fixed in advance

| # | Mark |
|---|---|
| N1 | loads and runs on this runtime |
| N2 | held-out name recall ≥ 98%: **enough alone** |
| N3 | held-out name recall ≥ 90%: **useful as one layer** over masking by default |
| N4 | false alarms on held-out clean labels ≤ 10% |
| N5 | p95 ≤ 100 ms per text, one thread |

**Selection rule.** Among models meeting N1, N4 and N5, the highest held-out name recall. A tie within two
points goes to the smaller file. If none meets N4, none is selected.
