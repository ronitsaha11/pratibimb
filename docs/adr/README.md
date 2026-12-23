# Architecture Decision Record Index — PratiBimb

> Every deviation from `docs/dossier/PratiBimb-Engineering-Dossier-v4.0.pdf` becomes an ADR
> **before** it becomes code. Not a comment. Not a commit message. An ADR.
>
> Template: `agentos/templates/decision_record.md`
> Location: `docs/adr/ADR-NNNN-slug.md`

---

## Recorded ADRs

**Count: 6 approved/accepted (ADR-0001, 0002, 0009, 0010, 0013, 0014), 1 partially approved (ADR-0012), 8 proposed (ADR-0003–0008, 0011, 0015), and 8 Phase 2 records approved by the merge that adds them (ADR-0016–0023).**

| ID | Title | Status | Date | Supersedes |
|---|---|---|---|---|
| [ADR-0001](ADR-0001-wasm-csp-and-connect-src.md) | WebAssembly CSP directive and the `connect-src` provenance pin | **APPROVED 2026-09-10 — implemented, G1–G7 recorded in §12** | 2026-09-10 | — |
| [ADR-0002](ADR-0002-t1-capture-format-policy.md) | QG-03b-2c — T1 Capture Format Policy (explicit PNG only) | **APPROVED 2026-09-11 by ronitsaha11 (merge of PR #41, `27d71e3`); implemented in PR #41** | 2026-09-11 | — |
| [ADR-0003](ADR-0003-detector-artifact-packaging.md) | Detector artifact packaging and runtime identity | **PROPOSED — not approved, not implemented** | 2026-09-12 | — |
| [ADR-0004](ADR-0004-wa-source-authorisation-and-item11-bar.md) | W-A source authorisation (D5) and the item-11 acceptance bar (D2) | **PROPOSED — both decisions PENDING the owner** | 2026-09-12 | — |
| [ADR-0005](ADR-0005-action-freshness-validation.md) | VALIDATE + REFRESH — the action-freshness boundary | **PROPOSED — implemented; the two numeric tolerances PENDING the owner** | 2026-09-12 | — |
| [ADR-0006](ADR-0006-act-browser-action-executor.md) | ACT - the browser-action executor (click only; VALIDATE-gated) | **PROPOSED - implemented; the confirmation-tier screen PENDING the owner** | 2026-09-12 | - |
| [ADR-0007](ADR-0007-hit-test-agreement-and-verify-result.md) | HIT-TEST AGREEMENT and VERIFY RESULT | **PROPOSED — implemented; the IoU tolerance PENDING the owner. Depends on ADR-0006 / PR #60** | 2026-09-13 | — |
| [ADR-0008](ADR-0008-execution-gate-dispatch-permit.md) | The execution gate: single-use dispatch permits (closes ADR-0007 §8) | **PROPOSED - implemented; permit lifetime UNRESOLVED (owner)** | 2026-09-13 | - |
| [ADR-0009](ADR-0009-gesture-authorised-capture.md) | Gesture-authorised capture: replacing `tabs.captureVisibleTab` in the product path, so a page's pixels never reach the service worker | **APPROVED 2026-09-24 (ronitsaha11) - constitution §5 amended; experimentally verified human-in-the-loop by M4/M5; NOT a readiness claim** | 2026-09-24 | - |
| [ADR-0010](ADR-0010-change-signal-under-explicit-capture.md) | The change policy under explicit capture: narrowing constitution §6 to the structural signal, under the capture architecture approved in ADR-0009 | **APPROVED 2026-09-24 (ronitsaha11) — Option B, narrow. Structural signal IN FORCE; visual dHash polling DEFERRED; full-frame safety net WITHDRAWN FROM v1. Constitution §5, §6 and §7 amended. Does not reopen ADR-0009. Not approval for autonomous capture** | 2026-09-24 | — |
| [ADR-0011](ADR-0011-text-region-detector-contract.md) | A detector-only text-region contract: `TextRegionDetector`, fail-closed `TextFinding`, and the adoption boundary for TR-01 / TR-02 (M9) | **PROPOSED — OWNER DECISION REQUIRED. Not implemented; constitution §3/§8 amendment drafted, not applied; product visual-only PII protection NOT VERIFIED** | 2026-09-30 | — |
| [ADR-0012](ADR-0012-production-frame-handoff.md) | Production frame handoff: the QG-04 artifact, its admissible verification state, the single egress authority and the structure-only fallback (M11) | **PARTIALLY APPROVED (M12, §16): taxonomy, VERIFIED-only, manifest v1.2, multipart approved; origin and authentication deliberately unconfigured. Enforcement implemented (M12). B2 and B5 undecided. Production frame egress BLOCKED; no frame leaves the client** | 2026-10-01 | — |
| [ADR-0013](ADR-0013-extension-pages-csp-v2.md) | Extension-pages CSP v2: every fetch directive closed by default; the product pinned to the reasoner endpoint (M13) | **ACCEPTED 2026-10-01 (owner-directed, M13 brief) — implemented; amends ADR-0001 §7 (v1 → v2). F-M13-1 (top-level navigation, outside CSP) OPEN** | 2026-10-01 | ADR-0001 §7 (amends) |
| [ADR-0014](ADR-0014-panel-consent-with-masked-preview.md) | Just-in-time, one-time consent in the extension's side panel, with a masked local preview (M19) | **ACCEPTED 2026-10-23 (owner-directed, M19 brief) — implemented; local consent UI only; no TTL added (ADR-0008 §5 untouched); masks beyond a validated mobile's last two digits NOT adopted** | 2026-10-23 | — |
| [ADR-0015](ADR-0015-phase-1-local-structure-only-architecture.md) | Phase 1 architecture: local perception, structure-only handoff, local loopback reasoner; vision-language reasoning deferred to Phase 2 (M23.3) | **PROPOSED — AWAITING OWNER APPROVAL.** Records the owner's phased direction (M23.2), the source-traced Phase 1 architecture, and (M23.6) the owner-selected OD-P and OD-R (DOM-only Phase 1; implementation not authorised); supersedes and amends nothing; authorises no implementation, Phase 2 work or frame egress | 2026-11-03 | — |
| [ADR-0016](ADR-0016-phase-2-scope-and-visual-build.md) | Phase 2 scope, and a third build kind that keeps visual capability out of the Phase 1 product | **PROPOSED — approved by the merge that adds it; not implemented.** T1 stays BLOCKED (B-07). Enables no frame egress | 2026-12-23 | — |
| [ADR-0017](ADR-0017-on-device-ocr-and-the-vault-route.md) | On-device text recognition: where it runs, how text reaches the vault, and when recovered text counts as a leak | **PROPOSED — approved by the merge that adds it; not implemented.** Direction decided by co-owner slazyverse, 2026-12-23. Amends `visual-only-text-policy.md`. Adopts no model | 2026-12-23 | — |
| [ADR-0018](ADR-0018-recapture-within-a-task.md) | When a frame may be taken again within one task, and what makes a frame unusable | **PROPOSED — approved by the merge that adds it; not implemented.** Amends `capture-policy.md`. **Not approval for autonomous capture** | 2026-12-23 | — |
| [ADR-0019](ADR-0019-mask-by-default.md) | Mask by default: an outgoing frame starts fully covered and only proven regions are revealed | **PROPOSED — approved by the merge that adds it; not implemented.** Manifest v1.3 drafted, applied with its code | 2026-12-23 | — |
| [ADR-0020](ADR-0020-visual-targets-from-recognised-text.md) | Visual targets from recognised text | **PROPOSED — approved by the merge that adds it; not implemented.** Not a `UIElementDetector`; B-07 unchanged | 2026-12-23 | — |
| [ADR-0021](ADR-0021-phase-2-action-grammar.md) | The Phase 2 action grammar | **PROPOSED — approved by the merge that adds it; not implemented.** Nothing outside the frozen allowlist; `zoom_request` deferred | 2026-12-23 | — |
| [ADR-0022](ADR-0022-local-vision-planner-runtime.md) | The vision planner on llama.cpp behind a validating loopback service | **PROPOSED — approved by the merge that adds it; not implemented.** Amends constitution §5 for Phase 2 local use. Adopts no model; **B-03 stays BLOCKED** | 2026-12-23 | — |
| [ADR-0023](ADR-0023-egress-interception-method.md) | Invariant E mechanism 2: early CDP attachment plus an independent collector (B-02-2) | **PROPOSED — approved by the merge that adds it; not implemented.** **B-02 stays OPEN** | 2026-12-23 | — |
| [ADR-0024](ADR-0024-read-back-verification-of-a-covered-frame.md) | Read-back verification of a frame covered by default | **PROPOSED — an owner approves it explicitly before any frame is sent.** Built, not wired, refused by egress | 2026-12-24 | — |
| [ADR-0025](ADR-0025-names-by-exception.md) | Names by exception: page text leaves only if every word is ordinary | **PROPOSED — an owner approves it before it is wired** | 2026-12-24 | — |

> **ADR-0001 covers issues #17 and #5 in one decision**, because S-02a-2a-4 measured that
> the CSP directive and the `connect-src` egress pin live in the same manifest and constrain
> each other. It is a decision *package*: evidence, options, consequences, rollback and
> seven verification gates.
>
> **Approved at the architectural decision level and implemented.** Gate results are in
> §12.1; raw evidence in `artifacts/adr/ADR-0001/`. Approval of the decision was explicitly
> **not** approval to weaken any gate: the `privacy-security-engineer` veto stands beyond the
> G6 CSP-diff sign-off, **QG-04 remains UNSIGNED**, **B-02 remains OPEN**, and **Firefox on
> Linux remains UNKNOWN**.

---

## ADR candidates — decisions that should be recorded before implementation proceeds

These are decisions the dossier either makes implicitly, defers, or leaves to us. Each
should become an ADR, and several are **blocking**.

| # | Candidate | Why it needs an ADR | Blocking? |
|---|---|---|---|
| **C-01** | Adopt dossier v4.0 as the frozen implementation baseline, and define the amendment procedure | Establishes that the dossier governs and how it may be changed. Everything else rests on this. | **Yes** |
| **C-02** | Version control and reproducibility policy | The workspace is not a git repository. Pinning, ADR history and release reproducibility all assume one. | **Yes** |
| **C-03** | AgentOS adoption scope — which parts of Raptor's Way are adopted, adapted, or rejected, and the rule that AgentOS never enters the PratiBimb runtime | The framework's own validator is machine-bound and its runtime is a heuristic simulator; adopting it wholesale would be adopting a claim we have disproved | **Yes** |
| **C-04** | WebGPU/WASM backend policy, pending S-01/S-02 | If the adapter is null in extension contexts, the entire performance story changes. The policy must be written before the result arrives, so it is not written to fit the result. | **Yes** |
| **C-05** | `UIElementDetector` fallback ranking and the week-3 trigger for implementation B | B starts in week three *regardless* — that is a scheduling commitment that will be under pressure, and it should be a recorded decision rather than a good intention | **Yes** |
| **C-06** | Model licence verification procedure and the definition of "verified" | The v2.0 AGPL defect happened once already. The procedure that prevents a recurrence should be explicit. | **Yes** |
| **C-07** | Payload pin construction — the exact byte layout of the single immutable artifact, and the hash algorithm | Invariant E rests on this being unambiguous. Two components must agree on the artifact byte-for-byte. | **Yes** |
| **C-08** | Vault lifetime and destruction triggers, precisely defined (what counts as "session end"; what counts as a "tab change") | The dossier states the policy; the edge cases decide whether it holds | Yes |
| **C-09** | Confidentiality entity list — the v1 contents of the GLiNER config, and who may change it | It is configuration by design, which means it can drift without review unless ownership is stated | No |
| **C-10** | Server session store — in-process dictionary, and the explicit non-adoption of Redis in v1 | Recording the *deferral* prevents it being re-litigated in week five under pressure | No |
| **C-11** | Synthetic data generator design and the ground-truth format | It is the foundation of three of the five scored metrics, and it is built in week one | Yes |
| **C-12** | Demonstration script and the origin-crossing rehearsal rule | The rule that no sequence may depend on a value surviving an origin change is easy to violate accidentally during rehearsal | No |

---

## Amendment procedure (proposed in C-01)

1. Anyone may propose a deviation. It is written as a draft ADR.
2. `pratibimb-architect` assesses constitution impact and scope impact.
3. The owning specialist reviewer(s) assess technical impact.
4. `privacy-security-engineer` has a standing veto if the trust boundary is touched.
5. **The human architect approves or rejects.** No agent approves its own ADR.
6. On approval: `docs/architecture/constitution.md` is updated, this index is updated, and the ADR
   is recorded in `docs/adr/`.
