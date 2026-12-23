---
id: ADR-0021
title: "The Phase 2 action grammar: what the frozen schema allows, what the code has, and what is added"
version: 1.0
status: PROPOSED — approved by the merge of the pull request that adds it
owner: pratibimb-architect
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-23
modified: 2026-12-24
amends_on_approval: "none. docs/architecture/action-schema.md already allows every action here; `zoom_request` is deferred, not removed"
related_adr: ["ADR-0005", "ADR-0006", "ADR-0008", "ADR-0014", "ADR-0018", "ADR-0020"]
related_invariants: ["INV-08 to INV-10", "INV-12 to INV-20"]
---

# ADR-0021 — The Phase 2 action grammar

> **STATUS: PROPOSED.** Nothing outside the frozen allowlist is added. `EXECUTABLE_ACTIONS` stays
> `["click"]` until each addition below lands with its own tests.

## 1. Context — FACT, from source on 2026-12-23

| Frozen action | In code |
|---|---|
| `click` | the one executable action |
| `type` + `value_ref` | `insert` with `ref`; needs a person |
| `type` + `value_literal` | `insert` with `literal`: parsed, put through all three checks, executed. **The local model's output schema does not offer it** |
| `confirm` | the consent and confirmation channel. A model cannot express it |
| `done` | present |
| `select`, `scroll`, `wait`, `zoom_request` | absent |

`writeLocally` accepts `INPUT` elements only. The confirmation tier is chosen by matching the control's
name, so a submit button named *Continue* passes it (ADR-0006 records this).

## 2. Decision

| Action | Phase 2 |
|---|---|
| `click`, `insert`, `done` | kept, with the names already in code. `insert` **is** the schema's `type` |
| Literal `insert` | offered to the planner for fields with no redaction |
| `select` | added. The option must already exist in the element, and is named by its index |
| `scroll` | added. Direction and at most one viewport. It makes the frame unusable (ADR-0018) |
| `wait` | added only when a recorded task needs it. Bounded, once per turn |
| `confirm` | stays outside the model's grammar. A model may never approve |
| `zoom_request` | **deferred**, as a recorded difference from the dossier |

**Update, 2026-12-24.** `select` and `scroll` are in the plan grammar and the validator, under
`PHASE_2_OPERATIONS`. **Nothing passes that list yet,** so both are still refused by name, and nothing can
carry them out: the page side waits for the visual build. Three points were settled:

- **One action a turn, whatever its kind.** Choosing a state can replace the list of districts.
- **A dropdown whose present choice is private is not changed by a plan.**
- **An option that looks private is not offered,** so its index is refused. Until D3 exists this also withholds
  harmless two-word options such as *Tamil Nadu*, and misses a name that stands alone. **Both are closed by ADR-0025.**

### 2.1 Literals

The three checks stay as they are: target, shape, vault. A vault match halts the session as a leak
(INV-10), and is never logged as a plan defect.

### 2.2 When a person must approve

- Restoring any stored value.
- Submit, purchase, delete, send, and anything touching authentication.
- Navigation to a new origin.
- Every click on a visual target.
- **New:** any DOM control that would submit a form, found from its type and form owner, not its name.

## 3. Alternatives

| Option | Verdict |
|---|---|
| Add only `scroll` | Rejected: leaves the literal gap and dropdowns unanswered |
| Rename `insert` to `type` | Rejected: churn across tested packages for no behaviour |
| Add every frozen action now | Rejected: each is attack surface, and two have no task that needs them |

## 4. Security

No URL, script, selector or coordinate enters the grammar. Each new action passes VALIDATE, REFRESH and
the permit gate. An option's text is classified before it can be offered.

## 5. Tests required

- Each addition: accepted, malformed, stale, out of bounds, and wrong element type.
- A literal at a redacted field, a PII-shaped literal and a vault-matching literal are refused, and the
  last one halts.
- A submit button named *Continue* needs approval.
- `confirm` and `zoom_request` from a model are refused by the parser.

## 6. Rollback

Remove the operation from `PLAN_OPERATIONS`. The parser then refuses it by name.
