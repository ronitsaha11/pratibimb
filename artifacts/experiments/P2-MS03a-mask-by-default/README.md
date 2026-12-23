---
id: P2-MS03a
title: "Mask by default: is any planted private value left in a covered frame?"
status: recorded
verdict: ACCEPT
date: 2026-12-24
related_adr: ["ADR-0019"]
---

# P2-MS03a — mask by default

> **Not pre-registered.** This is the acceptance test of code written with it, against the test list of
> ADR-0019 §6. The page set and the harness changed while the code was being built, as recorded below.

## Question

If a frame starts fully covered and only proven labels are uncovered, is any private value left in it?

## Hypothesis

None is left, on every kind of content in ADR-0019 §2.2, at every display scale.

## Method

`tests/browser/privacy/run-default-mask.mjs`, in real Chrome, with the code that would ship.

- **Twelve synthetic pages.** The first holds every row of ADR-0019 §2.2. The others each add one way for a
  value to reach a label: `::after`, a shadow, a reflection, an animation, a style sheet change between the
  two readings, a pop-up's backdrop and others.
- **The oracle is a colour.** Everything private is painted in one magenta, and nothing else is. A single
  magenta pixel after covering is a leak, whatever our own rectangles say. The raw frame must contain it.
- **Eight scales**, 1 to 3. They stand for display density and zoom together, which is what
  `devicePixelRatio` reports. Browser zoom itself was not driven.
- **Four sabotage runs**, each removing one protection. Each must leak.

## Environment

Workstation 3, Windows 11, Chrome 159.0.8154.113 headless, Node 26.13.1. 2026-12-24.

## Expected result

96 of 96 clean, and 4 of 4 sabotage runs leaking.

## Actual result — measured

| | |
|---|---|
| page runs with no private pixel, before and after WebP | **96 of 96** |
| page runs showing exactly the expected labels | 88 of 88, and 8 of 8 on the page checked more loosely |
| sabotage runs that leaked | **4 of 4** (145 to 999 pixels) |
| page text in the reading | none |
| covered pixels not exactly the fill before encoding | 0 |
| largest decoded deviation from the fill, 8 px or more from a label | 5 levels, tolerance 8 |
| time to read a page | 11.2 ms at worst, on small test pages |
| share of the full page revealed | 2.1 to 2.2% |

## What the first runs showed

- **A false alarm.** Up to 75 magenta-like pixels were left. All were in the word *Next*, from the smoothed
  edges of the browser's own link colour. The page now gives links the ordinary text colour.
- **A wrong allowance.** The check allowed the codec to smear 4 px, as at the edge of a mask. Labels smear up
  to 7 px, because WebP transforms colour in blocks that cover 8. The allowance became 8 px, and the check
  also requires every covered pixel to be exactly the fill *before* encoding. Three scales were added after
  that change: 1.1, 1.75 and 3.

**Update, the same day.** P2-MS11a showed that 8 px was still too tight for coloured labels. It is now 16 px, one
block of the codec. All 96 runs pass again, with at most 2 levels of deviation (`logs/run-2-bleed-16.json`).

## Conclusion

**ACCEPT** as the default cover of ADR-0019, **not wired and with no path out of the client.**

## Limits

- **It shows very little.** 73 listed English words, and nothing at all on a page with one unmeasurable
  thing. What that costs the planner is UNKNOWN.
- Chrome only. **Firefox was not run.**
- Written pages, not real sites. How often real sites are unmeasurable is UNKNOWN.
- Not covered: text drawn by generated scroll markers and scroll buttons, and a web font whose glyphs differ
  from the text. The second is the verifier's task (ADR-0019 §2.1).
- The two readings and the capture are not one instant. Something that moves away and back between them is
  not seen.
- Closed shadow roots were handed to the reader by the page, standing in for the extension API.

## Reproducibility

```
npm ci
node tests/browser/privacy/run-default-mask.mjs --out=artifacts/experiments/P2-MS03a-mask-by-default/logs/run.json   # about 15 seconds
```
