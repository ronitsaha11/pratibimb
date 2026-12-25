#!/usr/bin/env node
/**
 * READING A CARD INTO THE PAGE'S VAULT (ADR-0017 §2.3), in a real Chrome, on made-up cards.
 *
 *   (cd apps/extension && PHASE2_VISUAL=1 npm run build)
 *   node tests/browser/extension/run-visual-card.mjs --set=dev|heldout [--n=24] [--out=<file>]
 *
 * WHAT IS KEPT cannot be read back: the vault has no way to. So this script stands beside the page's own script and notes the
 * private reply as it arrives. Only a debugger can do that. Everything else is searched for those values and must not have one.
 *
 * A VALUE THAT IS KEPT AND WRONG IS THE FAILURE that matters. One that is not kept only costs the person some typing.
 */
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drawCard, makeCards } from "../support/synthetic-cards.mjs";
import { CHROME, openWith } from "../support/visual-chrome.mjs";

const EXT = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), "apps/extension/.output/visual/chrome-mv3"); const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const pause = (ms) => new Promise((ok) => setTimeout(ok, ms)); const set = arg("set") ?? "dev"; const cards = makeCards(set, Number(arg("n") ?? 24));
if (!CHROME || !existsSync(join(EXT, "manifest.json"))) { console.error("needs CHROME_PATH and a visual build"); process.exit(2); }
const PAGE = `<!doctype html><meta charset=utf-8><title>Card</title><style>body{margin:0;font:16px Arial;background:#fff}</style><h2 style="margin:12px 20px">Address</h2><a href="#x" style="position:absolute;left:400px;top:16px">Home</a><img id=card style="position:absolute;left:20px;top:60px">`;
const web = createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(q.url === "/" ? PAGE : ""); }); await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${web.address().port}/`;
const record = { check: "Phase 2 visual build: reading a card", set, at: new Date().toISOString(), cards: [], life: {} }; const until = async (what, test) => { for (const end = Date.now() + 10_000; Date.now() < end; await pause(50)) { const v = await test().catch(() => null); if (v) return v; } throw new Error(`waited too long: ${what}`); };
const first = await openWith(EXT); const extension = first.extension; await first.close(); const b = await openWith(EXT, [`--allowlisted-extension-id=${extension}`]);
try {
  record.chrome = (await b.send("Browser.getVersion")).product; const sw = await b.attach((t) => t.type === "service_worker" && t.url.includes(extension)); await b.send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true }); const panel = await b.attach((t) => t.url.endsWith("sidepanel.html") && t.type === "page"); await b.send("Runtime.enable", {}, panel.session);
  const openPage = async () => {
    const { targetId } = await b.send("Target.createTarget", { url }); const tab = await b.attach((t) => t.targetId === targetId); await b.send("Runtime.enable", {}, tab.session); await b.send("Target.activateTarget", { targetId }); await until("the page", () => b.evaluate(tab.session, `document.readyState==="complete"&&document.visibilityState==="visible"`));
    const tabId = await until("its tab", () => b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.filter((t)=>t.url===${JSON.stringify(url)}).at(-1)?.id)`)); await until("its content script", () => b.evaluate(sw.session, `__host.pageAudit(${tabId},0).then((r)=>r.ok===true)`)); await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); await pause(150);
    const world = () => b.events.filter((e) => e.sessionId === tab.session && e.method === "Runtime.executionContextCreated" && e.params.context.auxData?.type === "isolated" && e.params.context.origin.includes(extension)).at(-1).params.context.id;
    const inWorld = async (expression) => (await b.send("Runtime.evaluate", { expression, contextId: world(), awaitPromise: true, returnByValue: true }, tab.session)).result.value;
    await inWorld(`(()=>{const send=chrome.runtime.sendMessage.bind(chrome.runtime);globalThis.__noted=[];chrome.runtime.sendMessage=async(m,...r)=>{const got=await send(m,...r);if(got&&got.entries)globalThis.__noted.push(got.entries);return got}})()`); return { targetId, tab, tabId, inWorld };
  };
  const say = (m) => b.evaluate(panel.session, `chrome.runtime.sendMessage(${JSON.stringify(m)})`); const read = () => say({ kind: "VISUAL_LOOK_REQUEST", read: true }); const held = () => say({ kind: "VISUAL_CARD_REQUEST" }); const show = (p, c) => b.evaluate(p.tab.session, `(${drawCard})(${JSON.stringify(c)})`);
  const p = await openPage();
  for (const c of cards) {
    await show(p, c); await p.inWorld("void(globalThis.__noted.length=0)"); const report = await read(); const entries = (await p.inWorld("globalThis.__noted")).flat(); const kept = report.card?.kept ?? [];
    const fields = Object.entries(c.truth).map(([k, v]) => { const e = entries.find((x) => x.piiClass === k); return { piiClass: k, outcome: !e ? "NOT_KEPT" : e.value === v ? "RIGHT" : "WRONG", ...(e && e.value !== v ? { truth: v, value: e.value } : {}) }; }); const extra = entries.filter((e) => !(e.piiClass in c.truth));
    record.cards.push({ i: c.i, layout: c.layout, font: c.font, size: c.size, scale: c.scale, tilt: c.tilt, noise: c.noise, quality: c.quality, pattern: c.pattern, fields, extra, unsure: report.card?.unsure ?? report, paymentCards: report.card?.paymentCards, paymentShown: c.payment, refsMatch: JSON.stringify(kept.map((k) => k.piiClass).sort()) === JSON.stringify(entries.map((e) => e.piiClass).sort()) && kept.every((k) => new RegExp(`^<PII:${k.piiClass}:\\d+>$`).test(k.ref)), ms: report.ms });
  }
  // How long it lives. A picture that was read well is used, and each step begins with a full vault.
  const good = cards[record.cards.findIndex((c) => c.fields.every((f) => f.outcome === "RIGHT"))]; const fill = async (q) => { await show(q, good); await read(); return (await held()).kept.length; }; const count = async () => (await held()).kept?.length ?? null; const L = record.life;
  if (good) {
    L.kept = await fill(p); await say({ kind: "VISUAL_LOOK_REQUEST" }); L.afterAnotherLook = await count(); L.forgotten = (await say({ kind: "VISUAL_CARD_REQUEST", forget: true })).kept.length;
    await fill(p); await b.evaluate(p.tab.session, `document.getElementById("card").removeAttribute("src")`); await read(); L.afterReadingAnEmptyPicture = await count();
    await fill(p); const other = await openPage(); L.inAnotherTab = await count(); await b.send("Target.activateTarget", { targetId: p.targetId }); await pause(400); L.afterLeavingTheTab = await count(); await b.send("Target.closeTarget", { targetId: other.targetId }); await pause(200);
    await fill(p); await b.send("Page.reload", {}, p.tab.session); await pause(900); L.afterAReload = await count();
    // A later look must know the card's values as private. "Homi" is one letter from the page's own word "Home", which is
    // shown before the card is read, covered while it is kept, and shown again once it is forgotten.
    const q = await openPage(); const words = async () => { const r = await say({ kind: "VISUAL_LOOK_REQUEST" }); return r.words ?? [r.reason ?? r.refused]; }; const homi = { ...good, layout: "identity", rows: [["Name: Homi Rao", ""]], truth: { NAME: "Homi Rao" } };
    L.homeBefore = (await words()).includes("Home"); await show(q, homi); await read(); L.homiKept = (await held()).kept.length; const during = await words(); L.homeWhileKept = during.includes("Home"); L.addressWhileKept = during.includes("Address"); await say({ kind: "VISUAL_CARD_REQUEST", forget: true }); L.homeAfterForgetting = (await words()).includes("Home");
  }
  const values = [...new Set(cards.flatMap((c) => [...Object.values(c.truth), c.truth.NAME.split(" ")[0], c.truth.PHONE?.slice(5), c.others.father]).filter(Boolean))]; const seen = await b.evaluate(sw.session, "JSON.stringify(__host.seen)"); const consoles = JSON.stringify(b.events.filter((e) => e.method === "Runtime.consoleAPICalled" || e.method === "Runtime.exceptionThrown")); const panelText = await b.evaluate(panel.session, "document.body.innerText"); const storage = await b.evaluate(sw.session, "Promise.all([chrome.storage?.local?.get?.()??{},indexedDB.databases()]).then(JSON.stringify)");
  record.leaks = Object.fromEntries([["worker", seen], ["consoles", consoles], ["panel", panelText], ["storage", storage]].map(([k, t]) => [k, { characters: t.length, values: values.filter((v) => t.includes(v)).length }]));
} catch (e) { record.failure = String(e.stack ?? e).slice(0, 700); } finally { await b.close(); web.close(); web.closeAllConnections(); }
const fields = record.cards.flatMap((c) => c.fields.map((f) => ({ ...f, c }))); const n = (o, f = fields) => f.filter((x) => x.outcome === o).length; const share = (f) => `${n("RIGHT", f)}/${f.length}`; const by = (key) => Object.fromEntries([...new Set(fields.map((f) => key(f)))].map((k) => [k, share(fields.filter((f) => key(f) === k))]));
record.result = { fields: fields.length, right: n("RIGHT"), wrong: n("WRONG"), notKept: n("NOT_KEPT"), extra: record.cards.reduce((k, c) => k + c.extra.length, 0), byClass: by((f) => f.piiClass), byLayout: by((f) => f.c.layout), byTilt: by((f) => (f.c.tilt ? "tilted" : "straight")), bySize: by((f) => Math.round(f.c.size * f.c.scale)), paymentSeen: `${record.cards.filter((c) => c.paymentShown && c.paymentCards > 0).length}/${record.cards.filter((c) => c.paymentShown).length}`, ms: record.cards.map((c) => Object.values(c.ms ?? {}).reduce((a, v) => a + v, 0)).sort((x, y) => x - y)[Math.floor(record.cards.length / 2)] };
if (arg("out")) writeFileSync(arg("out"), JSON.stringify(record, null, 1) + "\n"); console.log(record.failure ?? "ran", JSON.stringify(record.result)); console.log(JSON.stringify(record.life), JSON.stringify(record.leaks), "refs", record.cards.every((c) => c.refsMatch)); for (const c of record.cards) { const bad = c.fields.filter((f) => f.outcome !== "RIGHT"); if (bad.length || c.extra.length) console.log(c.i, c.layout, c.font, Math.round(c.size * c.scale), "tilt", c.tilt, bad.map((f) => `${f.piiClass}:${f.outcome}${f.value ? ` ${f.truth}=>${f.value}` : ""}`).join(" "), c.extra.length ? `EXTRA ${JSON.stringify(c.extra)}` : "", JSON.stringify(c.unsure)); } process.exit(record.failure ? 1 : 0);
