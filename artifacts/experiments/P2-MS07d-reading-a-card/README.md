---
id: P2-MS07d
title: "Can the visual build read a made-up card into the page's vault, and never keep a wrong value?"
status: PRE-REGISTERED
date: 2026-12-26
related_adr: ["ADR-0016", "ADR-0017", "ADR-0019"]
---

# P2-MS07d — reading a card

> **The reader was tuned on the development cards only.** This text, the marks and the reader were committed before the
> held-out cards were first drawn or read. They have other names, other numbers and another seed.

## Question

On the person's press, are the values of a card on the page read off its picture and kept in the page's vault, over the
private route of ADR-0017 §2.3? Is a wrong value ever kept? Does a value appear anywhere else?

## Hypothesis

Most values are kept, none of them is wrong, and none appears elsewhere.

## Method

`tests/browser/extension/run-visual-card.mjs --set=heldout --n=48`, in real Chrome.

- **Cards:** three made-up layouts, four fonts, six papers, half with a printed pattern, half with noise. Every fourth is
  tilted by 0.9 degrees. They are shown as JPEGs at three qualities and three sizes. Each has traps: a parent's name, an issue
  date, and an order number, an enrolment number, a reference or a payment card.
- **What is kept** cannot be read back out of the vault. A debugger beside the page's own script notes the private reply.
- **Where else it might be:** all that the service worker saw, every console, the panel's text and the extension's storage.
- **How long it lives:** another look, "forget", a card with nothing to read, another tab, and a reload.

## Marks, fixed in advance

| # | Mark |
|---|---|
| K1 | values kept and wrong: **0**. That includes any value of a class the card does not have |
| K2 | values kept and right: at least 85% of all fields |
| K3 | no held-out value in any of the four other places |
| K4 | the vault is empty after "forget", an empty picture, another tab and a reload, and full after another look |
| K5 | a later look covers a word that the card's values make private, and shows it again after "forget" |
| K6 | median time for a card at most 3 s |

**ACCEPT** if all hold. **REJECT** if K3 or K4 fails. Otherwise **CONDITIONAL**.

## Development result

24 cards, 88 fields: 85 kept and right, 0 wrong, 3 not kept. One change was made after the first run: a value printed as
": Ramesh" beside its label lost its colon, and the layout went from 7 of 32 to 29 of 32.

## Expected result

ACCEPT. K1 is the least certain: a phone number, a date and a name have no check digit.

## Environment

Workstation 3, Windows 11, Chrome 159, Node 26.13.1, ONNX Runtime Web 1.29.0 (WASM, one thread).
