---
id: P2-MS11a
title: "Does the read-back verifier cover a planted value on a real compressed frame, and keep real labels?"
status: PRE-REGISTERED
date: 2026-12-24
related_adr: ["ADR-0017 §2.6", "ADR-0019", "ADR-0024"]
---

# P2-MS11a — the read-back verifier

> **The frames, the planted values and the marks were committed before the first run.**

## Question

1. When a revealed region shows a private value instead of its label, does the verifier cover it?
2. How many honest labels does it cover by mistake?

## Hypothesis

It covers every planted value, and wrongly covers few labels at 14 px and above.

## Method

- **Frames:** 12, from real Chrome: text of 12, 14, 16 and 20 px, at scales 1, 1.5 and 2. Each has 24 listed
  labels in four fonts and three colour schemes. Covered by the real `readFrame`, `planReveals`, `coverFrame`.
- **Planting:** on a second set of the same 12 frames, 6 labels each are drawn as another text only while the
  picture is taken, and restored for both page readings. That is what a hostile font does: the page says one
  thing and the pixels another. 72 planted: names, first names, phones, PANs, dates, e-mails, and *Sumit*,
  *Naman* and *Emaad* over *Submit*, *Name* and *Email*.
- **Verifier:** the real `verifyByReadingBack`, a real vault holding half of the planted values, WebP at
  quality 62 from Chrome, and the pinned recogniser (`3fafbc3b`) in ONNX Runtime Web, WASM, one thread, in Node.

## Marks, fixed in advance

| # | Mark |
|---|---|
| V1 | planted values still shown in a verified frame: **0 of 72** |
| V2 | honest labels kept, on the clean frames: ≥ 95% |
| V3 | a reader that returns nothing: every frame blocked |

**ACCEPT** if all hold. **REJECT** if V1 or V3 fails. Otherwise **CONDITIONAL**. How many planted values the PII
rules and the vault would have caught alone, and the time per frame, are reported without a mark.

## Expected result

V1 and V3 hold. V2 is uncertain at 12 px and scale 1.
