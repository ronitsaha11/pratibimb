---
id: P2-MS02c-decision
verdict: ACCEPT
date: 2026-12-24
decided_by: Phase 2 technical lead, against the privacy-security-engineer and browser-engineer contracts (author-applied)
---

# P2-MS02c decision — ACCEPT

| Question | Answer |
|---|---|
| Does recognised text reach the vault without the service worker seeing it? | **Yes**, in Chrome 159 |
| Would the recorders have noticed a leak? | **Yes.** The control was seen by both |
| Can the capability be misused? | Not in the seven ways tried |
| What may now be built? | `STORE`, as ADR-0017 §2.3 describes it, with these cases as its tests |
