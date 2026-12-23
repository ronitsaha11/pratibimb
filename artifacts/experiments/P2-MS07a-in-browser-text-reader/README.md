---
id: P2-MS07a
title: "Does the text recogniser run in all four browser cells, read the same, and read fast enough for the verifier?"
status: recorded
verdict: ACCEPT on Chrome WebGPU, CONDITIONAL on the other three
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

## Environment

Workstation 3: AMD Ryzen 7 7700X, NVIDIA RTX 5060, Windows 11, Node 26.13.1, Chrome 159.0.8154.113, Firefox
162.0. 2026-12-24. The registered text is commit `990005a`.

## Actual result — measured

| | Chrome WebGPU | Chrome WASM | Firefox WebGPU | Firefox WASM |
|---|---|---|---|---|
| T1 loads and finishes | yes | yes | yes | yes |
| T2 honest labels confirmed, of 576 | 576 | 576 | 576 | 576 |
| T3 planted values confirmed, of 72 | **0** | **0** | **0** | **0** |
| T4 lines identical to Node, of 648 | 648 | 648 | 648 | 648 |
| T5 24-label frame, p50 / p95 | 156 / **234 ms** | 596 / **639 ms** | 2,402 / **2,409 ms** | 629 / **682 ms** |
| T6 WebAssembly memory | — | 35 MB | — | 35 MB |
| first frame | 1,989 ms | 728 ms | 3,904 ms | 770 ms |
| verdict | **ACCEPT** | **CONDITIONAL** (T5) | **CONDITIONAL** (T5) | **CONDITIONAL** (T5) |

**Reading is the same everywhere. Only speed differs.** The registered expectation had it the wrong way round:
WebAssembly missed the time mark, and Chrome's WebGPU met it.

## What changed in the harness after registration

Playwright's own Firefox build is not on this machine, and the one that is there does not start. The Firefox
cells were measured in a regular Firefox with a throwaway profile, which posts its result to the local server.
The lines, the worker, the code and the marks are the registered ones.

## Conclusion

- Padding by 16 px instead of to 320 costs no accuracy on these lines.
- **WebAssembly is the path to plan for.** It is 28 to 36% over the mark, not unusable. Firefox's WebGPU takes
  100 ms a line whatever its width, and should not be chosen.
- **UNKNOWN:** whether two workers would halve the WebAssembly time. Not measured.

## Limits

- **Firefox on Linux was not measured,** and it is the cell the adoption rules name. The model is **not adopted**.
- One machine. The p95 is over 24 frames. The first frame of each cell includes compilation.
- WebGPU memory was not measured. The Firefox adapter did not say which device it is.
- Rendered labels only, as in P2-MS11a.
- A web worker of a local page, not the extension's worker under its content security policy.

## Reproducibility

```
python -I scripts/models/fetch-pinned.py artifacts/experiments/P2-MS02b-name-detection-models/harness/pins.json
npm run typecheck
H=artifacts/experiments/P2-MS07a-in-browser-text-reader/harness/run.mjs
node $H lines && node $H node && node $H chrome-wasm && node $H chrome-webgpu
FIREFOX_PATH=<firefox> node $H firefox-wasm && FIREFOX_PATH=<firefox> node $H firefox-webgpu
node $H report
```
