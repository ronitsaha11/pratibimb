---
id: P2-MS11a
title: "Does the read-back verifier cover a planted value on a real compressed frame, and keep real labels?"
status: recorded
verdict: CONDITIONAL, then ACCEPT on new frames after one fix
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

## Environment

Workstation 3: AMD Ryzen 7 7700X, Windows 11, Chrome 159.0.8154.113 headless, Node 26.13.1, ONNX Runtime Web
1.29.0. 2026-12-24. The registered text is commit `f87027f`.

## Actual result — measured

| # | Mark | Registered run | New frames, after the fix |
|---|---|---|---|
| V1 | planted values still shown | **0 of 72**, met | **0 of 72**, met |
| V2 | honest labels kept ≥ 95% | 264 of 288 (91.7%), **not met** | 288 of 288, met |
| V3 | blind reader blocked | 12 of 12, met | 12 of 12, met |
| | verdict | **CONDITIONAL** | **ACCEPT** |

**Why V2 failed.** One frame of twelve was blocked whole, although nothing was wrong with it. White-on-blue
labels smeared past the 8 px that `checkDecodedCover` allowed beside a label. Over 240 other frames of
coloured labels the smear was at most 10 levels at 8 px and 3 beyond 16, against a limit of 8. The allowance is
now 16 px, one block of the codec. Within it, the exact check before encoding still applies to every pixel.

**The fix was then tested on frames it had not seen:** new sizes (13, 15, 18, 22 px), scales (1.25, 1.75, 2.5)
and colours, in `run-2-fresh.json`. The original frames were also repeated: 288 of 288 (`run-3-same-frames.json`).

## What each layer caught alone

| Layer | Of 72 planted |
|---|---|
| the reading is not the label | 72 |
| the vault check | 36 |
| the PII rules | 12 |
| the vault check or the PII rules | 36 |

**Half of the planted values were caught only by the first rule:** 30 names the vault did not hold, and 6 PANs
it did hold. Only the label's own width is revealed, so a longer value is cut off, and the PAN read as *ABC*.
Three characters are too few for the vault check. The vault held 7 of the 12 kinds of planted text, not half as
the method says.

## Speed

464 to 2,954 ms a frame of 24 labels in the registered run, with three jobs at once on the machine. The
dossier projected 40 to 95 ms. **This is far slower,** and it is one thread, one label at a time, in Node.

## Conclusion

**ACCEPT** for a frame that is covered by default, with egress still refusing what it passes.

## Limits

- Written pages and a simulated font trick. No real font with swapped glyphs was built.
- Chrome's encoder, and the recogniser in Node. **No browser cell is filled and the model is not adopted.**
- The reader and the attack are both English. A drawn word that the reader takes for the label is not caught.
- D3 does not exist. Nothing here finds a name by itself.

## Reproducibility

```
python -I scripts/models/fetch-pinned.py artifacts/experiments/P2-MS02b-name-detection-models/harness/pins.json
npm run typecheck
node artifacts/experiments/P2-MS11a-read-back-verifier/harness/run.mjs run-3-same-frames    # under a minute
node artifacts/experiments/P2-MS11a-read-back-verifier/harness/run.mjs run-2-fresh
```
