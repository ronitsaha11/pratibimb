---
id: P2-MS08a
title: "Do names disappear if only ordinary words may stay, and how much ordinary text is lost?"
status: PRE-REGISTERED
date: 2026-12-24
related_adr: ["ADR-0016 §2.1 (D3)", "ADR-0019"]
---

# P2-MS08a — names by exception

> **The word list, the rules, the names and the marks were committed before the first run.** The development
> half of the Firefox labels was read while the list was written. The held-out half and the Windows labels were
> counted and hashed, and not read.

## Question

The best name model found 222 of 250 (P2-MS02b). `screenWords` does not look for names: it hides every word that
is not on a list of ordinary ones. Does that find more, and what does it cost?

## Hypothesis

Names: above 98% in every form, because letter case and spelling stop mattering. Cost: about one word in ten.

## Method

- **Names:** 900 in sentences, 300 each in Title Case, lower case and CAPITALS, from 149 given names and 123
  surnames that share little with P2-MS02b. A name counts as found **only if every word of it is gone**. Also each
  name alone, 35 Hindi names, and **the same 250 as P2-MS02b**.
- **The known weakness is measured:** 20 ordinary words that are also names, such as *Bill*, alone and with a surname.
- **Cost, on text I did not write:** real interface labels from the Firefox on this machine, held-out half; strings of
  Windows control panels; and the 120 government and Hinglish labels of P2-MS02b, which I have seen before.
- **Labels are other people's text,** so none is committed. Counts and hashes are.

## Marks, fixed in advance

| # | Mark |
|---|---|
| W1 | new names, every word gone: ≥ 98% |
| W2 | the 250 of P2-MS02b: ≥ 98% |
| W3 | Firefox, held-out half: ≥ 90% of words kept |
| W4 | Windows: ≥ 80% of words kept |
| W5 | government and Hinglish labels kept whole: ≥ 90% |

**ACCEPT** if all hold. **REJECT** if W1 or W2 fails. Otherwise **CONDITIONAL**. Ordinary words that are names are
reported without a mark: alone, they are expected to be missed.

## Expected result

W1 to W3 hold. W4 is the least certain.
