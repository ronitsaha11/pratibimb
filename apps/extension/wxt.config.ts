/**
 * MINIMAL MV3 HOST — WXT configuration. NOT the product extension.
 *
 * Purpose: prove the runtime architecture physically runs in MV3 (loads, offscreen lifecycle,
 * service-worker termination, ORT in the offscreen document, message latency, sender identity,
 * CSP). No sanitizer, no verifier, no production vault, no server client, no real site.
 *
 * `entrypointsDir` is `host/` so the existing `entrypoints/ortRuntime.ts` (the sanctioned ORT
 * bootstrap, not a WXT entrypoint) keeps its path and meaning.
 */
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "wxt";

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { extensionPagesCsp } from "./host-lib/extension-csp";
import { ORT_PIN } from "../../packages/security/src/generated/ortPin";
import { TR01_PACKAGE } from "./host-lib/tr01-pin";
import { DEVELOPMENT_BUILD_NAME, TOOLBAR_TITLE } from "./host-lib/product-copy";
import { buildKindOf, PRODUCT_ENTRYPOINTS, VISUAL_BUILD_NAME, VISUAL_OUT_DIR } from "./host-lib/build-kind";
import { TEXT_READER_PACKAGE } from "./host-lib/text-reader-pin";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");

/**
 * The ONE pinned network origin (ADR-0001 §7.2): a loopback collector used by host evidence runs.
 * Loopback only; there is no server client in this host.
 */
export const HOST_COLLECTOR_ORIGIN = "http://127.0.0.1:8995";
/** The one network address a PRODUCT build may reach (ADR-0013): the loopback reasoner's endpoint, exactly. */
export const HOST_REASONER_PATH = "/v1/chat/completions";

/**
 * WHETHER THIS BUILD CARRIES E6's MECHANISMS. It does not, unless something asks for them.
 *
 * `e6/probe.ts` holds a pointer/mouse sequence and three text-insertion mechanisms that consult no
 * permit, no hit test, no plan and no binding — E6 asked what a content script can do at all, which
 * is the opposite of an authority. Shipping them behind a message kind made the extension have two
 * execution paths and one of them ungated, so the alias below resolves to a stub containing no
 * mechanism unless `E6_PROBE=1` is set. The only caller that sets it is E6's own harness.
 *
 * This is a build-graph decision, not a runtime flag: the code is absent from the bundle rather
 * than present and refused.
 */
const E6_PROBE = process.env.E6_PROBE === "1";

/**
 * THE STRUCTURAL PROBE FOLLOWS THE SAME RULE, AND FOR THE SAME REASON.
 *
 * `probe/structural.ts` drives constitution §6's stale-observation path a step at a time so an
 * evidence run can change the page between a reading and an action. It adds no authority — it
 * composes the unchanged gates — but it is a test-only control operation, and M6.1 shipped it in
 * the product bundle. "Harmless" is an argument about consequences rather than about what belongs
 * in a product, so the alias below resolves to a stub containing no driver unless
 * `STRUCTURAL_PROBE=1` is set. The only caller that sets it is `run-structural-stale.mjs`.
 *
 * The signal it drives is product code and is unaffected: a build with this flag and a build
 * without it produce a byte-identical `content.js`.
 */
const STRUCTURAL_PROBE = process.env.STRUCTURAL_PROBE === "1";

/**
 * HOW M3's CAPTURE GETS ITS PERMISSION, AND WHY THERE ARE TWO ANSWERS.
 *
 * `chrome.tabs.captureVisibleTab` requires `activeTab` or `<all_urls>` — MEASURED on W1, not read
 * off a doc page: with only `http://127.0.0.1/*` the call refuses with
 * "Either the '<all_urls>' or 'activeTab' permission is required."
 *
 * `activeTab` is the right permission for the gesture route, and M3's default build declared it: an agent
 * acts on the tab a person invoked it on, and the grant arrives with that invocation. But `activeTab` is
 * granted by a USER GESTURE — a toolbar click, a context menu, a command — and a Playwright harness
 * cannot produce one. So the evidence harness builds with `M3_CAPTURE_WITHOUT_GESTURE=1`, which
 * substitutes `<all_urls>` for the gesture and changes nothing else: the same capture call, the same
 * transfer, the same perception realm, the same everything downstream.
 *
 * The default build does NOT carry `<all_urls>`, and a test asserts that. Widening a manifest to
 * every origin is exactly the kind of thing that arrives quietly in a privacy milestone, so it is a
 * flag with a name that says what it is.
 */
/**
 * THE DEGRADED CAPTURE PATH, off unless a build asks for it by name.
 *
 * The gesture path is `getMediaStreamId` under an `activeTab` grant a person produced: the worker
 * mints an opaque handle and the offscreen document redeems it for pixels itself. No automated
 * harness can produce that invocation -- measured on W1, `<all_urls>` does not substitute for it,
 * a click inside an extension page does not, and a CDP keyboard command does not reach Chrome's
 * accelerator table -- so an evidence run cannot exercise it.
 *
 * `M3_WORKER_FRAME=1` compiles in the path where `captureVisibleTab` runs in the worker and the
 * worker therefore holds the frame. It brings `<all_urls>` with it because that is the permission
 * it needs, and it is one flag rather than two so the two cannot drift apart. Both the flag and
 * the route it enables are named in every record that mentions them.
 */
const WORKER_FRAME = process.env.M3_WORKER_FRAME === "1";

/**
 * M10.4 — THE TR-01 PROBE AND ITS INSTRUMENT FOLLOW THE SAME RULE.
 *
 * `probe/tr01.ts` drives the detector worker from the offscreen document step by step, and
 * `probe/tr01-instrument.ts` reads the worker's WASM linear memory and network arrivals. Both are
 * measurement and test control, so both resolve to empty stubs unless `TR01_PROBE=1` is set. The
 * only caller that sets it is `tests/browser/extension/run-tr01-worker.mjs`.
 */
const TR01_PROBE = process.env.TR01_PROBE === "1";

/**
 * M12 — THE HOST'S EGRESS EVIDENCE PATHS FOLLOW THE SAME RULE.
 *
 * `probe/egress-evidence.ts` holds `CSP_PROBE` (ADR-0001's G-mv3-host gates) and `E4_EMIT`
 * (E4-offscreen): the only code in the extension that ever performed a `fetch` outside
 * `@pratibimb/egress`. QG-04 item 1 forbids that in a product, so the alias resolves to an empty stub
 * unless `EGRESS_EVIDENCE_PROBE=1` is set. Only those two experiments' harnesses need it.
 */
const EGRESS_EVIDENCE_PROBE = process.env.EGRESS_EVIDENCE_PROBE === "1";
/**
 * ADR-0013 — WHICH NETWORK SOURCES THIS BUILD'S CSP NAMES. A product build reaches exactly the
 * reasoner endpoint. A build with any evidence flag also reaches the rest of the collector origin
 * (the test frame sink, the E4 and G-mv3-host evidence POSTs). The two policies differ in that one
 * `connect-src` source and nothing else, which the M13 harness asserts on the built manifests.
 */
const EVIDENCE_BUILD = E6_PROBE || STRUCTURAL_PROBE || TR01_PROBE || EGRESS_EVIDENCE_PROBE || WORKER_FRAME;
/**
 * ADR-0016 §2.2 — THE PHASE 2 VISUAL BUILD. Not an evidence build: it has no diagnostic hook and the PRODUCT's
 * network policy. Asking for both fails here. It has its own name and its own output folder, and its code is
 * reached only through `#visual`, which is an empty stub in every other build.
 */
const VISUAL_BUILD = buildKindOf(process.env) === "visual";
/**
 * M23.7 (OD-P, OD-R) — THE SAME FLAG DECIDES WHETHER A TASK LOOKS AT PIXELS.
 *
 * A product build runs DOM-only tasks: no frame capture, no UI head (T1), no TR-01 in a task run
 * (`host-lib/task-perception.ts`), and the UI head is not packaged. An evidence build is unchanged:
 * its tasks keep the perception pass and the UI head is packaged as before. TR-01's packaging and its
 * hash check below are unchanged in both.
 */
/**
 * The side panel's one inline <style>, admitted by its SHA-256 rather than by 'unsafe-inline'. Line
 * endings are normalised because the bundler emits LF whatever the checkout has; the M13 harness
 * re-hashes the BUILT page's <style> and fails if it is not this hash.
 */
const SIDEPANEL_STYLE = /<style>([\s\S]*?)<\/style>/.exec(readFileSync(join(HERE, "host", "sidepanel", "index.html"), "utf8").replace(/\r\n/g, "\n"))?.[1];
if (SIDEPANEL_STYLE === undefined) throw new Error("host/sidepanel/index.html: no <style> to hash");
const STYLE_HASHES = [`'sha256-${createHash("sha256").update(SIDEPANEL_STYLE, "utf8").digest("base64")}'`];
const HOST_PERMISSIONS = WORKER_FRAME ? ["http://127.0.0.1/*", "<all_urls>"] : ["http://127.0.0.1/*"];
/**
 * M23.17 (RD-5, RD-6) — A PRODUCT DECLARES NEITHER CAPTURE PERMISSION.
 *
 * A DOM-only product has no reachable capture path, so it asks for neither `tabCapture` nor `activeTab`. An evidence
 * build's gesture route needs both, so it keeps them, in the order it has always declared them. The difference is these
 * two names and nothing else: `tests/browser/support/build-separation.mjs` refuses any other.
 */
const PRODUCT_PERMISSIONS = ["offscreen", "sidePanel"];
const EVIDENCE_ONLY_PERMISSIONS = ["activeTab", "tabCapture"];

const ORT_DIST = join(ROOT, "node_modules", "onnxruntime-web", "dist");
const MODEL = join(ROOT, "artifacts", "models", "t1-ui-head", "t1-ui-head.onnx");
const TR01_MODEL = join(ROOT, TR01_PACKAGE.modelPath);

export default defineConfig({
  entrypointsDir: "host",
  ...(VISUAL_BUILD ? { outDir: VISUAL_OUT_DIR } : { filterEntrypoints: [...PRODUCT_ENTRYPOINTS] }),
  /** Resolved for both the bundler and the generated tsconfig. See `E6_PROBE` above. */
  alias: {
    "#e6-probe": E6_PROBE ? "e6/probe.ts" : "e6/absent.ts",
    "#structural-probe": STRUCTURAL_PROBE ? "probe/structural.ts" : "probe/structural-absent.ts",
    "#tr01-probe": TR01_PROBE ? "probe/tr01.ts" : "probe/tr01-absent.ts",
    "#tr01-instrument": TR01_PROBE ? "probe/tr01-instrument.ts" : "probe/tr01-instrument-absent.ts",
    "#egress-evidence-probe": EGRESS_EVIDENCE_PROBE ? "probe/egress-evidence.ts" : "probe/egress-evidence-absent.ts",
    "#visual": VISUAL_BUILD ? "visual/present.ts" : "visual/absent.ts",
  },
  /**
   * Workspace packages are bundled from TypeScript source rather than from `dist/`, so a host build
   * cannot silently ship a stale compile of the agent core. `npm run typecheck` still type-checks
   * those packages; this only decides what the bundler reads.
   */
  vite: () => ({
    // Substituted at build time so the degraded path is absent from a product bundle rather than
    // present behind a runtime check, the same rule `#e6-probe` follows.
    // M18: the endpoint a panel-started task reasons through — the same two constants the CSP pins.
    define: { __M3_WORKER_FRAME__: JSON.stringify(WORKER_FRAME), __EVIDENCE_BUILD__: JSON.stringify(EVIDENCE_BUILD), __PHASE2_VISUAL__: JSON.stringify(VISUAL_BUILD), __REASONER_ENDPOINT__: JSON.stringify(`${HOST_COLLECTOR_ORIGIN}${HOST_REASONER_PATH}`) },
    resolve: {
      alias: {
        "@pratibimb/agent": join(ROOT, "packages", "agent", "src", "index.ts"),
        "@pratibimb/perception": join(ROOT, "packages", "perception", "src", "index.ts"),
        "@pratibimb/security": join(ROOT, "packages", "security", "src", "index.ts"),
        "@pratibimb/extension-transport": join(ROOT, "packages", "extension-transport", "src", "index.ts"),
        // M1: the product authorities, so the loop the demo already runs can run in the offscreen
        // realm instead of being reimplemented for it. Source, not `dist/`, for the same reason as
        // above: a host build must not ship a stale compile of a security layer.
        "@pratibimb/privacy": join(ROOT, "packages", "privacy", "src", "index.ts"),
        "@pratibimb/plan": join(ROOT, "packages", "plan", "src", "index.ts"),
        "@pratibimb/reasoner": join(ROOT, "packages", "reasoner", "src", "index.ts"),
        "@pratibimb/egress": join(ROOT, "packages", "egress", "src", "index.ts"),
        "@pratibimb/orchestrator": join(ROOT, "packages", "orchestrator", "src", "index.ts"),
      },
    },
  }),
  manifest: {
    name: DEVELOPMENT_BUILD_NAME,
    version: "0.0.0",
    minimum_chrome_version: "116",
    permissions: EVIDENCE_BUILD ? [...PRODUCT_PERMISSIONS, ...EVIDENCE_ONLY_PERMISSIONS] : PRODUCT_PERMISSIONS,
    action: { default_title: TOOLBAR_TITLE },
    /**
     * M23.21 (DEF-M23.19-01): `Ctrl+Shift+Y`, not `Alt+Shift+P`. Chrome assigns a suggested key only if it is not one
     * of its own accelerators, and on Windows and Linux `Alt+Shift+P` is Chrome's "create new tab group"
     * (`kTabGroupAcceleratorMap`, Chromium 153.0.8010.12), so the old key was never assigned and the press went to
     * Chrome. The command is still `_execute_action`: the same click event as the toolbar button, and nothing else.
     */
    commands: {
      _execute_action: { suggested_key: { default: "Ctrl+Shift+Y" }, description: TOOLBAR_TITLE },
    },
    host_permissions: HOST_PERMISSIONS,
    content_security_policy: {
      extension_pages: extensionPagesCsp({ build: EVIDENCE_BUILD ? "evidence" : "product", collectorOrigin: HOST_COLLECTOR_ORIGIN, reasonerPath: HOST_REASONER_PATH, styleHashes: STYLE_HASHES }),
    },
    side_panel: { default_path: "sidepanel.html" },
  },
  hooks: {
    // ADR-0016: the visual build's own name and its two capture permissions, set here so that the product's manifest above
    // reads exactly as Phase 1 wrote it.
    "build:manifestGenerated": (_wxt, manifest) => {
      if (!VISUAL_BUILD) return;
      manifest.name = VISUAL_BUILD_NAME;
      manifest.permissions = [...PRODUCT_PERMISSIONS, ...EVIDENCE_ONLY_PERMISSIONS];
    },
    // ORT's pinned files and the T1 artifact are copied from node_modules / artifacts at build time,
    // never committed. The runtime pin (ortRuntime.ts) re-hashes the WASM before any session exists.
    "build:publicAssets": (_wxt, assets) => {
      for (const name of [ORT_PIN.bundle.name, ORT_PIN.artifact.name, ORT_PIN.glue.name]) {
        const src = join(ORT_DIST, name);
        if (!existsSync(src)) throw new Error(`missing ${src} (run: npm ci)`);
        assets.push({ absoluteSrc: src, relativeDest: name });
      }
      // M23.7 (OD-P): the UI head ships only in an evidence build. A product build neither needs nor carries it.
      if (EVIDENCE_BUILD) {
        if (!existsSync(MODEL)) throw new Error(`missing ${MODEL}`);
        assets.push({ absoluteSrc: MODEL, relativeDest: "t1-ui-head.onnx" });
      }
      // M10.4: TR-01, git-ignored like the UI head, and REFUSED at build time unless its bytes are
      // exactly the pinned artifact. The worker hashes it again at runtime before any session.
      if (!existsSync(TR01_MODEL)) {
        throw new Error(`missing ${TR01_MODEL} (provision it from M8.1's converted artifact; see ${TR01_PACKAGE.evidence})`);
      }
      const tr01 = readFileSync(TR01_MODEL);
      const tr01Sha = createHash("sha256").update(tr01).digest("hex");
      if (tr01Sha !== TR01_PACKAGE.onnx.sha256 || tr01.length !== TR01_PACKAGE.onnx.bytes) {
        throw new Error(
          `TR-01 model mismatch at ${TR01_MODEL}: expected ${TR01_PACKAGE.onnx.sha256} (${TR01_PACKAGE.onnx.bytes} B), ` +
            `got ${tr01Sha} (${tr01.length} B). Refusing to package it.`
        );
      }
      assets.push({ absoluteSrc: TR01_MODEL, relativeDest: TR01_PACKAGE.onnx.name });
      if (VISUAL_BUILD) {
        for (const pin of [TEXT_READER_PACKAGE.model, TEXT_READER_PACKAGE.dictionary]) {
          const src = join(ROOT, pin.from);
          if (!existsSync(src)) throw new Error(`missing ${src} (see scripts/models/fetch-pinned.py)`);
          const bytes = readFileSync(src);
          if (bytes.length !== pin.bytes || createHash("sha256").update(bytes).digest("hex") !== pin.sha256) throw new Error(`${src} is not the pinned file. Refusing to package it.`);
          assets.push({ absoluteSrc: src, relativeDest: pin.name });
        }
      }
    },
  },
});

