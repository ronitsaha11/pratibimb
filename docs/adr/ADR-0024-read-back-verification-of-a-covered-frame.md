---
id: ADR-0024
title: "Read-back verification: how steps 2 to 6 of the frozen verifier run on a frame that is covered by default"
version: 1.0
status: PROPOSED — it interprets a frozen sequence, so an owner approves it explicitly before any frame is sent
owner: privacy-security-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-24
modified: 2026-12-24
related_adr: ["ADR-0012", "ADR-0017", "ADR-0019", "ADR-0023"]
related_invariants: ["Invariant E", "INV-01 to INV-03", "INV-21", "INV-23"]
---

# ADR-0024 — Read-back verification of a covered frame

## 1. Context

- **FACT.** The frozen sequence asks for a *"full-frame OCR"* re-read of the encoded bytes, D2 and D3 over the
  result, a vault check, a 12 px dilation on a survivor and a block after three failures.
- **FACT.** Full-frame reading needs a text detector to find the lines. A detector that misses a line makes
  the check pass wrongly, and nothing notices.
- **FACT.** Under ADR-0019 every pixel outside the revealed labels is one constant colour, and
  `checkDecodedCover` tests that on every pixel: exactly before encoding, within tolerance after.

## 2. Decision

1. **Read every revealed region, and only those.** The rest of the frame is shown to be constant, and a
   constant holds no text. Together the two cover every pixel, with no detector to trust.
2. **A region stays only if it reads as the label it was revealed for.** Absence of an alarm is not enough.
   Close readings are allowed in proportion to the word, and none for short words.
3. **The PII rules and the vault check run on the same readings,** as the frozen steps 4 and 5 say. The vault
   answers in its own realm, with a boolean and a class.
4. **A survivor is covered, 12 px wider, and the frame is encoded and read again.** A label the wider cover
   touches is dropped whole. After three failures the frame is blocked.
5. **Anything else blocks at once:** an error, a timeout, a malformed answer, a cover that does not hold, a
   destroyed vault, or nothing left to show. A blocked frame is wiped.

What passes is registered as a `ReadBackFrame`. **Egress does not accept it.** Connecting it is a later
decision that also needs B-02 closed.

## 3. Consequences

- A reader that is broken, blind or replaced confirms nothing, so it blocks instead of passing.
- TR-01 is not needed for this check. It stays where it is, and stays needed for reading images (ADR-0017).
- The rule holds **only** for a frame covered by default. Any other frame still needs a full re-read.
- A person whose stored name is close to a listed word loses that label. Over-masking is accepted.

## 4. Alternatives

| Option | Verdict |
|---|---|
| Detector plus full-frame reading | Rejected here: adds a component whose misses are silent. Required again if a frame ever shows unlisted content |
| Alarm only on PII or a vault match | Rejected: a blind reader would pass everything |
| Read the raw frame instead of the encoded bytes | Rejected by the frozen sequence |

## 5. Not decided, and limits

- **D3 is not adopted,** so step 4 is D1 and D2 only. Rule 2 is what covers names meanwhile.
- Text drawn on token labels or target ids, which ADR-0019 §2.3 and ADR-0020 §2.3 allow, needs its own rule
  before either is drawn.
- A glyph trick that draws a word the reader takes for the label is not caught.

## 6. Rollback

Remove the module. Nothing depends on it.
