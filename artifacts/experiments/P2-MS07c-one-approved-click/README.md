---
id: P2-MS07c
title: "One approved click: does it arrive once, only on the button the person chose, and is its result what really happened?"
status: recorded
verdict: ACCEPT, for a development build on local test pages
date: 2026-12-25
related_adr: ["ADR-0007", "ADR-0008", "ADR-0018", "ADR-0020"]
---

# P2-MS07c — one approved click

> **Not pre-registered.** This is the acceptance run of code written with it. What was changed after a result was seen is listed
> below.

## Question

A person chose a button in the checked picture and asked for one click. Does the page get exactly one, at that button? When
something changed, does it get none? Is the reported result true?

## Hypothesis

Yes to all three.

## Method

`tests/browser/extension/run-visual-buttons.mjs`, in real Chrome, on one synthetic page that counts what it receives. The click
goes through `guardedAct` and Phase 1's page agent. The page describes only the one element, by a word of our own list.

## Environment

Workstation 3, Windows 11, Chrome 159, Node 26.13.1. 2026-12-25. **The computer was busy with other work,** so the parts ran one
after another, and the times are not a benchmark.

## Expected result

One click for each approved, unchanged button. None otherwise.

## Actual result — measured

| | |
|---|---|
| looks and refusals, with no click on the page | 15 of 15 |
| a page's button that greys out / does nothing | one click: `CONFIRMED` / `NOT_CONFIRMED` |
| a drawn button that goes away / does nothing | one click: gone / still there, in the next picture |
| the page scrolled before that next picture | one click: `UNKNOWN` |
| a drawn button, asked to grey out | refused before a picture is taken |
| the same approval sent twice | refused, 21 of 21 |
| a drawn word moved by 1 px, or with one other letter | refused |
| page text in the report, or in what the service worker saw | none |

**The time that is left.** A canvas was redrawn as another word shortly after the press:

| redrawn after | clicked | later by |
|---|---|---|
| 60 ms | yes | 95 ms |
| 110 ms | yes | 1 ms |
| 160 ms, 260 ms | the click had already happened | — |

**Changed after a result was seen:**
- **The first version clicked a button that had been redrawn as *Pay now*,** about 1.3 s after its picture. The full check sat
  between the two. Now the word's pixels are compared at once, and the click follows (ADR-0020, amendment).
- On the demo page the click was refused and reported as "may have been clicked". The word's middle was half a pixel, which
  Chrome's mouse events cannot say. The click now goes to a whole pixel, and the page's refusal is reported as one.

## Conclusion

**ACCEPT** for a development build on local test pages.

## Limits

- **A drawn button that is redrawn in about the last 0.1 s is still clicked.** No script can see that. A page that wants to
  deceive a person could try it.
- One page. Its canvas accepts a click made by an extension. **How many real ones do is UNKNOWN** (ADR-0020 §3).
- "It goes away" is what the next picture shows. It does not prove that the click was the reason.
- On the demo page the label *Cancel* sometimes stays covered, because it is not read as itself. That fails safe. The cause is
  UNKNOWN.
- With four Chromes at once, a capture failed (`CAPTURE_FAILED`) and nothing was clicked.
- Chrome's test switch allowed the capture. No person has made this click yet.

## Reproducibility

```
(cd apps/extension && PHASE2_VISUAL=1 npm run build)
node tests/browser/extension/run-visual-buttons.mjs --at-once=1
node tests/browser/extension/demo-visual-look.mjs   # a person does it
```
