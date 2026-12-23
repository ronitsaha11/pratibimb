#!/usr/bin/env node
/** Builds tests/golden/body.json with the CLIENT's code and Chrome's WebP. */
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";
const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../..");
const built0 = await build({ stdin: { contents: `export { fillAllExcept, parseManifestV13, plainWebp } from "./packages/privacy/src/index.ts"; export { buildHandoffBody } from "./packages/egress/src/index.ts";`, resolveDir: ROOT, loader: "ts" }, bundle: true, write: false, format: "esm", platform: "node", target: "node22", logLevel: "silent" });
const { fillAllExcept, parseManifestV13, plainWebp, buildHandoffBody } = await import(`data:text/javascript;base64,${Buffer.from(built0.outputFiles[0].text).toString("base64")}`);
const W = 640; const H = 360; const shown = [["Mobile number", 40, 60, 130, 20], ["Submit", 60, 210, 60, 20], ["Next", 300, 210, 60, 20]];
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true }); const page = await browser.newPage();
const raw = await page.evaluate(({ W, H, shown }) => { const c = new OffscreenCanvas(W, H); const g = c.getContext("2d"); g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, W, H); g.fillStyle = "#111"; g.font = "16px Arial"; for (const [t, x, y, , h] of shown) g.fillText(t, x + 4, y + h - 5); g.fillText("Ramesh Kumar", 300, 75); return Array.from(g.getImageData(0, 0, W, H).data); }, { W, H, shown });
const frame = { width: W, height: H, rgba: Uint8ClampedArray.from(raw) }; fillAllExcept(frame, shown.map(([, x, y, w, h]) => ({ x, y, w, h })));
const webp = plainWebp(Uint8Array.from(await page.evaluate(async ({ W, H, d }) => { const c = new OffscreenCanvas(W, H); c.getContext("2d").putImageData(new ImageData(Uint8ClampedArray.from(d), W, H), 0, 0); return Array.from(new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.62 })).arrayBuffer())); }, { W, H, d: Array.from(frame.rgba) })));
await browser.close();
const element = (id, role, name, bbox, over = {}) => ({ id, role, name, bbox, source: "dom", visible: true, offscreen: false, enabled: true, ...over });
const manifest = { manifest_version: "1.3", capture: { w: W, h: H, dpr: 1, zoom: 1, scale_to_css: 1, scroll: { x: 0, y: 0 }, origin: "https://form.test", format: "webp", q: 62, mask_policy: "default_masked" }, capability: { backend: "none", tiers_fired: [] }, redactions: [{ token: "<PII:PHONE:1>", class: "PHONE", tier: "PERSONAL", method: "token_reference", detectors: ["D1", "D2"], hint: { len: 10, kind: "numeric", field_role: "tel" }, targetId: "#mobile" }], elements: [element("#mobile", "textbox", "Mobile number", [40, 90, 200, 28]), element("#submit", "button", "Submit", [50, 200, 90, 40]), element("#next", "button", "Next", [290, 200, 90, 40]), element("#old", "button", "Save", [500, 200, 90, 40], { enabled: false })], visual_masks: [], reveals: shown.map(([label, ...bbox]) => ({ label, bbox })), visual_targets: [], verified: true, goal: "Send in my application.", request: { id: "req-1", session: "session-1" } };
const parsed = parseManifestV13(manifest); if (!parsed.ok) throw new Error(`${parsed.path} ${parsed.detail}`);
const built = await buildHandoffBody(parsed.manifest, webp); if (!built.ok) throw new Error(built.code);
writeFileSync(join(HERE, "golden/body.json"), JSON.stringify({ note: "Synthetic. Built by tests/make-golden.mjs with the client's own code.", contentType: built.handoff.contentType, sha256: built.handoff.sha256, requestId: manifest.request.id, bodyBase64: Buffer.from(built.handoff.body).toString("base64") }, null, 1) + "\n"); console.log("golden body", built.handoff.body.length, "B, frame", webp.length, "B");
