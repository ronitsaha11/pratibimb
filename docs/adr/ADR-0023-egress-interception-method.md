---
id: ADR-0023
title: "Invariant E, mechanism 2: request interception by early CDP attachment plus an independent collector (B-02-2)"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it. B-02 stays OPEN until §4 is met
owner: privacy-security-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-23
amends_on_approval: "docs/security/security-invariants.md, Invariant E mechanism 2: how it is implemented, not what it requires"
related_adr: ["ADR-0001", "ADR-0012", "ADR-0013", "ADR-0016"]
related_invariants: ["Invariant E", "INV-01", "INV-02", "INV-22"]
related_blockers: ["B-02", "issue #5"]
evidence: "artifacts/experiments/W1-S01b-playwright-extension-loading/, W1-B02-invariant-e-observation/, W1-B02-1-linux-observation/, M12-qg04-enforcement/"
---

# ADR-0023 — The interception method

> **STATUS: PROPOSED.** The invariant is not weakened: zero requests under every injected failure. This
> records how that is observed, because the original means cannot observe it.

## 1. Context — FACT, from the cited experiments

- Playwright's `context.route()` does not see the offscreen document. It reported success while data
  reached the wire, 6 of 6.
- CDP `Fetch` attached to the offscreen target observes and really blocks.
- Attaching **late** loses the first request: a false pass, 10 of 10.
- `Target.setAutoAttach` with `waitForDebuggerOnStart` closes that race, 10 of 10.
- With `Fetch.enable` missing, CDP reported nothing while the payload arrived, 3 of 3. **Only the
  independent collector caught it.**
- The M12 harness records traffic but does not block it.
- The hosted CI runner is **UNKNOWN**. The Linux evidence is WSL2.

## 2. Decision

Mechanism 2 is **both** of these. Neither is enough alone.

1. **CDP interception.** `setAutoAttach` with `waitForDebuggerOnStart`, armed before the extension can
   create its offscreen document, and applied to the offscreen document, its workers and the service
   worker. `Fetch` is enabled and **blocks**.
2. **An independent collector** that records what arrived, at the permitted endpoint and at a foreign
   origin. It recomputes each body's SHA-256.

Rules:

- **Late attachment is forbidden.**
- If instrumentation cannot be proven active on every target, the run **fails**.
- Each run includes a positive control that must arrive, and a blocked control that must not.
- `context.route()` is never evidence for Invariant E.

## 3. Alternatives

| Option | Verdict |
|---|---|
| Playwright only | Rejected: measured false passes |
| CDP only | Rejected: fails silently when partly configured |
| Collector only | Rejected: proves arrival, but does not block or attribute |
| Move egress out of the offscreen document | Rejected: changes the architecture to suit a tool |

## 4. B-02 closes only when all of these are recorded

- [ ] Every row of the fail-closed matrix gives zero arrivals
- [ ] The start-up race is repeated at least 10 times, including offscreen document re-creation
- [ ] A deliberately half-configured run is caught
- [ ] One permitted send arrives once, and its hash equals the verified hash
- [ ] The suite passes on the hosted CI runner, which first needs the extension to build there
      (ADR-0016 §5)

**B-02 and B-03 close separately.** A correct answer from a model is no evidence about egress.

## 5. Related residual, not decided here

**F-M13-1**, top-level navigation, is outside CSP and stays **OPEN**. The records disagree: an amendment
dated 2026-10-02 in `artifacts/experiments/M12-qg04-enforcement/README.md` says the owner accepted it as
a residual, while `docs/acceptance/owner-decisions.md` (E2) and `README.md` show it undecided. It needs
one written decision before any real frame is sent. Until then, product source must contain no call that
opens a page, and a test must enforce that.

## 6. Rollback

The existing M12 harness remains and can be used alone. B-02 would then stay OPEN, as it is today.
