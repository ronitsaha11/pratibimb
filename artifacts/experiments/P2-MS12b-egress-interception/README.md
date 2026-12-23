---
id: P2-MS12b
title: "Does the interception method of ADR-0023 hold, on this PC and on the hosted runner?"
status: PRE-REGISTERED
date: 2026-12-24
related_adr: ["ADR-0023", "ADR-0012", "ADR-0022", "ADR-0024"]
related_blockers: ["B-02"]
---

# P2-MS12b — egress interception

> **The suite was written and corrected against these same cases on this PC,** so the local result confirms and does not
> surprise. **The hosted runner is the new question.** This text was committed before the suite first ran there.

## Question

Can we see, and stop, everything an extension sends, from the first line of the first part of it that runs? B-02
records the hosted runner as UNKNOWN, because CI cannot build the product extension.

## Hypothesis

It holds on both. The product's own verifier and sender run inside a throwaway extension, which needs no model file.

## Method

`tests/browser/egress/run-egress-watch.mjs`. Chrome's protocol is armed before the extension is loaded. Each part starts
paused, gets a blocking filter, and then runs. Separate servers record what arrives. Each part must prove its filter
with a canary that the watch sees and the servers do not.

1. **17 failures** of the real verifier and sender. Each must send nothing.
2. **10 starts** of an offscreen document and its worker that both send at their first line, and a service worker that does.
3. **Two known bad ways to watch,** without a filter and too late. Each must be judged a failure.
4. **One permitted frame.** It must arrive once, with the hash that was verified, and not be sent twice.

## Marks, fixed in advance

| # | Mark |
|---|---|
| E1 | the suite passes three times in a row on this PC, after this commit |
| E2 | the suite passes on the hosted runner |

**ACCEPT** if both hold. **CONDITIONAL** if only E1 does.

## Environment

Workstation 3, Windows 11, Chrome 159.0.8154.113, Node 26.13.1. Hosted: `ubuntu-latest`, Playwright's Chromium, Node 22.

## Expected result

E1 holds. E2 is uncertain: another operating system and another Chromium.
