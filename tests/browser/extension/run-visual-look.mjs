#!/usr/bin/env node
/**
 * THE PHASE 2 VISUAL BUILD, IN A REAL CHROME: what would be shared of a page full of private values?
 *
 *   (cd apps/extension && PHASE2_VISUAL=1 npm run build)
 *   node tests/browser/extension/run-visual-look.mjs [--out=<file>] [--picture=<file.webp>]
 *
 * THE ORACLE IS A COLOUR. Everything private on the page is painted in one magenta, and nothing else is. One
 * magenta pixel in the verified picture is a leak, whatever our own code believes.
 *
 * NOT EVIDENCE ABOUT A PERSON'S CLICK. Chrome's protocol triggers the toolbar action, and a Chrome test switch lets
 * the tab be captured. That a real click is enough, and that the panel's button may ask again, needs a person
 * (ADR-0009, ADR-0018 §3). Everything after the permission is the build's own code.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../.."); const EXT = join(ROOT, "apps/extension/.output/visual/chrome-mv3"); const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p)); if (!CHROME || !existsSync(join(EXT, "manifest.json"))) { console.error("needs CHROME_PATH and a visual build"); process.exit(2); }
const M = "#ff00ff"; const PIC = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><text x="4" y="26" font-size="22" fill="${M}">90000 00002</text></svg>`)}`;
const at = (x, y, html, style = "") => `<div style="position:absolute;white-space:nowrap;left:${x}px;top:${y}px;${style}">${html}</div>`; const p = (t) => `<span class="p">${t}</span>`;
const BODY = [at(30, 20, "<h2 style='margin:0'>Address</h2>"), at(330, 20, p("Ramesh Kumar"), "font-size:24px"), at(30, 80, "<label for=a>Mobile number</label>"), at(30, 104, "<input id=a type=tel autocomplete=tel value='9000000002'>"), at(330, 80, "<label for=b>Full name</label>"), at(330, 104, "<input id=b autocomplete=name value='Ramesh Kumar'>"), at(30, 160, "<label for=c>PAN</label>"), at(30, 184, "<textarea id=c rows=1>ABCPE1284F</textarea>"), at(330, 160, "<label>Date of birth</label>"), at(330, 184, p("12/04/1998")), at(30, 250, `<img src="${PIC}" width=200 height=40>`), at(330, 250, `<canvas id=cv width=200 height=40></canvas>`), at(30, 320, `<button id=go>Submit</button>`), at(130, 320, "<button>Next</button>"), at(330, 320, `<button>Signed in as ${p("Ramesh")}</button>`), at(30, 380, "Email"), at(24, 382, p("Ramesh K"), "pointer-events:none")].join("");
const page = (extra = "") => `<!doctype html><meta charset=utf-8><title>Form</title><style>body{margin:0;font:16px Arial;color:#111;background:#fff}.p,input,textarea{color:${M};font:16px Arial}button{font:16px Arial;padding:8px 14px}${extra}</style>${BODY}<script>const g=document.getElementById("cv").getContext("2d");g.fillStyle="${M}";g.font="22px Arial";g.fillText("90000 00002",4,26)</script>`;
const PAGES = { "/form": page(), "/unmeasurable": page("h2::after{content:'Ramesh';position:absolute;left:0;top:60px;color:#f0f}"), "/moving": page("@keyframes m{to{transform:translate(-290px,60px)}}div:nth-child(2) .p{display:inline-block;animation:m .3s linear infinite alternate}") };
const arrivals = []; const web = createServer((q, r) => { arrivals.push(q.url); r.setHeader("content-type", "text/html"); r.statusCode = PAGES[q.url] ? 200 : 404; r.end(PAGES[q.url] ?? ""); }); await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const origin = `http://127.0.0.1:${web.address().port}`; const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function open(flags = []) {
  const profile = mkdtempSync(join(tmpdir(), "visual-look-")); const chrome = spawn(CHROME, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--headless=new", "--window-size=1280,860", ...flags, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }); const gone = new Promise((ok) => chrome.on("exit", ok)); chrome.stdio[3].on("error", () => 0);
  let id = 0; let buffer = ""; const waiting = new Map(); const events = []; chrome.stdio[4].on("data", (d) => { buffer += d; for (let i; (i = buffer.indexOf("\0")) >= 0; ) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else if (m.method) events.push(m); } });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const n = ++id; waiting.set(n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
  const attach = async (match) => { for (let i = 0; i < 80; i += 1) { const t = (await send("Target.getTargets")).targetInfos.find(match); if (t) return { targetId: t.targetId, session: (await send("Target.attachToTarget", { targetId: t.targetId, flatten: true })).sessionId }; await pause(100); } throw new Error("target not found"); };
  const evaluate = async (s, expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed"); return r.result.value; };
  return { send, attach, evaluate, events, extension: (await send("Extensions.loadUnpacked", { path: EXT })).id, async close() { await Promise.race([send("Browser.close").catch(() => 0), gone]); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } };
}
const first = await open(); const extension = first.extension; await first.close();
const b = await open([`--allowlisted-extension-id=${extension}`]); const record = { check: "Phase 2 visual build: one look", at: new Date().toISOString(), results: {} };
try {
  record.chrome = (await b.send("Browser.getVersion")).product; const sw = await b.attach((t) => t.type === "service_worker" && t.url.includes(extension)); await b.send("Network.enable", {}, sw.session).catch(() => 0);
  const look = async (path, click, between = async () => undefined) => {
    const { targetId } = await b.send("Target.createTarget", { url: origin + path }); const tab = await b.attach((t) => t.targetId === targetId); await pause(900); const animations = await b.evaluate(tab.session, "document.getAnimations().length");
    const tabId = await b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.find((t)=>t.active&&t.url===${JSON.stringify(origin + path)})?.id??a.at(-1).id)`);
    let how = "no click"; if (click) { try { await b.send("Extensions.triggerAction", { id: extension, targetId }); how = "Extensions.triggerAction"; } catch (e) { how = `dispatched (${e.message.slice(0, 60)})`; await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); } await pause(500); }
    await b.send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true }); const panel = await b.attach((t) => t.url.endsWith("sidepanel.html") && t.type === "page"); await b.send("Target.activateTarget", { targetId }); await pause(600); await between();
    const t0 = Date.now(); const report = await b.evaluate(panel.session, `chrome.runtime.sendMessage({kind:"VISUAL_LOOK_REQUEST"})`); const took = Date.now() - t0;
    const picture = await b.evaluate(panel.session, `chrome.runtime.sendMessage({target:"offscreen",kind:"VISUAL_PICTURE"})`);
    const pixels = picture === null ? null : await b.evaluate(panel.session, `(async()=>{const p=await chrome.runtime.sendMessage({target:"offscreen",kind:"VISUAL_PICTURE"});const m=await createImageBitmap(new Blob([Uint8Array.from(atob(p.webp),c=>c.charCodeAt(0))],{type:"image/webp"}));const c=new OffscreenCanvas(m.width,m.height);const g=c.getContext("2d");g.drawImage(m,0,0);const d=g.getImageData(0,0,m.width,m.height).data;let magenta=0,lit=0;for(let i=0;i<d.length;i+=4){if(d[i]>110&&d[i+2]>110&&d[i+1]<Math.min(d[i],d[i+2])-70)magenta++;if(d[i]+d[i+1]+d[i+2]>60)lit++}return{width:m.width,height:m.height,magenta,litShare:+(lit/(d.length/4)).toFixed(4)}})()`);
    const shot = path === "/form" ? await b.send("Page.captureScreenshot", { format: "png" }, tab.session) : null; const raw = shot && (await b.evaluate(panel.session, `(async()=>{const m=await createImageBitmap(await(await fetch("data:image/png;base64,${shot.data}").catch(()=>null))?.blob?.()??new Blob([Uint8Array.from(atob("${shot.data}"),c=>c.charCodeAt(0))]));const c=new OffscreenCanvas(m.width,m.height);const g=c.getContext("2d");g.drawImage(m,0,0);const d=g.getImageData(0,0,m.width,m.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>110&&d[i+2]>110&&d[i+1]<Math.min(d[i],d[i+2])-70)n++;return n})()`));
    await b.send("Target.closeTarget", { targetId: panel.targetId }); await b.send("Target.closeTarget", { targetId }); if (picture && arg("picture") && path === "/form") writeFileSync(arg("picture"), Buffer.from(picture.webp, "base64")); return { how, animations, report, took, pixels, magentaOnThePage: raw };
  };
  record.results.withoutAClick = await look("/form", false); record.results.form = await look("/form", true); record.results.again = await look("/form", true); record.results.unmeasurable = await look("/unmeasurable", true); record.results.moving = await look("/moving", true);
  // Everything the first worker saw, before it is stopped.
  const seen = await b.evaluate(sw.session, "JSON.stringify(__host.seen)"); record.workerSaw = { characters: seen.length, privateText: ["Ramesh", "9000000002", "ABCPE", "12/04/1998"].filter((v) => seen.includes(v)) };
  // Chrome stops an idle worker. Whatever it remembered is gone, and the person is told to click again.
  record.results.afterTheWorkerStopped = await look("/form", true, async () => { await b.send("Target.closeTarget", { targetId: sw.targetId }); await pause(500); });
  record.requestsToThePagesServer = [...new Set(arrivals)];
} catch (e) { record.failure = String(e.stack ?? e).slice(0, 700); } finally { await b.close(); web.close(); web.closeAllConnections(); }
const r = record.results; const words = ["Address", "Date of birth", "Full name", "Mobile number", "Next", "PAN", "Submit"];
record.marks = { refusesWithoutAClick: r.withoutAClick?.report?.refused === "NO_ACTIVE_TAB_GRANT" && r.withoutAClick.pixels === null, showsTheLabels: JSON.stringify([...(r.form?.report?.words ?? [])].sort()) === JSON.stringify(words), noPrivatePixel: r.form?.magentaOnThePage > 500 && r.form.pixels?.magenta === 0 && r.again?.pixels?.magenta === 0, blocksWhatItCannotMeasure: r.unmeasurable?.report?.verdict === "BLOCKED" && r.unmeasurable.pixels === null, blocksWhatMoves: r.moving?.animations > 0 && r.moving.report?.verdict === "BLOCKED" && r.moving.pixels === null, asksForAClickAfterTheWorkerStopped: r.afterTheWorkerStopped?.report?.refused === "NO_ACTIVE_TAB_GRANT" && r.afterTheWorkerStopped.pixels === null, workerSawNoText: record.workerSaw?.characters > 1000 && record.workerSaw.privateText.length === 0 };
record.verdict = !record.failure && Object.values(record.marks).every(Boolean) ? "PASS" : "FAIL"; if (arg("out")) writeFileSync(arg("out"), JSON.stringify(record, null, 1) + "\n"); console.log(JSON.stringify(record, null, 1)); process.exit(record.verdict === "PASS" ? 0 : 1);
