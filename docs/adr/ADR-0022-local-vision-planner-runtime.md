---
id: ADR-0022
title: "The Phase 2 vision planner runs on llama.cpp on the user's machine, behind a validating loopback service"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it. Adopts no model; B-03 stays BLOCKED until §5 is met
owner: pratibimb-architect · ml-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-24
amends_on_approval: "docs/architecture/constitution.md §5 Server: the Inference row, for Phase 2 local use"
related_adr: ["ADR-0012", "ADR-0013", "ADR-0016", "ADR-0023"]
related_invariants: ["INV-01", "INV-11", "INV-12", "INV-21", "INV-25"]
related_blockers: ["B-03", "ADR-0012 §13 B1, B4, B6"]
---

# ADR-0022 — The local vision planner

> **STATUS: PROPOSED.** This chooses what to test. It does not claim that it works. **Loopback is not
> trust:** the service is untrusted with respect to PII, exactly as a remote one would be.

## 1. Context

- **FACT.** The frozen stack names vLLM, FastAPI and Qwen3-VL-4B. B-03 records no vLLM host.
- **FACT (E9).** The BF16 weights are 8,887,292,732 B, more than an 8151 MiB GPU holds.
- **FACT.** The product already runs llama.cpp `b10956` behind a loopback front that checks `Host` and
  `Origin`, holds the upstream key, refuses value-shaped bodies and logs classes only.
- **FACT.** That build serves a 0.5B **text** model on CPU. It is no evidence about a vision model.

## 2. Decision

| | |
|---|---|
| Runtime | llama.cpp `b10956`, CUDA build; Vulkan if CUDA fails |
| Model | `Qwen/Qwen3-VL-4B-Instruct-GGUF` @ `1cd86afb9a95c410a6038ab3b40d8b578c892266` |
| Weights | `Qwen3VL-4B-Instruct-Q4_K_M.gguf`, 2,497,281,664 B, SHA-256 `66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a` |
| Vision projector | `mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf`, 453,974,304 B, SHA-256 `30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d` |
| Licence | Apache-2.0 on the card. **UNKNOWN until read at the revision** |
| Host | the user's own PC. First host: RTX 5060, 8151 MiB, Windows 11 |
| Fallback | the 2B model of the same family, then another host |

The sizes and hashes are those the model host publishes. They are re-computed after download, and a
mismatch refuses.

### 2.1 The service

FastAPI and Pydantic v2, as the constitution says, in front of llama.cpp:

- listens on `127.0.0.1` only, on its own port and path, separate from the Phase 1 reasoner;
- checks `Host` and `Origin`. The llama.cpp key stays behind it, and **no secret enters the extension**;
- parses the ADR-0012 §4 body strictly, checks its hash, and answers only a schema-valid plan;
- decodes the verified WebP itself and passes the model server **PNG only**. The model server is started
  with no `ffmpeg` in reach: with one, it writes every WebP frame to disk and leaves it there (P2-MS02a);
- returns the parsed plan and nothing else. `llama-server` puts the model's local path in every reply
  (P2-MS02a, 2026-12-24);
- runs the tripwire on every body and refuses on a hit. It logs class, request id and box, never text.

This answers ADR-0012 B1, B4 and B6 **for loopback only**. A remote origin stays undecided.

### 2.2 Downloads

Weights and runtime are downloaded only after a person approves the size. They are never committed.

## 3. Alternatives

| Option | Verdict |
|---|---|
| vLLM | Rejected for now: Linux only, and the frozen weights do not fit. Returns with a larger host |
| vLLM with the FP8 checkpoint | Rejected: 6.0 GB before cache and vision on an 8 GB card |
| Reuse the Phase 1 front unchanged | Rejected: it has no multipart parser and no Pydantic validation |
| A hosted model | Rejected: changes the trust boundary |

## 4. Compatibility

The `ServerPlanner` interface is unchanged. The Phase 1 reasoner, its endpoint and its CSP are unchanged.
The visual build's `connect-src` names the new endpoint and nothing else.

## 5. B-03 closes only when all of these are recorded

**Status, 2026-12-24:** evidence is in `artifacts/experiments/P2-MS02a-vision-planner-runtime/` and
`artifacts/experiments/P2-MS12a-vision-planner-service/`. One item is open. **The owners close B-03, not this list.**

- [x] Hashes match, and the licence has been read at the revision (model card; there is no LICENSE file)
- [x] The model and projector load. Peak GPU memory 6,951 MiB with other programs running, system memory
      6,264 MiB, context 8,192
- [x] Every reply is schema-valid across the recorded set, or is refused (150 of 150)
- [x] Target selection scored on masked synthetic frames, with counts
- [x] p50 and p95 latency, cold and warm, with the hardware named
- [ ] Unreachable from another machine (**tried only from this PC at its own network addresses**), and refuses
      a foreign `Host` and `Origin` (done)
- [x] Prompt injection (0 of 10 followed), timeout, truncation and malformed output handled (the last three
      with a stand-in model)
- [x] Tripwire logs contain no text
- [x] No frame is left on disk by the service or the model server

Feasibility work sends only synthetic frames from a harness, never from the extension.

## 6. Rollback

Stop the service. The visual build falls back to structure-only, and Phase 1 never depended on it.
