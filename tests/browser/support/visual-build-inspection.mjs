/**
 * WHAT A PHASE 2 VISUAL BUILD MAY AND MAY NOT CONTAIN (ADR-0016 §2.2, §6), read from its files. The product build
 * has its own inspection (`product-build-inspection.mjs`), which is unchanged and must keep passing.
 *
 * Names, because they survive minification. A pass says what is in the files, and not that the build runs.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PRODUCT_CSP } from "./csp-product-phase.mjs";
import { connectSrcOf } from "./build-route.mjs";

export const VISUAL_PERMISSIONS = Object.freeze(["offscreen", "sidePanel", "activeTab", "tabCapture"]);
/** Diagnostic hooks of an evidence build, the worker-held capture, and anything that could send a frame. */
export const FORBIDDEN_IN_VISUAL = Object.freeze(["PERCEIVE_ONCE", "STREAM_CONSUME", "perceiveOnce", "consumeProbe", "ticketProbe", "mintStreamId", "captureVisibleTab", "TR01_PROBE_READY", "8997", "visual-plan", "ALREADY_SENT", "PRODUCTION_TRANSPORT_ABSENT"]);
export const REQUIRED_IN_VISUAL = Object.freeze({ "background.js": ["VISUAL_LOOK_REQUEST", "getMediaStreamId"], "content-scripts/content.js": ["VISUAL_COLLECT"], "visual-reader.js": ["text-reader.onnx", "importScripts"] });
/** Nothing of the visual build in a product: its message names, its worker and its model. */
export const VISUAL_NAMES = Object.freeze(["VISUAL_LOOK", "VISUAL_TO_PAGE", "VISUAL_COLLECT", "VISUAL_PICTURE", "visual-reader", "text-reader"]);

const scripts = (dir) => [...readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "ort.all.min.js").map((f) => f), ...["chunks", "content-scripts"].filter((d) => existsSync(join(dir, d))).flatMap((d) => readdirSync(join(dir, d)).filter((f) => f.endsWith(".js")).map((f) => `${d}/${f}`))];

export function inspectVisualBuild(dir) {
  const problems = []; const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")); const files = scripts(dir); const text = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f), "utf8")]));
  if (!manifest.name.includes("Phase 2 visual")) problems.push("NAME_DOES_NOT_SAY_WHICH_BUILD");
  if (JSON.stringify(manifest.permissions) !== JSON.stringify(VISUAL_PERMISSIONS)) problems.push("PERMISSIONS");
  if (JSON.stringify(manifest.host_permissions) !== JSON.stringify(["http://127.0.0.1/*"])) problems.push("HOST_PERMISSIONS");
  if (connectSrcOf(dir) !== PRODUCT_CSP["connect-src"]) problems.push("CONNECT_SRC_IS_NOT_THE_PRODUCTS");
  // T1 is blocked (B-07) and not packaged. Its file name does occur in unreachable text that Phase 1's own product also has.
  if (readdirSync(dir).some((f) => f.startsWith("t1-ui-head"))) problems.push("T1_IS_PACKAGED");
  for (const [f, body] of Object.entries(text)) for (const name of FORBIDDEN_IN_VISUAL) if (body.includes(name)) problems.push(`FORBIDDEN:${name}:${f}`);
  for (const [f, names] of Object.entries(REQUIRED_IN_VISUAL)) for (const name of names) if (!text[f]?.includes(name)) problems.push(`MISSING:${name}:${f}`);
  return { problems, name: manifest.name, permissions: manifest.permissions, files };
}
export const visualNamesIn = (dir) => { const all = readdirSync(dir).join(" ") + scripts(dir).map((f) => readFileSync(join(dir, f), "utf8")).join("\n"); return VISUAL_NAMES.filter((n) => all.includes(n)); };
