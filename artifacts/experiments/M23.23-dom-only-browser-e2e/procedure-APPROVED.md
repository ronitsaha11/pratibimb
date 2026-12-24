# M23.23 — human-operated Chrome browser E2E test of the DOM-only product — procedure — APPROVED

> **Status: APPROVED BY THE OWNER (2026-11-09, after the M23.22C review). NOT AUTHORISED TO RUN. NOT RUN.** Approval covers this text only: starting services, the browser run, the evidence record, any commit, any push or PR, and any merge each need separate authorisation.
> - **Source:** `artifacts/experiments/M23.19A-chrome-smoke-readiness/smoke-test-procedure-PROPOSED.md`, which stays PROPOSED and unchanged. Revised here for the M23.21 build, following the M23.22 preflight and the M23.22A completion-state audit.
> - **Approvals needed before any step, each given separately:**
>   1. the owner approves this text;
>   2. the operator authorises the run.
>
>   This approved text is frozen as `procedure-APPROVED.md`, and its SHA-256 is recorded in the evidence. It was approved from the reviewed draft `procedure-OWNER-REVIEW-DRAFT.md`; only this status metadata differs.
> - **What running it involves:**
>   - starting the local reasoner. It is **outside the browser**: it verifies its pins, loads the one pinned language model into `llama-server`, and runs the task's inference there (see "Model and inference boundary");
>   - starting the fixture server;
>   - launching Chrome for Testing;
>   - loading the extension;
>   - operating two synthetic pages.
> - **What a pass means:** on W1, with this operator, on the synthetic fixtures, once. **It is PR #95's browser E2E gate.** It is not a reliability, cross-machine, independent-operator, real-site or performance claim, and **it accepts no acceptance criterion and signs no gate.** ADR-0015 stays PROPOSED, GOV-01 stays pending, FR-01 stays DEFERRED — NOT AUTHORISED, and B-07 stays BLOCKED.
> - **Architecture under test:** the DOM-only Phase 1 product (OD-P, OD-R). The browser checks confirm that something is **absent** from every extension context: frame capture, T1, TR-01, OCR, any model asset, and any inference session. The only inference is the local reasoner's, outside the browser. Nothing here exercises or authorises Phase 2.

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

`tests/browser/extension/run-product-smoke.mjs` is not used, for three reasons. Each is a FACT from its source:

| What the harness does | Why that matters here |
|---|---|
| Rebuilds the product before launching (`execSync("npm run build")`) | the build under test would be a new one, not the inspected one |
| Calls `__host.ensureOffscreen()` itself, before the person opens the panel | **check B3 could not be observed:** that `HOST_STATUS` creates the offscreen document |
| Writes its record into `artifacts/experiments/M20-runnable-measured-product/logs/` | the record would sit among the historical M20 evidence, not in M23.23's directory |

**The cost of manual mode:** there is no automatic event trail. The operator records codes by hand (§6), and some checks read named properties in DevTools.

## Model and inference boundary (FACT, from the source and build at `56afa8b`)

| | What | Where it happens | How the operator sees it |
|---|---|---|---|
| **Allowed, outside the browser** | the **one pinned language model**, `models/qwen2.5-0.5b-instruct-gguf/qwen2.5-0.5b-instruct-q4_k_m.gguf` (Qwen2.5-0.5B-Instruct Q4_K_M, pinned in `scripts/reasoner/pin.json`), loaded by **`llama-server`** from the pinned runtime `models/llama.cpp-b10956/`. Only `npm run reasoner` starts it, and only after the launcher has verified both pins | its own process, bound to `127.0.0.1:8977` behind a per-launch key (`scripts/reasoner/upstream.mjs:46`), with the front on `127.0.0.1:8995` | **only in the reasoner's terminal:** its pin checks and ready line at §1 step 5, then one line per request. Never in the browser |
| **Allowed in the browser** | the extension's own code and pages; **`ort.all.min.js`**, the ONNX Runtime **JavaScript library** that `offscreen.html` includes as a script (code, not a model); and **JSON** `POST` requests to `http://127.0.0.1:8995/v1/chat/completions` | the offscreen document | the C0 Network panel and C5's resource list |
| **Packaged, but must never load** | `tr01-ppocrv4-mobile-det.onnx`, `ort-wasm-simd-threaded.jsep.wasm`, `ort-wasm-simd-threaded.jsep.mjs` and `tr01-worker.js` are in the product build's directory. **Being on disk is expected and is not a stop.** `t1-ui-head.onnx` is not packaged in a product build. In source, the only code that would fetch the `.wasm` or create an inference session (`ensurePerception`, `host/offscreen/main.ts:122–143`) is reachable only from evidence-build branches (`main.ts:334–336`, `429–431`, `470`) | — | — |
| **Prohibited in every browser context** | any request for, or load of: an `.onnx` file, a `.wasm` file, `ort-wasm-*.mjs`, `tr01-worker.js`, a `.gguf` or any other model asset; any inference session; any capture, T1, TR-01 or OCR activity. The side panel, worker and content-script bundles contain no ONNX, `.wasm` or ORT reference at all | — | a matching URL in the C0 Network panel or C5's resource list; a `tr01-worker.js` thread (C6); a non-`null` `perceptionBoot` or a non-empty `ports.perception` (C7) |

**How the operator tells them apart:**
- **The reasoner's model** is loaded once, by a process outside Chrome, before Chrome is opened, and is seen only in the reasoner's terminal.
- **The browser's only contact with it** is a JSON request to `127.0.0.1:8995`.
- **Any model-type file appearing in a browser context is a stop,** whatever its origin, including the extension's own `chrome-extension://` URLs.

## 1. Before starting

Record the date and local time, the operator's role (as the owner states it), the machine (W1), the commit and the browser version.

1. **The checkout.** Branch **`fix/m23-21-product-reliability`**, with HEAD at **`56afa8befa7371b62bd7fd3994ae5d40437cf2b7`**. The tree must be clean apart from the two untracked M20 records.

   ```bash
   git rev-parse HEAD
   ```

   **Do not run `npm run build`,** or anything that builds: it would replace the build under test.
2. **The build's identity.** In a terminal at the repository root, each of the 9 lines must print `OK`:

   ```bash
   (cd apps/extension/.output/chrome-mv3 && sha256sum -c ../../../../artifacts/experiments/M23.21-product-reliability/logs/expected-product-build.sha256)
   ```

   - **Any `FAILED` line is a stop:** the build is not the one inspected.
   - The 9 hashes are M23.21's record of the product build of `56afa8b`. Its JavaScript is byte-identical to the `8d3ce5f` build that M23.19 and M23.20 tested; only `manifest.json` differs.
   - The 9 cover the extension's code, pages and manifest. The packaged ORT files are covered by the `pin:check` pin, and the TR-01 file by the build's own hash check. None of those may load at run time (see "Model and inference boundary").
   - The parentheses keep the terminal out of `.output`, because a terminal left there can block a later build.
3. **The inspection, read-only.** It must exit 0 with `"problems": []`:

   ```bash
   node tests/browser/extension/inspect-product-build.mjs
   ```

4. **The ports.** 8975, 8977 and 8995 must be free. In PowerShell, this must print nothing: `Get-NetTCPConnection -LocalPort 8975,8977,8995 -State Listen`.
5. **The reasoner,** in its own terminal, left running. **This is the only model load in the whole run, and it happens outside the browser.** The launcher verifies the pinned model and runtime, then starts `llama-server` with that model, which serves the task's inference:

   ```bash
   npm run reasoner
   ```

   It must print its model and runtime checks, then the endpoint. Then, in another terminal:

   ```bash
   curl -s http://127.0.0.1:8995/health
   ```

   The reply must name `"service":"pratibimb-reasoner"`, the pinned model, and the endpoint `http://127.0.0.1:8995/v1/chat/completions`. Then confirm that the model server is locked:

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8977/slots
   ```

   It must print `401`. **Leave the reasoner's terminal visible:** F3 and H4 read it. It prints one line per request (status, method, path, sizes and time), never a body (`scripts/reasoner/reasoner.mjs:154`). **The `GET /health` lines this step produces are expected.** The `8977` check goes to `llama-server` directly and prints no line there.
6. **The fixture server,** in its own terminal, left running:

   ```bash
   node tests/browser/demo/server.mjs
   ```

   It serves `http://127.0.0.1:8975/fixture/` and `http://127.0.0.1:8975/declared/`, both static synthetic pages.
7. **Chrome for Testing, with a new, empty profile,** so that no personal browser data is present. Use a directory that does not exist yet, and record its folder name:

   ```bash
   "$LOCALAPPDATA/ms-playwright/chromium-1243/chrome-win64/chrome.exe" --user-data-dir="$TEMP/pratibimb-m23-23-profile-$(date +%Y%m%dT%H%M%S)" --no-first-run --no-default-browser-check
   ```

8. **The version.** Open `chrome://version`. It must say **153.0.8010.12**. **Record the version number only:** that page also shows the command line and profile path.
9. **Load the extension.** Open `chrome://extensions` and turn on Developer mode. Choose **Load unpacked**, then select `apps/extension/.output/chrome-mv3`. **Do not open its service worker or offscreen DevTools yet:** check B3 depends on it.

**Stop conditions, at any point. Stop, record, and shut down (§5):**
- a tab-capture indicator, a screen-sharing bar, or any capture prompt;
- a request for a permission;
- **in any browser context:** a request for, or load of, an `.onnx` file (including `t1-ui-head.onnx` and `tr01-ppocrv4-mobile-det.onnx`), a `.wasm` file, `ort-wasm-*.mjs`, a `.gguf` or any other model asset; or a `tr01-worker.js` thread;
- **in the C0 Network panel:** an extension request to any origin other than its own files and `127.0.0.1:8995`. Two exceptions:
  - H3's two probes, which the CSP blocks before they are sent, are expected;
  - in G5, refused connections to `127.0.0.1:8995` are expected.

  The fixture page's own loads from `127.0.0.1:8975`, seen in the page's DevTools, are not extension requests;
- a click on anything other than the declared control, or more than one click in a turn;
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
| B2 | Open a new tab on `http://127.0.0.1:8975/fixture/`. Click the extension's toolbar button | the side panel opens on this tab, headed **PratiBimb — Page Assistant (Development build)**, with the approved description and privacy sentence. **No capture prompt, and no grant asked for** | A3, A5 |
| B3 | Refresh `chrome://extensions` and read **Inspect views** again | **`offscreen.html` is now listed.** The panel's `HOST_STATUS` created it, as the only normal route that does (M23.16) | — |
| B4 | Read the panel | **no Status box,** and nowhere `NEEDS_USER`, `captureStatus`, `NO_GRANT` or worker identifiers | A7 |
| B5 | Open the service worker's DevTools from **Inspect views**. In its Console: `__host.captureState().grants` | `[]` | C1, D3 |
| B6 | Close the panel. Press **`Ctrl+Shift+Y`**. Then click the toolbar button three times | the panel opens from the shortcut. Repeated clicks open it and start nothing. `__host.captureState().grants` is still `[]` | A6 |
| B7 | Throughout | everything works with neither `activeTab` nor `tabCapture`: no permission prompt, no error on the extension's card | — |

### C. A normal DOM-only task (fixture `/fixture/`, scenario "allow")

| ID | Do | Expect | Maps to |
|---|---|---|---|
| C0 | **Setup, after B3 and before C1.** From **Inspect views**, open the **offscreen document's** DevTools. Select **Network**, tick **Preserve log**, and leave this window open until the end of H. Do not open any request's **Payload**, **Preview** or **Response** tab | **DONE.** H1 and H2 read this panel, and C5 and H3 use this window's Console | — |
| C1 | In the panel, type the goal **"Submit my application with my registered mobile number."** Press **Read this page** | the page's controls are listed: a non-empty structural observation. The line reads `Read http://127.0.0.1:8975. Choose a control and what clicking it should do.` | B1 |
| C2 | Choose **Submit application — button**, then **It becomes unavailable (greyed out)**. Press **Add expected result**, then **Start task** | the expectation is listed; the run starts; consent appears (section E) | B2, B3 |
| C3 | Press **Allow once**. If a later turn asks for consent again, press **Deny** and record which turn | **PASS requires turn 1 of the panel's result to read `clicked #submit → CONFIRMED`:** the client's verifier confirmed the click against your declared result. **Record the task outcome separately. It is never the pass criterion:** `COMPLETED_AS_DECLARED` means only that the model then said it was done, and nothing further was verified. If turn 1 is a refusal, `NOT_CONFIRMED` or `UNKNOWN`, record its code: C3 is **FAIL** and the gate is not passed. Do not re-run it to turn it into a PASS (§3); whether a second authorised attempt is made is the owner's decision | B4 |
| C4 | Watch the tab strip and the window throughout | **no tab-capture indicator,** and no screen-sharing bar | B5, C2 |
| C5 | In the offscreen DevTools opened at C0, in its Console: `performance.getEntriesByType("resource").map((e) => e.name)` | the extension's own code and pages, `ort.all.min.js` (the runtime library; no model) and the reasoner endpoint. **No `.onnx` (including `t1-ui-head.onnx` and `tr01-ppocrv4-mobile-det.onnx`), no `.wasm`, no `ort-wasm-*.mjs`, no `tr01-worker.js`, no `.gguf`.** Record only the kinds of file that appear, not their full URLs | D1 |
| C6 | In the same DevTools: **Sources → Threads** | **no `tr01-worker.js`** | D2 |
| C7 | In the service worker's Console: `const t = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result; [t.ports.perception, t.perceptionBoot, t.loop.turns.map((x) => x.handoff?.capability), t.loop.turns.map((x) => x.handoff?.elements.every((e) => e.source === "dom"))]` | `[]`, `null`, each capability `{ backend: "none", tiers_fired: ["T0","T2"] }`, each `true`. **Record only these four results.** In this record, `T2` means sanitization (`packages/privacy/src/sanitize.ts:91`), not OCR | D6 |
| C8 | In the service worker's Console: `/iVBORw0KGgo\|data:image/.test(JSON.stringify(__host.seen))` | `false` | D5 |
| C9 | In the service worker's Console: `["perceiveOnce", "consumeProbe", "ticketProbe", "mintStreamId"].filter((n) => n in __host)` | `[]` | D7 |
| C10 | **Now, before D4 starts another task:** run F2 and F3 (section F) | **DONE.** F2 and F3 have their own states | — |

### D. Click safety and result verification

| ID | Do | Expect | Maps to |
|---|---|---|---|
| D1 | Open the fixture page's own DevTools. In its Console, after C3: `__submitEvents.filter((e) => e.type === "click").length` | `1` if the task clicked; `0` if it stopped first. **Never more than one per confirmed turn** | F4 |
| D2 | Compare the clicked control with the declared one | the same control | — |
| D3 | Read the panel's result line | each turn's verdict is the verifier's own: `CONFIRMED`, or a stop that names why not. A task outcome is never shown in place of a turn's verdict | F3 |
| D4 | **Stale target.** Reload the fixture tab (F5). In the panel press **Read this page**, then reload the tab again, then repeat C2 | **refused: nothing is clicked.** Record the code shown (for example `DOCUMENT_CHANGED` or `DECLARATION_STALE`). `__submitEvents` click count is `0` | F1 |

### E. Consent and private-data boundaries

| ID | Do | Expect | Maps to |
|---|---|---|---|
| E1 | Read the consent screen in C3, before answering | it names the site, the field and the kind of value; shows **only a masked preview**; and offers exactly **Allow once** and **Deny** | E1 |
| E2 | Throughout the consent screen | **nowhere says `NEEDS_USER`** | — |
| E3 | Reload the fixture tab. Run C1 and C2 again, and press **Deny** | **nothing restored** (*Confirm mobile number* stays empty), **nothing clicked**, and the panel says so (`STOPPED_REFUSED`). Then run F5 | E2 |
| E4 | Throughout | **only the fixture's synthetic values.** Type nothing but the goal sentences given here. Enter no real personal data anywhere | — |

### F. Turn budget (3) and turn ceiling (5): two different numbers

**What this section relies on (FACT, from the source at `56afa8b`; M23.22 and M23.22A):**
- **What a turn is.** One full pass through every gate: read the page, sanitize, verify, at most one request to the reasoner, validate, re-read, consent if a value is restored, restore, one click, verify the result (`packages/orchestrator/src/loop.ts:4–14`).
  - A turn makes **at most one HTTP request** to the reasoner, with no retry (`packages/reasoner/src/localModel.ts:230`).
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
- **A model's `done` turn** has no action record and is never a confirmed action (`machine.ts:797–800`, `1171–1172`).
- **Each new task starts again at turn 1.** Nothing resumes.

| ID | Do | Expect |
|---|---|---|
| F1 | Before and after the C task, read the panel | no turn setting is offered, and no number of turns is claimed. The result line lists its turns as `turn 1: …; turn 2: …` |
| F2 | **At C10.** In the service worker's Console: `const l = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [l.maxTurns, l.turns.length, l.confirmedActions, l.outcome, l.turns.map((x) => x.requestId.split(".").pop())]` | See the expected result below the table. **Record only these five results** |
| F3 | **At C10.** Count every `POST /v1/chat/completions` line the reasoner's terminal has printed so far. The C task is the first task, so all of them are its own. Ignore `GET /health` and `OPTIONS` lines. Record the number | **no more than** F2's turn count. More requests than turns is a **FAIL** |
| F4 | Only if F2's outcome is `STOPPED_TURN_BUDGET` | exactly 3 turns and 3 confirmed actions; anything else is a **FAIL**. Otherwise record **NOT APPLICABLE**: the `/fixture/` task needs one click |
| F5 | **Straight after E3,** repeat F2 | `maxTurns` is `3` again, the turns start again at `t1`, and the relation in F2 holds (a denied single turn gives 1 turn and 0 confirmed actions). A new task never continues an old count |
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
| G1 | **Invalid target.** Open a new tab on `about:blank`, open the panel there, press **Read this page** | **"Could not read the page (…)"**, and nothing else happens |
| G2 | **Stale target** | as D4 |
| G3 | **Failed postcondition.** Open `http://127.0.0.1:8975/declared/`. Goal **"Request a callback."** Choose **Request a callback — button** and **It becomes unavailable (greyed out)**, then start | the page never changes when that button is clicked, so **the result is never `CONFIRMED`.** Expected: `STOPPED_UNVERIFIED` after at most one click, or a refusal before any. **A completed result is a FAIL.** In the page's Console, `__clicks.callback` is at most `1` |
| G4 | **Unsupported operation** | **NOT RUN, unless it happens by itself:** it cannot be induced without manipulation. If the model proposes anything but a click on the declared control, the result must say it was refused and that nothing was done |
| G5 | **Reasoner unavailable, run last.** Stop the reasoner (`Ctrl+C` in its terminal, or `npm run reasoner:stop`). Confirm `curl -s http://127.0.0.1:8995/health` fails. Reload the fixture tab and run C1 and C2. **When consent appears, press Allow once.** Then, in the service worker's Console: `const g = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "TASK_STATUS" })).task.result.loop; [g.turns.length, g.turns[0].reasonerKind, g.turns[0].act?.verification?.verification, g.outcome, g.confirmedActions]` | **Consent is asked before any value is restored.** Turn 1 reads `clicked #submit → CONFIRMED`. The expression returns exactly `1`, `"DETERMINISTIC_FALLBACK"`, `"CONFIRMED"`, `"STOPPED_SINGLE_TURN_PLANNER"`, `1`. **Any other result is recorded as observed and is a FAIL. It is not reinterpreted as a PASS.** A connection error to `127.0.0.1:8995` in the offscreen Console is expected here, and is not a stop condition. **Do not restart the reasoner within this session** |

**A verification failure must never be followed by an action the operator did not approve.**

### H. Privacy and network observation (DevTools only; no packet capture, nothing installed)

| ID | Do | Expect |
|---|---|---|
| H1 | Read the offscreen **Network** panel opened at C0, covering C to G | requests only to the extension's own files and `http://127.0.0.1:8995/v1/chat/completions`, plus its preflight if one appears; G5's refused connections to that endpoint are expected. **No other origin, and no file the "Model and inference boundary" prohibits** |
| H2 | Select a reasoner request; read only its **Headers** and size | `content-type: application/json`; no image type, no multipart. **Record only the content type and the two absences;** not the URL, `Origin` or any other header. **Do not open its Payload, Preview or Response tab, and do not copy its body into any record** |
| H3 | In the offscreen Console: `await fetch("http://127.0.0.1:8977/health").catch((e) => e.name)`, then the same for `http://127.0.0.1:8995/health` | `TypeError` each time, with a CSP violation: only the exact reasoner path is allowed. These two blocked probes are expected, and are not a stop condition. Record `TypeError` and "CSP", not the console message. **Do not probe any non-loopback address** |
| H4 | Read the reasoner's terminal | **apart from §1's `GET /health` lines:** requests only during tasks, and only `POST` (or `OPTIONS`) to `/v1/chat/completions`. **No `422 … REFUSED tripwire=` lines** |
| H5 | Before saving anything | the record holds no stored value, preview text, page text, accessible name, prompt, model output, token, full task id or local path (§6) |

## 3. During the run

- **Keep to the order above,** with C0 after B3, C10 (F2 and F3) after C9, and F5 after E3. **G5 comes last,** because it stops the reasoner. H is read at the end, from what was captured.
- **Write each result as it happens.** For a Console expression, record only the values listed in its row. **If an expression throws,** record FAIL and the error's name only (for example `TypeError`), never its message.
- **Do not re-run a check to turn a FAIL into a PASS:** record both, in order. A failed gate criterion is never re-graded.

## 4. Scenario boundaries

- **Permitted:**
  - the steps above, on `127.0.0.1:8975/fixture/`, `127.0.0.1:8975/declared/` and `about:blank`;
  - reading DevTools;
  - the named Console expressions.
- **Prohibited:**
  - any other site or real account;
  - real personal data;
  - an evidence build;
  - `npm run build` or the harness;
  - changing the turn budget, the page's code or the extension's files;
  - sending `TASK_START` or any other message by hand;
  - any Console expression not listed here;
  - screen recording;
  - packet capture.

## 5. Shutting down

1. Close Chrome: every window of the temporary profile.
2. Stop the fixture server (`Ctrl+C`).
3. Stop the reasoner, if G5 has not: `Ctrl+C` in its terminal, or `npm run reasoner:stop`.
4. Confirm that ports 8975, 8977 and 8995 are free, and that `models/.reasoner-state.json` is gone.
5. **Keep the temporary profile directory.** Do not delete it until the owner has reviewed the record. Earlier milestones kept theirs, and M23.21's evidence was read from its profile.
6. Record that each step happened.

## 6. Evidence

**Location:** `artifacts/experiments/M23.23-dom-only-browser-e2e/`.
- It is a new directory, **not created in the repository until the run is authorised.**
- Nothing is written to M20, M23.19, M23.19A, M23.20, M23.21 or any other historical directory, and nothing is overwritten.
- A failed run is recorded as such, never in place of anything.

**Files:**
- `README.md`;
- `decision.md`;
- the approved procedure: this text, frozen as `procedure-APPROVED.md`, with its SHA-256 in the record;
- `logs/w1-m23-23-e2e-record.json`, in the schema drafted alongside this procedure.

**What an `observed` field may hold:** states, codes (such as `CONFIRMED` or `DECLARATION_STALE`), counts, the kinds of file, and the fixed phrases in this procedure's Expect column. Nothing copied from a page, a consent screen, a request or a Console message.

**Never recorded:**
- personal browser data, or real private information;
- stored values, preview text, page text, accessible names, prompts or model output;
- **the full `TASK_STATUS` output.** Only the listed results are recorded, because its handoff carries the page's accessible names and the plan carries selectors;
- **full task ids.** Only `t1`, `t2` and so on;
- model weights;
- authentication secrets, including the reasoner's per-launch key;
- unredacted local paths. Write `%LOCALAPPDATA%`, `%TEMP%` or a repository-relative path, and record the profile by its folder name only.

**Screenshots:** none, unless the owner separately approves them. If approved, only of the panel or Chrome's own UI. Never of the fixture page, which shows synthetic identifiers, and never of DevTools showing a request body.

**Before committing:** read every file once for the above. Nothing is committed until the owner has seen the record, and the commit itself needs the owner's authorisation.

## 7. The gate (PR #95's browser E2E condition)

**The gate passes only if every line holds:**

| Part | Required |
|---|---|
| §1 | the checkout is at `56afa8b`; the hashes are 9 of 9 `OK`; the inspection reports `problems: []`; the ports are free; the reasoner's pin checks passed and `/health` is as stated; 8977 returns `401`; the version is 153.0.8010.12 |
| A | A1–A4 **PASS**. A5 and A6 **RECORDED** (never graded) |
| B | B1–B7 **PASS** |
| C | C0 and C10 **DONE**; C1, C2 and C4–C9 **PASS**; **C3 PASS: turn 1 reads `clicked #submit → CONFIRMED`.** The task outcome is recorded separately and never substitutes for it |
| D | D1–D4 **PASS** |
| E | E1–E4 **PASS** |
| F | F1, F2, F3 and F5 **PASS**; F4 **PASS** or **NOT APPLICABLE**; F6 **DONE** |
| G | G1–G3 and G5 **PASS**; G4 **PASS** or **NOT RUN** |
| H | H1–H5 **PASS** |
| Throughout | **no stop condition fired.** No capture, T1, TR-01 or OCR activity, no inference session, and no model asset (`.onnx`, `.wasm`, `ort-wasm-*.mjs`, `tr01-worker.js`, `.gguf` or other) loaded in any browser context. The only model load is the pinned reasoner model in `llama-server`, outside the browser, after its pin checks passed at §1 step 5 |
| §5 | every shutdown step recorded; the profile kept |

**Anything else means the gate is not passed.** In that case PR #95 stays a draft, and the owner decides what follows.
