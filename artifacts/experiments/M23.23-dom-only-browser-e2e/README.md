---
id: M23.23-dom-only-browser-e2e
title: "M23.23 — human-operated browser E2E test of the DOM-only Phase 1 product (PR #95's gate)"
status: RUN STOPPED after D3 on a stop condition (an unexplained click on #submit) — GATE NOT PASSED. Procedure APPROVED (2026-11-09); run authorised 2026-11-09
date: "2026-11-09"
label: FACT (operator observations and named DevTools reads, on W1); INFERENCE and UNKNOWN marked
classification: BROWSER E2E VERIFICATION — no code change. No capture, T1, TR-01, OCR, model asset or inference session in any browser context. The only model load and inference are the pinned reasoner model's, in llama-server outside the browser, as the product does
workstation: 1
---

# M23.23 — browser E2E test of the DOM-only product

> **What it is:** the first human-operated run of a complete DOM-only task in a real browser.
> - It runs on the M23.21 product build (`56afa8b`), in Chrome for Testing 153.0.8010.12 on W1.
> - It covers the privacy, consent, action-validation, result-verification, turn-budget, fail-closed and network paths.
> - **It is PR #95's browser E2E gate** (M23.22).
>
> **What it is not:** product acceptance, a reliability or cross-machine claim, an approval of ADR-0015 or GOV-01, or any authorisation of Phase 2, FR-01 or detector work. B-07 stays BLOCKED.

**Files:**
- `procedure-APPROVED.md` (approved by the owner 2026-11-09; SHA-256 `b99514a97dbd6e50316e393c5e0b828ad36b49d5a66c371c6e4236f2264a7da3`, 31,150 bytes, LF line endings): the approved procedure.
  - It was frozen from the reviewed draft `procedure-OWNER-REVIEW-DRAFT.md` (SHA-256 `b9993304b7c583ee5106e84522ae00cc05937779fb9ef5c6613873d278cbe6ce`); only its status metadata differs (lines 1, 3, 9 and 300). Sections A–H and the §7 gate are unchanged.
  - **Checking the hash after a Windows checkout** (where `core.autocrlf` may write CRLF): `tr -d '\r' < procedure-APPROVED.md | sha256sum`.
- `decision.md`: the verdict.
- `logs/w1-m23-23-e2e-record.json`: the value-free record.

## Hypothesis

On the `56afa8b` product build, a person can complete the synthetic task. The client:
- verifies the declared click as `CONFIRMED`;
- asks for consent before every restore;
- restores and clicks nothing on Deny;
- refuses stale targets and never confirms a failed postcondition;
- labels the fallback planner and still asks for consent;
- keeps a 3-turn panel budget, with at most one reasoner request per turn;
- sends only structure-only JSON to `127.0.0.1:8995`;
- **loads nothing model-related in any browser context:** no capture path, T1, TR-01 or OCR; no `.onnx`, `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js` or `.gguf`; no inference session.

**The only model in the run** is the pinned Qwen2.5-0.5B-Instruct Q4_K_M. `llama-server` loads it outside the browser, after the launcher's pin checks, and it is reached only through the JSON endpoint.

## Environment

| Item | Value | Label |
|---|---|---|
| Checkout | `fix/m23-21-product-reliability` at `56afa8befa7371b62bd7fd3994ae5d40437cf2b7`; clean apart from the two untracked M20 records; `stash@{0}` present — at the start and at the end | FACT |
| Build | the product build of `56afa8b`: 9 of 9 against `artifacts/experiments/M23.21-product-reliability/logs/expected-product-build.sha256` at 16:46, 20:16 and 21:13 IST; inspection exit 0, `problems: []` | FACT |
| Browser | Chrome for Testing 153.0.8010.12, a new profile `pratibimb-m23-23-profile-20261109T194901` (created 19:49 IST), kept | FACT (operator) |
| Reasoner | outside the browser: `npm run reasoner`, started 16:46 IST. Model and runtime pin checks passed; `llama-server` loaded the pinned model (2,504 ms); `/health` as stated; model server `401` without its key. Stopped 21:12 IST | FACT |
| Fixture | `tests/browser/demo/server.mjs` on 8975, started 16:47 IST: `/fixture/` and `/declared/` returned 200. Stopped 21:12 IST | FACT |

## Expected result

The gate in the procedure's §7: every listed row in the state it requires, and no stop condition.

## Actual result

**The run stopped after D3** on the stop condition "any action the operator did not expect and cannot explain". The full per-row record is in `logs/w1-m23-23-e2e-record.json`.

| Section | Result (FACT: operator observations, with Claude's reads of the reasoner log) |
|---|---|
| §1 | all preconditions met |
| A | A1–A4 PASS; A5 RECORDED (the Chrome for Testing banner and the standard Incognito notice only); A6 RECORDED (not seen) |
| B | B1–B7 PASS, including `Ctrl+Shift+Y` |
| C | **C3 PASS: turn 1 `clicked #submit → CONFIRMED`.** The outcome, `COMPLETED_AS_DECLARED`, is recorded separately: turn 2 was the model's `done`. C2, C4, C6–C9 PASS; C10 DONE. **C5 FAIL** as written. **C0 NOT VERIFIED** (Preserve log not confirmed before C1). C1 BLOCKED (its exact line was to be read at E3) |
| D | D2, D3 PASS. **D1 FAIL:** 3 click events, against 1 expected. D4 BLOCKED |
| E | E1, E2 PASS; E3, E4 BLOCKED |
| F | F1–F3 PASS: budget 3, 2 turns, 1 confirmed action (turns − 1, as the rule requires for `COMPLETED_AS_DECLARED`), turns `t1`/`t2`, 2 `POST`s for 2 turns. F4 NOT APPLICABLE; F5 BLOCKED; F6 DONE |
| G | G1–G5 BLOCKED |
| H | H1–H5 BLOCKED. Reasoner log at shutdown: 1 `GET /health`, 2 `POST`s, no `OPTIONS`, no tripwire refusals |

**D1 chronology (operator):**
1. After B2 and before the task, the operator clicked **Submit application** once by hand. The confirm field was empty, so the fixture took its no-match path and the button stayed enabled.
2. The task made its single click.
3. **One further click event is unaccounted for.**

**What static analysis shows (Claude):** the product dispatches exactly one click event per act, through one path only (`host-lib/page-surface-dom.ts:212–224`). Only turn 1 acted.

**C3's validity (INFERENCE):** the fixture disables `#submit` only after the consent-gated restore supplies the matching value (`application.html:91–96`). So turn 1's `CONFIRMED` came from the task's click. The task did not, however, start from an untouched page.

**C5 (INFERENCE):** resource timing lists only http(s) loads. The check therefore cannot show `chrome-extension://` loads, including a packaged `.onnx` or `.wasm`. The prohibition is instead supported by:
- C7: `perceptionBoot: null` and `ports.perception: []`. `ensurePerception` is the only path that would fetch the `.wasm` or create a session, and it sets `perceptionBoot`.
- C6: no `tr01-worker.js` thread.

## Known limitations

- One machine (W1), one operator, one browser version, synthetic loopback pages, one run.
- **The 5-turn ceiling is not exercised in a browser.** Its evidence is the unit tests the procedure names.
- **G4 cannot be induced** without manipulation, so it may be NOT RUN.
- **Model behaviour after turn 1** (`done`, a repeated plan, or a refusal) is the model's. The gate depends only on turn 1's client-verified click.
- `tiers_fired: ["T0","T2"]` in the handoff names sanitization as `T2`. That is not the dossier's OCR tier.

## Conclusion

**GATE NOT PASSED.** These rows fail the gate:
- **a stop condition fired:** an unexplained click on `#submit` after D3;
- **D1 FAIL;**
- **C5 FAIL** as written;
- **C0 NOT VERIFIED;**
- **15 rows BLOCKED.**

**The run did establish, on W1 in Chrome for Testing 153.0.8010.12, with the `56afa8b` build:**
- the identity and toolbar rows (A1–A4, B1–B7), including `Ctrl+Shift+Y`;
- one DOM-only task whose first-turn click was client-verified `CONFIRMED`;
- consent before the restore, with a masked preview;
- a 3-turn budget, with at most one model request per turn;
- no capture, T1, TR-01, OCR or browser-side inference session (C4, C6–C9).

**What it did not establish:** the Deny path, the stale-target refusal, the invalid-target refusal, the failed postcondition, the fallback planner, and the network and privacy observations. All of those rows are BLOCKED.

**Services:** stopped at 21:12 IST. Ports 8975, 8977 and 8995 are free, and the reasoner's state file is gone. The profile is kept.

**M23.23 STATUS: RUN STOPPED — GATE NOT PASSED.** PR #95 stays a draft. What follows is the owner's decision.
