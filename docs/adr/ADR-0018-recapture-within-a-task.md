---
id: ADR-0018
title: "When a frame may be taken again within one task, and what makes a frame unusable"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it
owner: pratibimb-architect
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-23
amends_on_approval: "docs/architecture/capture-policy.md (the trigger table gains two person-initiated rows)"
related_adr: ["ADR-0005", "ADR-0007", "ADR-0009", "ADR-0010", "ADR-0016", "ADR-0020"]
related_invariants: ["INV-14", "INV-24"]
---

# ADR-0018 — Recapture within a task

> **STATUS: PROPOSED.** ADR-0009 and ADR-0010 stay in force. **This approves no autonomous capture**:
> no timer, no polling, no retry loop, no safety net.

## 1. Context

- **FACT.** The policy in one line: *"A frame is taken only when a person has just asked for one, and
  never otherwise."*
- **FACT.** A grant covers one document until navigation or tab close. `ticketFor` can mint more than one
  handle under one grant, and `run-stream-re1.mjs` recorded several captures per toolbar click.
- **FACT.** `canvas` repaints cause no DOM mutation, so the structural signal cannot see them (ADR-0010).
- **Problem.** An action on a visual target needs a fresh frame, and the policy does not say which acts
  of a person, other than the toolbar click, count as asking.

## 2. Decision

### 2.1 Four person-initiated triggers

| Trigger | Frame |
|---|---|
| Toolbar invocation | as today |
| **Start** of a task in the side panel, with a live grant | one |
| **Look again** in the side panel | one |
| **Approval** of one visual action (ADR-0020) | one, immediately before the action |

Each is one press by a person and gives at most one frame. A refused capture is reported, not retried.

### 2.2 What makes a frame unusable

Any structural change, scroll, resize or zoom since the capture; a new `documentId`; loss of the grant;
or a newer frame. An unusable frame is dropped, plans made from it are refused, and the panel offers
**Look again**.

### 2.3 At approval time

The new frame must contain the target with the same recognised label, within ADR-0005's existing
tolerance (centre shift ≤ 2 CSS px, IoU ≥ 0.8). Otherwise **nothing is clicked** and the approval is
spent.

## 3. UNKNOWN, to be measured first

Whether the grant still mints a handle when the press happens in the side panel rather than on the
toolbar. If it does not, **Look again** asks for a toolbar click. No permission is widened to avoid that.

## 4. Alternatives

| Option | Verdict |
|---|---|
| One frame per toolbar click | Rejected: forces a toolbar click before every visual action, for no privacy gain |
| Recapture on change | Rejected: autonomous capture, which ADR-0010 forbids |
| Act on the older frame | Rejected: violates INV-14 |

## 5. Security and privacy

More frames may exist per task, each inside the perception realm and each closed after masking. No
permission, network source or storage is added.

## 6. Tests required

- No capture occurs without one of the four triggers, including across a long idle period.
- Each condition in §2.2 makes the frame unusable and refuses the plan.
- A target that moved, changed label or disappeared is not clicked.
- Navigation removes the grant, and **Look again** then refuses.

## 7. Rollback

Remove the two new triggers. Capture returns to the toolbar invocation alone.
