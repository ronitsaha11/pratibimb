---
id: ADR-0020
title: "Visual targets: how recognised text on a canvas or image becomes something the planner may choose and a person may approve"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it
owner: browser-engineer · privacy-security-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-24
amends_on_approval: "docs/architecture/manifest-schema.md (v1.3 `visual_targets[]`; applied with the code that emits it)"
related_adr: ["ADR-0005", "ADR-0006", "ADR-0007", "ADR-0008", "ADR-0017", "ADR-0018", "ADR-0019"]
related_invariants: ["INV-07", "INV-12", "INV-13", "INV-14", "INV-24"]
related_blockers: ["B-07 (unchanged)"]
---

# ADR-0020 — Visual targets from recognised text

> **STATUS: PROPOSED.** This is **not** a `UIElementDetector` and does not stand in for one. T1 stays
> BLOCKED by B-07. No T1 or T1-v2 output is used or evaluated.

## 1. Context

- **FACT.** Vision-only elements get a synthetic id in `fusion.ts`, but none reaches the handoff, so the
  planner cannot choose one.
- **FACT.** Under ADR-0019 a canvas is fully masked, so the planner cannot read a button drawn on it.
- **FACT.** `MEASURED_SELECTOR` does not include `canvas`, and freshness and the hit test compare a DOM
  selector, role and name.
- **FACT.** A click is dispatched at a CSS point, to whatever `elementFromPoint` reports.

## 2. Decision

### 2.1 From pixels to a candidate

TR-01 box → crop from the raw frame → resize to height 48 → recognised text and confidence.

TR-01 returns axis-aligned line boxes, so several lines arrive as several boxes. Rotated text, low
confidence and unsupported scripts are not candidates and stay masked. The first version covers English
letters and digits.

### 2.2 From a candidate to a target

A candidate becomes a target only when its text matches an entry in a **fixed action word list** in
source: *Submit*, *Next*, *Continue*, *Cancel* and similar.

### 2.3 What the planner receives

```
visual_targets[]: { "id": "v3", "kind": "visual_text", "label": "Submit", "bbox": [x, y, w, h] }
```

`label` is **the list's entry, never the recognised string**. It cannot carry page text. Confidence and
unmatched text are not sent. The planner answers with an `id`. It never supplies coordinates.

**Amendment, 2026-12-24 (P2-MS02a).** Each target's `id` is also **drawn on the frame**, beside its target,
after the fill and before encoding. Without it the model named the right box 12 times of 20; with it, 20 of
20. An id is made up by the client, so it carries nothing from the page. It is drawn only over covered
pixels, never over a revealed label, and the verifier knows it as it knows its own mask labels.

### 2.4 Before a click

1. The id exists in the current frame's target list.
2. A person approves this target, shown highlighted in the panel. **Every** visual click needs this,
   whatever its label says.
3. The new frame of ADR-0018 §2.3 shows the same label in the same place.
4. The topmost element at the point is the same `canvas` or `img`, with a stable reference.
5. A single-use permit is minted (ADR-0008) and one click is dispatched.
6. The declared result is verified (ADR-0007).

Any mismatch, overlay suspicion or unknown refuses. Nothing is retargeted.

**Amendment, 2026-12-25 (P2-MS07c), with the code that does it.**

- **Step 3 for a drawn button is a comparison of pixels, and the click follows at once.** No script can see a canvas being
  redrawn. With the full check in between, a button redrawn as another word was clicked: about 1.3 s had passed. So
  the approved word's own pixels are kept in the offscreen document, compared as soon as the new frame arrives, and that
  frame is dropped and shown to nobody. It is still one frame for one press.
- **Step 6 for a drawn button is the next picture.** A canvas has no state a page could report, so the only result a person can
  declare is that the button goes away. The click ends as "look again", never as confirmed. The next press of **Look again**
  answers it, and answers *unknown* when the page, the view or the reading of the drawing is not comparable.
- **A page's own button may be chosen the same way,** when its whole visible text is the listed word. A link to another site
  is not offered.

**Text that says *Submit* is not evidence of a control.** Steps 2 and 6 are what make acting on it
acceptable.

## 3. Limits

- Clicking only. Typing into a field drawn on a canvas is not supported.
- Icon-only controls are not supported.
- **UNKNOWN:** how many canvas applications accept a synthetic, untrusted pointer event.

## 4. Alternatives

| Option | Verdict |
|---|---|
| Reveal the label's pixels | Rejected: weakens ADR-0019 for text only OCR has read |
| Send the recognised text | Rejected: would send page text past the detectors |
| Let the model return coordinates | Rejected: an unbound point cannot be validated |
| Choose the target locally, with no planner | Kept for unambiguous cases, under the same six steps |

## 5. Security and privacy

A hostile page can draw *Submit* anywhere. It gains a highlighted candidate that a person must approve,
and a click that must land on the same surface. It cannot name a new action, a URL or a coordinate.

## 6. Tests required

- A near-miss label, a name and a phone number drawn on a canvas never appear in the body.
- An unknown id, a stale id and an id from another frame are refused.
- Moved, covered, relabelled and removed targets are not clicked.
- No approval means no click, for every label in the list.

## 7. Rollback

Emit an empty `visual_targets[]`. Visual actions disappear, and DOM actions are unchanged.
