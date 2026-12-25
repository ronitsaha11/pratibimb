#!/usr/bin/env node
/**
 * FINDING A BUTTON, AND REFUSING ONE THAT IS NOT THE SAME ANY MORE (ADR-0018 §2.3, ADR-0020 §2.4, §6), in a real Chrome.
 *
 *   (cd apps/extension && PHASE2_VISUAL=1 npm run build)
 *   node tests/browser/extension/run-visual-buttons.mjs [--out=<file>] [--at-once=1]
 *
 * The page has buttons, words that only look like buttons, a canvas with buttons drawn on it, and a name and a number
 * drawn beside them. A second canvas is empty, and a word of the page lies over it and ignores the pointer: a hit test finds the
 * canvas, and the picture shows "Confirm" on it. It must not be offered. Each case finds the buttons, changes one thing, and then asks for the button it found.
 *
 * Then it asks for real clicks: each must arrive once, at the word, and its result must be what really happened.
 *
 * NOT A PERSON'S CLICK: as in `run-visual-look.mjs`, a Chrome test switch allows the capture. The page counts every click it
 * receives. For a button that changed, the right number is none.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, openWith } from "../support/visual-chrome.mjs";

const EXT = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), "apps/extension/.output/visual/chrome-mv3"); const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (!CHROME || !existsSync(join(EXT, "manifest.json"))) { console.error("needs CHROME_PATH and a visual build"); process.exit(2); }
/** Four parts that share nothing, each in its own Chrome, two at a time (`--at-once=1` on a busy computer): with four, captures fail for want of a processor. Without `--part`, this starts them and judges the whole. */
const PARTS = ["cases-1", "cases-2", "clicks", "race"]; const part = arg("part");
const at = (x, y, html) => `<div style="position:absolute;white-space:nowrap;left:${x}px;top:${y}px">${html}</div>`;
const PAGE = `<!doctype html><meta charset=utf-8><title>Buttons</title><style>body{margin:0;font:16px Arial;color:#111;background:#fff;height:1600px}button{font:16px Arial;padding:8px 14px}</style>${[
  at(30, 20, "<h2 style='margin:0'>Address</h2>"), at(30, 80, "<button id=next>Next</button>"), at(130, 80, "<button disabled>Save</button>"), at(230, 80, "<b>Help</b>"), at(330, 80, "<a href='#x'>Home</a>"), at(430, 80, "<button>Signed in as Ramesh</button>"), at(650, 80, "<button><span>Print</span> <i>for Ramesh</i></button>"), at(850, 80, "<a href='https://example.com/'>Back</a>"),
  at(30, 160, "<canvas id=c width=620 height=300></canvas>"), at(700, 160, "<canvas id=d width=300 height=120></canvas>"), `<div style="position:absolute;left:740px;top:205px;pointer-events:none">` + "<span style='position:relative;pointer-events:none;font-size:22px'>Confirm</span></div>",
].join("")}<script>
window.clicks=0;window.downs=0;window.where=null;window.deaf=false;addEventListener("click",(e)=>{window.clicks++;window.where=[e.target.id,e.clientX,e.clientY]},true);addEventListener("pointerdown",()=>{window.downs++},true);
next.onclick=()=>{if(!window.deaf)next.disabled=true};c.onclick=(e)=>{const r=c.getBoundingClientRect(),x=e.clientX-r.x,y=e.clientY-r.y;if(!window.deaf&&x>30&&x<140&&y>30&&y<74)draw({word:" "})};
const button=(g,x,y,t,c="#1456c4")=>{g.font="22px Arial";g.fillStyle=c;g.fillRect(x,y,g.measureText(t).width+44,44);g.fillStyle="#fff";g.fillText(t,x+22,y+30)};
window.draw=(o={})=>{const g=c.getContext("2d");g.fillStyle="#f4f4f4";g.fillRect(0,0,620,300);button(g,30+(o.dx??0),30,o.word??"Submit");button(g,300,30,"Cancel","#555");button(g,30,120,"Submlt");button(g,300,120,"Submit form");g.fillStyle="#111";g.fillText("Ramesh Kumar",30,240);g.fillText("90000 00002",300,240)};draw();
{const g=d.getContext("2d");g.fillStyle="#f4f4f4";g.fillRect(0,0,300,120)}
</script>`;
const web = part && createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(q.url === "/" ? PAGE : ""); }); if (web) await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const url = web && `http://127.0.0.1:${web.address().port}/`;
/** What changes between finding the button and asking for it, and what must come of it. No `mutates` means the page's structure does not change. */
const CASES = [
  { name: "nothing changed, drawn", want: ["Submit", "drawn"], change: "0", changes: false, expect: true },
  { name: "nothing changed, page", want: ["Next", "label"], change: "0", changes: false, expect: true },
  { name: "drawn 12 px further", want: ["Submit", "drawn"], change: "draw({dx:12})", changes: false, expect: "MOVED" },
  { name: "drawn 1 px further, click", want: ["Submit", "drawn"], change: "draw({dx:1})", expect: "LOOKS_DIFFERENT" },
  { name: "one letter other, click", want: ["Submit", "drawn"], change: "draw({word:'Submlt'})", expect: "LOOKS_DIFFERENT" },
  { name: "drawn with another word", want: ["Submit", "drawn"], change: "draw({word:'Pay now'})", changes: false, expect: "GONE" },
  { name: "another word, click", want: ["Submit", "drawn"], change: "draw({word:'Pay now'})", expect: "LOOKS_DIFFERENT" },
  { name: "drawn with no button", want: ["Submit", "drawn"], change: "draw({word:' '})", changes: false, expect: "GONE" },
  { name: "moved by a style sheet", want: ["Next", "label"], change: "document.styleSheets[0].insertRule('#next{margin-left:9px}')", expect: "MOVED" },
  { name: "scrolled", want: ["Submit", "drawn"], change: "scrollTo(0,40)", expect: "LOOKS_DIFFERENT" },
  { name: "replaced by a twin", want: ["Next", "label"], change: "next.replaceWith(next.cloneNode(true))", expect: "PAGE_CHANGED" },
  { name: "covered by a notice", want: ["Next", "label"], change: "document.body.insertAdjacentHTML('beforeend','<div style=\"position:fixed;inset:0;background:#fff\">Wait</div>')", expect: "BLOCKED" },
  // The sheet lets the word shine through, so only the element under the point tells.
  { name: "an unseen sheet, click", want: ["Submit", "drawn"], change: "document.styleSheets[0].insertRule('h2{position:fixed;inset:0;color:transparent;z-index:9}')", expect: "ANOTHER_ELEMENT" },
  { name: "covered by a style sheet", want: ["Submit", "drawn"], change: "document.styleSheets[0].insertRule('h2{position:fixed;inset:0;background:#fffa;z-index:9}')", changes: false, expect: "ANOTHER_ELEMENT" },
  { name: "disabled without a word", want: ["Next", "label"], change: "next.disabled=true", expect: "PAGE_CHANGED" },
];
const record = { check: "Phase 2 visual build: finding a button", at: new Date().toISOString(), cases: [] }; 
if (!part) {
  const dir = mkdtempSync(join(tmpdir(), "visual-buttons-")); const run = (p) => new Promise((ok) => { const file = join(dir, `${p}.json`); spawn(process.execPath, [fileURLToPath(import.meta.url), `--part=${p}`, `--out=${file}`], { stdio: "ignore" }).on("exit", () => ok(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { failure: `${p} left no record` })); }); const parts = []; const n = Number(arg("at-once") ?? 2); for (let i = 0; i < PARTS.length; i += n) parts.push(...(await Promise.all(PARTS.slice(i, i + n).map(run))));
  rmSync(dir, { recursive: true, force: true }); record.chrome = parts[0].chrome; record.cases = parts.flatMap((p) => p.cases ?? []); record.clicks = parts.flatMap((p) => p.clicks ?? []); record.race = parts.flatMap((p) => p.race ?? []); record.panel = parts.find((p) => p.panel)?.panel; const failures = parts.map((p) => p.failure).filter(Boolean); if (failures.length > 0) record.failure = failures.join(" | ");
  record.workerSaw = { characters: Math.min(...parts.map((p) => p.workerSaw?.characters ?? 0)), privateText: parts.flatMap((p) => p.workerSaw?.privateText ?? ["NOT_CHECKED"]) };
} else {
const first = await openWith(EXT); const extension = first.extension; await first.close(); const b = await openWith(EXT, [`--allowlisted-extension-id=${extension}`]);
try {
  record.chrome = (await b.send("Browser.getVersion")).product; const sw = await b.attach((t) => t.type === "service_worker" && t.url.includes(extension));
  await b.send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true }); const panel = await b.attach((t) => t.url.endsWith("sidepanel.html") && t.type === "page");
  /** A new page in front, loaded and known to the extension, with the toolbar button pressed on it. Waits for each, and for no clock. */
  const until = async (what, test) => { for (const end = Date.now() + 10_000; Date.now() < end; await pause(50)) { const v = await test().catch(() => null); if (v) return v; } throw new Error(`waited too long: ${what}`); };
  const openPage = async () => {
    const { targetId } = await b.send("Target.createTarget", { url }); const tab = await b.attach((t) => t.targetId === targetId); await b.send("Target.activateTarget", { targetId });
    await until("the page", () => b.evaluate(tab.session, `document.readyState==="complete"&&location.href===${JSON.stringify(url)}&&document.visibilityState==="visible"`));
    const tabId = await until("its tab", () => b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.filter((t)=>t.url===${JSON.stringify(url)}).at(-1)?.id)`)); await until("its content script", () => b.evaluate(sw.session, `__host.pageAudit(${tabId},0).then((r)=>r.ok===true)`));
    await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); await pause(150); return { targetId, tab };
  };
  const ask = (approve) => b.evaluate(panel.session, `chrome.runtime.sendMessage(${JSON.stringify({ kind: "VISUAL_LOOK_REQUEST", ...(approve ? { approve } : {}) })})`);
  for (const c of CASES.filter((_, i) => part === `cases-${(i % 2) + 1}`)) {
    const { targetId, tab } = await openPage();
    const found = await ask(); const buttons = found?.buttons; const target = buttons?.targets.find((t) => t.label === c.want[0] && t.source === c.want[1]); const click = c.changes === false ? undefined : c.want[1] === "drawn" ? "GONE" : "UNAVAILABLE"; const out = { name: c.name, expect: c.expect, offered: buttons?.targets.map((t) => `${t.label}/${t.source}`) ?? found, drawings: buttons?.drawings, not: buttons?.not, ms: found?.ms };
    if (target) { await b.evaluate(tab.session, `void(${c.change})`); await pause(150); const approve = { look: buttons.look, id: target.id, ...(click ? { click } : {}) }; const again = await ask(approve); out.verdict = again?.verdict ?? again?.refused; out.approved = again?.verdict === "ACTED" ? { ok: again.clicked.sent !== false, refused: again.clicked.refused } : (again?.buttons?.approved ?? null); out.msAgain = again?.ms; out.replay = (await ask(approve))?.refused ?? "ACCEPTED"; if (c === CASES[0]) out.rects = [target.rect, again?.buttons?.targets.find((t) => t.id === again.buttons.approved?.id)?.rect]; }
    out.clicksOnThePage = await b.evaluate(tab.session, "window.clicks"); const got = !out.approved ? (out.verdict ?? null) : out.approved.ok ? true : out.approved.refused; out.got = got; out.pass = Boolean(target) && got === c.expect && out.replay === "UNKNOWN_BUTTON" && out.clicksOnThePage === 0; record.cases.push(out); await b.send("Target.closeTarget", { targetId });
  }
  // One click, for a button that is still the same. `then` is what the next picture says of a result only a picture shows.
  record.clicks = [];
  for (const c of part !== "clicks" ? [] : [
    { name: "a page's button that greys out", want: ["Next", "label"], click: "UNAVAILABLE", expect: "CONFIRMED", at: ["next"] },
    { name: "a page's button that does nothing", want: ["Next", "label"], click: "UNAVAILABLE", first: "window.deaf=true", expect: "NOT_CONFIRMED", at: ["next"] },
    { name: "a drawn button that goes away", want: ["Submit", "drawn"], click: "GONE", expect: "LOOK_AGAIN", then: "CONFIRMED", at: ["c"] },
    { name: "a drawn button that does nothing", want: ["Submit", "drawn"], click: "GONE", first: "window.deaf=true", expect: "LOOK_AGAIN", then: "NOT_CONFIRMED", at: ["c"] },
    { name: "scrolled before the next picture", want: ["Submit", "drawn"], click: "GONE", expect: "LOOK_AGAIN", between: "scrollTo(0,30)", then: "UNKNOWN", at: ["c"] },
    { name: "a drawn button, asked to grey out", want: ["Submit", "drawn"], click: "UNAVAILABLE", expect: "BAD_REQUEST", clicks: 0 },
  ]) {
    const { targetId, tab } = await openPage();
    if (c.first) await b.evaluate(tab.session, `void(${c.first})`); const found = await ask(); const target = found?.buttons?.targets.find((t) => t.label === c.want[0] && t.source === c.want[1]); const approve = { look: found?.buttons?.look, id: target?.id, click: c.click };
    const done = await ask(approve); const sent = done?.clicked ?? done?.buttons?.clicked; const got = sent?.result ?? sent?.refused ?? done?.refused; const again = (await ask(approve))?.refused ?? "ACCEPTED"; if (c.between) { await b.evaluate(tab.session, `void(${c.between})`); await pause(200); }
    const later = c.then ? (await ask())?.after?.result : undefined; const page = await b.evaluate(tab.session, "({clicks:window.clicks,downs:window.downs,where:window.where})"); const want = c.clicks ?? 1; const r = target?.rect; const inside = want === 0 || (page.where?.[0] === c.at[0] && Math.abs(page.where[1] - (r.x + r.w / 2)) < 1 && Math.abs(page.where[2] - (r.y + r.h / 2)) < 1);
    record.clicks.push({ name: c.name, expect: c.expect, got, then: c.then, later, replay: again, page, ms: done?.ms, pass: got === c.expect && later === c.then && again === "UNKNOWN_BUTTON" && page.clicks === want && page.downs === want && inside }); await b.send("Target.closeTarget", { targetId });
  }
  // THE TIME THAT IS LEFT: a canvas redrawn after the picture and before the click. No script can see that, so it is made short.
  record.race = [];
  for (const wait of part === "race" ? [60, 110, 160, 260] : []) {
    const { targetId, tab } = await openPage();
    const found = await ask(); const target = found.buttons.targets.find((t) => t.source === "drawn" && t.label === "Submit"); await b.evaluate(tab.session, `addEventListener("click",()=>{window.at=performance.now()},true);void setTimeout(()=>{window.redrawn=performance.now();draw({word:"Pay now"})},${wait})`); const done = await ask({ look: found.buttons.look, id: target.id, click: "GONE" });
    const t = await b.evaluate(tab.session, "({clicks:window.clicks,late:window.at&&window.redrawn?Math.round(window.at-window.redrawn):null})"); record.race.push({ redrawnAfterMs: wait, got: done.clicked?.refused ?? done.clicked?.result, clicks: t.clicks, clickedMsAfterRedraw: t.late, ms: done.ms }); await b.send("Target.closeTarget", { targetId });
  }
  // The panel itself, as a person uses it: look, choose, then choose again after the button was drawn somewhere else.
  if (part === "race") { const { targetId, tab } = await openPage();
    const press = (find) => b.evaluate(panel.session, `(async()=>{const items=[...document.querySelectorAll("#visual-buttons li")];const e=${find};if(!e)return null;e.click();for(let i=0;i<80;i++){await new Promise((r)=>setTimeout(r,100));if(!document.getElementById("visual-look").disabled)break}return{choice:document.getElementById("visual-choice").textContent,list:[...document.querySelectorAll("#visual-buttons li")].map((l)=>[l.value,l.textContent,l.firstChild.dataset.target])}})()`); const drawn = 'items.find((l)=>l.textContent==="Submit (drawn in a picture)")?.firstChild';
    const found = await press('document.getElementById("visual-look")'); const same = await press(drawn); await b.evaluate(tab.session, "void draw({dx:12})"); await pause(150); const moved = await press(drawn); await press(drawn); const clicked = await press('document.getElementById("visual-click")'); const gone = await press('document.getElementById("visual-look")'); record.panel = { found, same: same?.choice, moved: moved?.choice, clicked: clicked?.choice, gone: gone?.choice, clicksOnThePage: await b.evaluate(tab.session, "window.clicks") }; await b.send("Target.closeTarget", { targetId }); }
  const seen = await b.evaluate(sw.session, "JSON.stringify(__host.seen)"); record.workerSaw = { characters: seen.length, privateText: ["Ramesh", "90000", "Submlt", "Submit form"].filter((v) => seen.includes(v)) };
} catch (e) { record.failure = String(e.stack ?? e).slice(0, 700); } finally { await b.close(); web.close(); web.closeAllConnections(); }
  writeFileSync(arg("out"), JSON.stringify(record)); process.exit(0);
}
const WANTED = ["Cancel/drawn", "Home/label", "Next/label", "Submit/drawn"]; const offered = record.cases.map((c) => JSON.stringify([...(Array.isArray(c.offered) ? c.offered : [])].sort()));
record.marks = { offersExactlyTheButtons: offered.length === CASES.length && offered.every((o) => o === JSON.stringify(WANTED)), leavesOutTheRestForTheRightReason: record.cases.length > 0 && record.cases.every((c) => JSON.stringify(Object.entries(c.not ?? {}).sort()) === JSON.stringify([["COVERED", 1], ["DISABLED", 1], ["LEAVES_THE_SITE", 1], ["NOT_A_CONTROL", 1], ["SAYS_MORE", 1]])), everyCase: record.cases.length === CASES.length && record.cases.every((c) => c.pass), thePanel: record.panel?.found?.list.length === 4 && record.panel.found.list.every(([n, , id]) => id === `v${n}`) && /^Submit is still the same button/.test(record.panel.same) && record.panel.moved === "Refused: Submit. It has moved. Nothing was clicked." && /^Clicked Submit once\./.test(record.panel.clicked) && /^Submit is gone, as you expected\./.test(record.panel.gone) && record.panel.clicksOnThePage === 1,
  everyClickIsOne: record.clicks?.length === 6 && record.clicks.every((c) => c.pass), noTextOfTheDrawing: record.workerSaw?.characters > 1000 && record.workerSaw.privateText.length === 0 && !/Ramesh|90000|Submlt|Submit form/.test(JSON.stringify([record.cases, record.panel, record.clicks])) };
record.verdict = !record.failure && Object.values(record.marks).every(Boolean) ? "PASS" : "FAIL"; if (arg("out")) writeFileSync(arg("out"), JSON.stringify(record, null, 1) + "\n");
console.log(record.verdict, record.failure ?? "", JSON.stringify(record.marks)); for (const c of record.cases) console.log(c.pass ? "ok  " : "FAIL", c.name.padEnd(26), "expected", String(c.expect).padEnd(22), "got", String(c.got).padEnd(16), "replay", c.replay, "clicks", c.clicksOnThePage, "|", c.offered.join?.(" ") ?? JSON.stringify(c.offered), c.drawings, JSON.stringify(c.not)); for (const c of record.clicks ?? []) console.log(c.pass ? "ok  " : "FAIL", c.name.padEnd(36), "expected", c.expect, c.then ?? "", "got", c.got, c.later ?? "", "replay", c.replay, JSON.stringify(c.page), c.ms?.click); for (const r of record.race ?? []) console.log("race", JSON.stringify(r)); console.log(JSON.stringify(record.panel)); console.log(JSON.stringify(record.cases[0]?.ms), JSON.stringify(record.cases[1]?.ms), JSON.stringify(record.cases[0]?.rects), JSON.stringify(record.workerSaw)); process.exit(record.verdict === "PASS" ? 0 : 1);
