---
id: P2-MS03b
title: "The Phase 2 visual build: does the chain hold inside the real extension, and is the product untouched?"
status: recorded
verdict: ACCEPT, for a development build
date: 2026-12-24
related_adr: ["ADR-0016", "ADR-0017", "ADR-0018", "ADR-0019", "ADR-0024"]
---

# P2-MS03b — the visual build

> **Not pre-registered.** This is the acceptance run of code written with it. One test page was wrong at first and is
> recorded below.

## Question

Read the page, take one frame, cover it, read it back, ask the vault: does that work in the extension's own realms? And
does the Phase 1 product stay exactly what it was?

## Hypothesis

Yes to both.

## Method

- **The product:** built from this branch and compared, file by file, with a build of `1b412a7` made here **before** any
  change. This machine reproduces the published hash list of `56afa8b`, 9 of 9, so its builds are comparable.
- **The visual build** (`PHASE2_VISUAL=1`): `tests/browser/extension/run-visual-look.mjs`, in real Chrome, on synthetic
  pages. Everything private is painted in one magenta, so a leak is a colour.
- **Chrome's test switch allows the capture,** and the click event is dispatched by the harness.

## Environment

Workstation 3, Windows 11, Chrome 159, Node 26.13.1. 2026-12-24. Base commit `1b412a7`.

## Expected result

Nine identical files, and no magenta.

## Actual result — measured

| | |
|---|---|
| product files identical to `1b412a7` | **9 of 9**, also with the flag set to `0`, `true`, empty and `yes` |
| visual flag with any of the five probe flags | the build stops, 5 of 5 |
| magenta pixels on the page / in the verified picture | 4,361 / **0**, on two looks |
| labels readable | 7 of 7 expected. *Email* stays covered, because a name lies over it |
| without a click | refused, no picture |
| a positioned `::after`, a moving name | blocked, no picture |
| private text in everything the service worker saw | none, in about 12,000 characters |
| time for a look | 1,148 ms the first time, with the reader starting. 337 ms after that |

**A wrong test page:** the first run accepted the page with a moving name. Its style sheet animated an element without
the name. The page was corrected, and the run now also requires a running animation.

**A fault found while preparing the demo:** the worker remembered which document was in the tab. Chrome stops an idle
worker after about 30 seconds, so a later look would have said that the page is not supported. The worker now asks the page
each time, and Chrome attests the document. `logs/w3-look-2.json` is the run after that change, with one more mark: after the
worker is stopped, the build asks for a click and takes no picture.

## A person's clicks — measured, 2026-12-24

The owner ran the demo in Chrome 159, without the switch that allows capture (`logs/person-2026-12-24T03-18-22-643Z.json`).

| | |
|---|---|
| a real toolbar click, then the panel's button | a verified picture, 8 labels |
| the button again, twice, with no reload in between | a verified picture both times |
| after a reload (the page was reloaded four times) | **no press recorded** |

So the answer to ADR-0018 §3 is **yes**: a press in the panel may take another picture under the same toolbar click. The log
does not show whether the toolbar was clicked again between the presses. The steps on the page asked for no such click.

## Conclusion

**ACCEPT** as a development build. It shows the person what would be shared, and **sends nothing**: no sender and no
planner address is in its bundle.

## Limits

- **One person, one sitting, one Chrome.** Whether the button still works minutes after the click was not tried.
- **After a reload, no press by a person is recorded.** The demo then logged only answers, so it could not tell "not pressed"
  from "no answer". It now logs both. The same steps with scripted presses gave an answer every time.
- The recogniser is packaged here and **not adopted**: Firefox on Linux is unmeasured (P2-MS07a).
- Local test pages only, one window size, one display scale. Chrome only.
- Hosted CI cannot build either extension, because the TR-01 file is not in the repository.
- It is not connected to a task, to the planner or to clicking.

## Reproducibility

```
python -I scripts/models/fetch-pinned.py artifacts/experiments/P2-MS02b-name-detection-models/harness/pins.json
# artifacts/models/tr01-ppocrv4-mobile-det/tr01-ppocrv4-mobile-det.onnx must be the pinned file
node tests/browser/extension/check-visual-build.mjs artifacts/experiments/P2-MS03b-visual-build/logs/product-1b412a7.sha256
node tests/browser/extension/run-visual-look.mjs
node tests/browser/extension/demo-visual-look.mjs   # a person clicks; the summary goes to logs/person-*.json
```
