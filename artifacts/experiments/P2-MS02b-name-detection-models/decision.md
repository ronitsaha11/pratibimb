---
id: P2-MS02b-decision
verdict: CONDITIONAL
date: 2026-12-24
decided_by: Phase 2 technical lead, against the ml-engineer and evaluation-qa-engineer contracts (author-applied)
---

# P2-MS02b decision — CONDITIONAL

| Question | Answer |
|---|---|
| Which candidate goes to QG-03? | **MeridianPII Hindi v2**, by the rule fixed before scoring |
| Is it enough alone? | **No.** 88.8% of held-out names; the mark was 98% |
| Does it meet the "useful layer" mark? | **No**, by 1.2 points. It goes forward only as a layer over masking by default |
| Is it adopted? | **No.** QG-03, four browser cells and an ADR are still needed: it is not the pinned default |

**Constraint for later work.** No design may treat "the model found no name" as proof that there is none.
