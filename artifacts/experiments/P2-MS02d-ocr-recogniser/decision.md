---
id: P2-MS02d-decision
verdict: ACCEPT
date: 2026-12-24
decided_by: Phase 2 technical lead, against the ml-engineer and evaluation-qa-engineer contracts (author-applied)
---

# P2-MS02d decision — ACCEPT

| Question | Answer |
|---|---|
| Does the recogniser read card-style lines? | **Yes**, 98.3% exactly at 14 px and above, with the boxes given |
| Do ADR-0017's starting limits hold? | **Yes.** 300 of 300 survivors recognised, 0.2% false accusations |
| Does it fit the memory gate? | It uses 42 MB alone. The detector's share, at 1920 px, is still to be measured |
| Is it adopted? | **No.** QG-03 and the four browser cells are still needed |
| What must later work respect? | An extracted value is confirmed by the person before use: one misread PAN of four still passed as a PAN |
