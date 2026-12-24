# M23.23 — decision record

**Verdict: GATE NOT PASSED.** The run stopped after D3 on a stop condition.

**The procedure:**
- `procedure-APPROVED.md`, approved by the owner on 2026-11-09;
- SHA-256 `b99514a97dbd6e50316e393c5e0b828ad36b49d5a66c371c6e4236f2264a7da3`, 31,150 bytes, LF line endings;
- unchanged at the end of the run.

**The run:** authorised by the owner on 2026-11-09; operated by hand in Chrome for Testing 153.0.8010.12 on W1, with profile `pratibimb-m23-23-profile-20261109T194901`. Services ran 16:46–21:12 IST.

| Gate part (procedure §7) | State |
|---|---|
| §1 preconditions | **PASS**: checkout at `56afa8b`; 9 of 9 hashes; `problems: []`; ports free; pin checks passed; `/health` as stated; `401`; version 153.0.8010.12 |
| A1–A4 / A5, A6 | **PASS** / **RECORDED** (A6: not seen) |
| B1–B7 | **PASS** |
| C3, turn 1 `clicked #submit → CONFIRMED` | **PASS** |
| C task outcome, recorded separately | `COMPLETED_AS_DECLARED`: turn 2 was the model's `done`; 1 confirmed action |
| C0, C10 / C1, C2, C4–C9 | C0 **NOT VERIFIED** (Preserve log not confirmed before C1); C10 **DONE** / C1 **BLOCKED**; C2, C4, C6–C9 **PASS**; **C5 FAIL** as written |
| D1–D4 | **D1 FAIL** (3 click events, against 1 expected); D2, D3 **PASS**; D4 **BLOCKED** |
| E1–E4 | E1, E2 **PASS**; E3, E4 **BLOCKED** |
| F1–F3, F5 / F4 / F6 | F1–F3 **PASS**, F5 **BLOCKED** / **NOT APPLICABLE** / **DONE** |
| G1–G3, G5 / G4 | **BLOCKED** / **BLOCKED** |
| H1–H5 | **BLOCKED** |
| Stop conditions | **fired after D3:** "any action the operator did not expect and cannot explain". There was one unaccounted click event on `#submit`: D1 counted 3, of which one was a manual operator click before the task and one the task's single act. A product double-dispatch cannot be excluded with the procedure's permitted reads |
| **Gate** | **NOT PASSED** |

## For the owner

1. **PR #95 stays a draft.** The gate is not passed.
2. **A new attempt, if you want one,** needs a new authorisation. For example: a new profile, and an operator brief that forbids clicking page controls by hand. A FAIL here is never re-graded.
3. **The unexplained click.** Whether to investigate it, and how, is your decision. This procedure forbids the Console reads that could attribute it, such as the event list's timestamps and coordinates.
4. **C5.** The frozen expectation assumes resource timing lists the extension's own `chrome-extension://` files, and this run indicates it does not (INFERENCE). Whether to correct the procedure for any new run, for example by relying on H1 and C7 for the model-asset prohibition, is yours to decide.
5. **C0.** Whether Preserve log matters for an offscreen document that did not reload is yours to decide. It was not confirmed before C1.
6. **The profile** `pratibimb-m23-23-profile-20261109T194901` is kept until you have reviewed this record.
7. **Committing this record** needs separate authorisation.

## What happened, and who did it

- **Claude:**
  - ran the preflight and the final audit;
  - started and stopped the reasoner and the fixture server in visible Terminal tabs, under the owner's execution authorisation;
  - read the reasoner's log;
  - ran the unit suites;
  - kept this record.
- **Claude did not** launch, control or type into Chrome. The operator did every browser step.
- **Not exercised:** no evidence build; no frame capture, T1, TR-01 or OCR; no model asset or inference session in the browser (C6, C7); no detector evaluation, training or ONNX export; no TEST data.
- **The only inference** was the pinned reasoner model's, in `llama-server` outside the browser: 2 requests, both for the C task.
- **Unchanged:** ADR-0015 stays PROPOSED and GOV-01 pending; FR-01 stays DEFERRED — NOT AUTHORISED; B-07 stays BLOCKED.
- **Nothing was staged, committed or pushed,** and no PR was created or edited.
