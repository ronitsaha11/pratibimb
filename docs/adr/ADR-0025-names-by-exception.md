---
id: ADR-0025
title: "Names by exception: page text may leave only if every word is ordinary"
version: 1.0
status: PROPOSED — it replaces the pinned D3 model for interface text, so an owner approves it before it is wired
owner: privacy-security-engineer
proposed_by: Phase 2 technical lead (slazyverse)
created: 2026-12-24
modified: 2026-12-24
related_adr: ["ADR-0016 §2.1", "ADR-0019", "ADR-0021"]
related_invariants: ["INV-01 to INV-03", "INV-21", "INV-23"]
---

# ADR-0025 — Names by exception

## 1. Context

- **FACT.** The frozen channel D3 is a model that looks for names. The best of three found 222 of 250, and lost most
  of the rest in lower case and capitals (P2-MS02b).
- **FACT.** The client sends short interface text: names of controls, options, a goal. It does not send prose.
- **INFERENCE.** A list of ordinary interface words is small and can be written down. A list of names cannot.

## 2. Decision

1. For the Phase 2 build, a word of page text leaves only if it is on a **fixed list of ordinary words** in source.
   Every other word becomes `⟨hidden⟩`, one mark for a run of them.
2. This applies **with** D1, D2 and the vault check, not instead of any of them.
3. A listed word that is also a name (*Bill*, *Jain*, *Brown*) is hidden when it stands beside a hidden one.
4. **No word is added to the list because a page needs it.** It is added only if it is not a name in English, Hindi or
   Hinglish.
5. No name model is needed for interface text. **Free prose, scanned cards and addresses are not covered,** and the D3
   choice for them stays open.

## 3. Evidence — P2-MS08a, measured

| | |
|---|---|
| the 250 names of P2-MS02b | **250** (best model: 222) |
| 900 new names in sentences | 892, and 900 after one fix |
| words kept: Firefox labels, held out | 91.8% |
| words kept: Windows labels | 90.4% |
| government and Hinglish labels kept whole | 114 of 120 |

## 4. Consequences and limits

- **A name that is an ordinary word, alone, is not caught.** 0 of 20 such names were. The vault check still catches the
  person's own stored name.
- About one label in four has a word hidden. What that costs the planner is **UNKNOWN**.
- Only English, Hinglish and Hindi have words. **Any other language is hidden whole.**
- It says what is unusual, not what is a name. A brand or a village is hidden too.

## 5. Alternatives

| Option | Verdict |
|---|---|
| MeridianPII alone | Rejected for this text: 28 of 250 missed, 58 MB |
| Two models together | Rejected: 239 of 250, with 15% false alarms |
| The list, and a model over what it keeps | Possible later, for names that are ordinary words. Not measured |

## 6. Rollback

Stop calling `screenWords`. `scrubText` stays as it is.
