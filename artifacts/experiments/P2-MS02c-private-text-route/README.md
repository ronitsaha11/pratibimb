---
id: P2-MS02c
title: "Can recognised text reach the page's vault in real Chrome without the service worker, or anything else, seeing it?"
status: recorded
verdict: ACCEPT
date: 2026-12-24
related_adr: ["ADR-0017 §2.2 to §2.5"]
related_invariants: ["INV-04", "INV-05", "INV-07", "INV-21"]
---

# P2-MS02c — the private route for recognised text

> **The cases and marks below were committed before the first run.**

## Question

ADR-0017 adds a `STORE` payload to the existing one-use capability. In a real browser, does the text go
from a worker, through the offscreen document, into the content script's vault, and nowhere else?

## Hypothesis

Yes. A reply to `chrome.runtime.sendMessage` goes to its sender only, so the service worker sees a nonce
and a field name.

## Method

A **throwaway extension** holds only this path. The real one cannot be built here without the TR-01 file.
It bundles the product's own `value-release.ts` and `Vault`, unchanged. A dedicated worker stands in for
OCR and produces three synthetic values.

It is loaded into Chrome in a temporary profile. These are recorded for the whole run: every message the
**service worker** receives and every reply it gets; every message a second **extension page** receives;
everything the **web page** itself can see; extension **storage**; and every **console** line. All are
searched for each value, exactly and under the product's own `containsSecret`.

| Case | Expected |
|---|---|
| store, 20 times | three entries in the vault, references and classes returned |
| **control: the same text sent as an ordinary message** | the recorders **must** see it, or they prove nothing |
| the same nonce twice | second refused, nothing more stored |
| expired nonce | nothing stored |
| wrong field name | nothing stored |
| nonce delivered to another tab | nothing stored |
| nonce delivered to a frame in the same tab | nothing stored |
| page reloaded between arming and delivery | nothing stored |
| cancelled between arming and delivery | nothing stored |

## Marks, fixed in advance

| # | Mark |
|---|---|
| R1 | none of the three values appears in any recording, across every case but the control |
| R2 | the control is seen by both the service worker's and the extension page's recorder |
| R3 | 20 of 20 stores put all three values in the vault, and the replies carry none of them |
| R4 | all seven misuse cases store nothing |
| R5 | p95 ≤ 50 ms from arming to the vault's answer |

**ACCEPT** if all hold. **REJECT** if R1 fails. If R2 fails, the run is **INCONCLUSIVE**.

## Expected result

ACCEPT.

## Environment

Workstation 3, Windows 11, Chrome 159.0.8154.113 headless, temporary profile, Node 26.13.1. 2026-12-24. The
registered text is commit `99b0305`.

## Actual result — measured

| # | Mark | Result | |
|---|---|---|---|
| R1 | no value in any recording | **0 values** in the service worker's traffic, the second extension page, the web page, storage and the console | met |
| R2 | the control is seen | all 3 values, by both recorders | met |
| R3 | 20 of 20 stores | 20 of 20. 60 entries, all three values held, replies carry references only | met |
| R4 | seven misuse cases store nothing | 7 of 7, each refused with its own code | met, **in the second run** |
| R5 | p95 ≤ 50 ms | 1.1 ms | met |

## The first run failed R4 through a fault in the harness

It is kept as `logs/run-1-harness-defect.json`. After a reload the embedded frame has a new id, and the
harness asked for the old one, so its count was not a number. Every refusal in that run was already correct.

Looking into it showed a worse fault: **the check could have passed wrongly.** It counted before the reload
and after, and a reload empties the vault, so three values stored afterwards would still have looked like
"no more than before". The count is now taken just before the delivery under test, a vault that cannot be
read is an error, and a last step proves the counter notices a real store. No case, value or mark changed.

## Conclusion

**ACCEPT.** The `STORE` payload of ADR-0017 §2.3 works in real Chrome over the existing capability. The text
is seen by its worker, the offscreen document and the one content script it is bound to, and nowhere else.

## Limits

- A throwaway extension, not the product. It uses the product's own capability and vault code.
- It shows what Chrome *delivers*. It cannot show what remains in memory after a value is dropped.
- Destruction on tab switch (ADR-0017 §2.4) is pull request #100, and is not tested here.
- One Chrome version, headless. **Firefox was not tried.**

## Reproducibility

```
npm ci && npm run typecheck
node artifacts/experiments/P2-MS02c-private-text-route/harness/run.mjs     # about ten seconds
```
