---
id: P2-MS12b
title: "Does the interception method of ADR-0023 hold, on this PC and on the hosted runner?"
status: recorded
verdict: ACCEPT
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

## Actual result — measured

| # | Mark | Result | |
|---|---|---|---|
| E1 | three passes in a row on this PC, after the commit | **3 of 3**, at 22:48:08, 22:48:24 and 22:48:42 UTC on 2026-12-23 | met |
| E2 | passes on the hosted runner | **4 of 4** runs, Chrome 153.0.8010.12 on Linux | met |

In each of the seven runs: 17 of 17 failures sent nothing, every start was stopped, the one permitted frame arrived once and
unchanged, and both bad ways to watch were judged a failure.

| Hosted run | Commit | Event |
|---|---|---|
| 51457002265 | `a24d127` | pull request |
| 51457611344 | `f03eac2` | pull request |
| 51457924094 | `1e87745` | push to `main` |
| 51458421895 | `d91e14a` | push to `main` |

The first hosted run belongs to a CI run that failed in another job: a unit test's list did not yet name the new sender.
This suite passed in it.

## Conclusion

**ACCEPT, by the registered rule.** The method sees and stops what an extension sends, on this PC and on the hosted runner.

## Limits

- **It watches a throwaway extension** with the product's own verifier and sender, not the product extension. Hosted CI cannot
  build that one, because the TR-01 file is not in the repository.
- The product's visual build has no sender yet. When it gets one, this suite must run on that build too.
- Two Chrome versions, 153 on Linux and 159 on Windows. Firefox was not tried.
- **B-02 is not closed here.** This is evidence for it, and closing it is an owner's decision.

## Reproducibility

```
node tests/browser/egress/run-egress-watch.mjs --out=egress-watch.json
```

The local records are in `logs/`. A hosted run prints its record in the step *Egress interception*, and keeps it as the
artifact `egress-watch`.
