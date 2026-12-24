---
id: M23.23-r3-dom-only-browser-e2e
title: "M23.23 revision 3 — human-operated browser E2E test of the DOM-only Phase 1 product (PR #95's gate), run 3"
status: GATE NOT PASSED — INCOMPLETE, NO ROW RESULTS RECORDED
date: "2026-12-24 (run 3)"
label: FACT unless marked INFERENCE or UNKNOWN
classification: BROWSER E2E VERIFICATION — no code change
workstation: 1
---

# M23.23 revision 3 — browser E2E test of the DOM-only product, run 3

> **GATE NOT PASSED — INCOMPLETE.** The setup (§1) was recorded. No result was recorded for any row from A1 to H5, so this run cannot be used as evidence for the gate. See `decision.md`.

**What it was for:** PR #95's browser gate, on the integrated baseline `1b412a7970ccd6e80ed87a713f11b303f4063883`.

**Files:**
- `procedure-APPROVED.md`: the approved, frozen procedure. SHA-256 `08190555e399414266f37a4bba74192fef64c21f1341610ea5d32f68e8735583`, 48,785 bytes. Unchanged by the run.
- `procedure-r3-DRAFT.md`, `owner-review.md` and the `procedure-*.diff` files: the review package. `owner-review.md` describes the state before the run.
- `run-authorisation.md`: the source of the go-ahead.
- `logs/expected-product-build.sha256`: the nine approved hashes.
- `logs/w1-m23-23-r3-e2e-record.json`: the record, closed as incomplete.
- `decision.md`: the verdict, and what a new run needs.

## Environment

| Item | Value |
|---|---|
| Checkout | `feature/m23-dom-only-phase-1` at `1b412a7`, tree `aadf4a16a838fc1a7ec179a560eb679afcfb9f4b` |
| Build | 9 of 9 hashes; inspection `problems: []` |
| Browser | Chrome for Testing 153.0.8010.12; new profile `pratibimb-m23-23-r3-profile-20261224T065425`, kept |
| Services | reasoner started 06:50 and fixture server 06:51, in standalone terminal windows; pin checks, `/health` and `401` as stated (operator-reported) |

## Expected result

The gate in the procedure's §7.

## Actual result

| Part | State |
|---|---|
| §1 steps 1–4 | **PASS**, checked by command at 06:24 |
| §1 steps 5–9 | **PASS**, operator-reported at 06:56, with the running services, the browser version and the profile checked first |
| A1 to H5, all 52 rows | **NOT REPORTED**. At least C0, C7 and F2 were attempted: five screenshots from the run show them |
| §5 shutdown | not recorded when it happened. Found complete at 22:22, with the profile kept |

## Known limitations

- **UNKNOWN: which other rows were attempted, and with what result.** File times suggest that the browser was in use between 07:04 and 08:01, and that the reasoner stopped at about 07:44 (INFERENCE).
- **The screenshots are described, not graded.** They were not approved as evidence, they cover few rows, and none was reported at its row. `decision.md` lists what each one shows.
- **The closure was written after the run,** from what was already recorded and from read-only checks. No observation was added from memory.

## Conclusion

Run 3 does not show whether the product meets the gate. PR #95 stays a draft.

**M23.23-r3 RUN 3 STATUS: GATE NOT PASSED — INCOMPLETE.**
