---
id: P2-MS02a-decision
verdict: ACCEPT
date: 2026-12-24
decided_by: Phase 2 technical lead, against the ml-engineer, performance-engineer and privacy-security-engineer contracts (author-applied)
---

# P2-MS02a decision — ACCEPT

| Question | Answer |
|---|---|
| Does ADR-0022's choice run on an 8 GB GPU? | **Yes.** 4,715 MiB at peak |
| Is every reply usable? | **Yes.** 150 of 150 schema-valid |
| Does it need the image? | For what only pixels show, yes: 20 of 20 against 8 of 20 |
| What must change? | **Ids are drawn on the frame** (ADR-0020), and the service returns only the parsed plan, and **never passes WebP to the model server**, which writes it to disk (ADR-0022) |
| Is the model adopted? | **No.** `ServerPlanner` still needs a benchmark on representative screens |
| Does B-03 close? | **No.** Four of its nine items have evidence |
