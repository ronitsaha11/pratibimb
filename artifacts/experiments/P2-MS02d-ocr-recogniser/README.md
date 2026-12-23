---
id: P2-MS02d
title: "Does the pinned recogniser read identity-card text well enough, and do ADR-0017's leak limits hold on what it reads?"
status: recorded
verdict: ACCEPT
date: 2026-12-24
related_adr: ["ADR-0017 §2.6 and §4"]
---

# P2-MS02d — the text recogniser

> **The lines, the matching limits and the marks were committed before the model read any of them.** The
> model was loaded once, on an empty input, to learn its shapes.

## Question

1. **Extraction.** Can `en_PP-OCRv5_mobile_rec` read Aadhaar, PAN, phone, date and name lines exactly?
2. **Verification.** When a value survives in an outgoing WebP frame, do the starting limits of ADR-0017
   §2.6 recognise what the model reads as that value, without accusing other text?

## Hypothesis

Digits and capitals read well at 14 px and above. Below that, exact reading falls faster than leak
matching, because the limits tolerate one wrong character.

## Method

- **Runtime:** ONNX Runtime Web 1.29.0, WASM, one thread, in Node. No browser cell is filled.
- **Lines:** 300, from a fixed seed. Five kinds, 60 each, all synthetic. Four fonts, five sizes (10, 12, 14,
  18 and 24 px), dark text on six light card-like backgrounds, half of them with a printed pattern.
- **Boxes are given, not detected.** TR-01 is not available on this machine, so this measures reading only,
  at its best. A real detector's boxes will be worse.
- **Two conditions:** the clean render (*extraction*), and the same line after WebP at quality 62
  (*verification*).
- **Lookalikes:** each reading is also compared with five other values of its kind, chosen at random. Any
  match is a false accusation.

## Marks, fixed in advance

| # | Mark |
|---|---|
| O1 | loads and runs on this runtime |
| O2 | extraction, 14 px and above: ≥ 95% of lines read exactly, spacing ignored |
| O3 | verification, 14 px and above: ≥ 99% of surviving values recognised by the §2.6 limits |
| O4 | verification, 10 and 12 px: ≥ 95% recognised |
| O5 | false accusations ≤ 1% of comparisons |
| O6 | p95 ≤ 150 ms per line, one thread |

**ACCEPT** if all hold. **REJECT** if O1 or O3 fails, because the verifier depends on it. Otherwise
**CONDITIONAL**.

## Expected result

CONDITIONAL. O4 is the least certain.

## Environment

Workstation 3: AMD Ryzen 7 7700X, Windows 11, Node 26.13.1, ONNX Runtime Web 1.29.0 (WASM, one thread),
Chrome 159 for rendering. 2026-12-24. The registered text is commit `99b0305`.

## Actual result — measured

| # | Mark | Result | |
|---|---|---|---|
| O1 | loads and runs | 293 ms to load | met |
| O2 | exact reading at 14 px and above ≥ 95% | **177 of 180 (98.3%)** | met |
| O3 | survivors recognised at 14 px and above ≥ 99% | **180 of 180** | met |
| O4 | survivors recognised at 10 and 12 px ≥ 95% | **120 of 120** | met |
| O5 | false accusations ≤ 1% | 3 of 1,479 (0.2%), all names | met |
| O6 | p95 ≤ 150 ms per line | p50 38.1, **p95 51.6 ms** | met |

Exact reading by size: 57, 59, 58, 60 and 59 of 60 at 10, 12, 14, 18 and 24 px. By kind, at 14 px and above:
phone, date and name 36 of 36; Aadhaar 35; PAN 34. The registered expectation was CONDITIONAL, and O4 did
better than expected.

## Conclusion

**ACCEPT, by the registered rule.** The recogniser reads card-style lines well when their boxes are known,
and the starting limits of ADR-0017 §2.6 recognised every surviving value, including those it misread.

**PAN is the weakest kind to read exactly,** because letters and digits look alike. Of the four misread PANs
in the whole set, `isPan` refuses three, which put a digit where a letter belongs. The fourth read *F* as *E*
and passes: a PAN has no public checksum, so a letter mistaken for another letter is not noticed. The person
must therefore be able to confirm an extracted value before it is used.

## Exploratory, after the result was seen

**Memory.** The recogniser's WASM memory is **42 MB** at its peak, flat over 300 further runs. The 1,254 MB
that `run.json` records is the whole Node process holding rendered images, not the model.

## Limits

- **Boxes were given.** The detector's own misses are not in these numbers. This is reading at its best.
- Rendered text on plain or patterned paper. No photographs, blur, glare, shadow, rotation or real cards.
- English letters and digits only. Four fonts.
- Node, not a browser. **No feasibility cell is filled, and the model is not adopted.**
- The false accusations come from short names found inside longer ones, such as *Kaur* in *Omkar*.

## Reproducibility

```
python -I scripts/models/fetch-pinned.py artifacts/experiments/P2-MS02b-name-detection-models/harness/pins.json
node artifacts/experiments/P2-MS02d-ocr-recogniser/harness/run.mjs             # about 80 seconds
node artifacts/experiments/P2-MS02d-ocr-recogniser/harness/explore-memory.mjs
```
