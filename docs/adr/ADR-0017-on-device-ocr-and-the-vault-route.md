---
id: ADR-0017
title: "On-device text recognition: where it runs, how text reaches the vault, and when recovered text counts as a leak"
version: 1.0
status: PROPOSED — direction decided by the co-owner slazyverse on 2026-12-23 (§0); in force on the merge of the pull request that adds it
owner: pratibimb-architect
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-24
amends_on_approval: "docs/perception/visual-only-text-policy.md (its 'no OCR' rule, for the two uses in §2 only)"
related_adr: ["ADR-0011", "ADR-0012", "ADR-0014", "ADR-0016", "ADR-0019"]
related_invariants: ["INV-04", "INV-05", "INV-06", "INV-10", "INV-21", "INV-22", "INV-23", "INV-25"]
related_gates: ["QG-03", "QG-04"]
---

# ADR-0017 — On-device OCR and the vault route

> **STATUS: PROPOSED.** This allows a text-recognising model on the device for two named uses. It adopts
> no model: adoption needs QG-03. It lets no recognised text leave the device.

## 0. The direction, as decided

On 2026-12-23 the co-owner slazyverse approved this proposal: on-device OCR for exactly two uses,
*"First to check masked images for leaks, and then to fill forms from scanned cards. No readable text
would leave the device."*

This changes a v1 policy Ronit Saha directed on 2026-09-25 (`visual-only-text-policy.md`). It is recorded
as slazyverse's decision, not as Ronit's.

## 1. Context

- **FACT.** The frozen verifier needs a full-frame re-read of the encoded bytes, D2 and D3 over the
  recovered text, and a vault check. ADR-0012 B2 records that nothing can produce `VERIFIED` without an
  admissible `OCRProvider`.
- **FACT.** The current policy masks image text unread, and says *"no OCR"* and *"no plaintext visual
  text crossing any realm"*.
- **FACT.** The vault is in the content script. Pixels are in the offscreen document (ADR-0009).
- **FACT.** `apps/extension/host-lib/value-release.ts` already carries text from the offscreen document
  to the content script without putting it in a message the service worker receives. The worker routes a
  nonce; the content script asks; the text returns as a **reply**. `askVault` uses it today.
- **FACT.** `classify()` destroys and rebuilds the vault on every observation, so a value read from an
  image would be lost at the next step.

## 2. Decision

### 2.1 Two uses, and no third

| Use | Input | Output |
|---|---|---|
| **Verification** | the decoded, already masked, outgoing WebP | pass or fail, class, box, reason code |
| **Extraction** | the raw frame, before masking, in the perception realm | a vault entry and its reference |

`TextRegionDetector` and the unread-region rule stay in force. Text that is not read, or not read with
confidence, is masked exactly as today.

### 2.2 Where it runs

A dedicated worker created by the offscreen document, as TR-01's is. Text passes from that worker to the
offscreen document, and from there to the content script only through the existing capability route.

### 2.3 One new capability payload: `STORE`

`STORE { entries: [{ text, pii_class, box, frame_id }] }`, answered with references and classes only.

It inherits every existing rule of the route: bound to tab, frame, document and target; expiring; spent
on the first presentation, successful or not. A document has one origin, so the document binding is also
an origin binding.

### 2.4 Lifetime

- Image-derived entries survive `classify()` **within one task on one document**, and nothing longer.
- They are destroyed at task end, cancellation or failure; on navigation, reload or tab close; and when
  the person switches tab.
- **FACT.** No tab-switch listener exists in `apps/extension` today, although INV-06 requires
  destruction on tab change. Adding one is part of this decision.
- The worker and the offscreen document drop recognised text as soon as `STORE` or the check is answered.
- CRITICAL values (OTP, payment card) receive no reference and need confirmation for every use.

### 2.5 What must never carry recognised text

Ordinary messages, logs, errors, the ledger, the manifest, the run record, storage and evidence files.

**Limits, stated:** JavaScript strings cannot be reliably erased, so lifetime is minimised rather than
guaranteed. The contents of the browser's own crash reports are outside our control.

### 2.6 When recovered text counts as a leak

**FACT.** `containsSecret` folds `0/O`, `1/l/I` and `5/S`. Run on 2026-12-23 with synthetic values, it
does not match a single wrong digit, `Rarnesh` for `Ramesh`, `B` for `8`, or a first name on its own.

These **starting values** apply to the verifier. They are tuned on a development split and frozen before
the held-out split is read.

| Class | Normalisation | A leak when |
|---|---|---|
| Phone, Aadhaar, account, card | digits only | ≤ 1 digit differs (≤ 2 at 13 digits or more), or 6 consecutive digits match |
| PAN, IFSC, GSTIN, vehicle | `0/O`, `1/I/L`, `5/S`, `8/B`, `2/Z`, `6/G` equal | ≤ 1 character differs |
| Email, UPI | case and spacing ignored | ≤ 1 character differs before `@` |
| Name | case ignored; `rn`→`m`, `vv`→`w` | any word of 4 or more letters within 1 edit; shorter words exactly |
| Date of birth | one date form | same date |
| Address | case and punctuation ignored | PIN code matches, or 2 distinctive words match |

Our own mask labels are excluded. Two figures are reported: planted leaks missed, which must be 0, and
clean frames wrongly blocked. If they conflict, more wrong blocks are accepted.

The literal check on model output (INV-10) keeps its present rule. Widening it is a separate change.

## 3. Alternatives

| Option | Verdict |
|---|---|
| Keep the no-OCR policy | Rejected: `VERIFIED` stays unreachable and frame egress stays blocked |
| Verification only | Rejected by the decision in §0 |
| A second vault beside the pixels | Rejected: two places hold secrets, two lifetimes to prove |
| Compare keyed hashes across realms | Rejected: cannot express near matches, and the private route exists |
| Send text through the service worker | Rejected: breaks the M2 boundary |

## 4. Model

Candidate: `PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx` @ `3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b`,
7.8 MB, card licence Apache-2.0. It is adopted only through `agentos/workflows/model-adoption.md`.

**Update, 2026-12-24.** The route of §2.3 works in Chrome 159 (`P2-MS02c`, ACCEPT). The recogniser read
177 of 180 card-style lines exactly at 14 px and above, with boxes given, and the limits of §2.6 recognised
300 of 300 surviving values with 0.2% false accusations (`P2-MS02d`, ACCEPT). No browser cell is filled.

**Added rule.** An extracted value must pass its class validator before it is stored, which refuses most
misreadings, and the person confirms it before its first use, because the validator cannot catch them all:
one misread PAN of four still passed as a PAN. ADR-0014 shows only a masked preview, which is not enough to
spot a wrong character. **How the person checks the value is not decided here.**

**Update, 2026-12-26 (P2-MS07d).** `STORE` is built in the visual build. An entry is a class and a value, and nothing else: no box
and no frame id cross, because nothing needs them. Every line is read from two crops, and a value counts only when both agree.
On 48 held-out made-up cards 163 of 176 values were kept, and none was wrong. How the person checks a value is decided below.

**Decided by the co-owner slazyverse, 2026-12-26 (P2-MS07e): the person checks a value in the form.** One press fills one field,
through Phase 1's binder. The value then stands beside the card, where the person can compare every character, and says yes or
no. *No* empties the field. Until every filled field is answered, the extension clicks nothing on the page, so it never sends a
value that nobody compared. The panel never shows a value, which keeps ADR-0014 as it is.

**What that means:** the page can read a value as soon as it is in the field, before the person has compared it. The page
already holds the picture of the card.

## 5. Tests required

- `STORE` stores nothing after: reuse, expiry, wrong tab, wrong frame, wrong document, document change
  midway, and cancellation midway.
- The service worker's recorded traffic contains no recognised text.
- The vault is empty after every event in §2.4, and an entry survives one `classify()` in a task.
- A value from one origin never fills a field on another.
- Each row of §2.6 has matches, near misses and lookalikes.
- OCR error, timeout and malformed output each mask or block.

## 6. Rollback

Remove the `STORE` payload and the recogniser. Image text returns to being masked unread, and frame
egress returns to being impossible.
