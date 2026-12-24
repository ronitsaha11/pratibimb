---
id: M23.23-r2-dom-only-browser-e2e
title: "M23.23 revision 2 — human-operated browser E2E test of the DOM-only Phase 1 product (PR #95's gate)"
status: GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION
date: "2026-11-09 to 2026-11-10 (run 2)"
label: FACT (operator observations and named DevTools reads, on W1); INFERENCE and UNKNOWN marked
classification: BROWSER E2E VERIFICATION — no code change. No capture, T1, TR-01, OCR, model asset, ORT runtime boot or inference session in any browser context. The only model load and inference are the pinned reasoner model's, in llama-server outside the browser
workstation: 1
---

# M23.23 revision 2 — browser E2E test of the DOM-only product

> **GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION.** The owner approved the procedure on 2026-11-09 and authorised its execution. Run 2 stopped before C1 when the reasoner and the fixture server terminated (an infrastructure interruption); C1 is BLOCKED. See `decision.md`.
>
> **What it is:** a second attempt at PR #95's browser E2E gate, under a revised procedure.
> - **Run 1** (`M23.23-dom-only-browser-e2e/`, procedure `procedure-APPROVED.md`, SHA-256 `b99514a9…a7da3`) ended **GATE NOT PASSED**. Its record is unchanged and is not superseded.
> - **Revision 2 adds what the forensic investigation found missing:**
>   - attribution of the extension's own clicks (C10b);
>   - a direct read of the offscreen document's ORT state (C5a and C5c);
>   - Network monitoring for model assets (C5b);
>   - proof that the Network capture is unbroken (C0 and H0);
>   - operator conduct rules on the fixture pages;
>   - a corrected model-boundary statement that names the manual-only `ortSmoke()` path.
>
> **What it is not:** product acceptance, a reliability or cross-machine claim, an approval of ADR-0015 or GOV-01, or any authorisation of Phase 2, FR-01 or detector work. B-07 stays BLOCKED.

**Files:**
- `procedure-APPROVED.md`: **the approved, frozen procedure.** SHA-256 `7f5f9b3278eb51c674e38e403e274f2a89ac21eb7200f72b05e9ff92e1cf204f`, 46,581 bytes, LF line endings.
- `procedure-r2-DRAFT.md`: the reviewed draft it was approved from, kept unchanged as the approval source. SHA-256 `a399b00acf587784af655135afd53681864fba6d9595ad822e2d04fbad0f7aa0`. The frozen text differs only in its status and file-name metadata (title, status line, the approvals note, and §6's file name).
- `r2-change-matrix-and-review.md` and the `procedure-*.diff` files: the review package.
- `decision.md`: the verdict, once the run has happened.
- `logs/w1-m23-23-r2-e2e-record.json`: the value-free record template.

## Hypothesis

On the `56afa8b` product build, a person can complete the synthetic task **without touching any fixture control**. The client:
- verifies the declared click as `CONFIRMED`;
- dispatches exactly the clicks it records (C10b), with every click on the page accounted for (D1);
- asks for consent before every restore;
- restores and clicks nothing on Deny;
- refuses stale targets and never confirms a failed postcondition;
- labels the fallback planner and still asks for consent;
- keeps a 3-turn panel budget, with at most one reasoner request per turn;
- sends only structure-only JSON to `127.0.0.1:8995`;
- never boots the ORT runtime, creates a session, or loads a model asset in any browser context.

## Environment (filled in at run time)

| Item | Value | Label |
|---|---|---|
| Checkout | `fix/m23-21-product-reliability` at `56afa8befa7371b62bd7fd3994ae5d40437cf2b7`; clean apart from the two untracked M20 records | `<FACT at run time>` |
| Build | 9 of 9 against `artifacts/experiments/M23.21-product-reliability/logs/expected-product-build.sha256`; inspection `problems: []` | `<FACT at run time>` |
| Browser | Chrome for Testing `<version>`, a new profile `pratibimb-m23-23-r2-profile-<timestamp>`, kept | `<FACT at run time>` |
| Reasoner | outside the browser: pin checks passed; `llama-server` loaded the pinned model; `/health` as stated; `401` without its key | `<FACT at run time>` |
| Fixture | `tests/browser/demo/server.mjs` on 8975 | `<FACT at run time>` |

## Expected result

The gate in the procedure's §7.

## Actual result

**Run 2: GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION.**
- §1 steps 1–6 passed. The operator launched Chrome for Testing with the profile `pratibimb-m23-23-r2-profile-20261110T014646` at 01:46 IST on 2026-11-10.
- Before C1, the reasoner and the fixture server terminated. They were found gone at 02:34 IST; the reasoner had exited before G5, which is a stop condition.
- C1 was attempted after that: the fixture tab showed `ERR_CONNECTION_REFUSED`, and Read this page gave `NO_DOCUMENT_CONNECTION`. C1 is **BLOCKED**, and every later row is BLOCKED.
- Operator-reported row states (2026-11-11, not itemised): A1–A4, B1–B7 and C5a PASS; A5 and A6 RECORDED; C0 DONE (reported as PASS). No prohibited model or runtime asset was observed in the checks performed before the stop; C5b is not graded, because its window did not complete. §1 steps 8–9 and the operator's role were not reported.
- No task was started, so no click, consent, reasoner request or model load in the browser took place in this run.

## Known limitations

- **Scope:** one machine (W1), one operator, one browser version, synthetic loopback pages, one run.
- **The 5-turn ceiling** is not exercised in a browser. Its evidence is the unit tests.
- **G4 cannot be induced.**
- **C10b attributes only the extension's own dispatches.** It cannot identify the physical source of any other click event.
- **C5a and C5c read three ORT properties** (`numThreads`, `wasmBinary`, `wasmPaths`). A boot attempt sets `numThreads` before it fetches the `.wasm`; a successful install also sets the other two (FACT, from the source). ORT's library starts with `env.wasm` as `{}` (FACT, from its source); C5a's first reading checks that in the browser.
- **Residual limitation:** a boot attempt that stopped while compiling the inline WebAssembly probe, before it set `numThreads`, leaves nothing C5a, C5b or C5c can see. Only `ORT_SMOKE` can start one; no product bundle sends it and the procedure forbids it.
- **C10b's `e6Clicks` is a structural constant** (0 in a product build), not a measurement.
- **C10b selects its tab by an exact parsed-URL match** (`http:`, `127.0.0.1`, `8975`, `/fixture/`) and audits only if exactly one tab matches; a tab on `/fixture` without the trailing slash is not counted (B2 opens `/fixture/`).
- **H0 depends on C0's `c0InstanceId` binding** in the service worker's Console. If the worker restarts in between, the binding is lost and H0 fails as unverifiable, even if the offscreen document is unchanged (fail closed).
- **The Network panel's settings are reported by the operator.** The positive control is what proves they let extension-origin requests through: without a visible `manifest.json` request, C0 fails.
- **`T2` in `tiers_fired`** names sanitization, not the dossier's OCR tier.

## Conclusion

Run 2 says nothing about the product's behaviour: it stopped before the first task, because the services it depends on were ended by an infrastructure interruption (INFERENCE: a restart of the Claude session that hosted their terminals). The gate is **not passed**, and PR #95 stays a draft. A further run would be run 3, under the same frozen procedure, on the owner's decision.

**M23.23-r2 STATUS: GATE NOT PASSED — STOPPED BY INFRASTRUCTURE INTERRUPTION.**
