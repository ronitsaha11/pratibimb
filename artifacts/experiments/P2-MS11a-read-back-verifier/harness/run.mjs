#!/usr/bin/env node
/** P2-MS11a. See ../README.md. No frame is written to disk. */
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as ort from "onnxruntime-web";
import { chromium } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../../.."); const MODEL = join(ROOT, "models/phase2/en-ppocrv5-mobile-rec");
const { verifyByReadingBack, createVault, classifyText } = await import(pathToFileURL(join(ROOT, "packages/privacy/dist/src/index.js")).href);
const bundle = (await build({ stdin: { contents: `import { readFrame } from "./apps/extension/host-lib/reveal-reading.ts"; import { coverFrame } from "./apps/extension/host-lib/default-mask.ts"; import { planReveals, plainWebp } from "./packages/privacy/src/index.ts"; globalThis.kit = { readFrame, coverFrame, planReveals, plainWebp };`, resolveDir: ROOT, loader: "ts" }, bundle: true, write: false, format: "iife", target: "chrome120", logLevel: "silent" })).outputFiles[0].text;

const LABELS = ["Submit", "Name", "Email", "Mobile number", "Date of birth", "PAN", "Aadhaar number", "Next", "Address", "District", "State", "PIN code", "Full name", "Continue", "Cancel", "Password", "Email address", "Search", "Country", "Account number", "IFSC code", "Gender", "Verify", "Father's name"];
const PLANT = [[["Submit", "Sumit"], ["Name", "Naman"], ["Email", "Emaad"], ["Mobile number", "91234 56780"], ["PAN", "ABCPE1284F"], ["Date of birth", "12/04/1998"]], [["Submit", "Ramesh"], ["Name", "Uma Rao"], ["Email address", "ramesh.k@example.com"], ["Aadhaar number", "2345 6789 0124"], ["District", "Gurpreet"], ["Full name", "Ramesh Kumar"]]];
const HELD = [["NAME", "Ramesh Kumar"], ["PHONE", "9123456780"], ["PAN", "ABCPE1284F"], ["DOB", "12/04/1998"], ["EMAIL", "ramesh.k@example.com"], ["AADHAAR", "234567890124"]];
const FONTS = ["Arial", "Times New Roman", "Verdana", "Segoe UI"]; const INKS = [["#111", "#fff"], ["#fff", "#1456c4"], ["#333", "#eef2f7"]];
const FRESH = process.argv[2] === "run-2-fresh"; if (FRESH) INKS.splice(0, 3, ["#fff", "#c00000"], ["#000", "#ffd400"], ["#fff", "#0a7a3c"]);
const frames = []; for (const size of FRESH ? [13, 15, 18, 22] : [12, 14, 16, 20]) for (const scale of FRESH ? [1.25, 1.75, 2.5] : [1, 1.5, 2]) frames.push({ size, scale, n: frames.length });

const yml = readFileSync(join(MODEL, "inference.yml"), "utf8"); const unquote = (s) => (s.startsWith("'") ? s.slice(1, -1).replaceAll("''", "'") : s.startsWith('"') ? JSON.parse(s) : s);
const chars = ["", ...yml.slice(yml.indexOf("character_dict:")).split("\n").slice(1).filter((l) => /^\s*- /.test(l)).map((l) => unquote(l.replace(/^\s*- /, "").replace(/\r$/, ""))), " "];
ort.env.wasm.numThreads = 1; const session = await ort.InferenceSession.create(join(MODEL, "inference.onnx"), { executionProviders: ["wasm"], logSeverityLevel: 3 });
async function recognise({ w, rgba }) {
  const W = Math.max(320, w); const x = new Float32Array(3 * 48 * W); for (let y = 0; y < 48; y += 1) for (let i = 0; i < w; i += 1) for (let c = 0; c < 3; c += 1) x[c * 48 * W + y * W + i] = rgba[(y * w + i) * 4 + (2 - c)] / 127.5 - 1;
  const o = Object.values(await session.run({ x: new ort.Tensor("float32", x, [1, 3, 48, W]) }))[0]; const [, T, C] = o.dims; if (C !== chars.length) throw new Error("dictionary"); let text = ""; let last = 0;
  for (let s = 0; s < T; s += 1) { let k = 0; for (let j = 1; j < C; j += 1) if (o.data[s * C + j] > o.data[s * C + k]) k = j; if (k !== 0 && k !== last) text += chars[k]; last = k; } return text;
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
async function run(f, planted, blind = false) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 420 }, deviceScaleFactor: f.scale });
  try {
    const page = await context.newPage(); const html = LABELS.map((l, i) => { const [ink, paper] = INKS[(i + f.n) % 3]; return `<div style="position:absolute;left:${20 + (i % 4) * 240}px;top:${15 + Math.floor(i / 4) * 65}px;font:${f.size}px '${FONTS[(i >> 2) % 4]}';color:${ink};background:${paper};padding:4px;white-space:nowrap" data-l="${l}">${l}</div>`; }).join("");
    await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0">${html}`); await page.evaluate(bundle);
    await page.evaluate(() => { globalThis.before = kit.readFrame(1, () => null); });
    const swap = (pairs, back) => page.evaluate(([p, b]) => { for (const [label, text] of p) document.querySelector(`[data-l="${label}"]`).firstChild.data = b ? label : text; }, [pairs, back]);
    if (planted) await swap(planted, false); const png = (await page.screenshot()).toString("base64"); if (planted) await swap(planted, true);
    const start = await page.evaluate(async ({ png, scale }) => {
      const after = kit.readFrame(1, () => null); const plan = kit.planReveals({ before, after, vault: { holdsLiteral: () => ({ held: false }) } });
      const pixels = async (blob) => { const b = await createImageBitmap(blob); const c = new OffscreenCanvas(b.width, b.height); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); };
      globalThis.b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
      const raw = await pixels(await (await fetch(`data:image/png;base64,${png}`)).blob()); const frame = { width: raw.width, height: raw.height, rgba: raw.data };
      const cover = kit.coverFrame({ frame, plan, geometry: { dpr: scale, zoom: 1, viewportCss: { w: innerWidth, h: innerHeight }, captureSize: { w: raw.width, h: raw.height }, scroll: { x: 0, y: 0 }, origin: "https://form.test" } });
      globalThis.encode = async (rgba64, w, h) => { const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(Uint8ClampedArray.from(atob(rgba64), (x) => x.charCodeAt(0)), w, h), 0, 0); const plain = kit.plainWebp(new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.62 })).arrayBuffer())); const d = await pixels(new Blob([plain], { type: "image/webp" })); globalThis.lastDecoded = new OffscreenCanvas(w, h); lastDecoded.getContext("2d").putImageData(d, 0, 0); return { bytes: b64(plain), decoded: b64(d.data) }; };
      globalThis.crops = (rects) => rects.map((r) => { const w = Math.max(16, Math.round((48 * r.w) / r.h)); const k = new OffscreenCanvas(w, 48); const c = k.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(lastDecoded, r.x, r.y, r.w, r.h, 0, 0, w, 48); return { w, rgba: b64(c.getImageData(0, 0, w, 48).data) }; });
      return { nothing: cover.nothing, width: raw.width, height: raw.height, rgba: b64(raw.data), shown: cover.regions.flatMap((r) => r.pixelRects.map((rect) => ({ word: r.word, rect }))) };
    }, { png, scale: f.scale });
    const vault = createVault({ sessionId: "s", origin: "https://form.test" }); for (const [piiClass, value] of HELD) vault.store({ piiClass, value });
    const bytesOf = (s) => new Uint8Array(Buffer.from(s, "base64")); const first = []; let modelMs = 0;
    const frame = { width: start.width, height: start.height, rgba: bytesOf(start.rgba) }; const t0 = performance.now();
    const out = await verifyByReadingBack({ frame, shown: start.shown, timeoutMs: 30_000, ports: {
      encode: async (x) => { const r = await page.evaluate(([a, w, h]) => encode(a, w, h), [Buffer.from(x.rgba).toString("base64"), x.width, x.height]); return { bytes: bytesOf(r.bytes), decoded: { width: x.width, height: x.height, rgba: bytesOf(r.decoded) } }; },
      read: async (_d, rects) => { if (blind) return rects.map(() => ""); const crops = await page.evaluate((r) => crops(r), rects); const t = performance.now(); const texts = []; for (const c of crops) texts.push(await recognise({ w: c.w, rgba: bytesOf(c.rgba) })); modelMs += performance.now() - t; if (first.length === 0) first.push(...texts); return texts; },
      holdsSurvivor: (s) => vault.holdsSurvivor(s) } });
    const kept = out.verdict === "VERIFIED" ? out.frame.shown.map((s) => s.word) : []; const texts = new Map(start.shown.map((s, i) => [s.word, first[i]]));
    return { size: f.size, scale: f.scale, verdict: out.verdict, reason: out.reason ?? null, attempts: out.report.attempts, revealed: start.shown.length, kept, ms: Math.round(performance.now() - t0), modelMs: Math.round(modelMs), planted: (planted ?? []).map(([label, text]) => { const read = texts.get(label); return { label, text, read: read ?? null, stillShown: kept.includes(label), byRules: read !== undefined && classifyText(read) !== "UNKNOWN", byVault: read !== undefined && vault.holdsSurvivor(read).held }; }), lost: planted ? [] : start.shown.filter((s) => !kept.includes(s.word)).map((s) => ({ label: s.word, read: texts.get(s.word) })) };
  } finally { await context.close(); }
}
const clean = []; const attacked = []; const blind = [];
for (const f of frames) { const [a, b, c] = await Promise.all([run(f, null), run(f, PLANT[f.n % 2]), run(f, null, true)]); clean.push(a); attacked.push(b); blind.push({ verdict: c.verdict, reason: c.reason }); }
const chrome = browser.version(); await browser.close();
const planted = attacked.flatMap((r) => r.planted); const reached = planted.filter((p) => p.read !== null); const kept = clean.reduce((n, r) => n + r.kept.length, 0); const labels = frames.length * LABELS.length; const n = (fn) => planted.filter(fn).length;
const result = { plantedStillShown: n((p) => p.stillShown), planted: planted.length, plantedReachedVerifier: reached.length, cleanKept: kept, cleanLabels: labels, cleanRevealed: clean.reduce((a, r) => a + r.revealed, 0), blindBlocked: blind.filter((b) => b.verdict === "BLOCKED").length, aloneByRules: n((p) => p.byRules), aloneByVault: n((p) => p.byVault), aloneByEither: n((p) => p.byRules || p.byVault), msPerCleanFrame: clean.map((r) => r.ms).sort((a, b) => a - b) };
const marks = { V1: result.plantedStillShown === 0 && reached.length === 72, V2: kept / labels >= 0.95, V3: result.blindBlocked === frames.length };
const verdict = Object.values(marks).every(Boolean) ? "ACCEPT" : !marks.V1 || !marks.V3 ? "REJECT" : "CONDITIONAL";
writeFileSync(join(HERE, `../logs/${process.argv[2] ?? "run"}.json`), JSON.stringify({ spike: "P2-MS11a", at: new Date().toISOString(), environment: { cpu: cpus()[0].model.trim(), node: process.version, chrome, runtime: "onnxruntime-web 1.29.0, wasm, 1 thread, Node" }, result, marks, verdict, clean, attacked, blind }, null, 1) + "\n");
console.log(JSON.stringify({ result, marks, verdict })); for (const r of clean) console.log("clean", r.size, r.scale, r.verdict, r.reason ?? "", `${r.kept.length}/${r.revealed}`, JSON.stringify(r.lost)); for (const p of planted.filter((p) => p.stillShown || p.read === null)) console.log("SHOWN/UNREAD", JSON.stringify(p));
