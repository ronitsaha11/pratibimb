# M23.23 revision 2 — decision record

**GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION.** Run 2 (the first run of revision 2) stopped when the reasoner and the fixture server terminated before C1. C1 is **BLOCKED**, on the owner's instruction, because of that infrastructure interruption. No row is re-graded, and nothing in this run is re-run.

**The procedure:** `procedure-APPROVED.md`, SHA-256 `7f5f9b3278eb51c674e38e403e274f2a89ac21eb7200f72b05e9ff92e1cf204f`, approved by the owner on 2026-11-09 from the reviewed draft `procedure-r2-DRAFT.md` (SHA-256 `a399b00acf587784af655135afd53681864fba6d9595ad822e2d04fbad0f7aa0`). Unchanged.

**Run 1** (`M23.23-dom-only-browser-e2e/`): GATE NOT PASSED. Unchanged, and not superseded.

| Gate part (procedure §7) | State |
|---|---|
| §1 preconditions | steps 1–6 **PASS** (checkout `56afa8b`; 9 of 9 `OK`; `problems: []`; ports free; pin checks passed, `/health` as stated, `401`; fixture server started); step 7 DONE (profile `pratibimb-m23-23-r2-profile-20261110T014646`); steps 8–9 NOT REPORTED |
| A1–A4 / A5, A6 | **PASS** (operator-reported) / **RECORDED** (operator-reported; content not itemised) |
| B1–B7 | **PASS** (operator-reported) |
| C0 / C10 | **DONE** (operator reported PASS; C0 is a setup row, graded DONE under the procedure's result states) / BLOCKED (stop condition) |
| C5a / C5b / C5c | **PASS** (operator-reported) / **not graded:** its window did not complete; no prohibited asset observed in the checks performed / BLOCKED (stop condition) |
| C1 | **BLOCKED:** attempted after both services had terminated; the fixture tab showed `ERR_CONNECTION_REFUSED`, and Read this page gave `NO_DOCUMENT_CONNECTION` |
| C3, turn 1 `clicked #submit → CONFIRMED` | BLOCKED (stop condition): no task was started |
| C task outcome, recorded separately | none: no task was started |
| C10b | BLOCKED (stop condition) |
| C2, C4, C6–C9 | BLOCKED (stop condition) |
| D1 / D2–D4 | BLOCKED (stop condition) / BLOCKED (stop condition) |
| E1–E4 | BLOCKED (stop condition) |
| F1–F6 | BLOCKED (stop condition) |
| G1–G5 | BLOCKED (stop condition) |
| H0 / H1–H5 | BLOCKED (stop condition) / BLOCKED (stop condition) |
| Operator-declared page interactions | none declared |
| Stop conditions | **fired:** "before G5: the reasoner … stopped, exited or refused". The reasoner and the fixture server were found terminated at 02:34 IST on 2026-11-10 |
| **Gate** | **GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION** |

**Why the services stopped (FACT, then INFERENCE):**
- At 02:34 IST no reasoner, `llama-server` or fixture-server process existed, and ports 8975, 8977 and 8995 refused connections.
- `models/.reasoner-state.json` was still present. The launcher deletes it on SIGINT, SIGTERM, SIGBREAK and normal exit (`scripts/reasoner/reasoner.mjs:112–117`), so the launcher ended without those handlers running.
- The Terminal-panel tabs that hosted both services, opened by Claude's session, no longer existed. New `claude.exe` processes started at 02:23:03 and 02:23:42 IST, and the session's context was reloaded.
- **INFERENCE:** the session restarted at about 02:23 IST and destroyed the tabs hosting both services. No log records the exact moment. **Nothing indicates a product defect:** `NO_DOCUMENT_CONNECTION` is the extension refusing a tab that shows a connection error.

**Shutdown (§5):** Chrome closed by the operator; the fixture server had already terminated; `npm run reasoner:stop` reported both pids not running and removed the state file; at 02:39 IST ports 8975, 8977 and 8995 were free and no service process remained; the profile directory is kept.

## For the owner

1. **PR #95 stays a draft.** Its browser E2E gate has not passed.
2. **Operator-reported rows:** A1–A4, B1–B7 and C5a PASS; A5 and A6 RECORDED; C0 DONE. They were reported as row states on 2026-11-11, without itemised observations. §1 steps 8–9 and the operator's role remain NOT REPORTED. None of this changes the verdict.
3. **A further run** would be run 3, under the same frozen procedure, with a new profile and its own record. That needs your decision. To avoid a repeat, the operator would start both services in standalone terminal windows; the procedure only requires "its own terminal".
4. **The profile** is kept until you have reviewed this record.

## Not done

- No code, fixture, test or procedure was changed. Nothing was rebuilt. C1 was not retried, and the run was not resumed.
- ADR-0015 stays PROPOSED and GOV-01 pending; FR-01 stays DEFERRED — NOT AUTHORISED; B-07 stays BLOCKED.
