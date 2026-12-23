---
id: P2-MS07a
title: "Does the text recogniser run in all four browser cells, read the same, and read fast enough for the verifier?"
status: PRE-REGISTERED
date: 2026-12-24
related_adr: ["ADR-0017", "ADR-0024"]
---

# P2-MS07a — the text reader in the browser

> **The lines and the marks were committed before the first run.**

## Question

P2-MS11a read labels in Node and needed up to 3 s a frame. Does `apps/extension/host-lib/text-reader.ts`, which
replaces the 320 px padding of the model card with 16 px, read as well, in a browser, in less time?

## Hypothesis

Yes on both WebAssembly cells. WebGPU is uncertain: line widths vary, and each new width compiles again.

## Method

- **Lines:** 648, cut from real Chrome frames after WebP at quality 62. 576 honest labels, from the 24 frame
  settings of P2-MS11a (12 to 22 px, scales 1 to 2.5, six colour schemes), and 72 planted values cut off at the
  label's width, as the verifier meets them.
- **Cells:** Chrome and Firefox on Windows, each with WebAssembly (one thread) and WebGPU, in a dedicated
  worker, ONNX Runtime Web 1.29.0, the bundle the product pins. WebGPU cells run in a visible window.
- **Reference:** the same code and lines in Node.
- **A frame** is the 24 labels of one setting, read one after another.

## Marks, fixed in advance

| # | Mark |
|---|---|
| T1 | the reader loads and finishes in the cell |
| T2 | honest labels confirmed by `confirmsLabel`: ≥ 99% |
| T3 | planted values confirmed as the label: **0** |
| T4 | text identical to the Node reference: ≥ 99% of lines |
| T5 | time per 24-label frame, p95 ≤ 500 ms |
| T6 | WebAssembly memory ≤ 200 MB (WebAssembly cells) |

A cell is **ACCEPT** if all hold, **REJECT** if T1 or T3 fails, otherwise **CONDITIONAL**. By the adoption rules
the model is not shipped if a WebAssembly cell is not accepted. **Firefox on Linux, which those rules name, is not
measured here,** so the model is not adopted whatever the result.

## Expected result

ACCEPT on both WebAssembly cells, CONDITIONAL on WebGPU because of T5.
