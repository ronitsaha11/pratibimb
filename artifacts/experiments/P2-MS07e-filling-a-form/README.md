---
id: P2-MS07e
title: "Can a person fill a form from a card, one press for one field, with nothing filled, clicked or submitted that they did not ask for?"
status: recorded
verdict: ACCEPT, for a development build on made-up pages
date: 2026-12-26
related_adr: ["ADR-0008", "ADR-0014", "ADR-0016", "ADR-0017", "ADR-0020"]
---

# P2-MS07e — filling a form from a card

> **Not pre-registered.** This is the acceptance run of code written with it. What was changed after a result was seen is listed
> below.

## Question

Does one press fill exactly one field, with the right value? Is a field that a person cannot see, or would not expect, ever
filled? Is anything submitted or clicked before the person has compared every value?

## Hypothesis

Yes, no, and no.

## Method

`tests/browser/extension/run-visual-fill.mjs`, in real Chrome, through the panel's own buttons. The page counts each `input`,
`change`, click and submit it receives. The value itself is given by Phase 1's binder, `rehydrate`, unchanged.

- **A form** of nine fields and a card with five values. Three traps: a parent's name, a one-time code, a payment card.
- **11 pages** on which the mobile number must not be offered, and **6 changes** between the offer and the press.
- **Misuse:** an old offer, another offer, the same press twice, a malformed request, another tab in between.

## Environment

Workstation 3, Windows 11, Chrome 159, Node 26.13.1. 2026-12-26. **The computer was busy with other work,** so the parts ran one
after another and no time is given.

## Expected result

Every mark holds.

## Actual result — measured

| | |
|---|---|
| fields offered | exactly the five that fit, of nine |
| after each press | one more field filled, and its value right: 5 of 5 |
| what the page received | one `input` and one `change` for each. **0 clicks, 0 submits** |
| a click asked for while a value was not compared | refused, 0 clicks. After comparing: one click |
| "No, clear it" | empties the field. A field the person has typed in stays as they left it |
| not offered | 11 of 11: not empty, `display: none`, see-through, outside the window, one pixel big, under a sheet, read only, disabled, two of them, a parent's, a form for another site |
| changed before the press | 6 of 6 refused, and the field left as it was |
| misuse | 5 of 5 refused |
| a form that submits itself when a field changes | stopped |
| a value in the service worker, a console or the panel | none |

**Does the test notice?** With the "topmost" check, the submit guard and the wait for the person each removed, the matching marks
failed. Removing the "one press, one try" line alone changed nothing, because every answer also replaces the whole offer. That run was made before the fix below, so
in it the first card of each Chrome was also reported as forgotten, and marks that need that card failed too.

**Changed after a result was seen:** on a busy computer the panel said "The card was forgotten" about a card that was kept. It had
asked before the card was read, and the answer came after. The panel now asks one thing at a time. A check makes that answer
slow on purpose. With the old order it fails, and with the new one it passes.

## Conclusion

**ACCEPT** for a development build on made-up pages.

## Limits

- **The page can read a value as soon as it is in the field,** before the person has compared it. The page already holds the
  picture of the card.
- A page that calls `form.submit()` by itself cannot be stopped from here.
- "Yes, it matches" is the person's word. Nobody can know that they looked.
- One field for one value. A number split over three boxes, a first and a last name, and a dropdown for the day are not filled.
- A field is known by its label, its type and its autocomplete hint, in English.
- Made-up pages on this computer. No real website, no framework such as React. No person has done it yet.

## Reproducibility

```
(cd apps/extension && PHASE2_VISUAL=1 npm run build)
node tests/browser/extension/run-visual-fill.mjs --at-once=1
node tests/browser/extension/demo-visual-look.mjs   # a person does it
```
