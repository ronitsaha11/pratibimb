---
id: ADR-0016
title: "Phase 2 scope, and a third build kind that keeps visual capability out of the Phase 1 product"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it
owner: pratibimb-architect
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-23
amends: "none. Complements ADR-0015 (PROPOSED), whose §3.5 defers visual work to Phase 2"
related_adr: ["ADR-0009", "ADR-0012", "ADR-0013", "ADR-0015", "ADR-0017 to ADR-0023"]
related_invariants: none weakened
related_blockers: ["B-02", "B-03", "B-07"]
---

# ADR-0016 — Phase 2 scope and the visual build

> **STATUS: PROPOSED.** Merging the pull request that adds this file is the approval. It authorises
> design and implementation work for Phase 2. It enables no frame egress and accepts no Phase 1 gate.

## 1. Context

- **FACT.** `docs/acceptance/phase-2-future-capability-register.md` marks every Phase 2 capability as
  not authorised until a separate decision is recorded. No such decision is in the repository.
- **FACT.** The Phase 2 Playbook v2.0 (19 December 2026) delegates Phase 2 technical decisions to the
  Phase 2 lead, within the frozen security invariants. The Playbook is not a repository document.
- **FACT.** `apps/extension/wxt.config.ts` knows two build kinds: a product, and an evidence build that
  any of five probe flags turns on. Pull request #95 removes capture, `tabCapture` and `activeTab` from
  the product and keeps them in evidence builds.
- **Problem.** Phase 2 needs capture in a build a person uses. Reusing an evidence flag would also bring
  the diagnostic hooks and the wider evidence CSP.

## 2. Decision

### 2.1 Scope

**In scope:** gesture-authorised capture, face detection, text recognition, semantic PII detection,
opaque redaction, the full verifier, frame egress to a loopback service, a local vision-language
planner, and actions on visual targets.

**Not in scope:** Phase 1 acceptance; Firefox release parity; packaging; any evaluation of T1 or T1-v2.

**T1 stays BLOCKED.** B-07 and FR-01 are unchanged. No other component is presented as a replacement
for `UIElementDetector`. While T1 is blocked, Phase 2 is reported as complete *except* T1, never as
complete.

**Not decided here**, and each needs its own record before the work that depends on it:

- which D3 model is adopted. A change from the pinned default needs an ADR (`model-adoption.md`, step 8);
- the memory and time budget of the verifier. M10 set 200 MB as an owner gate, and the M10.8 test
  verifier measured 362.0 MiB and a 1,676.7 ms median on W1;
- F-M13-1 (ADR-0023 §5).

### 2.2 Three build kinds

| Kind | Selected by | Capture | CSP |
|---|---|---|---|
| **product** (Phase 1) | no flag; the default | none | product policy, unchanged |
| **visual** (Phase 2) | `PHASE2_VISUAL=1`, exactly | ADR-0009 route, under ADR-0018 | product policy, with ADR-0022's endpoint |
| **evidence** | the existing probe flags | as today | evidence policy, unchanged |

1. `PHASE2_VISUAL` is **not** part of `EVIDENCE_BUILD`.
2. `PHASE2_VISUAL` together with any probe flag **fails the build**.
3. Any value other than `1` gives the product build.
4. The visual build has its own extension name and its own output directory.
5. Visual code is reached through a build-time alias with an `absent` stub, the pattern the probes
   already use. A product bundle therefore does not contain it, rather than refusing to run it.

## 3. Alternatives

| Option | Verdict |
|---|---|
| Reuse an evidence flag | Rejected: ships diagnostic hooks and the evidence CSP to a person |
| A runtime switch in one build | Rejected: capture would be present and merely refused |
| A long-lived Phase 2 fork | Rejected: the privacy packages would drift apart |

## 4. Security, privacy and permissions

- The Phase 1 product gains no permission, no code and no network source.
- The visual build adds `activeTab` and `tabCapture`, as ADR-0009 requires, and no host permission.
- Frame egress stays impossible until ADR-0012's conditions are met.

## 5. Compatibility and migration

- `packages/` work branches from `main`. Pull request #95 changes no file there (**FACT**, 2026-12-23).
- Extension work depends on #95, so it merges after it.
- **Known gap (FACT).** Hosted CI does not build the extension: `wxt.config.ts` refuses to build without
  the TR-01 artifact, which is git-ignored. Until CI can provision it, build checks run locally and
  their output is recorded.

## 6. Tests required before the visual build is used

- Unset, `0`, `true` and empty flag values each give a product build.
- The flag combined with each probe flag fails.
- Pull request #95's product inspection passes on the product build, unchanged.
- A matching inspection of the visual build finds no diagnostic hook and no evidence network source.

## 7. Rollback

Remove the flag, its alias and the visual inspection. The product build is unaffected by construction.
