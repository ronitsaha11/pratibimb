---
id: ADR-0019
title: "Mask by default: an outgoing frame starts fully covered and only proven regions are revealed (manifest v1.3)"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it
owner: privacy-security-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-24
amends_on_approval: "docs/architecture/manifest-schema.md (v1.2 → v1.3, §4; applied with the code that emits it)"
related_adr: ["ADR-0011", "ADR-0012", "ADR-0017", "ADR-0020"]
related_invariants: ["INV-01 to INV-03", "INV-21", "INV-22", "INV-23", "INV-24"]
---

# ADR-0019 — Mask by default

> **STATUS: PROPOSED.** Production frame egress stays BLOCKED (ADR-0012 §13). This decides what a frame
> must look like before the verifier may be asked about it.

## 1. Context

- **FACT.** `sanitizeFrame` masks inside **visual-only regions** only. Those are `canvas` and `img`
  (`packages/extension-transport/src/visualRegions.ts`).
- **FACT.** Text the page renders itself, including the value typed into a form field, is therefore left
  readable in the sanitized frame. `visual-redaction.ts` says it is *"DOM-rendered text, which the DOM
  path handles"*, but the DOM path protects the manifest, not the pixels.
- **FACT.** M10.3 records these kinds as not enumerated: `video`, inline `svg`, CSS backgrounds,
  `object`/`embed`, cross-origin frames and shadow DOM.
- Nothing leaks today, because no frame leaves the client. All of it would leak on the first send.
- **INFERENCE.** Listing everything dangerous fails silently for whatever the list forgets. Listing what
  is safe fails visibly, as an over-masked frame.

## 2. Decision

**Every pixel of an outgoing frame is covered by the opaque fill unless a rule below reveals it.**

### 2.1 A region is revealed only if all of these hold

1. Its text comes from a DOM text node measured in the same observation. **Only that text node's own
   client rectangles are revealed**, never its element's box: a `::before` or `::after` in the same box is
   not in the text that was checked.
2. The **whole** text passes D1, D2, the vault check and D3.
3. It is visible, topmost at the sampled points, and wholly inside the frame.
4. The structural signal is unchanged between the observation and the capture.
5. No visual-only, unknown or cross-origin region overlaps it, and no background image is painted
   behind it.

A role, a tag or an ARIA attribute never reveals anything. Any error, timeout or doubt means masked.

These rules decide what is *offered* to the verifier. They do not replace it: a web font can draw
glyphs that differ from the text, and only the re-read of the encoded pixels can notice.

**Until D3 is adopted**, condition 2 is replaced by exact membership of a fixed word list in source
(*Submit*, *Next*, *Mobile number*, …).

**Update, 2026-12-24 (P2-MS03a).** The rules are built in `packages/privacy/src/defaultMask.ts` and are not
wired to anything. Three points were settled while building them:

- **The page is read twice,** before and after the capture. The structural signal does not see a style sheet
  change or an animation, so condition 4 also needs both readings to agree on every position.
- **Some paint has no position a script can ask for,** such as a positioned `::after` or a `drop-shadow`. One
  such thing on a page keeps the whole frame covered.
- **Placeholders stay covered.** They are not text nodes, so condition 1 cannot hold for them.

### 2.2 By content

| Content | Treatment |
|---|---|
| Field values, selected options, text areas | always masked |
| Labels, headings, buttons | revealed only under §2.1 |
| Placeholders | masked (§2.1, update) |
| `canvas`, `img`, `video`, `svg`, backgrounds, `object`/`embed` | masked |
| Shadow DOM, cross-origin frames | masked |
| Faces | masked, and detected separately so that a miss is measurable |

### 2.3 Labels over the fill

A reference token such as `<PII:PHONE:1>` may be drawn over the fill at its field, strictly after it.
CRITICAL values get no token.

### 2.4 Existing code stays

TR-01, the fail-closed plan and `REFUSED` are unchanged. TR-01 still feeds recognition (ADR-0017) and the
verifier's re-read. The default fill is one more layer over the same frame, never a replacement.

## 3. Alternatives

| Option | Verdict |
|---|---|
| Add the missing kinds to the region list | Rejected: each new page feature is a new leak |
| Also mask detected DOM PII, reveal the rest | Rejected: a detector miss becomes a leak |
| Send no pixels | Remains the fallback, not the Phase 2 goal |

## 4. Manifest v1.3

`parseManifestV12` refuses unknown fields, so this needs a version. v1.3 is v1.2 plus:

| Field | Meaning |
|---|---|
| `capture.mask_policy` | `"default_masked"` |
| `reveals[]` | `{ label, bbox }` in CSS px. The label is an entry of the fixed word list, never page text |
| `visual_targets[]` | defined by ADR-0020 |

`visual_masks[]` keeps its v1.2 meaning. v1.2 stays valid for structure-only bodies. The parser stays
strict and the serialisation canonical.

**Update, 2026-12-24.** Built in `packages/privacy/src/manifestV13.ts`. `reveals[]` first carried an
`element_id`. It carries the listed word instead, because a revealed heading or label is often not in the
element graph and so has no id. v1.3 always travels with a frame, and always says `verified: true`.

## 5. Consequences

- The planner sees less. How much is **UNKNOWN**, and is measured as task success with the policy on and
  off.
- Over-masking is accepted. The over-masked area is reported.

## 6. Tests required

- A planted value in each row of §2.2 is unreadable in the encoded frame.
- Removing any one of the five conditions makes a test fail.
- A person's name in a button, a heading and a placeholder stays masked.
- A value in `::after`, and a value in a background image behind a safe label, stay masked.
- A region with inconsistent geometry stays masked.
- Fixtures at DPR 1, 1.5 and 2, and at 100% and 125% zoom.

## 7. Rollback

Turn frame building off. The structure-only path does not depend on this.
