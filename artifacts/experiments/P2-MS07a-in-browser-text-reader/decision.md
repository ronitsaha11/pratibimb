---
id: P2-MS07a-decision
verdict: CONDITIONAL
date: 2026-12-24
decided_by: Phase 2 technical lead, against the ml-engineer and performance-engineer contracts (author-applied)
---

# P2-MS07a decision — CONDITIONAL

| Question | Answer |
|---|---|
| Does it read the same in every browser? | **Yes**, 648 of 648 lines in all four cells |
| Is it fast enough? | On Chrome WebGPU, yes. On WebAssembly it needs 639 to 682 ms against 500 |
| Is it adopted? | **No.** Firefox on Linux is unmeasured, and QG-03 is not claimed |
| What may be built? | The reader's worker, WebAssembly first, WebGPU on Chrome only as a speed-up |
