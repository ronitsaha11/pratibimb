# M23.23 revision 3 — owner review

**The procedure text is approved; its execution is not authorised. Nothing has been run in a browser.** The owner approved it on 2026-12-24, from draft SHA-256 `88f0069d4365a8decf5b7260906865027ce8536d29602a0ce3d04763be2c369d`. It is frozen as `procedure-APPROVED.md`, SHA-256 `08190555e399414266f37a4bba74192fef64c21f1341610ea5d32f68e8735583`, 48,785 bytes, LF line endings. Section 3 describes it as drafted.

Drafted 2026-12-24, after the owner chose the latest integrated build as the Phase 1 acceptance baseline.

## 1. The baseline

| Item | Value | Label |
|---|---|---|
| Contents | `main` `d91e14a` + PR #95 `c7cc943` + PR #111 `4a1be6d` | FACT |
| Git tree | `aadf4a16a838fc1a7ec179a560eb679afcfb9f4b` | FACT (the commit's tree equals the one built and tested locally) |
| Commit (`B`) | `1b412a7970ccd6e80ed87a713f11b303f4063883`, on #95's branch | FACT |
| Hash list | `logs/expected-product-build.sha256`, nine files | FACT (built twice on W1, in two worktrees; same bytes) |
| Inspection | `problems: []` | FACT |

If `main` moves again before #95 merges, condition 6 decides whether this baseline still stands.

## 2. Text of PR #95, condition 6 (approved by the owner and in the PR since 2026-12-24)

> 6. **Final-head check (read-only).** `B` is the baseline commit named in the approved M23.23 revision 3 procedure. All of these hold:
>    - **Ancestry:** the final head contains `origin/main`, `56afa8b` and `B`.
>    - **Product:** a clean build of the final head matches all nine lines of `M23.23-r3-dom-only-browser-e2e/logs/expected-product-build.sha256`, the inspection reports `problems: []`, and `npm run pin:check` passes.
>    - **Test setup:** `git diff --name-only B <final head> -- scripts/reasoner tests/browser/demo tests/browser/extension/fixture tests/browser/extension/inspect-product-build.mjs` prints nothing.
>    - **Nothing else added:** `git diff --name-only $(git merge-tree --write-tree origin/main B) <final head>` lists only paths under `artifacts/experiments/M23.23*/`.
>
>    If any of these fails, the browser evidence does not cover the final head, and a new baseline is needed.

**Why it is worded this way:**
- **It keeps the purpose of the old condition:** what was tested is what merges.
- **It tests the product by its bytes.** A change on `main` that touches only docs or tests no longer invalidates the evidence. A product change still does.
- **It covers the reasoner and the fixtures.** They are part of the test but not of the build, so the hashes alone would miss a change to them.

**Other parts of #95's text to correct with it:**
- The notice at the top names `56afa8b` and says revision 2 "has not been run". Run 2 stopped on 2026-11-10: GATE NOT PASSED, an infrastructure interruption.
- It should list PR #111 as a dependency.
- The gate section should name the revision 3 procedure and evidence directory.
- It says "Draft", but GitHub shows the PR as ready for review.

## 3. What revision 3 changes

The full change is in `procedure-r2-to-r3.diff`. Every scenario row, every authorised Console expression and every gate row not listed here is unchanged.

| Part | Change | Why |
|---|---|---|
| Status | Draft | Not approved |
| Conduct rule 5, and a note in C3 | **New: keep the page visible while a task runs** | The integrated product forgets private values when the page is hidden |
| §1 step 1 and the §7 gate | New branch, commit and tree; the allowed untracked folders are named | New baseline; revision 2's "clean" wording no longer matches the checkout |
| §1 step 2 | New hash list | Six of the nine files changed |
| §1 steps 5 and 6 | Services run in standalone terminal windows | Run 2 stopped because their tabs closed |
| §1 step 7 | New profile name | New run |
| §6 | New evidence directory, holding one run only | Revision 2's directory already holds run 2 |
| Source citations | Five line references moved | The same code is on new lines |

## 4. What was checked, and what was not

**Checked (FACT, on W1, 2026-12-24):**
- The real extension code was run against a **simulated** page with the `/fixture/` form's fields, a scripted model and revision 3's goal:

| Case | Panel result | Clicks |
|---|---|---|
| Allow once | `COMPLETED_AS_DECLARED`; turn 1 `clicked #submit → CONFIRMED` | 1 |
| Deny | `STOPPED_REFUSED`; `CONSENT_DENIED` | 0 |
| Private values forgotten after reading, before Start | `COMPLETED_AS_DECLARED` | 1 |
| Private values forgotten while consent is open | `STOPPED_REFUSED`; `NO_VAULT` | 0 |
| Private values forgotten just after Allow once | `STOPPED_REFUSED`; `NO_VAULT` | 0 |

- In those runs the capability stayed `T0, T2`, the budget stayed 3, and the reasoner's new safety filter matched none of the request bodies.
- `manifest.json` is unchanged, so permissions and the network policy are too.

**Not checked (UNKNOWN):**
- Anything in a real browser. The simulation called the forget step directly; it did not hide a real page.
- How the real pinned model answers on this build.
- Exactly when Chrome treats a covered window as hidden. The rule avoids needing to know.

## 5. Decision: no hidden-page row

**Should the run also test the new hidden-page behaviour?** The owner approved the text without it, on 2026-12-24. A row could hide the page while consent is open and expect `NO_VAULT` with no click. It would add browser evidence for INV-06, and one more way for the gate to fail.

## 6. Order of steps

Each step needs the owner's go-ahead.

1. Condition 6: done on 2026-12-24. The rest of #95's text was corrected the same day.
2. Merge #111 into #95's branch: done on 2026-12-24 (`71d11a4`).
3. Change #95's base to `main` and update its branch: done on 2026-12-24. That head is `B`, and its tree is `aadf4a16…`.
4. Confirm every CI job is green on `B`: done on 2026-12-24, 10 of 10.
5. In the main checkout, switch to `B`, run `npm ci`, build once, and check the hashes and inspection. **This replaces the `56afa8b` build there.** That build was reproduced exactly from source on 2026-12-24.
6. Approve the procedure and freeze it: done on 2026-12-24. Copy this folder into the main checkout.
7. Authorise and perform the run.
8. Review the record, authorise its commit, run the condition 6 check, then review and merge #95.
