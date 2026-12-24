# M23.23 revision 3, run 3 — decision record

**Verdict: GATE NOT PASSED — INCOMPLETE.** The procedure's §7 needs a recorded result for every row, and no row from A1 to H5 has one. That is a failure of the record. It is not a finding about the product.

| Gate part (§7) | State |
|---|---|
| §1 preconditions | **PASS** |
| A, B, C, D, E, F, G, H | **NOT REPORTED**: 52 rows, none with an observation |
| Stop conditions | NOT REPORTED |
| §5 shutdown | not recorded as it happened |
| **Gate** | **NOT PASSED** |

`NOT REPORTED` is not one of the procedure's result states. It means that no result was recorded. `NOT RUN` and `BLOCKED` would both say that a row was not attempted, and some rows were.

## What happened (IST, 2026-12-24)

| Time | Event | Label |
|---|---|---|
| 06:24 | Run authorised. §1 steps 1–4 passed | FACT |
| 06:25 | Steps 5–9 were reported as matched. Nothing they start was running, so the report was not accepted | FACT |
| 06:50–06:54 | The reasoner, the fixture server and Chrome for Testing were started | FACT, from process start times |
| 06:56 | Steps 5–9 were reported again, checked and accepted | FACT |
| 06:58 | Sections A and B were reported as "all matched", with no detail | FACT |
| 06:58:56, 06:59:12 | Chrome for Testing was running, with no extension process. The report was not accepted, and itemised results were asked for | FACT |
| 07:16 | The operator asked for a copy of the procedure. No result was sent after this | FACT |
| 07:18–07:32 | Five screenshots were taken while C0, C7 and F2 were being done | FACT that they exist; INFERENCE that they belong to this run |
| 07:44 | The reasoner stopped | INFERENCE, from its state file's removal |
| 07:04–08:01 | The test profile was written to at 16 different minutes, so the browser was probably in use | INFERENCE, from file times |
| 22:22 | Chrome for Testing closed, all three ports free, state file gone, profile kept | FACT |

## Answers to the review of `537d5fc`

- **Was Chrome already closed at 06:58:56?** No. Chrome for Testing was running, with 10 processes. Only the extension's own process was missing.
- **Why was it missing?** UNKNOWN. The simplest explanation is that sections A and B had not been done yet when they were reported (INFERENCE): the report came about two minutes after the instructions. Only the operator can say.
- **Are there original notes?** No written notes were found. **Five screenshots from the run were found**, outside the repository:

| Time | Row | What it shows | What it does not show |
|---|---|---|---|
| 07:18:50 | C0 | Network panel, with Preserve log **not** ticked | — |
| 07:19:55 | C0 | Preserve log now ticked; the other settings look as required | the `manifest.json` positive control, without which C0 is a FAIL |
| 07:27:03 | C7 | `[]`, `null` and two arrays of 2 | the values in those arrays |
| 07:29:50 | F2 | `3`, `2`, `1`, `COMPLETED_AS_DECLARED`, `[t1, t2]` | — |
| 07:32:00 | reasoner log | 1 `GET /health`, 2 `POST`, all 200 | — |

- **They do not change the verdict.** They leave most rows with nothing. §6 allows screenshots only with the owner's separate approval, and none was reported at its row.
- **They are not committed.** Three show details that the record must not hold: the extension's ID, or the Windows account and computer names. Their SHA-256 values are in the record.
- **If the operator also wrote notes during the run,** they belong here unedited, failures included.

## For the owner

1. **PR #95 stays a draft.** Its gate has not passed.
2. **A new run needs** a new authorisation, a new profile, and its own directory and record. The same frozen procedure can be used: §6 allows another run on the owner's decision.
3. **Record each row as it happens,** with what was observed. "All matched" is not a result.
4. **The profile is kept** until the owner has reviewed this record.

## Not done

- No code, build, fixture, test or procedure was changed. No row was re-run, and no observation was reconstructed.
- ADR-0015 stays PROPOSED and GOV-01 pending; FR-01 stays DEFERRED — NOT AUTHORISED; B-07 stays BLOCKED.
