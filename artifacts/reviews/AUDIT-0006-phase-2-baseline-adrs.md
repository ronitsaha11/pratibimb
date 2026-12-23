---
id: AUDIT-0006
title: "AgentOS review of the Phase 2 baseline records, ADR-0016 to ADR-0023"
date: 2026-12-23
branch: docs/adr-0016-0023-phase-2-baseline
base: 498d8419e78fac39ac8362b99d41f43f282c1288
status: recorded
---

# AUDIT-0006 — Phase 2 baseline records

> A review against the contracts in `agentos/agents/`, applied by the author of the records.
> **Not a transcript of independent agents, and not an independent review.** `agentos/agents/README.md`
> rule 5 stands: a human approves, by merging. No reviewer here approves its own ADR.

## Scope and method

Documentation only. No model, browser, service or extension build was run. Claims about the code were
checked in source at the base commit, and three were also executed (below).

## Findings raised and fixed before commit

| # | Reviewer | Severity | Finding | Resolution |
|---|---|---|---|---|
| 1 | privacy-security | MAJOR | ADR-0019 revealed an element's box, which can contain `::before` / `::after` text no detector checked | only the text node's own rectangles are revealed (§2.1) |
| 2 | privacy-security | MAJOR | a background image can lie behind a safe label | added to condition 5, with a test |
| 3 | privacy-security | MAJOR | ADR-0017 bounded the vault's lifetime but not the copies in the worker and offscreen document | dropped as soon as the call is answered (§2.4) |
| 4 | privacy-security | MINOR | the reveal rules could be read as replacing the verifier; a web font can draw other glyphs | stated that they do not (§2.1) |
| 5 | ml-engineer | MAJOR | nothing said the D3 model choice is still open, although the likely candidates differ from the pinned default | listed as not decided (ADR-0016 §2.1) |
| 6 | performance | MAJOR | the 200 MB owner gate and the 362.0 MiB verifier measurement conflict, and no record said so | listed as not decided (ADR-0016 §2.1) |
| 7 | architect | MAJOR | manifest v1.2 refuses unknown fields, so ADR-0019 and ADR-0020 cannot ship on it | v1.3 defined (ADR-0019 §4) |
| 8 | integration-release | MAJOR | hosted CI cannot build the extension, so B-02 cannot close there yet | recorded (ADR-0016 §5, ADR-0023 §4) |

## Verdicts

| Reviewer | Verdict | Basis |
|---|---|---|
| `pratibimb-architect` | `CONDITIONAL_PASS` | every deviation has an ADR; condition: human approval by merge |
| `privacy-security-engineer` | `CONDITIONAL_PASS` | no invariant is weakened; frame egress stays impossible; condition: the tests each record names exist before its code ships |
| `browser-engineer` | `CONDITIONAL_PASS` | condition: ADR-0018 §3 is measured before *Look again* is built |
| `ml-engineer` | `PASS` on the records only | no model adopted; every candidate is marked UNKNOWN |
| `evaluation-qa-engineer` | `CONDITIONAL_PASS` | condition: development and held-out splits exist before ADR-0017 §2.6 is tuned |
| `performance-engineer` | `CONDITIONAL_PASS` | condition: the verifier budget is decided from a measurement |
| `integration-release-engineer` | `CONDITIONAL_PASS` | condition: CI can build the extension before B-02 closes |

`residual_leakage`: **NOT MEASURED.** No gate is signed by this review.

## Claims executed, not only read

Synthetic values, Node, `packages/privacy` built from the base commit:

| Call | Result |
|---|---|
| `containsSecret("9OOOOOOOO2", "9000000002")` | `true` |
| `containsSecret("9000000082", "9000000002")` | `false` |
| `containsSecret("Rarnesh Kumar", "Ramesh Kumar")` | `false` |
| `containsSecret("Ramesh", "Ramesh Kumar")` | `false` |
| `containsSecret("ABCPE12B4F", "ABCPE1284F")` | `false` |

Published size and SHA-256 of the two Qwen3-VL files were read from the model host's listing. The files
were **not** downloaded, so the hashes are not yet verified against bytes.
