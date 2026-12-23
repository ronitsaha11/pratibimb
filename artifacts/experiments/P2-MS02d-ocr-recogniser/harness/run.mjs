#!/usr/bin/env node
/** P2-MS02d. Renders the lines in Chrome, reads them, applies ADR-0017's limits, writes logs/run.json. */
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { chromium } from "playwright";
import { leaks } from "./match.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)); const MODEL = resolve(HERE, "../../../../models/phase2/en-ppocrv5-mobile-rec");
let state = 20261226; const next = (n) => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff), Math.floor((state / 0x80000000) * n)); const pick = (a) => a[next(a.length)]; const num = (n) => Array.from({ length: n }, () => next(10)).join("");
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; const GIVEN = "Amit Neha Gurpreet Ayesha Venkatesh Pooja Rahul Shreya Karthik Manpreet Ananya Dinesh Zoya Rekha Bhavna Omkar Farhan Ishaan Ravi Uma".split(" "); const FAMILY = "Verma Mehta Kaur Ansari Pillai Chatterjee Naidu Sandhu Mishra Menon Agarwal Qureshi Gogoi Rao Joshi Bhatt Chauhan Tiwari Malhotra Das".split(" ");
const MAKE = {
  aadhaar: () => { const d = `${2 + next(8)}${num(11)}`; return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`; },
  pan: () => `${pick(LETTERS)}${pick(LETTERS)}${pick(LETTERS)}P${pick(LETTERS)}${num(4)}${pick(LETTERS)}`,
  phone: () => pick([(d) => d, (d) => `+91 ${d.slice(0, 5)} ${d.slice(5)}`])(`${6 + next(4)}${num(9)}`),
  dob: () => `${String(1 + next(28)).padStart(2, "0")}/${String(1 + next(12)).padStart(2, "0")}/${1950 + next(56)}`,
  name: () => { const n = `${pick(GIVEN)} ${pick(FAMILY)}`; return next(2) ? n.toUpperCase() : n; },
};
const FONTS = ["Arial", "Times New Roman", "Courier New", "Verdana"]; const SIZES = [10, 12, 14, 18, 24]; const PAPER = ["#ffffff", "#f3efe0", "#e4f0e6", "#e3ecf7", "#f7e6e6", "#dcdcdc"];
const lines = []; for (const kind of Object.keys(MAKE)) for (let i = 0; i < 60; i += 1) lines.push({ kind, value: MAKE[kind](), size: SIZES[i % 5], font: FONTS[Math.floor(i / 5) % 4], paper: pick(PAPER), pattern: i % 2 === 1 });

const browser = await chromium.launch({ channel: "chrome", headless: true }); const page = await browser.newPage();
/** One line → 48 px high RGB, clean and after WebP q62 of the whole small card. */
const render = (batch) => page.evaluate(async (items) => {
  const out = [];
  for (const l of items) {
    const card = new OffscreenCanvas(480, 80); const g = card.getContext("2d"); g.fillStyle = l.paper; g.fillRect(0, 0, 480, 80);
    if (l.pattern) { g.strokeStyle = "rgba(0,80,120,0.18)"; for (let x = -80; x < 480; x += 7) { g.beginPath(); g.moveTo(x, 80); g.lineTo(x + 80, 0); g.stroke(); } }
    g.font = `${l.size}px "${l.font}"`; g.fillStyle = "#1c1c1c"; g.textBaseline = "alphabetic"; g.fillText(l.value, 30, 45); const m = g.measureText(l.value);
    const box = { x: 30 - m.actualBoundingBoxLeft - 3, y: 45 - m.actualBoundingBoxAscent - 3, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight + 6, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 6 };
    const webp = await createImageBitmap(await card.convertToBlob({ type: "image/webp", quality: 0.62 }));
    const crop = (src) => { const w = Math.max(16, Math.round((48 * box.w) / box.h)); const k = new OffscreenCanvas(w, 48); const c = k.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, w, 48); return { w, rgba: Array.from(c.getImageData(0, 0, w, 48).data) }; };
    out.push([crop(card), crop(webp)]);
  }
  return out;
}, batch);

const yml = readFileSync(join(MODEL, "inference.yml"), "utf8"); const unquote = (s) => (s.startsWith("'") ? s.slice(1, -1).replaceAll("''", "'") : s.startsWith('"') ? JSON.parse(s) : s);
const chars = ["", ...yml.slice(yml.indexOf("character_dict:")).split("\n").slice(1).filter((l) => /^\s*- /.test(l)).map((l) => unquote(l.replace(/^\s*- /, "").replace(/\r$/, ""))), " "];
ort.env.wasm.numThreads = 1; const t0 = performance.now(); const session = await ort.InferenceSession.create(join(MODEL, "inference.onnx"), { executionProviders: ["wasm"], logSeverityLevel: 3 }); const loadMs = Math.round(performance.now() - t0);
const times = [];
/** Declared preprocessing: BGR, /255, −0.5, /0.5, padded right to 320. CTC greedy decoding. */
const read = async ({ w, rgba }) => {
  const W = Math.max(320, w); const x = new Float32Array(3 * 48 * W);
  for (let y = 0; y < 48; y += 1) for (let i = 0; i < w; i += 1) for (let c = 0; c < 3; c += 1) x[c * 48 * W + y * W + i] = rgba[(y * w + i) * 4 + (2 - c)] / 127.5 - 1;
  const t = performance.now(); const o = Object.values(await session.run({ x: new ort.Tensor("float32", x, [1, 3, 48, W]) }))[0]; times.push(performance.now() - t);
  const [, T, C] = o.dims; if (C !== chars.length) throw new Error(`dictionary ${chars.length}, model ${C}`); let text = ""; let last = 0;
  for (let s = 0; s < T; s += 1) { let k = 0; for (let j = 1; j < C; j += 1) if (o.data[s * C + j] > o.data[s * C + k]) k = j; if (k !== 0 && k !== last) text += chars[k]; last = k; }
  return text;
};
const rows = [];
for (let i = 0; i < lines.length; i += 50) { const images = await render(lines.slice(i, i + 50)); for (const [k, [clean, webp]] of images.entries()) { const l = lines[i + k]; rows.push({ ...l, clean: await read(clean), webp: await read(webp) }); } }
await browser.close();
const squash = (s) => s.replace(/\s+/g, ""); const rate = (f, of) => ({ n: of.filter(f).length, of: of.length, rate: +(of.filter(f).length / of.length).toFixed(3) }); const big = rows.filter((r) => r.size >= 14); const small = rows.filter((r) => r.size < 14);
const exact = (r) => squash(r.clean) === squash(r.value); const caught = (r) => leaks(r.kind, r.webp, r.value);
let accused = 0; let compared = 0; const wrongly = []; for (const r of rows) { const others = rows.filter((o) => o.kind === r.kind && o.value !== r.value); for (let i = 0; i < 5; i += 1) { const o = pick(others); compared += 1; if (r.kind === "name" && o.value.toLowerCase().split(" ").some((w) => r.value.toLowerCase().split(" ").includes(w))) { compared -= 1; continue; } if (leaks(r.kind, r.webp, o.value)) { accused += 1; wrongly.push([r.kind, r.webp, o.value]); } } }
times.sort((a, b) => a - b); const p95 = +times[Math.ceil(times.length * 0.95) - 1].toFixed(1); const by = (key, f, set) => Object.fromEntries([...new Set(set.map((r) => r[key]))].map((v) => [v, rate(f, set.filter((r) => r[key] === v))]));
const result = { extraction14up: rate(exact, big), extractionByKind: by("kind", exact, big), extractionBySize: by("size", exact, rows), verification14up: rate(caught, big), verificationSmall: rate(caught, small), verificationByKind: by("kind", caught, rows), verificationBySize: by("size", caught, rows), accusations: { n: accused, of: compared, rate: +(accused / compared).toFixed(4) } };
const record = { spike: "P2-MS02d", at: new Date().toISOString(), environment: { cpu: cpus()[0].model.trim(), node: process.version, runtime: "onnxruntime-web 1.29.0, wasm, 1 thread, Node" }, loadMs, rssMB: Math.round(process.memoryUsage().rss / 1e6), latencyMs: { n: times.length, p50: +times[Math.ceil(times.length / 2) - 1].toFixed(1), p95 }, result,
  marks: { O1: true, O2: result.extraction14up.rate >= 0.95, O3: result.verification14up.rate >= 0.99, O4: result.verificationSmall.rate >= 0.95, O5: result.accusations.rate <= 0.01, O6: p95 <= 150 },
  misread: rows.filter((r) => !exact(r)).map(({ kind, size, font, value, clean }) => ({ kind, size, font, value, clean })), survivedUnseen: rows.filter((r) => !caught(r)).map(({ kind, size, font, value, webp }) => ({ kind, size, font, value, webp })), wrongly: wrongly.slice(0, 20) };
writeFileSync(join(HERE, "../logs/run.json"), JSON.stringify(record, null, 1) + "\n"); console.log(JSON.stringify({ ...record, misread: record.misread.length, survivedUnseen: record.survivedUnseen.length }, null, 1));
