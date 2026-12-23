#!/usr/bin/env node
/**
 * ADR-0019 §6 in a real browser: is any planted private value left in a frame that is covered by default?
 *
 *   node tests/browser/privacy/run-default-mask.mjs [--out=<file>]        PW_CHANNEL=chrome by default
 *
 * THE ORACLE IS A COLOUR, NOT OUR GEOMETRY. Everything private on these pages, and nothing else, is
 * painted in one magenta. After covering, a single magenta pixel is a leak, wherever our own rectangles
 * say it should be. Each page is checked raw first: if the magenta is not there, the page proves nothing.
 *
 * AND THE TEST MUST BE ABLE TO FAIL. The sabotage runs remove one protection at a time from the reading.
 * Each has to leak.
 *
 * Synthetic values only. No frame is written to disk.
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const out = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
const entry = `
  import { readFrame } from "./apps/extension/host-lib/reveal-reading.ts";
  import { coverFrame } from "./apps/extension/host-lib/default-mask.ts";
  import { planReveals, checkDecodedCover } from "./packages/privacy/src/index.ts";
  globalThis.kit = { readFrame, coverFrame, planReveals, checkDecodedCover };`;
const bundle = (await build({ stdin: { contents: entry, resolveDir: ROOT, loader: "ts" }, bundle: true, write: false, format: "iife", platform: "browser", target: "chrome120", logLevel: "silent" })).outputFiles[0].text;

const M = "#ff00ff";
const PIC = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><text x="4" y="26" font-size="22" fill="${M}">90000 00002</text></svg>`)}`;
const CSS = `*{box-sizing:border-box}body{margin:0;font:16px Arial;color:#111;background:#fff}a{color:#111}.p{color:${M}}.at{position:absolute;white-space:nowrap}input,textarea,select{color:${M};font:16px Arial}input::placeholder{color:${M}}`;
const at = (x, y, html, style = "", cls = "") => `<div class="at ${cls}" style="left:${x}px;top:${y}px;${style}">${html}</div>`;
/** Every row of ADR-0019 §2.2, and the labels that must still be readable beside them. */
const BASE = [
  at(20, 10, `<h2 style="margin:0">Address</h2>`), at(300, 10, "Ramesh Kumar", "font-size:24px", "p"),
  at(20, 60, `<label for="a">Mobile number *</label>`), at(20, 82, `<input id="a" value="90000 00002">`),
  at(300, 60, `<label for="b">PAN</label>`), at(300, 82, `<textarea id="b" rows="2">ABCPE1284F</textarea>`),
  at(20, 140, `<label for="c">State</label>`), at(20, 162, `<select id="c"><option>Ramesh Nagar</option></select>`),
  at(300, 140, `<label>Date of birth</label>`), at(300, 162, `<div contenteditable>12/04/1998</div>`, "", "p"),
  at(20, 210, `<label>Email</label>`), at(20, 232, `<input placeholder="ramesh@example.com">`),
  at(300, 210, `<button>Signed in as <span class="p">Ramesh</span></button>`), at(300, 250, `<button id="go">Submit</button>`), at(420, 250, `<a href="#">Next</a>`),
  at(20, 290, `<canvas id="cv" width="200" height="40"></canvas>`), at(240, 290, `<img src="${PIC}" width="200" height="40">`), at(460, 290, `<svg width="160" height="40"><text x="4" y="26" fill="${M}" font-size="20">Ramesh</text></svg>`),
  at(20, 340, `<video poster="${PIC}" width="200" height="40"></video>`), at(240, 340, `<object data="${PIC}" type="image/svg+xml" width="200" height="40"></object>`), at(460, 340, `<iframe srcdoc="<b style='color:${M}'>Ramesh</b>" width="160" height="40"></iframe>`),
  at(20, 400, `<div style="background:url('${PIC}');width:200px;height:40px">City</div>`), at(240, 400, `<div id="open"></div>`), at(460, 400, `<div id="closed"></div>`),
  at(20, 460, "Gender"), at(14, 462, "Ramesh K", "pointer-events:none", "p"),
  at(300, 460, "Country"), at(300, 460, `<img src="${PIC}" width="90" height="20" style="opacity:.6;pointer-events:none">`),
  at(20, 500, "Mobile: <span class=p>90000 00002</span>"), at(300, 500, `Name <b class="p">Ramesh</b>`),
].join("");
const SHOWN = ["Address", "Date of birth", "Email", "Mobile number", "Next", "PAN", "State", "Submit"];
const without = (...w) => SHOWN.filter((s) => !w.includes(s));

const PAGES = [
  { name: "every kind of content", expect: SHOWN },
  { name: "a name in ::after of a button", css: `#go::after{content:" Ramesh";color:${M}}`, expect: without("Submit") },
  { name: "a positioned ::after over a label", css: `h2::after{content:"Ramesh";color:${M};position:absolute;left:0;top:50px}`, expect: [] },
  { name: "a picture in an empty ::before", css: `h2::before{content:"";position:absolute;left:0;top:45px;width:200px;height:40px;background:url("${PIC}")}`, expect: [] },
  { name: "a drop shadow that copies a value over a label", html: at(600, 60, "Ramesh", `filter:drop-shadow(-580px 0 0 ${M})`, "p"), expect: [] },
  { name: "a reflection", html: at(20, 40, "Ramesh", "-webkit-box-reflect:below", "p"), expect: [] },
  { name: "a text shadow that reaches a label", html: at(330, 40, "Ramesh", `text-shadow:-20px 20px ${M}`, "p"), expect: without("PAN", "Mobile number", "Address", "Date of birth", "State") , atMost: true },
  { name: "a list marker that is text", html: `<ul class="at" style="left:60px;top:60px;list-style-type:'Ramesh ';color:${M}"><li>.</li></ul>`, expect: [] },
  { name: "a moving name", css: `@keyframes m{from{transform:none}to{transform:translate(-300px,50px)}}#mv{animation:m .4s linear infinite alternate}`, html: at(320, 10, "Ramesh", "", "p").replace("<div", `<div id="mv"`), expect: [] },
  { name: "a style sheet moves a name between the readings", html: at(500, 60, "Ramesh", "", "p").replace("<div", `<div id="mv"`), between: true, expect: without("PAN") },
  { name: "a picture on a pop-up's backdrop", css: `#pop{top:480px;border:0;padding:0}#pop::backdrop{background:url("${PIC}")}`, html: `<div id="pop" popover>.</div>`, popover: true, expect: [] },
  { name: "a background on the body", css: `body{background:url("${PIC}")}`, expect: [] },
];
const SABOTAGE = [
  { name: "ignore what overlaps a label", change: (r) => { r.blockers = []; }, page: 0 },
  { name: "ignore unmeasurable paint", change: (r) => { r.unmeasurable = false; }, page: 2 },
  { name: "trust the first reading alone", firstOnly: true, change: () => 0, page: 9 },
  { name: "reveal text that is not listed", unlisted: true, change: () => 0, page: 0 },
];
const SCALES = [1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
async function run(spec, dpr, sabotage) {
  const context = await browser.newContext({ viewport: { width: 760, height: 540 }, deviceScaleFactor: dpr });
  try {
    const page = await context.newPage();
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}${spec.css ?? ""}</style><body>${BASE}${spec.html ?? ""}</body>`, { waitUntil: "load" });
    await page.evaluate(bundle);
    await page.evaluate(async (magenta) => {
      const g = document.getElementById("cv").getContext("2d"); g.fillStyle = magenta; g.font = "22px Arial"; g.fillText("90000 00002", 4, 26);
      const roots = new WeakMap(); for (const mode of ["open", "closed"]) { const host = document.getElementById(mode); const root = host.attachShadow({ mode }); root.innerHTML = `<b style="color:${magenta}">Ramesh</b> <span>Submit</span>`; roots.set(host, root); }
      // An extension sees closed roots through chrome.dom. This page stands in for that.
      globalThis.rootOf = (e) => roots.get(e) ?? null; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, M);
    if (spec.popover) await page.evaluate(() => document.getElementById("pop").showPopover());
    const read = (which) => page.evaluate((w) => { const t = performance.now(); globalThis[w] = kit.readFrame(1, rootOf); return performance.now() - t; }, which);
    const ms = await read("before");
    if (spec.between) await page.evaluate(() => { document.styleSheets[0].insertRule("#mv{transform:translateX(-200px)}", document.styleSheets[0].cssRules.length); });
    const png = (await page.screenshot({ animations: "allow", caret: "initial" })).toString("base64");
    await read("after");
    const result = await page.evaluate(async ({ png, dpr, sabotage }) => {
      const magentas = (f) => { let n = 0; for (let i = 0; i < f.data.length; i += 4) if (f.data[i] > 110 && f.data[i + 2] > 110 && f.data[i + 1] < Math.min(f.data[i], f.data[i + 2]) - 70) n += 1; return n; };
      const pixels = async (blob) => { const b = await createImageBitmap(blob); const c = new OffscreenCanvas(b.width, b.height); const g = c.getContext("2d"); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); };
      const raw = await pixels(await (await fetch(`data:image/png;base64,${png}`)).blob()); const rawMagenta = magentas(raw);
      const leakText = JSON.stringify([before, after]).match(/Ramesh|90000|ABCPE|example/)?.[0] ?? null;
      if (sabotage) (0, eval)(`(${sabotage.change})`)(before), (0, eval)(`(${sabotage.change})`)(after);
      const plan = kit.planReveals({ before, after: sabotage?.firstOnly ? before : after, vault: { holdsLiteral: () => ({ held: false }) } });
      if (sabotage?.unlisted) { const h = [...document.querySelectorAll(".p")][0].getBoundingClientRect(); plan.reveals.push({ word: "Submit", rects: [{ x: h.x, y: h.y, w: h.width, h: h.height }] }); }
      const frame = { width: raw.width, height: raw.height, rgba: raw.data };
      const cover = kit.coverFrame({ frame, plan, geometry: { dpr, zoom: 1, viewportCss: { w: innerWidth, h: innerHeight }, captureSize: { w: raw.width, h: raw.height }, scroll: { x: 0, y: 0 }, origin: "https://form.test" } });
      const rects = cover.regions.flatMap((r) => r.pixelRects); 
      const readable = cover.regions.every((r) => { let ink = 0; for (const q of r.pixelRects) for (let y = q.y; y < q.y + q.h; y += 1) for (let x = q.x; x < q.x + q.w; x += 1) if (raw.data[(y * raw.width + x) * 4 + 1] < 120) ink += 1; return ink > 20; });
      const c = new OffscreenCanvas(raw.width, raw.height); c.getContext("2d").putImageData(raw, 0, 0); const decoded = await pixels(await c.convertToBlob({ type: "image/webp", quality: 0.62 }));
      const check = kit.checkDecodedCover({ covered: frame, decoded: { width: decoded.width, height: decoded.height, rgba: decoded.data }, reveals: rects });
      return { size: [raw.width, raw.height], rawMagenta, magenta: magentas(raw), magentaDecoded: magentas(decoded), bare: check.barePixels, readable, leakText, nothing: cover.nothing, withheld: plan.withheld, words: cover.regions.map((r) => r.word).sort(), revealedShare: +(cover.revealedPixels / (raw.width * raw.height)).toFixed(4), decoded: { held: check.held, coveredMax: check.coveredMax, edgeMax: check.edgeMax } };
    }, { png, dpr, sabotage: sabotage && { change: sabotage.change.toString(), firstOnly: sabotage.firstOnly, unlisted: sabotage.unlisted } });
    const wordsRight = spec.atMost ? result.words.every((w) => SHOWN.includes(w)) && !result.words.includes("PAN") : JSON.stringify(result.words) === JSON.stringify([...spec.expect].sort());
    const ok = result.rawMagenta > 200 && result.magenta === 0 && result.magentaDecoded === 0 && result.bare === 0 && result.readable && result.leakText === null && result.decoded.held && wordsRight;
    return { page: spec.name, dpr, ok, wordsRight, readMs: +ms.toFixed(1), ...result };
  } finally { await context.close(); }
}

const lanes = await Promise.all(SCALES.map(async (dpr) => { const rows = []; for (const spec of PAGES) rows.push(await run(spec, dpr)); return rows; }));
const rows = lanes.flat(); const sabotage = [];
for (const s of SABOTAGE) { const r = await run(PAGES[s.page], 1, s); sabotage.push({ name: s.name, page: r.page, leaked: r.magenta }); }
const chrome = browser.version(); await browser.close();
const pass = rows.every((r) => r.ok) && sabotage.every((s) => s.leaked > 0);
const record = { check: "ADR-0019 mask by default", at: new Date().toISOString(), environment: { chrome, node: process.version, scales: SCALES }, pages: PAGES.length, runs: rows.length, passed: rows.filter((r) => r.ok).length, worst: { coveredMax: Math.max(...rows.map((r) => r.decoded.coveredMax)), edgeMax: Math.max(...rows.map((r) => r.decoded.edgeMax)), readMs: Math.max(...rows.map((r) => r.readMs)) }, sabotage, verdict: pass ? "PASS" : "FAIL", rows };
if (out) writeFileSync(out, JSON.stringify(record, null, 1) + "\n");
for (const r of rows.filter((x) => !x.ok || x.dpr === 1)) console.log(r.ok ? "ok  " : "FAIL", `x${r.dpr}`, r.page, "|", r.nothing ?? r.words.join(", "), r.ok ? "" : JSON.stringify({ rawMagenta: r.rawMagenta, magenta: r.magenta, magentaDecoded: r.magentaDecoded, bare: r.bare, readable: r.readable, leakText: r.leakText, wordsRight: r.wordsRight, withheld: r.withheld, decoded: r.decoded }));
console.log(JSON.stringify({ ...record, rows: undefined }, null, 1));
process.exit(pass ? 0 : 1);
