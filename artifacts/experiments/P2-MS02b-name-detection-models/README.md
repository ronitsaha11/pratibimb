---
id: P2-MS02b
title: "Which small model best finds Indian names and addresses, on the browser's WASM runtime?"
status: recorded
verdict: CONDITIONAL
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

## Environment

Workstation 3: AMD Ryzen 7 7700X, 15 GB RAM, Windows 11, Node 26.13.1, ONNX Runtime Web 1.29.0 (WASM, one
thread). 2026-12-24. The registered text above is commit `4270978`; the first score came after it.

## Expected result

As the hypothesis: MeridianPII best on Hindi and Hinglish, near the GLiNER models on English, none at 98%.

## Actual result — measured, held-out half

| | GLiNER edge | GLiNER small | **MeridianPII** |
|---|---|---|---|
| threshold, from development data | 0.58 | 0.68 | 0.35 |
| **names found, all words** | 150/250 (60.0%) | 134/250 (53.6%) | **222/250 (88.8%)** |
| Title Case | 39/50 | 36/50 | 49/50 |
| lower case | **45/50** | 42/50 | 33/50 |
| CAPITALS | 25/50 | 21/50 | 40/50 |
| Hinglish | 41/50 | 35/50 | **50/50** |
| Hindi | 0/50 | 0/50 | **50/50** |
| addresses found | 50/50 | 46/50 | 48/50 |
| false alarms on clean labels | 16/120 (13.3%) | 10/120 (8.3%) | 8/120 (6.7%) |
| p50 / p95 per text | 16.4 / 40.2 ms | 28.6 / 66.4 ms | 9.8 / 19.7 ms |

| Mark | GLiNER edge | GLiNER small | MeridianPII |
|---|---|---|---|
| N1 runs | met | met | met |
| N2 ≥ 98%, enough alone | **not met** | **not met** | **not met** |
| N3 ≥ 90%, useful layer | **not met** | **not met** | **not met** (88.8%) |
| N4 false alarms ≤ 10% | **not met** | met | met |
| N5 p95 ≤ 100 ms | met | met | met |

The three processes ran side by side, so the times are if anything pessimistic.

## Conclusion

- **MeridianPII is selected by the registered rule** as the D3 candidate for QG-03. It missed N3 by 1.2
  points, and the mark was not moved.
- **No candidate may be relied on alone.** This supports masking by default (ADR-0019): a name the model
  misses must already be covered.
- Its weakness is letter case: 33/50 in lower case and 40/50 in capitals.
- The GLiNER models found no Hindi name at all.

## Exploratory, after the result was seen — not a claim

- **Scoring a Title Case copy as well fails.** Ordinary labels then look like names, and the threshold rises
  above every true name. The model's scores are compressed: no true name scores above 0.52.
- **MeridianPII or GLiNER edge, whichever fires:** 239/250 (95.6%), with 18/120 (15.0%) false alarms. That
  costs a second model and more over-masking. It would need its own registered run on new data.

## Limits

- **The corpus is small, synthetic and written by the author of the test.** 250 names from 25 given names
  and 25 surnames in Latin script, and 12 and 12 in Devanagari. Hindi 50/50 means 50 of these 50.
- Node is not a browser. **No feasibility cell is filled.** Peak heap was not measured.
- The licences were read from the model cards at the pinned revisions. No repository has a LICENSE file.
  MeridianPII is CC BY 4.0 and needs attribution.
- The JavaScript tokenisers were checked by round trip, not against the original library.

## Reproducibility

```
python -I scripts/models/fetch-pinned.py artifacts/experiments/P2-MS02b-name-detection-models/harness/pins.json
node artifacts/experiments/P2-MS02b-name-detection-models/harness/run.mjs
node artifacts/experiments/P2-MS02b-name-detection-models/harness/explore-union.mjs
```
