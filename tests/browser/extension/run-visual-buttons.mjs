#!/usr/bin/env node
/**
 * FINDING A BUTTON, AND REFUSING ONE THAT IS NOT THE SAME ANY MORE (ADR-0018 §2.3, ADR-0020 §2.4, §6), in a real Chrome.
 *
 *   (cd apps/extension && PHASE2_VISUAL=1 npm run build)
 *   node tests/browser/extension/run-visual-buttons.mjs [--out=<file>]
 *
 * The page has buttons, words that only look like buttons, a canvas with buttons drawn on it, and a name and a number
 * drawn beside them. A second canvas is empty, and a word of the page lies over it and ignores the pointer: a hit test finds the
 * canvas, and the picture shows "Confirm" on it. It must not be offered. Each case finds the buttons, changes one thing, and then asks for the button it found.
 *
 * NOT A PERSON'S CLICK: as in `run-visual-look.mjs`, a Chrome test switch allows the capture. The page counts every click it
 * receives, and the right number is none.
 */
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, openWith } from "../support/visual-chrome.mjs";

const EXT = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), "apps/extension/.output/visual/chrome-mv3"); const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (!CHROME || !existsSync(join(EXT, "manifest.json"))) { console.error("needs CHROME_PATH and a visual build"); process.exit(2); }
const at = (x, y, html) => `<div style="position:absolute;white-space:nowrap;left:${x}px;top:${y}px">${html}</div>`;
const PAGE = `<!doctype html><meta charset=utf-8><title>Buttons</title><style>body{margin:0;font:16px Arial;color:#111;background:#fff;height:1600px}button{font:16px Arial;padding:8px 14px}</style>${[
  at(30, 20, "<h2 style='margin:0'>Address</h2>"), at(30, 80, "<button id=next>Next</button>"), at(130, 80, "<button disabled>Save</button>"), at(230, 80, "<b>Help</b>"), at(330, 80, "<a href='#x'>Home</a>"), at(430, 80, "<button>Signed in as Ramesh</button>"),
  at(30, 160, "<canvas id=c width=620 height=300></canvas>"), at(700, 160, "<canvas id=d width=300 height=120></canvas>"), `<div style="position:absolute;left:740px;top:205px;pointer-events:none">` + "<span style='position:relative;pointer-events:none;font-size:22px'>Confirm</span></div>",
].join("")}<script>
window.clicks=0;addEventListener("click",()=>{window.clicks++},true);
const button=(g,x,y,t,c="#1456c4")=>{g.font="22px Arial";g.fillStyle=c;g.fillRect(x,y,g.measureText(t).width+44,44);g.fillStyle="#fff";g.fillText(t,x+22,y+30)};
window.draw=(o={})=>{const g=c.getContext("2d");g.fillStyle="#f4f4f4";g.fillRect(0,0,620,300);button(g,30+(o.dx??0),30,o.word??"Submit");button(g,300,30,"Cancel","#555");button(g,30,120,"Submlt");button(g,300,120,"Submit form");g.fillStyle="#111";g.fillText("Ramesh Kumar",30,240);g.fillText("90000 00002",300,240)};draw();
{const g=d.getContext("2d");g.fillStyle="#f4f4f4";g.fillRect(0,0,300,120)}
</script>`;
const web = createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(q.url === "/" ? PAGE : ""); }); await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${web.address().port}/`;
/** What changes between finding the button and asking for it, and what must come of it. No `mutates` means the page's structure does not change. */
const CASES = [
  { name: "nothing changed, drawn", want: ["Submit", "drawn"], change: "0", expect: true },
  { name: "nothing changed, page", want: ["Next", "label"], change: "0", expect: true },
  { name: "drawn 12 px further", want: ["Submit", "drawn"], change: "draw({dx:12})", expect: "MOVED" },
  { name: "drawn with another word", want: ["Submit", "drawn"], change: "draw({word:'Pay now'})", expect: "GONE" },
  { name: "drawn with no button", want: ["Submit", "drawn"], change: "draw({word:' '})", expect: "GONE" },
  { name: "moved by a style sheet", want: ["Next", "label"], change: "document.styleSheets[0].insertRule('#next{margin-left:9px}')", expect: "MOVED" },
  { name: "scrolled", want: ["Submit", "drawn"], change: "scrollTo(0,40)", expect: "MOVED" },
  { name: "replaced by a twin", want: ["Next", "label"], change: "next.replaceWith(next.cloneNode(true))", expect: "PAGE_CHANGED" },
  { name: "covered by a notice", want: ["Next", "label"], change: "document.body.insertAdjacentHTML('beforeend','<div style=\"position:fixed;inset:0;background:#fff\">Wait</div>')", expect: "BLOCKED" },
  // The sheet lets the word shine through, so only the element under the point tells.
  { name: "covered by a style sheet", want: ["Submit", "drawn"], change: "document.styleSheets[0].insertRule('h2{position:fixed;inset:0;background:#fffa;z-index:9}')", expect: "ANOTHER_ELEMENT" },
  { name: "disabled without a word", want: ["Next", "label"], change: "next.disabled=true", expect: "PAGE_CHANGED" },
];
const record = { check: "Phase 2 visual build: finding a button", at: new Date().toISOString(), cases: [] }; const first = await openWith(EXT); const extension = first.extension; await first.close(); const b = await openWith(EXT, [`--allowlisted-extension-id=${extension}`]);
try {
  record.chrome = (await b.send("Browser.getVersion")).product; const sw = await b.attach((t) => t.type === "service_worker" && t.url.includes(extension));
  await b.send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true }); const panel = await b.attach((t) => t.url.endsWith("sidepanel.html") && t.type === "page");
  const ask = (approve) => b.evaluate(panel.session, `chrome.runtime.sendMessage(${JSON.stringify({ kind: "VISUAL_LOOK_REQUEST", ...(approve ? { approve } : {}) })})`);
  for (const c of CASES) {
    const { targetId } = await b.send("Target.createTarget", { url }); const tab = await b.attach((t) => t.targetId === targetId); await b.send("Target.activateTarget", { targetId }); await pause(500);
    const tabId = await b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.filter((t)=>t.url===${JSON.stringify(url)}).at(-1).id)`); await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); await pause(200);
    const found = await ask(); const buttons = found?.buttons; const target = buttons?.targets.find((t) => t.label === c.want[0] && t.source === c.want[1]); const out = { name: c.name, expect: c.expect, offered: buttons?.targets.map((t) => `${t.label}/${t.source}`) ?? found, drawings: buttons?.drawings, not: buttons?.not, ms: found?.ms };
    if (target) { await b.evaluate(tab.session, `void(${c.change})`); await pause(150); const approve = { look: buttons.look, id: target.id }; const again = await ask(approve); out.verdict = again?.verdict ?? again?.refused; out.approved = again?.buttons?.approved ?? null; out.msAgain = again?.ms; out.replay = (await ask(approve))?.refused ?? "ACCEPTED"; if (c === CASES[0]) out.rects = [target.rect, again?.buttons?.targets.find((t) => t.id === again.buttons.approved?.id)?.rect]; }
    out.clicksOnThePage = await b.evaluate(tab.session, "window.clicks"); const got = !out.approved ? (out.verdict ?? null) : out.approved.ok ? true : out.approved.refused; out.got = got; out.pass = Boolean(target) && got === c.expect && out.replay === "UNKNOWN_BUTTON" && out.clicksOnThePage === 0; record.cases.push(out); await b.send("Target.closeTarget", { targetId });
  }
  // The panel itself, as a person uses it: look, choose, then choose again after the button was drawn somewhere else.
  { const { targetId } = await b.send("Target.createTarget", { url }); const tab = await b.attach((t) => t.targetId === targetId); await b.send("Target.activateTarget", { targetId }); await pause(500); const tabId = await b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.filter((t)=>t.url===${JSON.stringify(url)}).at(-1).id)`); await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); await pause(200);
    const press = (find) => b.evaluate(panel.session, `(async()=>{const items=[...document.querySelectorAll("#visual-buttons li")];const e=${find};if(!e)return null;e.click();for(let i=0;i<80;i++){await new Promise((r)=>setTimeout(r,100));if(!document.getElementById("visual-look").disabled)break}return{choice:document.getElementById("visual-choice").textContent,list:[...document.querySelectorAll("#visual-buttons li")].map((l)=>[l.value,l.textContent,l.firstChild.dataset.target])}})()`); const drawn = 'items.find((l)=>l.textContent==="Submit (drawn in a picture)")?.firstChild';
    const found = await press('document.getElementById("visual-look")'); const same = await press(drawn); await b.evaluate(tab.session, "void draw({dx:12})"); await pause(150); const moved = await press(drawn); record.panel = { found, same: same?.choice, moved: moved?.choice, clicksOnThePage: await b.evaluate(tab.session, "window.clicks") }; await b.send("Target.closeTarget", { targetId }); }
  const seen = await b.evaluate(sw.session, "JSON.stringify(__host.seen)"); record.workerSaw = { characters: seen.length, privateText: ["Ramesh", "90000", "Submlt", "Submit form"].filter((v) => seen.includes(v)) };
} catch (e) { record.failure = String(e.stack ?? e).slice(0, 700); } finally { await b.close(); web.close(); web.closeAllConnections(); }
const WANTED = ["Cancel/drawn", "Home/label", "Next/label", "Submit/drawn"]; const offered = record.cases.map((c) => JSON.stringify([...(Array.isArray(c.offered) ? c.offered : [])].sort()));
record.marks = { offersExactlyTheButtons: offered.length === CASES.length && offered.every((o) => o === JSON.stringify(WANTED)), leavesOutTheRestForTheRightReason: record.cases.length > 0 && record.cases.every((c) => JSON.stringify(Object.entries(c.not ?? {}).sort()) === JSON.stringify([["COVERED", 1], ["DISABLED", 1], ["NOT_A_CONTROL", 1]])), everyCase: record.cases.length === CASES.length && record.cases.every((c) => c.pass), thePanel: record.panel?.found?.list.length === 4 && record.panel.found.list.every(([n, , id]) => id === `v${n}`) && /^Submit is still the same button/.test(record.panel.same) && record.panel.moved === "Refused: Submit. It has moved. Nothing was clicked." && record.panel.clicksOnThePage === 0, noTextOfTheDrawing: record.workerSaw?.characters > 1000 && record.workerSaw.privateText.length === 0 && !/Ramesh|90000|Submlt|Submit form/.test(JSON.stringify([record.cases, record.panel])) };
record.verdict = !record.failure && Object.values(record.marks).every(Boolean) ? "PASS" : "FAIL"; if (arg("out")) writeFileSync(arg("out"), JSON.stringify(record, null, 1) + "\n");
console.log(record.verdict, record.failure ?? "", JSON.stringify(record.marks)); for (const c of record.cases) console.log(c.pass ? "ok  " : "FAIL", c.name.padEnd(26), "expected", String(c.expect).padEnd(22), "got", String(c.got).padEnd(16), "replay", c.replay, "clicks", c.clicksOnThePage, "|", c.offered.join?.(" ") ?? JSON.stringify(c.offered), c.drawings, JSON.stringify(c.not)); console.log(JSON.stringify(record.cases[0]?.ms), JSON.stringify(record.cases[1]?.ms), JSON.stringify(record.cases[0]?.rects), JSON.stringify(record.workerSaw)); process.exit(record.verdict === "PASS" ? 0 : 1);
