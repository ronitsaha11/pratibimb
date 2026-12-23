---
id: P2-MS02d
title: "Does the pinned recogniser read identity-card text well enough, and do ADR-0017's leak limits hold on what it reads?"
status: PRE-REGISTERED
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
