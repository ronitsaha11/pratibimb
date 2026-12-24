# M23.23 revision 2 — change matrix, security and gate review, risks and optional improvements

**APPROVED FOR A NEW RUN — EXECUTION NOT AUTHORISED.** The owner approved draft `a399b00a…0f7aa0` on 2026-11-09.

**The procedure:**
- **Frozen:** `procedure-APPROVED.md`, SHA-256 `7f5f9b3278eb51c674e38e403e274f2a89ac21eb7200f72b05e9ff92e1cf204f`, 46,581 bytes, LF line endings.
- **Approval source:** `procedure-r2-DRAFT.md`, SHA-256 `a399b00acf587784af655135afd53681864fba6d9595ad822e2d04fbad0f7aa0`, 46,066 bytes, kept unchanged. The frozen text differs from it only in status and file-name metadata: the title, the status line, a note in the approvals list, and §6's file name (`procedure-r2-DRAFT-to-APPROVED.diff`).
- **Superseded drafts, never approved:** `2bd118fb175079c0597dcc0145d683a97eda6d56ab697ef2c7176bc6734de3d4`, `78a6939877bf4f39a8265a041c1955d0543c3816e926fdfca51432af6c9eb12f`, `599d6249ace60be50ac4f835cb95f7e94aa7d6ac896db29b188c59b0c69cce01`, `6b086d1478d7c420b87b426eee0f4ac42b43677af8dfb999c8aec1003ea9fd52` and `66e07c9bd64d773694e5785ff0ca198ec3e4ae7723c9c6030ece3d11c0a56dea`.
- The exact diff from run 1's frozen procedure (SHA-256 `b99514a9…a7da3`) to the approved draft is in `procedure-r1-to-r2.diff`.

**Rows compared mechanically against run 1:**
- **34 unchanged, word for word:** A1–A6, B1, B3–B7, C2, C4, C7–C9, D2–D4, E1–E3, F1–F4, F6, G2, G4, G5 and H2–H4.
- **13 changed on purpose:** B2, C0, C1, C3, C6, C10, D1, E4, F5, G1, G3, H1 and H5.
- **1 removed:** C5.
- **5 added:** C5a, C5b, C5c, C10b and H0.
- **Section F,** including its fact basis and the F2 rule, is identical to run 1 **except F5's instruction:** it now gives F2's read inside its own scope instead of "repeat F2". F5's expectation is word for word.

## 1. Change matrix

| # | Where | Run 1 | Revision 2 | Why (source) |
|---|---|---|---|---|
| 1 | Header, status | APPROVED; run authorised | **DRAFT — NOT APPROVED — NOT AUTHORISED TO RUN**; names run 1 and its hash; run 1 is not superseded | your instruction |
| 2 | **Operator conduct (new section)** | — | never click, focus or type on fixture controls; only the listed page interactions; declare any other one at once, with row and time; open DevTools with F12 or Ctrl+Shift+I | your item 10; forensic finding: 2 of 2 person-run Allow tasks had an extra click |
| 3 | Model and inference boundary | said that only `ensurePerception` (evidence-only) could boot ORT | **corrected:** names `ortSmoke()` (`main.ts:37`, `:774`) as the one product path that can boot ORT, **manual-only**, with no product sender; `ensurePerception` is absent from the product bundle; a boot sets `ort.env.wasm.wasmBinary` and `wasmPaths`; sessions require the pinned install (`NOT_PINNED`); ORT boot is now prohibited explicitly | your items 8 and 9; forensic §4 |
| 4 | Why C5 was replaced (new note) | — | resource timing can't show `chrome-extension://` loads | forensic §4 |
| 5 | §1 step 4 | the port check only | adds a functional fallback if the port tool disagrees with itself | run 1 deviation (19:58) |
| 6 | §1 step 5 | — | "Do not call `/health` again before G5" | keeps H4 clean |
| 7 | §1 step 7 | profile `m23-23-…` | profile `m23-23-r2-…` | new run |
| 8 | Stop conditions | model assets; origins; clicks; /health; unexplained action | adds: **any sign an ORT runtime boot was attempted or completed** (C5a, C5c); **a click event that neither the extension (C10b) nor the operator's declarations account for**; **C0 not DONE** (Network settings or positive control); **C10b `["AMBIGUOUS", n]`** | your items 2, 1 and 10 |
| 9 | B2 | "Click the extension's toolbar button" | adds **(not the page)** | conduct |
| 10 | **C0** | open Network and tick Preserve log (state never confirmed in run 1) | **"Preserve log: checked" must be reported, having looked at the checkbox, before C1**; plus **six Network settings** reported before C1 (recording, Preserve log, All, empty text filter, Invert off, Hide extension URLs off), **a positive control** (offscreen `fetch` of the extension's `manifest.json`: `200` **and** the request visible in Network, a missing request being FAIL and a stop; pass/fail only) and a STATE read binding the **complete** `instanceId` as `c0InstanceId`, kept on screen and never recorded | your item 6; forensic §5 |
| 11 | **C5a (new)** | — | after C0, before C1: `[typeof ort, ort.env.wasm.numThreads === undefined, ort.env.wasm.wasmBinary === undefined, ort.env.wasm.wasmPaths === undefined]` must be `["object", true, true, true]`; otherwise stop | your item 2 |
| 12 | C5 (removed) | `performance.getEntriesByType("resource")` | **removed:** cannot see `chrome-extension://` loads | forensic §4 |
| 13 | **C5b (new)** | — | the Network panel from C0 to the end: the extension's own files (**including C0's positive-control `manifest.json`**) and the reasoner endpoint permitted; no `.onnx`, `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js` or `.gguf` request | your item 3 |
| 14 | **C5c (new)** | — | C5a repeated at the end, after G5: still `["object", true, true, true]` | your item 2: "never booted at any point" |
| 15 | C1 | the exact line expected | adds "Record whether the exact line was seen" | run 1: the line wasn't captured |
| 16 | C3 | "Press **Allow once**" | "(in the panel)" | conduct |
| 17 | C6 | "In the same DevTools" | "In the offscreen DevTools" | C5 no longer opens that window first |
| 18 | C7 | unchanged | unchanged | your item 5 |
| 19 | C10 | run F2 and F3 | run F2, F3 **and C10b**, before D4 reloads | your item 1 |
| 20 | **C10b (new)** | — | exact tab selection by parsed URL (`http:`, `127.0.0.1`, `8975`, `/fixture/`), `pageAudit` only if exactly one tab matches, else `["AMBIGUOUS", n]` and a stop; then the read: `[matching fixture tabs, instances, e6Clicks, firesStarted, firesCompleted, dispatchRequests]` must be **`[1, 1, 0, 1, 1, 1]`** for one clicked turn (general rule: k each for k clicked turns); field-by-field explanation; what it does **not** establish | your item 1; forensic §3A |
| 21 | **D1** | "1 if the task clicked … never more than one per confirmed turn" | **reconciled:** click events = C10b field 4 (`firesStarted`) + the operator's declared clicks on `#submit` (0 under the conduct rules); a surplus is a FAIL and a stop; DevTools opened with F12 or Ctrl+Shift+I | your items 1 and 10 |
| 22 | E4 | type only the goal sentences | adds "and only in the side panel" | conduct |
| 23 | G1 | "Could not read the page (…)" | adds "Record the code only" | privacy |
| 24 | G3 | the procedure as before | adds "Do not touch the page" and "(opened with F12)" | conduct |
| 25 | **H0 (new)** | — | first in H: repeat the STATE read and compare the **complete** `instanceId` with C0's binding (`h === c0InstanceId`) and by eye with C0's output; record only "same document: true/false"; FAIL if it throws or C0's output is no longer visible | your item 7; forensic §5 |
| 26 | H1 | "No other origin, and no file the boundary prohibits" | "… and nothing C5b prohibits" | consistency |
| 27 | H5 | the never-recorded list | adds offscreen instance ids, the extension's ID and the positive-control request's URL | privacy |
| 28 | §3 order | C0, C10, F5, G5 last | adds C5a after C0; C10b in C10; C5c after G5; then H0–H5; declare interactions as they happen | sequencing |
| 29 | §4 permitted and prohibited | "the named Console expressions"; "sending `TASK_START` or any other message by hand"; "any Console expression not listed here" | adds: clicking, focusing or typing on fixture controls. **Console expressions (R2):** only the exact expressions in §4's authorised list (19, by row); no other manual message, including `ORT_SMOKE` and `TASK_START`, or through `__host.toOffscreen`; nothing modified, extended or improvised | your items 8 and 10 |
| 30 | §6 evidence | `M23.23-dom-only-browser-e2e/` | `M23.23-r2-dom-only-browser-e2e/`; run 1's directory is never written to; the never-recorded list adds the audit's `fires` list, instance ids and the positive-control request's URL | file and version boundaries |
| 31 | §7 gate | C0 DONE; C5 PASS; H1–H5 | C0 DONE **with the six Network settings reported before C1 and the positive control passed**; C5a, C5b and C5c PASS (`["object", true, true, true]`); C10b PASS (exactly one matching tab); **D1 reconciled**; **H0 PASS** (complete UUID); "Throughout" adds no ORT boot, no undeclared page interaction, and every click accounted for | consolidates the above |
| 32 | Unchanged (your item 11) | consent (E1–E3), freshness (D4, G2), single action (C3, D1, D2), result verification (C3, D3, G3), privacy (E, H2, H5, §6), turn budget (F1–F4 and F6 word for word; F5's expectation word for word, its instruction scoped — §1a), fallback (G5) | **unchanged, or only tightened** | your item 11 |

## 1a. Owner-approved review corrections (applied to the pre-review draft `66e07c9b…a56dea`)

| Id | Rows | Before | After | Why |
|---|---|---|---|---|
| **P1** | C5a, C5c, the §2 boundary row, a new "What C5a and C5c can and cannot show" paragraph, the ORT stop condition, gate C | 3 values: `typeof ort`, `wasmBinary`, `wasmPaths` undefined; expected `["object", true, true]` | 4 values, adding `numThreads` undefined; expected **`["object", true, true, true]`** | the review found `wasmBinary` and `wasmPaths` are set only **after** the `.wasm` fetch (`ortRuntimePin.ts:150–189`). `numThreads` is set **before** it (`ortRuntime.ts:61`), so a boot attempt that reached the fetch is now visible even if the install failed. **Residual limitation kept and stated:** an attempt that stopped in the inline probe compile is invisible |
| **P2** | C0, H0, H5, §6 | STATE read recorded on screen as `[createdAt, instanceId.slice(0, 8)]` | `instanceId.slice(0, 8)` only, on screen, never recorded; H0 FAILs if C0's output is not visible | `createdAt` added nothing the random `instanceId` does not, and was one more value to keep off the record |
| **P3** | C10b, its field table, the general rule, D1's reconciliation, gate C and D | 5 fields `[1, 0, 1, 1, 1]` from `const [tab] = …` | 6 fields **`[1, 1, 0, 1, 1, 1]`**, the first being the number of matching fixture tabs; each field documented with what it proves; `e6Clicks` labelled a structural constant | destructuring silently took the first of possibly several tabs; the count proves the audit came from the only fixture tab |
| **P4** | C0, C5b, gate C, H5, §6 | Network capture trusted once "Preserve log: checked" was reported | adds an offscreen-Console `fetch` of the extension's own `manifest.json`: **`200` and an extension-origin `manifest.json` row visible in Network**; record pass/fail only. C5b now names it as permitted | proves the panel actually records extension-origin requests, so C5b's "no `.wasm`" is a meaningful negative. The built CSP's `connect-src 'self'` admits the request (FACT, `apps/extension/.output/chrome-mv3/manifest.json`) |
| **F5** | F5 | "repeat F2" (a second top-level `const l` in the same Console) | F2's expression inside `await (async () => { … })()`; expectation unchanged | removes the dependence on DevTools' REPL tolerating a re-declared `const` |

P2's eight-character comparison is superseded by Q1 below.

## 1b. Owner-approved final precision corrections (applied to `6b086d14…a9fd52`)

| Id | Rows | Before | After | Why |
|---|---|---|---|---|
| **Q1** | C0 read (2), H0, gate H, §6 never-recorded | C0 showed `instanceId.slice(0, 8)`; H0 compared 8 characters by eye | C0: `const c0InstanceId = (…STATE…).instanceId; c0InstanceId`. H0: `await (async () => { const h = (…STATE…).instanceId; return [h, h === c0InstanceId]; })()`, expecting `[<same UUID>, true]`, plus a check by eye. Throws or C0 output gone → FAIL. Only "same document: true/false" recorded | an exact comparison of the whole 122-bit random UUID, made by the Console rather than by eye; identifiers stay in DevTools |
| **Q2** | C10b, field 1's explanation, stop conditions, gate C | `filter((x) => x.url?.startsWith("http://127.0.0.1:8975/fixture/"))`, then `pageAudit(m[0].id, 0)` regardless of count | parsed-URL filter (`protocol === "http:"`, `hostname === "127.0.0.1"`, `port === "8975"`, `pathname === "/fixture/"`); `pageAudit` **only if exactly one** tab matches; otherwise `["AMBIGUOUS", n]`, FAIL and a stop. Expected output unchanged: `[1, 1, 0, 1, 1, 1]` | the prefix match also accepted deeper paths such as `/fixture/x`, and with several matches it audited `m[0]` silently, possibly the wrong tab; now every URL part is compared exactly and ambiguity stops the run |
| **Q3** | C0, C5b, stop conditions, gate C | only "Preserve log: checked" reported | six settings reported before C1: recording on, Preserve log, **All**, **empty text filter**, **Invert off**, **Hide extension URLs off**; C5b re-confirms them. A missing `manifest.json` row is FAIL **even with `200`**, and a stop before C1 | makes the positive control meaningful: a hidden-extension or text filter could otherwise hide both the control and a prohibited `.wasm` |
| **R1** | the "in any browser context" stop condition | the named examples were dropped in the original revision-2 drafting | run 1's parenthetical restored word for word: "(including `t1-ui-head.onnx` and `tr01-ppocrv4-mobile-det.onnx`)" | found by the final mechanical check; no change of meaning ("an `.onnx` file" already covered them), but every run-1 stop condition is now present word for word, with additions only |
| **R2** | §4, conduct rule 2 | "Permitted: the named Console expressions" alongside "Prohibited: sending … any other message by hand": read literally, this forbade the authorised reads that send messages (C0, C7, C10b, F2, F5, G5, H0). The same wording was in run 1 | the owner's sentence, verbatim: "The operator may execute only the exact Console expressions explicitly listed in this approved procedure. Sending any other message manually, including ORT_SMOKE, is prohibited. Do not modify, extend or improvise the authorised expressions." Plus **the authorised list:** 19 expressions in 17 rows (B5, B6, C0 ×2, C5a, C5c, C7, C8, C9, C10b, D1, D4, F2, F5, G3, G5, H0, H3 ×2), each copied from its row and naming its Console. D4 (word for word from run 1) reads `__submitEvents`' click count without spelling the expression; the list gives it D1's exact text. The seven that send an extension message are marked: C0 (2) and H0 `STATE`; C7, F2, F5 and G5 `TASK_STATUS`; C10b `DISPATCH_AUDIT` through `__host.pageAudit`. The prohibited bullets keep `ORT_SMOKE`, `TASK_START` and `__host.toOffscreen` by name; conduct rule 2 points to the list | resolves the ambiguity without removing any prohibition: every message the procedure sends is now named, and everything else is forbidden |
| **R3** | §7 gate rows §1, A and Throughout | wording had drifted from run 1 in the original revision-2 drafting: §1 "inspection" for "the inspection"; A ";" for "."; Throughout had dropped the asset list "(`.onnx`, `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js`, `.gguf` or other)" and "at §1 step 5" | §1 and A restored word for word; Throughout restored so that every run-1 clause is present word for word; its first sentence additionally has revision 2's inserted clause "no ORT runtime boot", and revision 2's page-interaction and click-accounting sentence is kept | found by the final mechanical check; no change of meaning, but every run-1 acceptance criterion is now present word for word or, for gate C, restructured only to replace C5 with C5a–C5c |

## 2. Security and acceptance-gate review

- **Nothing was weakened (FACT, from the comparison above).**
  - Every run-1 row is unchanged, or changed only by tightening or clarifying.
  - Section F is identical except F5's instruction, which now scopes F2's read (same values, same expectation).
  - Each gate line is the same or stricter.
  - The only removal is C5, and it is replaced by three checks (C5a, C5b, C5c) that can actually detect what C5 could not.
- **The model boundary is corrected and stricter.**
  - **Allowed:** the pinned GGUF in `llama-server`, outside the browser.
  - **Prohibited in every browser context:** ORT runtime boot, inference sessions and model assets.
  - **The one manual product path that could boot ORT** (`ortSmoke` via `ORT_SMOKE`) is named and forbidden, and C5c would show it if it ran.
- **Click attribution is honest about its limits.**
  - C10b proves how many click sequences **the extension** dispatched, through its only click path.
  - D1 reconciles every click event against that count plus the operator's declarations.
  - **No row claims to identify the physical source** of a non-extension click. A surplus is a stop, not an explanation.
- **Evidence of an unbroken capture:**
  - C0 must report the six Network settings, **and the positive control must show the panel recording an extension-origin request with those settings;** a missing request fails C0.
  - H0 independently proves the same offscreen document was present throughout, by an exact Console comparison of the complete `instanceId` with C0's.
  - Either one alone shows the Network capture wasn't lost to a reload.
- **Privacy is unchanged or stricter.**
  - Record only the six C10b counts, the C5a and C5c tuples, "positive control: pass/fail" for C0, and "same document: true/false" for H0.
  - The audit's `fires` list, instance ids (complete UUIDs stay in DevTools), the extension's ID and the positive-control URL are on the never-recorded list.
- **No new permission, CSP, endpoint, code, fixture or test.** Every new read uses an existing product surface: `__host.pageAudit`, the offscreen `STATE` handler, the `ort` global and DevTools' Network panel.

## 3. Outstanding risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| **An undeclared click recurs** (2 of 2 person-run Allow tasks so far) | medium | conduct rules; D1 reconciliation; it is a stop if it recurs. Attribution still can't name a physical source without fixture instrumentation (optional item A) |
| **A boot attempt that stopped in the inline probe compile** (P1 residual) | low | invisible to C5a–C5c; reachable only through `ORT_SMOKE`, which no product bundle sends and §4 forbids. Optional item C would make the bundle side a build-time check |
| **ORT's initial `env.wasm`** is `{}` in its source (FACT); not yet observed in this browser | low | C5a's first reading tests it; anything else is a stop rather than a guess |
| **The positive control is refused** (e.g. a CSP change) | low | the built CSP has `connect-src 'self'` (FACT); if it is refused, C0 is not DONE and the run stops before C1 |
| **`chrome.tabs.query` with a port-less pattern plus an exact parsed-URL filter** (C10b) | low | the pattern is the content script's own `matches`, which ran on `:8975` in run 1 (FACT); zero or several matches return `["AMBIGUOUS", n]` and stop; a throw is a FAIL by error name only |
| **H0's binding lost** (a service-worker restart between C0 and H0) | low | H0 then throws `ReferenceError` and FAILs as unverifiable: conservative. The worker's DevTools stays open throughout, as in run 1, where a top-level Console `const` (F2's `l`) was used successfully (FACT, run-1 record) |
| **The authorised list drifting from its rows** (an edit to a row but not the list, before approval) | low | the list was generated from the rows' own text and is checked mechanically against them; any later edit needs the same check before the hash is taken |
| **Network UI wording differs in this Chrome** (e.g. where "Hide extension URLs" lives) | low | the six settings are reported by sight; the positive control is the proof: no visible `manifest.json`, no C0 |
| **`STATE` from the service worker** (C0, H0) | low | the offscreen handler accepts any sender from this extension (`main.ts`, checked before `STATE`) |
| ~~DevTools re-declaring `const` in F5~~ | — | **resolved by the F5 correction:** F5 declares nothing at top level |
| **A long session** (run 1's services ran about 4.5 h) | low | functional probes, as in run 1 |
| **Approving the wrong text** | — | **closed:** the owner approved `a399b00a…0f7aa0`; its hash was verified before the copy, and the frozen file is `7f5f9b32…cf204f` |

## 4. Optional engineering improvements (separate proposals; NOT implemented)

**A. Fixture instrumentation** (a test-fixture change, needing separate authorisation):
- **What:** in `tests/browser/demo/fixture/application.html`, record `isTrusted`, `detail` and `timeStamp` with each `__submitEvents` entry.
- **What it gives:** the extension's dispatched events are `isTrusted: false`, and real input is `true`. `detail` exposes a double-click. `timeStamp` can be matched against the page agent's `FireNote` times (`pageAgent.ts:123–137`).
- **The procedure read that would pair with it:** `__submitEvents.filter((e) => e.type === "click").map((e) => e.trusted)`.
- **This is the only route to identifying the physical source** of a non-extension click.

**B. A unit test for the real `prepareClick`** (test code only, needing separate authorisation):
- **What:** using `linkedom` (already present in `node_modules`) and a small `PointerEvent` stand-in, check that `domPageSurface`'s one dispatch puts **5 events, 1 `click`** on a button at the permit's integer point. Then check that `createPageAgent(domPageSurface)` given a repeated delivery, or a second delivery in the same cycle, still produces exactly **1 `click`**.
- **Why:** it closes the gap where `coverageBoundary.test.ts:166` marks `page-surface-dom.ts` as exercised only in a browser.

**C. Build-inspection rules** (test-tool change):
- fail if any product bundle sends `ORT_SMOKE`;
- fail if `ensurePerception` reappears in a product offscreen bundle.

**D. An automated dispatch measurement:** `tests/browser/extension/run-dispatch-stress.mjs` measures dispatch in a real browser. It automates Chrome, so it needs separate authorisation, outside the operator-run model.

## 5. Updates to the stack plan and PR #95

**Applied on 2026-11-09 after the freeze, to the scratchpad copies only** (`00-stack-plan.md`, `pr3-dom-only-phase-1-product.md`). Nothing was published: the PR on GitHub is unchanged, and editing it needs separate authorisation. The "Line" column gives the lines as they were before the update.

| File | Line (before the update) | Before (run 1's procedure) | After (applied) |
|---|---|---|---|
| `00-stack-plan.md` | 16 | gate wording follows `M23.23-dom-only-browser-e2e/procedure-APPROVED.md` | the frozen r2 file in `M23.23-r2-dom-only-browser-e2e/` |
| `00-stack-plan.md` | 124 | "The procedure:" names run 1's file and hash | names r2's frozen file and hash, and notes that run 1 ended GATE NOT PASSED (its record is kept) |
| `00-stack-plan.md` | 166–174 | the gate table (§1, C, H, Throughout rows) | adds C5a, C5b, C5c (`["object", true, true, true]`), C10b (exact tab selection; `[1, 1, 0, 1, 1, 1]`), H0 (complete UUID), the C0 Network-settings rule and positive control, D1 reconciliation, and "no ORT boot / every click accounted for" |
| `00-stack-plan.md` | 182, 184 | evidence directory and approved procedure (run 1) | the r2 directory and r2's frozen procedure |
| `00-stack-plan.md` | 263 | "The procedure is approved (`procedure-APPROVED.md`)" | revision 2's approved, frozen procedure and its hash, and run 1's GATE NOT PASSED |
| `pr3-dom-only-phase-1-product.md` (PR #95) | 106 | run 1's file and hash | r2's frozen file and hash |
| PR #95 | 131, 136, 137 | gate rows C, H, Throughout | as for the stack plan |
| PR #95 | 145 | evidence directory (run 1) | the r2 directory |
| PR #95 | Known limitations | — | add: "First run (M23.23) stopped: GATE NOT PASSED (an unexplained click on the fixture); see its record" |
