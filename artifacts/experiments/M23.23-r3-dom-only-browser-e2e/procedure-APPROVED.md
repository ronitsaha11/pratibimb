# M23.23 revision 3 — human-operated Chrome browser E2E test of the DOM-only product — procedure — APPROVED

> **Status: APPROVED FOR A NEW RUN — EXECUTION NOT AUTHORISED.** Approved by the owner on 2026-12-24 (M23.23-r3, drafted 2026-12-24). NOT RUN. Approval covers this text only: starting services, the browser run, the evidence record, any commit, any push or PR, and any merge each need separate authorisation.
> - **What this is:** a revision of `M23.23-r2-dom-only-browser-e2e/procedure-APPROVED.md` (SHA-256 `7f5f9b3278eb51c674e38e403e274f2a89ac21eb7200f72b05e9ff92e1cf204f`), for the integrated product: `main` with PR #95 and PR #111.
>   - Revisions 1 and 2, and the records of runs 1 and 2, stay unchanged.
>   - Run 1 ended **GATE NOT PASSED** after an unexplained click on `#submit`. Run 2 ended **GATE NOT PASSED** when its services stopped before C1.
> - **Why it is needed:** revision 2 names the `56afa8b` build. The owner chose the latest integrated build as the acceptance baseline on 2026-12-24, and six of its nine listed files differ.
> - **The baseline commit:** `1b412a7970ccd6e80ed87a713f11b303f4063883`, the head of PR #95's branch after PR #111 and `main` were merged into it on 2026-12-24.
> - **Approvals needed before any step, each given separately:**
>   1. the owner approves this text, which is then frozen and hashed;
>   2. the operator authorises the run.
>
>   This approved text is frozen as `procedure-APPROVED.md`, and its SHA-256 is recorded in the evidence. It was approved from the reviewed draft `procedure-r3-DRAFT.md` (SHA-256 `88f0069d4365a8decf5b7260906865027ce8536d29602a0ce3d04763be2c369d`); only this status and file-name metadata differs.
> - **What running it involves:**
>   - starting the local reasoner. It runs **outside the browser**: it verifies its pins, loads the one pinned language model into `llama-server`, and runs the task's inference there;
>   - starting the fixture server;
>   - launching Chrome for Testing;
>   - loading the extension;
>   - operating two synthetic pages.
> - **What a pass means:** on W1, with this operator, on the synthetic fixtures, once. **It is PR #95's browser E2E gate.** It is not a reliability, cross-machine, independent-operator, real-site or performance claim. **It accepts no acceptance criterion and signs no gate.** ADR-0015 stays PROPOSED, GOV-01 stays pending, FR-01 stays DEFERRED — NOT AUTHORISED, and B-07 stays BLOCKED.
> - **The architecture under test:** the DOM-only Phase 1 product (OD-P, OD-R).
>   - The browser checks confirm that these are **absent** from every extension context: frame capture, T1, TR-01, OCR, any model asset, any ORT runtime boot, and any inference session.
>   - The only inference is the local reasoner's, outside the browser.
>   - Nothing here exercises or authorises Phase 2.

## Result states

Every check gets exactly one:

| State | Meaning |
|---|---|
| **PASS** | the expected result was observed |
| **FAIL** | something else was observed. Record what, as codes or plain words, never values |
| **RECORDED** | an observation with no expected result (A5, A6). It is recorded and never graded |
| **NOT APPLICABLE** | the row's condition did not arise (F4 only) |
| **DONE** | a setup or instruction row was carried out (C0, C10, F6) |
| **NOT RUN** | not attempted, with the reason |
| **BLOCKED** | could not be attempted, because something before it failed or a stop condition fired |

## 0. Mode: manual, not the M20 harness

`tests/browser/extension/run-product-smoke.mjs` is not used. Each reason below is a FACT from its source:

| What the harness does | Why that matters here |
|---|---|
| Rebuilds the product before launching (`execSync("npm run build")`) | the build under test would be a new one, not the inspected one |
| Calls `__host.ensureOffscreen()` itself, before the person opens the panel | **check B3 could not be observed:** that `HOST_STATUS` creates the offscreen document |
| Writes its record into `artifacts/experiments/M20-runnable-measured-product/logs/` | the record would sit among the historical M20 evidence |

**The cost of manual mode:** there is no automatic event trail. The operator records codes by hand (§6), and some checks read named properties in DevTools.

## Operator conduct on the fixture pages (rule 5 is new in revision 3)

Run 1 could not attribute one click on `#submit`. Two person-run tasks, M20 and M23.23 run 1, each recorded more click events than the extension dispatched. So:

1. **Never click, tap, focus or press keys on any control of a fixture page** (`/fixture/`, `/declared/`) by hand. That includes buttons, fields and labels, and covers before, during and after every task. **The extension does every page action.**
2. **The only deliberate page interactions allowed:**
   - opening the page from the address bar;
   - reloading it with F5 where a step says so;
   - opening the page's DevTools **with F12 or Ctrl+Shift+I**, not by right-clicking a control;
   - running the Console lines a step lists, exactly as in §4's authorised list.
3. **Declare every other page interaction straight away,** even an accidental one: a stray click, a key press with the page focused, a scroll on a control. Give the row it happened in and roughly when. It is recorded under `operatorDeclaredPageInteractions` in the evidence. Undeclared interactions cannot be told apart from the extension's.
4. **To work in the side panel or DevTools,** click inside that window, never on the page.
5. **Keep the page visible while a task runs:** from pressing **Start task** until the panel shows the task's final result line.
   - The page's tab stays selected in its window. The window is not minimised, and no other window covers it completely. Place the DevTools windows beside it before C1.
   - **Why (FACT, from the source):** the page forgets its private values as soon as it is hidden (`forgetWhenHidden`, `host-lib/page-privacy-boundary.ts:139–143`; INV-06). The task is then refused with `NO_VAULT`, and nothing is clicked. That is the product failing closed, not a fault.
   - **If it happens,** declare it under rule 3. The row keeps the state its Expect column gives it, and is never re-run (§3).
   - Between tasks, switching tabs or windows is allowed. Each task reads the page afresh.

## Model and inference boundary (FACT, from the source and build at the baseline tree `aadf4a16a838fc1a7ec179a560eb679afcfb9f4b`)

| | What | Where it happens | How the operator sees it |
|---|---|---|---|
| **Allowed, outside the browser** | the **one pinned language model**, `models/qwen2.5-0.5b-instruct-gguf/qwen2.5-0.5b-instruct-q4_k_m.gguf` (Qwen2.5-0.5B-Instruct Q4_K_M, pinned in `scripts/reasoner/pin.json`), loaded by **`llama-server`** from `models/llama.cpp-b10956/`. Only `npm run reasoner` starts it, after the launcher has verified both pins | its own process on `127.0.0.1:8977`, behind a per-launch key (`scripts/reasoner/upstream.mjs:46`); the front is on `127.0.0.1:8995` | **only in the reasoner's terminal.** Never in the browser |
| **Allowed in the browser** | the extension's own code and pages; **`ort.all.min.js`**, the ONNX Runtime **JavaScript library**, which `offscreen.html` includes as a script (code, not a model, and on its own it boots nothing); **JSON** `POST` requests to `http://127.0.0.1:8995/v1/chat/completions` | the offscreen document | the C0 Network panel |
| **Packaged, but must never load** | `tr01-ppocrv4-mobile-det.onnx`, `ort-wasm-simd-threaded.jsep.wasm`, `ort-wasm-simd-threaded.jsep.mjs` and `tr01-worker.js` are in the product build's directory. **Being on disk is expected and is not a stop.** `t1-ui-head.onnx` is not packaged | — | — |
| **The one product path that can boot ORT: manual-only** | **`ortSmoke()`** (`host/offscreen/main.ts:37`, handled at `:774`), the M13 harness's positive control, kept on purpose under OD-S. If sent `{ target: "offscreen", kind: "ORT_SMOKE" }`, it boots the pinned ORT runtime (fetching, hash-checking and installing the `.wasm`, then setting `ort.env.wasm.wasmBinary` and `wasmPaths`; `packages/security/src/ortRuntimePin.ts:185`, `:189`). It stops before any model or session (`UI_HEAD_NOT_IN_PRODUCT_BUILD`). **No product bundle sends `ORT_SMOKE`** (built worker, side panel and content script: 0 senders). **It must never be sent in this procedure** (§4) | the offscreen document | C5a and C5c would show it: a boot attempt sets `numThreads` before it fetches the `.wasm`, and a successful install also sets `wasmBinary` and `wasmPaths` |
| **Not in the product build** | `ensurePerception` (`host/offscreen/main.ts:122–143`), the evidence-build perception boot. Its refusal message does not occur in the built offscreen bundle | — | — |
| **Prohibited in every browser context during this procedure** | any request for, or load of, an `.onnx`, a `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js`, a `.gguf` or any other model asset; **any ORT runtime boot**; **any inference session** (sessions require the pinned install: `createPinnedInferenceSession`, `ortRuntimePin.ts:227`, refuses with `NOT_PINNED` otherwise); any capture, T1, TR-01 or OCR activity | — | C5a, C5b, C5c, C6, C7 |

**How the operator tells them apart:**
- **The reasoner's model** is loaded once, by a process outside Chrome, before Chrome is opened. It is seen only in the reasoner's terminal.
- **The browser's only contact with it** is a JSON request to `127.0.0.1:8995`.
- **Any model-type request in a browser context, or any sign that ORT booted, is a stop.**

**Why the run-1 check is replaced:** in run 1, `performance.getEntriesByType("resource")` listed only http(s) entries. It therefore cannot show `chrome-extension://` loads, which is how a packaged `.onnx` or `.wasm` would arrive (INFERENCE). Revision 2 removed that check. C5a and C5c read the document's ORT state directly, and C5b uses the Network panel.

**What C5a and C5c can and cannot show (FACT, from `apps/extension/entrypoints/ortRuntime.ts` and `packages/security/src/ortRuntimePin.ts`).** A boot (`bootstrapOrtRealm`) runs three steps in a fixed order:
1. it compiles a tiny inline WebAssembly probe (`assertWasmCompilationAllowed`), with no file fetched and no `ort.env` value written;
2. it sets `ort.env.wasm.numThreads = 1`, `proxy = false` and `logLevel = "error"` (`ortRuntime.ts:61–63`);
3. it fetches the `.wasm` (`ortRuntimePin.ts:150–154`), verifies its hash and length, and only then sets `wasmBinary` (`:185`) and `wasmPaths` (`:189`).

ORT's own library starts with `env.wasm` as `{}`. It never writes `wasmBinary`, and it writes `numThreads` only during backend initialisation, which needs a session; a session needs the pinned install. So:
- **`numThreads` still undefined:** no boot attempt reached step 2, so the only boot path fetched no `.wasm`.
- **`wasmBinary` and `wasmPaths` still undefined:** no successful install, so no session could be created.
- **Residual limitation:** an attempt that stopped at step 1, after compiling only the inline probe, changes nothing C5a, C5b or C5c can see. It is reachable only through `ORT_SMOKE`, which no product bundle sends and §4 forbids.

## 1. Before starting

Record the date and local time, the operator's role (as the owner states it), the machine (W1), the commit and the browser version.

1. **The checkout.** Branch **`feature/m23-dom-only-phase-1`** at **`1b412a7970ccd6e80ed87a713f11b303f4063883`**, whose tree is **`aadf4a16a838fc1a7ec179a560eb679afcfb9f4b`**. Both values must match:

   ```bash
   git rev-parse HEAD HEAD^{tree}
   ```

   `git status --short` must list nothing except these untracked paths: the two M20 records, `M23.23-dom-only-browser-e2e/`, `M23.23-r2-dom-only-browser-e2e/`, `M23.23-r2-run3-dom-only-browser-e2e/` and `M23.23-r3-dom-only-browser-e2e/`, all under `artifacts/experiments/`.

   The build under test was made from this commit, once, before this procedure starts.

   **Do not run `npm run build`,** or anything that builds.
2. **The build's identity.** At the repository root, each of the 9 lines must print `OK`:

   ```bash
   (cd apps/extension/.output/chrome-mv3 && sha256sum -c ../../../../artifacts/experiments/M23.23-r3-dom-only-browser-e2e/logs/expected-product-build.sha256)
   ```

   - **Any `FAILED` line is a stop.**
   - The 9 cover the extension's code, pages and manifest. The packaged ORT files are covered by the `pin:check` pin, and the TR-01 file by the build's own hash check. None of those may load at run time.
3. **The inspection, read-only.** It must exit 0 with `"problems": []`:

   ```bash
   node tests/browser/extension/inspect-product-build.mjs
   ```

4. **The ports.** 8975, 8977 and 8995 must be free.
   - In PowerShell, `Get-NetTCPConnection -LocalPort 8975,8977,8995 -State Listen` prints nothing.
   - **If that tool's output disagrees with itself,** use functional checks instead: a connection to each port is refused.
5. **The reasoner,** in its own standalone terminal window, not a tab inside another application, left running. Run 2 stopped because its services were hosted in tabs that closed. **This is the only model load in the run, and it happens outside the browser.**

   ```bash
   npm run reasoner
   ```

   It must print its model and runtime checks, then the endpoint. Then:

   ```bash
   curl -s http://127.0.0.1:8995/health
   ```

   The reply must name `"service":"pratibimb-reasoner"`, the pinned model and the endpoint `http://127.0.0.1:8995/v1/chat/completions`. Then:

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8977/slots
   ```

   It must print `401`.
   - **Leave the reasoner's terminal visible:** F3 and H4 read it. It prints one line per request, never a body.
   - **This step's `GET /health` lines are expected.** Do not call `/health` again before G5.
6. **The fixture server,** in its own standalone terminal window, left running:

   ```bash
   node tests/browser/demo/server.mjs
   ```

   It serves `http://127.0.0.1:8975/fixture/` and `http://127.0.0.1:8975/declared/`.
7. **Chrome for Testing, with a new, empty profile.** Use a directory that does not exist yet, and record its folder name:

   ```bash
   "$LOCALAPPDATA/ms-playwright/chromium-1243/chrome-win64/chrome.exe" --user-data-dir="$TEMP/pratibimb-m23-23-r3-profile-$(date +%Y%m%dT%H%M%S)" --no-first-run --no-default-browser-check
   ```

8. **The version.** Open `chrome://version`. It must say **153.0.8010.12**. **Record the version number only.**
9. **Load the extension.** Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. **Do not open its service worker or offscreen DevTools yet:** check B3 depends on it.

**Stop conditions, at any point. Stop, record, and shut down (§5):**
- a tab-capture indicator, a screen-sharing bar, or any capture prompt;
- a request for a permission;
- **in any browser context:** a request for, or load of, an `.onnx` file (including `t1-ui-head.onnx` and `tr01-ppocrv4-mobile-det.onnx`), a `.wasm` file, `ort-wasm-*.mjs`, a `.gguf` or any other model asset; a `tr01-worker.js` thread; **any sign that an ORT runtime boot was attempted or completed** (C5a or C5c not `["object", true, true, true]`);
- **in the C0 Network panel:** an extension request to any origin other than its own files and `127.0.0.1:8995`. Two exceptions:
  - H3's two probes, which the CSP blocks before they are sent, are expected;
  - in G5, refused connections to `127.0.0.1:8995` are expected.

  The fixture page's own loads from `127.0.0.1:8975` are not extension requests;
- **C0 not DONE:** the six Network settings not all as stated, or the positive control not passed (no `200`, or no visible `manifest.json` request). The run ends before C1;
- **C10b returning `["AMBIGUOUS", n]`:** not exactly one matching fixture tab;
- a click on anything other than the declared control, or more than one click in a turn;
- **a click event on a fixture control that is neither the extension's** (C10b) **nor declared by the operator:** an unexplained action;
- a stored value or real personal data appearing anywhere it should not;
- **before G5:** the reasoner's terminal reporting that it stopped, exited or refused. Also a `FAILED` hash line in §1;
- any action the operator did not expect and cannot explain.

## 2. Scenarios

### A. Installation and identity

| ID | Do | Expect | Maps to |
|---|---|---|---|
| A1 | Read the extension's card in `chrome://extensions` | loaded with no error; named **PratiBimb — Page Assistant (Development build)** | A1 |
| A2 | Open its **Details** | **Permissions:** nothing that implies capture. **Record the permission and site-access entries exactly as Chrome shows them; do not record the extension's ID or its source path.** Documented: neither `offscreen` nor `sidePanel` carries a warning. **Site access:** `http://127.0.0.1/*`. "Read and change all your data on all websites" must **not** appear | A2 |
| A3 | Hover over the toolbar button (pin it from the puzzle menu if needed) | the title is **PratiBimb — Page Assistant** | A4 |
| A4 | Read the card, the details page, the tooltip and, later, the panel | no "minimal host", "minimal MV3", "experiment" or "not the product" | — |
| A5 | Note any warning or notice Chrome shows at load or later | **RECORDED.** None is expected, and none may be inferred | — |
| A6 | Look, without searching exhaustively, for *"Run PratiBimb's offscreen runtime for DOM-based browser assistance."* anywhere in Chrome's UI | **RECORDED:** seen, and where; or not seen. Not seen does not prove it is never shown | — |

### B. Toolbar, side panel and offscreen lifecycle

| ID | Do | Expect | Maps to |
|---|---|---|---|
| B1 | In `chrome://extensions`, read the extension's **Inspect views** | `service worker` at most. **No `offscreen.html`** | — |
| B2 | Open a new tab on `http://127.0.0.1:8975/fixture/`. Click the extension's **toolbar button** (not the page) | the side panel opens on this tab, headed **PratiBimb — Page Assistant (Development build)**, with the approved description and privacy sentence. **No capture prompt, and no grant asked for** | A3, A5 |
| B3 | Refresh `chrome://extensions` and read **Inspect views** again | **`offscreen.html` is now listed.** The panel's `HOST_STATUS` created it, as the only normal route that does (M23.16) | — |
| B4 | Read the panel | **no Status box,** and nowhere `NEEDS_USER`, `captureStatus`, `NO_GRANT` or worker identifiers | A7 |
| B5 | Open the service worker's DevTools from **Inspect views**. In its Console: `__host.captureState().grants` | `[]` | C1, D3 |
| B6 | Close the panel. Press **`Ctrl+Shift+Y`**. Then click the toolbar button three times | the panel opens from the shortcut. Repeated clicks open it and start nothing. `__host.captureState().grants` is still `[]` | A6 |
| B7 | Throughout | everything works with neither `activeTab` nor `tabCapture`: no permission prompt, no error on the extension's card | — |

### C. A normal DOM-only task (fixture `/fixture/`, scenario "allow")

| ID | Do | Expect | Maps to |
|---|---|---|---|
| C0 | **Setup, after B3 and before C1.** From **Inspect views**, open the **offscreen document's** DevTools and select **Network**. **Set the panel so extension-origin requests are visible, and leave it so until H1:** recording on (the record button red); **Preserve log** ticked; the **All** type filter selected; the text filter box **empty**; **Invert** unticked; **Hide extension URLs** unticked (under **More filters**, or as a checkbox in older layouts). **Report each of these, having looked at it,** before C1. Leave this window open until the end of H. Never open a request's **Payload**, **Preview** or **Response** tab. **Then two reads, in this order.** (1) **Positive control,** in the **offscreen** Console: `await fetch(chrome.runtime.getURL("manifest.json")).then((r) => r.status)`. (2) In the **service worker's** Console: `const c0InstanceId = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "STATE" })).instanceId; c0InstanceId`. **Leave (2)'s output and the `c0InstanceId` binding in that Console for H0; never record the identifier** | **DONE only when all of these hold:** the six panel settings reported as above before C1; (1) returned `200`; **and a `manifest.json` request from the extension's own origin is visible in the Network panel**, proving the panel records extension-origin requests with these settings. **If the `manifest.json` request is not visible, C0 is FAIL, even if (1) returned `200`: it is never assumed successful.** A FAIL at C0 is a stop: the run ends before C1. **Record only "positive control: pass" or "fail" and the six settings as checked or not; never the URL or the extension's ID.** (2)'s full identifier stays on screen for H0 | — |
| C5a | **Straight after C0, before C1 and before any task.** In the **offscreen** DevTools Console: `[typeof ort, ort.env.wasm.numThreads === undefined, ort.env.wasm.wasmBinary === undefined, ort.env.wasm.wasmPaths === undefined]` | `["object", true, true, true]`: the ORT library is present; **no boot attempt has reached the step before the `.wasm` fetch**; and **no pinned install has happened** in this document (see "What C5a and C5c can and cannot show"). **Anything else is a stop** | D1 |
| C1 | In the panel, type the goal **"Submit my application with my registered mobile number."** Press **Read this page** | the page's controls are listed, and the line reads `Read http://127.0.0.1:8975. Choose a control and what clicking it should do.` **Record whether the exact line was seen** | B1 |
| C2 | Choose **Submit application — button**, then **It becomes unavailable (greyed out)**. Press **Add expected result**, then **Start task** | the expectation is listed; the run starts; consent appears (section E) | B2, B3 |
| C3 | Press **Allow once** (in the panel). If a later turn asks for consent again, press **Deny** and record which turn | **PASS requires turn 1 of the panel's result to read `clicked #submit → CONFIRMED`.** **Record the task outcome separately; it is never the pass criterion.** If turn 1 is a refusal, `NOT_CONFIRMED` or `UNKNOWN`, record its code: C3 is **FAIL**. That includes `NO_VAULT`, which means the page was hidden (conduct rule 5). Never re-run it to turn it into a PASS (§3) | B4 |
| C4 | Watch the tab strip and the window throughout | **no tab-capture indicator,** and no screen-sharing bar | B5, C2 |
| C5b | **Read at the end, with H1.** In the offscreen **Network** panel, from C0 to the end, **with C0's six settings unchanged** (confirm them again before reading) | **Permitted:** the extension's own files, **including C0's positive-control `manifest.json` request**, and the reasoner endpoint. **Prohibited:** any request for an `.onnx`, a `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js`, a `.gguf` or any other model asset. Record only the kinds of request seen | D1 |
| C5c | **At the end of the run: after G5, before H0.** Repeat C5a's line in the offscreen Console | `["object", true, true, true]` again: no boot attempt reached the `.wasm` fetch, and no install happened, at any point during the run. **Anything else is a FAIL** | D1 |
| C6 | In the offscreen DevTools: **Sources → Threads** | **no `tr01-worker.js`** | D2 |
| C7 | In the service worker's Console: `const t = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result; [t.ports.perception, t.perceptionBoot, t.loop.turns.map((x) => x.handoff?.capability), t.loop.turns.map((x) => x.handoff?.elements.every((e) => e.source === "dom"))]` | `[]`, `null`, each capability `{ backend: "none", tiers_fired: ["T0","T2"] }`, each `true`. **Record only these four results.** In this record, `T2` means sanitization (`packages/privacy/src/sanitize.ts:95`), not OCR | D6 |
| C8 | In the service worker's Console: `/iVBORw0KGgo\|data:image/.test(JSON.stringify(__host.seen))` | `false` | D5 |
| C9 | In the service worker's Console: `["perceiveOnce", "consumeProbe", "ticketProbe", "mintStreamId"].filter((n) => n in __host)` | `[]` | D7 |
| C10 | **Now, before D4 reloads the page:** run F2, F3 and C10b | **DONE.** Each has its own state | — |
| C10b | **At C10, with only B2's fixture tab open on `/fixture/`.** In the service worker's Console: `await (async () => { const m = (await chrome.tabs.query({ url: "http://127.0.0.1/*" })).filter((x) => { if (!x.url) return false; const u = new URL(x.url); return u.protocol === "http:" && u.hostname === "127.0.0.1" && u.port === "8975" && u.pathname === "/fixture/"; }); if (m.length !== 1) return ["AMBIGUOUS", m.length]; const a = await __host.pageAudit(m[0].id, 0); return [m.length, a.instances, a.e6Clicks, a.transport.firesStarted, a.transport.firesCompleted, a.transport.dispatchRequests]; })()` | **`[1, 1, 0, 1, 1, 1]`** when the panel lists exactly one clicked turn, as in C3. `pageAudit` runs **only if exactly one tab matches** (protocol `http:`, host `127.0.0.1`, port `8975`, path `/fixture/`, each compared on the parsed URL). **`["AMBIGUOUS", n]` means zero or several matching tabs: C10b is FAIL and a stop; record "ambiguous" and n only.** See "What C10b establishes" below the table. **Record only these numbers** | — |

**What C10b establishes.** The first value is the tab query's own count. The other five are the page agent's own counts, kept in the content script's world, where the extension's click events are constructed (`packages/extension-transport/src/pageAgent.ts:267–276`; counters at `:323`, `:350`, `:378`, `:390`). They are read through the product worker's `__host.pageAudit` (`host/background.ts:175–176`), whose handler only replies (`host/content.ts:113–121`). The read is **read-only**: `audit()` returns copies, and the structural reading it includes only reads.

| # | Field | Expected | What it establishes |
|---|---|---|---|
| 1 | matching fixture tabs (`m.length`) | `1` | exactly one tab's parsed URL is `http:`, `127.0.0.1`, port `8975`, path `/fixture/` (a query or fragment would still match, and so be counted), so the audit comes from **that** tab. With any other count the expression stops before `pageAudit` and returns `["AMBIGUOUS", n]`. The audit reads frame 0, the only frame the content script runs in: the manifest's `content_scripts` does not set `all_frames` |
| 2 | `instances` | `1` | the content script ran once in this document (`content.ts:57–58`): no duplicate injection. The counters live in that one run, so a reload starts them afresh. That is why C10b is read before D4 reloads |
| 3 | `e6Clicks` | `0` | **a structural constant in the product build, not a measurement.** It is declared at `content.ts:60` and never incremented, because the E6 mechanism is absent (only its empty stub is bundled). It confirms the build, not the run's behaviour |
| 4 | `firesStarted` | `1` | the page agent began **one** click sequence. It is counted before the sequence fires, so a sequence that fails part-way still counts. This is the extension's only click path (`host-lib/page-surface-dom.ts:236–248`, one `click` event per sequence) |
| 5 | `firesCompleted` | `1` | that sequence completed. If this were lower than field 4, a sequence threw part-way |
| 6 | `dispatchRequests` | `1` | the agent received one `DISPATCH`, counted on receipt, including refused ones. A redelivery would show 2 with field 4 still 1 |

**What C10b does not establish:**
- **The physical source of any other click event.** It counts only what the extension's page agent dispatched in this document. It cannot see a person's input, a browser feature, or another extension (the profile has none).
- **Its reconciliation with D1:** the click events D1 counts must equal field 4 plus the operator's **declared** clicks on `#submit`. Under the conduct rules that is 0, so D1 should be 1. **Any surplus is an undeclared non-extension click.** Its source cannot be identified here, and it is a stop condition.

**General rule:** if the panel lists k clicked turns, fields 4, 5 and 6 must each equal k, with fields 1 and 2 equal to 1 and field 3 equal to 0. Anything else is a **FAIL**.

### D. Click safety and result verification

| ID | Do | Expect | Maps to |
|---|---|---|---|
| D1 | Open the fixture page's own DevTools **with F12 or Ctrl+Shift+I**, not by right-clicking the page. In its Console, after C10: `__submitEvents.filter((e) => e.type === "click").length` | **equal to C10b's `firesStarted` plus the operator's declared clicks on `#submit`:** `1`, with no declared clicks. **Never more than one per confirmed turn.** A surplus is a **FAIL**, and a stop condition | F4 |
| D2 | Compare the clicked control with the declared one | the same control | — |
| D3 | Read the panel's result line | each turn's verdict is the verifier's own: `CONFIRMED`, or a stop that names why not. A task outcome is never shown in place of a turn's verdict | F3 |
| D4 | **Stale target.** Reload the fixture tab (F5). In the panel press **Read this page**, then reload the tab again, then repeat C2 | **refused: nothing is clicked.** Record the code shown (for example `DOCUMENT_CHANGED` or `DECLARATION_STALE`). `__submitEvents` click count is `0` | F1 |

### E. Consent and private-data boundaries

| ID | Do | Expect | Maps to |
|---|---|---|---|
| E1 | Read the consent screen in C3, before answering | it names the site, the field and the kind of value; shows **only a masked preview**; and offers exactly **Allow once** and **Deny** | E1 |
| E2 | Throughout the consent screen | **nowhere says `NEEDS_USER`** | — |
| E3 | Reload the fixture tab. Run C1 and C2 again, and press **Deny** | **nothing restored** (*Confirm mobile number* stays empty), **nothing clicked**, and the panel says so (`STOPPED_REFUSED`). Then run F5 | E2 |
| E4 | Throughout | **only the fixture's synthetic values.** Type nothing but the goal sentences given here, and only in the side panel. Enter no real personal data anywhere | — |

### F. Turn budget (3) and turn ceiling (5): two different numbers

**What this section relies on (FACT, from the source at the baseline tree; first recorded in M23.22 and M23.22A):**
- **What a turn is.** One full pass through every gate: read the page, sanitize, verify, at most one request to the reasoner, validate, re-read, consent if a value is restored, restore, one click, verify the result (`packages/orchestrator/src/loop.ts:4–14`).
  - A turn makes **at most one HTTP request** to the reasoner, with no retry (`packages/reasoner/src/localModel.ts:231`).
  - The deterministic fallback planner runs inside a turn and makes no request.
  - Consent, clarification, validation and re-reads happen inside a turn and never start another.
- **3 is the panel's budget.** The panel sends `TASK_START` with no `maxTurns` (`host/sidepanel/main.ts:340`), and the offscreen document uses 3 (`host/offscreen/main.ts:684`).
- **5 is the internal hard ceiling** (`MAX_TASK_TURNS`, `loop.ts:43`). Anything above 5 is refused, never reduced to fit (`loop.ts:83–88`). **The panel cannot request it, so it is not tested here.** Its evidence is in `apps/extension/test/domOnlyTaskPath.test.ts:678` and `:691`, and `packages/orchestrator/test/loop.test.ts:180`.
- **When a task stops** (`loop.ts:128–136`):
  - at the first refused or unverified turn;
  - when the model says `done`;
  - when the fallback planner answered;
  - when the model repeats its last plan;
  - after 3 confirmed turns.
- **A model's `done` turn** has no action record and is never a confirmed action (`machine.ts:798–801`, `1172–1173`).
- **Each new task starts again at turn 1.** Nothing resumes.

| ID | Do | Expect |
|---|---|---|
| F1 | Before and after the C task, read the panel | no turn setting is offered, and no number of turns is claimed. The result line lists its turns as `turn 1: …; turn 2: …` |
| F2 | **At C10.** In the service worker's Console: `const l = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [l.maxTurns, l.turns.length, l.confirmedActions, l.outcome, l.turns.map((x) => x.requestId.split(".").pop())]` | See the expected result below the table. **Record only these five results** |
| F3 | **At C10.** Count every `POST /v1/chat/completions` line the reasoner's terminal has printed so far. The C task is the first task, so all of them are its own. Ignore `GET /health` and `OPTIONS` lines. Record the number | **no more than** F2's turn count. More requests than turns is a **FAIL** |
| F4 | Only if F2's outcome is `STOPPED_TURN_BUDGET` | exactly 3 turns and 3 confirmed actions; anything else is a **FAIL**. Otherwise record **NOT APPLICABLE**: the `/fixture/` task needs one click |
| F5 | **Straight after E3,** in the service worker's Console, run F2's read in its own scope (no top-level `const`, so it is safe after F2 in the same Console): `await (async () => { const l = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; return [l.maxTurns, l.turns.length, l.confirmedActions, l.outcome, l.turns.map((x) => x.requestId.split(".").pop())]; })()` | `maxTurns` is `3` again, the turns start again at `t1`, and the relation in F2 holds (a denied single turn gives 1 turn and 0 confirmed actions). A new task never continues an old count |
| F6 | — | **DONE (complied).** Send no `TASK_START` or other message from DevTools to change the budget, and do not try to reach 5. That path is not part of the product, and testing it is outside this procedure |

**F2 expected result**, in the order the expression returns it:

1. `maxTurns` is `3`.
2. The turn count is from 1 to 3, and equals the number of turns the panel listed.
3. `confirmedActions` depends on the outcome:
   - **turns − 1** for `COMPLETED_AS_DECLARED`, `STOPPED_REFUSED` or `STOPPED_UNVERIFIED`;
   - **equal to turns** for `STOPPED_SINGLE_TURN_PLANNER`, `STOPPED_NO_PROGRESS` or `STOPPED_TURN_BUDGET`.

   Any other combination is a **FAIL**.
4. The outcome.
5. `["t1", …]`, counting up from `t1` with no gap.

**If the outcome is `COMPLETED_AS_DECLARED`:** the panel's last turn reads "the model said the task is done", and every earlier turn reads "clicked … → CONFIRMED".

### G. Fail-closed behaviour (synthetic pages only; nothing destructive)

| ID | Do | Expect |
|---|---|---|
| G1 | **Invalid target.** Open a new tab on `about:blank`, open the panel there, press **Read this page** | **"Could not read the page (…)"**, and nothing else happens. Record the code only |
| G2 | **Stale target** | as D4 |
| G3 | **Failed postcondition.** Open `http://127.0.0.1:8975/declared/`. Goal **"Request a callback."** Choose **Request a callback — button** and **It becomes unavailable (greyed out)**, then start. Do not touch the page | **the result is never `CONFIRMED`.** Expected: `STOPPED_UNVERIFIED` after at most one click, or a refusal before any. **A completed result is a FAIL.** In the page's Console (opened with F12), `__clicks.callback` is at most `1` |
| G4 | **Unsupported operation** | **NOT RUN, unless it happens by itself:** it cannot be induced without manipulation. If the model proposes anything but a click on the declared control, the result must say it was refused and that nothing was done |
| G5 | **Reasoner unavailable, run last.** Stop the reasoner (`Ctrl+C` in its terminal, or `npm run reasoner:stop`). Confirm `curl -s http://127.0.0.1:8995/health` fails. Reload the fixture tab and run C1 and C2. **When consent appears, press Allow once.** Then, in the service worker's Console: `const g = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [g.turns.length, g.turns[0].reasonerKind, g.turns[0].act?.verification?.verification, g.outcome, g.confirmedActions]` | **Consent is asked before any value is restored.** Turn 1 reads `clicked #submit → CONFIRMED`. The expression returns exactly `1`, `"DETERMINISTIC_FALLBACK"`, `"CONFIRMED"`, `"STOPPED_SINGLE_TURN_PLANNER"`, `1`. **Any other result is recorded as observed and is a FAIL. It is not reinterpreted as a PASS.** A connection error to `127.0.0.1:8995` in the offscreen Console is expected here, and is not a stop condition. **Do not restart the reasoner within this session** |

**A verification failure must never be followed by an action the operator did not approve.**

### H. Privacy and network observation (DevTools only; no packet capture, nothing installed)

| ID | Do | Expect |
|---|---|---|
| H0 | **First in H, after C5c.** In the service worker's Console, where C0's binding still exists: `await (async () => { const h = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "STATE" })).instanceId; return [h, h === c0InstanceId]; })()`. The second value compares the **complete** UUID with C0's; also check by eye that the first value matches C0's output, still on screen | **`[<the same UUID as C0>, true]`:** the same offscreen document throughout, so the Network capture from C0 is unbroken. **Record only "same document: true" or "false"; never either identifier.** If the expression throws (for example `ReferenceError`, because C0's binding is gone) or C0's output is no longer visible, H0 is **FAIL** (cannot be verified) |
| H1 | Read the offscreen **Network** panel opened at C0, covering C to G | requests only to the extension's own files and `http://127.0.0.1:8995/v1/chat/completions`, plus its preflight if one appears; G5's refused connections to that endpoint are expected. **No other origin, and nothing C5b prohibits** |
| H2 | Select a reasoner request; read only its **Headers** and size | `content-type: application/json`; no image type, no multipart. **Record only the content type and the two absences;** not the URL, `Origin` or any other header. **Do not open its Payload, Preview or Response tab, and do not copy its body into any record** |
| H3 | In the offscreen Console: `await fetch("http://127.0.0.1:8977/health").catch((e) => e.name)`, then the same for `http://127.0.0.1:8995/health` | `TypeError` each time, with a CSP violation: only the exact reasoner path is allowed. These two blocked probes are expected, and are not a stop condition. Record `TypeError` and "CSP", not the console message. **Do not probe any non-loopback address** |
| H4 | Read the reasoner's terminal | **apart from §1's `GET /health` lines:** requests only during tasks, and only `POST` (or `OPTIONS`) to `/v1/chat/completions`. **No `422 … REFUSED tripwire=` lines** |
| H5 | Before saving anything | the record holds no stored value, preview text, page text, accessible name, prompt, model output, token, full task id, offscreen instance id, the extension's ID or the positive-control request's URL, or local path (§6) |

## 3. During the run

- **Keep to the order above:**
  - C0 and C5a after B3;
  - C10 (F2, F3, C10b) after C9;
  - F5 after E3;
  - G5 last of the scenarios;
  - then C5c, then H0–H5.
- **Write each result as it happens.**
  - For a Console expression, record only the values listed in its row.
  - **If an expression throws,** record FAIL and the error's name only (for example `TypeError`), never its message.
- **Do not re-run a check to turn a FAIL into a PASS:** record both, in order. A failed gate criterion is never re-graded.
- **Declare any page interaction** outside the conduct rules as soon as it happens.

## 4. Scenario boundaries

- **Permitted:**
  - the steps above, on `127.0.0.1:8975/fixture/`, `127.0.0.1:8975/declared/` and `about:blank`;
  - reading DevTools;
  - the Console expressions in the authorised list below, exactly as written;
  - the page interactions the conduct section allows.
- **Prohibited:**
  - any other site or real account;
  - real personal data;
  - an evidence build;
  - `npm run build` or the harness;
  - changing the turn budget, the page's code or the extension's files;
  - **clicking, focusing or typing on fixture-page controls by hand;**
  - **sending any message by hand other than through an authorised expression:** this includes **`ORT_SMOKE`**, `TASK_START`, and anything sent through `__host.toOffscreen`;
  - any `__host` call or Console expression not in the authorised list, and any modified, extended or improvised version of one;
  - screen recording;
  - packet capture.

**Console expressions:** The operator may execute only the exact Console expressions explicitly listed in this approved procedure. Sending any other message manually, including ORT_SMOKE, is prohibited. Do not modify, extend or improvise the authorised expressions.

**The authorised Console expressions.** This is the complete list. Each is copied exactly from its row; where a row says "repeat" or "the same for", or reads a value without spelling out the expression (D4's `__submitEvents` click count), the exact text is written out here. Run each only at its row, in the Console named.

| # | Row | Console | Exact expression | Sends an extension message |
|---|---|---|---|---|
| 1 | B5 | service worker | `__host.captureState().grants` | no |
| 2 | B6 | service worker | `__host.captureState().grants` | no |
| 3 | C0 (1) | offscreen | `await fetch(chrome.runtime.getURL("manifest.json")).then((r) => r.status)` | no |
| 4 | C0 (2) | service worker | `const c0InstanceId = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "STATE" })).instanceId; c0InstanceId` | `STATE` |
| 5 | C5a | offscreen | `[typeof ort, ort.env.wasm.numThreads === undefined, ort.env.wasm.wasmBinary === undefined, ort.env.wasm.wasmPaths === undefined]` | no |
| 6 | C5c | offscreen | `[typeof ort, ort.env.wasm.numThreads === undefined, ort.env.wasm.wasmBinary === undefined, ort.env.wasm.wasmPaths === undefined]` | no |
| 7 | C7 | service worker | `const t = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result; [t.ports.perception, t.perceptionBoot, t.loop.turns.map((x) => x.handoff?.capability), t.loop.turns.map((x) => x.handoff?.elements.every((e) => e.source === "dom"))]` | `TASK_STATUS` |
| 8 | C8 | service worker | `/iVBORw0KGgo\|data:image/.test(JSON.stringify(__host.seen))` | no |
| 9 | C9 | service worker | `["perceiveOnce", "consumeProbe", "ticketProbe", "mintStreamId"].filter((n) => n in __host)` | no |
| 10 | C10b | service worker | `await (async () => { const m = (await chrome.tabs.query({ url: "http://127.0.0.1/*" })).filter((x) => { if (!x.url) return false; const u = new URL(x.url); return u.protocol === "http:" && u.hostname === "127.0.0.1" && u.port === "8975" && u.pathname === "/fixture/"; }); if (m.length !== 1) return ["AMBIGUOUS", m.length]; const a = await __host.pageAudit(m[0].id, 0); return [m.length, a.instances, a.e6Clicks, a.transport.firesStarted, a.transport.firesCompleted, a.transport.dispatchRequests]; })()` | `DISPATCH_AUDIT`, through `__host.pageAudit` |
| 11 | D1 | fixture page (`/fixture/`) | `__submitEvents.filter((e) => e.type === "click").length` | no |
| 12 | D4 | fixture page (`/fixture/`) | `__submitEvents.filter((e) => e.type === "click").length` | no |
| 13 | F2 | service worker | `const l = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [l.maxTurns, l.turns.length, l.confirmedActions, l.outcome, l.turns.map((x) => x.requestId.split(".").pop())]` | `TASK_STATUS` |
| 14 | F5 | service worker | `await (async () => { const l = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; return [l.maxTurns, l.turns.length, l.confirmedActions, l.outcome, l.turns.map((x) => x.requestId.split(".").pop())]; })()` | `TASK_STATUS` |
| 15 | G3 | fixture page (`/declared/`) | `__clicks.callback` | no |
| 16 | G5 | service worker | `const g = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [g.turns.length, g.turns[0].reasonerKind, g.turns[0].act?.verification?.verification, g.outcome, g.confirmedActions]` | `TASK_STATUS` |
| 17 | H0 | service worker | `await (async () => { const h = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "STATE" })).instanceId; return [h, h === c0InstanceId]; })()` | `STATE` |
| 18 | H3 (1) | offscreen | `await fetch("http://127.0.0.1:8977/health").catch((e) => e.name)` | no |
| 19 | H3 (2) | offscreen | `await fetch("http://127.0.0.1:8995/health").catch((e) => e.name)` | no |

## 5. Shutting down

1. Close Chrome: every window of the temporary profile.
2. Stop the fixture server (`Ctrl+C`).
3. Stop the reasoner, if G5 has not: `Ctrl+C` in its terminal, or `npm run reasoner:stop`.
4. Confirm that ports 8975, 8977 and 8995 are free, and that `models/.reasoner-state.json` is gone.
5. **Keep the temporary profile directory** until the owner has reviewed the record.
6. Record that each step happened.

## 6. Evidence

**Location:** `artifacts/experiments/M23.23-r3-dom-only-browser-e2e/`.
- It already holds this text, the expected build hashes and the blank record. **It holds one run.** If the record is already filled in, stop: another run needs the owner's decision and its own directory.
- **The directories of runs 1 and 2 are never written to,** and neither is `M23.23-r2-run3-dom-only-browser-e2e/`.
- Nothing is written to any other historical directory, and nothing is overwritten.

**Files:**
- `README.md`;
- `decision.md`;
- the approved procedure: this text, frozen as `procedure-APPROVED.md`, with its SHA-256 in the record;
- `logs/expected-product-build.sha256`, the nine approved hashes;
- `logs/w1-m23-23-r3-e2e-record.json`.

**What an `observed` field may hold:** states, codes, counts, the kinds of file, and the fixed phrases in this procedure's Expect column. Nothing copied from a page, a consent screen, a request or a Console message.

**Never recorded:**
- personal browser data or real private information;
- stored values, preview text, page text, accessible names, prompts or model output;
- the full `TASK_STATUS` output or the page audit's `fires` list;
- full task ids, offscreen instance ids (the complete UUIDs shown at C0 and H0 stay in DevTools), or the positive-control request's URL;
- model weights;
- authentication secrets, including the reasoner's per-launch key;
- the extension's ID;
- unredacted local paths. Record the profile by its folder name only.

**Screenshots:** none, unless the owner separately approves them.

**Before committing:** read every file once for the above. Nothing is committed until the owner has seen the record, and the commit itself needs the owner's authorisation.

## 7. The gate (PR #95's browser E2E condition)

**The gate passes only if every line holds:**

| Part | Required |
|---|---|
| §1 | the checkout is at `1b412a7970ccd6e80ed87a713f11b303f4063883` with the baseline tree; the hashes are 9 of 9 `OK`; the inspection reports `problems: []`; the ports are free; the reasoner's pin checks passed and `/health` is as stated; 8977 returns `401`; the version is 153.0.8010.12 |
| A | A1–A4 **PASS**. A5 and A6 **RECORDED** (never graded) |
| B | B1–B7 **PASS** |
| C | **C0 DONE: the six Network settings (recording on, Preserve log, All, empty text filter, Invert off, Hide extension URLs off) reported before C1, and the positive control passed** (`200`, **and** an extension-origin `manifest.json` request visible); C10 **DONE**; **C5a and C5c PASS** (`["object", true, true, true]`); **C5b PASS**; C1, C2, C4 and C6–C9 **PASS**; **C3 PASS: turn 1 reads `clicked #submit → CONFIRMED`** (the task outcome is recorded separately and never substitutes for it); **C10b PASS** (exactly one matching fixture tab, and `[1, 1, 0, 1, 1, 1]` for one clicked turn) |
| D | D1–D4 **PASS**. D1's count equals C10b's field 4 (`firesStarted`) plus the operator's declared clicks |
| E | E1–E4 **PASS** |
| F | F1, F2, F3 and F5 **PASS**; F4 **PASS** or **NOT APPLICABLE**; F6 **DONE** |
| G | G1–G3 and G5 **PASS**; G4 **PASS** or **NOT RUN** |
| H | **H0 PASS** (the complete `instanceId` equal at C0 and H0: same offscreen document throughout); H1–H5 **PASS** |
| Throughout | **no stop condition fired.** No capture, T1, TR-01 or OCR activity, no ORT runtime boot, no inference session, and no model asset (`.onnx`, `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js`, `.gguf` or other) loaded in any browser context. The only model load is the pinned reasoner model in `llama-server`, outside the browser, after its pin checks passed at §1 step 5. **No undeclared page interaction; no click event the extension and the operator's declarations do not account for** |
| §5 | every shutdown step recorded; the profile kept |

**Anything else means the gate is not passed.** In that case PR #95 stays a draft, and the owner decides what follows.
