---
id: P2-MS08a
title: "Do names disappear if only ordinary words may stay, and how much ordinary text is lost?"
status: recorded
verdict: ACCEPT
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

## Environment

Workstation 3, Windows 11, Node 26.13.1, Firefox 162.0 for its labels. 2026-12-24. The registered text is commit
`f3e0b26`. Label sets: 6,796 from Firefox, 3,083 from Windows. Their hashes are in the logs.

## Actual result — measured

| # | Mark | Registered run | After one fix |
|---|---|---|---|
| W1 | new names gone ≥ 98% | **892 of 900 (99.1%)**, met | 900 of 900 |
| W2 | the 250 of P2-MS02b ≥ 98% | **250 of 250**, met | 250 of 250 |
| W3 | Firefox words kept ≥ 90% | 10,199 of 11,110 (91.8%), met | the same |
| W4 | Windows words kept ≥ 80% | 10,364 of 11,466 (90.4%), met | the same |
| W5 | government and Hinglish labels whole ≥ 90% | 114 of 120 (95.0%), met | the same |

By form, registered run: Title Case 298, lower case 298, CAPITALS 296, of 300 each. Hindi: 35 of 35. Each name alone: 304
of 307. **Ordinary words that are names: 0 of 20 alone, 20 of 20 beside a surname.** 2.5 µs a label.

Whole labels are lost more often than words: 77.4% of the Firefox labels and 71.0% of the Windows labels stay complete.

**All eight misses were one name, *Rashid*.** The rule for endings read it as *rashi*, Hindi for an amount, plus *d*. The
rule now takes *d* only after an *e*. The second column was run after seeing that, on the same names, so **it is not new
evidence.** The registered column is the result.

## Conclusion

**ACCEPT** for short interface text. Not looking for names finds more of them than any model tried.

## Limits

- **I wrote both the list and the names.** The labels are other people's. A name I would think of is a name I would
  keep out of the list, so the true rate on names nobody thought of is less certain than 99%.
- *Jain* and *Brown* alone are missed: they are ordinary words here.
- Hindi and Hinglish labels were few, and I had seen them. Their cost on real sites is UNKNOWN.
- Firefox and Windows labels are software text. Real government and shopping sites were not measured.
- It has not been tried with the planner, which will see the gaps.

## Reproducibility

```
python -I harness/labels.py "<Firefox folder>" labels.json          # counts depend on the Firefox version
python -I harness/windows_labels.py windows.json                    # and on the Windows version
node harness/run.mjs labels.json windows.json
```
