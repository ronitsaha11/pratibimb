---
id: P2-MS07b
title: "Can the visual build find a button, and refuse one that is not the same any more?"
status: recorded
verdict: ACCEPT, for a development build that does not click
date: 2026-12-24
related_adr: ["ADR-0016", "ADR-0018", "ADR-0019", "ADR-0020"]
---

# P2-MS07b — finding a button

> **Not pre-registered.** This is the acceptance run of code written with it. What was changed after a result was seen is listed
> below.

## Question

Does the build offer exactly the real buttons of a page, also those only drawn on a canvas? And when one thing changes before
the click, does it refuse?

## Hypothesis

Yes to both.

## Method

`tests/browser/extension/run-visual-buttons.mjs`, in real Chrome, on one synthetic page.

- **Finding.** A word of our action list that the verified picture shows, on a control. Or a line TR-01 finds in a canvas or an
  image, whose whole text is a word of that list, with nothing of the page over it. Choosing is local. No planner is asked.
- **Checking.** A person's choice takes one new picture (ADR-0018). The word must be the same, within 2 px and 0.8 IoU, on the
  very same element, with no change of the page's structure since. The choice works once.

## Environment

Workstation 3, Windows 11, Chrome 159, Node 26.13.1. 2026-12-24. One window size, display scale 1.

## Expected result

Four buttons offered, every change refused, and no click on the page.

## Actual result — measured

| | |
|---|---|
| offered | *Home*, *Next* from the page, and *Submit*, *Cancel* from the canvas, in 11 of 11 looks |
| left out | a disabled *Save*, a bold *Help*, a *Confirm* laid over an empty canvas, *Submlt*, *Submit form*, a name, a number |
| nothing changed | the same button, 2 of 2 |
| drawn 12 px further; scrolled; moved by a style sheet | `MOVED` |
| drawn with another word, or none | `GONE` |
| replaced by an identical twin; disabled | `PAGE_CHANGED` |
| under a see-through sheet, still readable | `ANOTHER_ELEMENT` |
| under a notice | the whole picture is blocked |
| the same choice sent twice | `UNKNOWN_BUTTON`, 11 of 11 |
| clicks the page received | **0** |
| drawn text in the report, or in what the service worker saw | none |
| time for the drawings | about 0.5 s, and 1.1 s the first time |

**Changed after a result was seen:**
- The see-through sheet was refused with another code than the run expected. The refusal was right, and the expectation was
  corrected.
- The first "covered" case proved nothing: its word was not readable, so it was never a candidate. The run now also checks
  why each word is left out, and the case is a word that is readable.
- The panel's list and the numbers in its picture did not agree. They do now, and the run presses the panel's own buttons.

## Conclusion

**ACCEPT** for a development build. **It does not click.** Steps 5 and 6 of ADR-0020 §2.4, the permit and the check of the
result, are not built.

## Limits

- One page, one font, large clear text. This is no measure of how often TR-01 finds a drawn button on real pages.
- A page on which no label can be shown has a blocked picture, and so no buttons. That includes a page that is one canvas.
- English action words only. No icons, no rotated text.
- A page whose structure changes all the time, such as one with a clock, is always refused. ADR-0018 §2.2 asks for that.
- Whether a canvas accepts a click made by an extension is still UNKNOWN (ADR-0020 §3).
- Chrome's test switch allowed the capture.

## Reproducibility

```
(cd apps/extension && PHASE2_VISUAL=1 npm run build)
node tests/browser/extension/run-visual-buttons.mjs
```
