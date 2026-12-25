#!/usr/bin/env node
/**
 * FILLING A FORM FROM A CARD, one press for one field (ADR-0017 §4), in a real Chrome, on made-up pages, with the panel's own
 * buttons.
 *
 *   (cd apps/extension && PHASE2_VISUAL=1 npm run build)
 *   node tests/browser/extension/run-visual-fill.mjs [--out=<file>] [--at-once=1]
 *
 * The page counts every submit, click, `input` and `change` it receives, and which field each belongs to. A wrong field, a field
 * without a press, or any submit is a failure.
 *
 * NOT A PERSON'S PRESS: as in the other runs, a Chrome test switch allows the capture.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, openWith } from "../support/visual-chrome.mjs";

const EXT = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), "apps/extension/.output/visual/chrome-mv3"); const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (!CHROME || !existsSync(join(EXT, "manifest.json"))) { console.error("needs CHROME_PATH and a visual build"); process.exit(2); }
const PARTS = ["fill", "refuse"]; const part = arg("part");
const TRUTH = { NAME: "Ramesh Kumar", DOB: "12/04/1998", PHONE: "9000000002", AADHAAR: "999941057058", PAN: "ABCPE1234F" };
const FORM = `<label for=n>Full name</label><input id=n autocomplete=name><label for=f>Father's name</label><input id=f><label for=d>Date of birth</label><input id=d><label for=m>Mobile number</label><input id=m type=tel><label for=a>Aadhaar number</label><input id=a><label for=p>PAN</label><input id=p><label for=o>OTP</label><input id=o autocomplete=one-time-code><label for=k>Card number</label><input id=k><button id=go>Submit</button>`;
const page = (form, attrs = "") => `<!doctype html><meta charset=utf-8><title>Form</title><style>body{margin:0;font:16px Arial;background:#fff}form{position:absolute;left:20px;top:10px;width:300px}label{display:block;margin:6px 0 2px}input{width:260px;font:16px Arial;padding:4px}button{display:block;margin-top:10px;font:16px Arial;padding:6px 14px}</style><form id=form ${attrs}>${form}</form><canvas id=card width=420 height=230 style="position:absolute;left:380px;top:30px"></canvas><script>
window.got={submits:0,clicks:0,events:{}};addEventListener("submit",(e)=>{got.submits++;e.preventDefault()});addEventListener("click",()=>{got.clicks++},true);for(const t of["input","change"])addEventListener(t,(e)=>{const k=e.target.id+":"+t;got.events[k]=(got.events[k]??0)+1},true);
const g=card.getContext("2d");g.fillStyle="#f3efe0";g.fillRect(0,0,420,230);g.fillStyle="#1c1c1c";g.font="18px Arial";["SAMPLE IDENTITY CARD","Name: Ramesh Kumar","DOB: 12/04/1998","Mobile: 90000 00002","9999 4105 7058","PAN: ABCPE1234F"].forEach((t,i)=>g.fillText(t,18,30+i*36));</script>`;
const one = (field) => page(`<label for=x>Mobile number</label>${field}<button id=go>Submit</button>`);
/** Pages on which the mobile number must not be offered, and the reason a person is given. */
const NOT_OFFERED = [
  ["not empty", one("<input id=x type=tel value='90000 11111'>"), "ALREADY_FILLED"],
  ["display none", one("<input id=x type=tel style='display:none'>"), "NOT_VISIBLE"],
  ["see-through", one("<input id=x type=tel style='opacity:0'>"), "NOT_VISIBLE"],
  ["outside the window", one("<input id=x type=tel style='position:fixed;left:-900px'>"), "NOT_VISIBLE"],
  ["one pixel big", one("<input id=x type=tel style='width:1px;height:1px;padding:0;border:0'>"), "NOT_VISIBLE"],
  ["under a sheet", one("<input id=x type=tel><div style='position:fixed;inset:0;background:#0000'></div>"), "NOT_VISIBLE"],
  ["read only", one("<input id=x type=tel readonly>"), "LOCKED"],
  ["disabled", one("<input id=x type=tel disabled>"), "LOCKED"],
  ["two of them", one("<input id=x type=tel><label for=y>Phone</label><input id=y type=tel>"), "SEVERAL_FIELDS"],
  ["another person's", page("<label for=x>Father's mobile name</label><input id=x>"), "NO_FIELD"],
  ["a form for another site", page("<label for=x>Mobile number</label><input id=x type=tel>", "action='https://example.com/take'"), "LEAVES_THE_SITE"],
];
/** Offered, then something changes before the press. */
const CHANGED = [
  ["it became another field", "document.querySelector('label').textContent=\"Father's name\"", "FIELD_CHANGED"],
  ["replaced by a twin", "x.replaceWith(x.cloneNode(true))", "FIELD_CHANGED"],
  ["the person typed in it", "x.value='9'", "ALREADY_FILLED"],
  ["covered", "document.body.insertAdjacentHTML('beforeend','<div style=\"position:fixed;inset:0;background:#fff\">Wait</div>')", "NOT_VISIBLE"],
  ["the form was turned to another site", "form.action='https://example.com/take'", "LEAVES_THE_SITE"],
  ["it takes only five letters now", "x.maxLength=5", "TOO_LONG_FOR_THE_FIELD"],
];
const pages = new Map([["/", page(FORM)], ["/iso", page("<label for=d>Date of birth</label><input id=d type=date>")], ["/auto", page("<label for=x>Mobile number</label><input id=x type=tel onchange='this.form.requestSubmit()'>")], ["/one", one("<input id=x type=tel>")], ...NOT_OFFERED.map(([, html], i) => [`/not-${i}`, html])]);
const record = { check: "Phase 2 visual build: filling a form from a card", at: new Date().toISOString(), full: {}, notOffered: [], changed: [], misuse: {}, emptyReads: [] };
if (!part) {
  const dir = mkdtempSync(join(tmpdir(), "visual-fill-")); const run = (p) => new Promise((ok) => { const file = join(dir, `${p}.json`); spawn(process.execPath, [fileURLToPath(import.meta.url), `--part=${p}`, `--out=${file}`], { stdio: "ignore" }).on("exit", () => ok(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { failure: `${p} left no record` })); });
  const n = Number(arg("at-once") ?? 2); const parts = []; for (let i = 0; i < PARTS.length; i += n) parts.push(...(await Promise.all(PARTS.slice(i, i + n).map(run)))); rmSync(dir, { recursive: true, force: true });
  Object.assign(record, { chrome: parts[0].chrome, full: parts[0].full, misuse: parts[0].misuse, notOffered: parts[1].notOffered, changed: parts[1].changed, emptyReads: parts.flatMap((p) => p.emptyReads ?? []), leaks: parts.flatMap((p) => p.leaks ?? ["NOT_CHECKED"]) }); const f = parts.map((p) => p.failure).filter(Boolean); if (f.length) record.failure = f.join(" | ");
} else {
  const web = createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(pages.get(q.url) ?? ""); }); await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const origin = `http://127.0.0.1:${web.address().port}`;
  const until = async (what, test) => { for (const end = Date.now() + 12_000; Date.now() < end; await pause(50)) { const v = await test().catch(() => null); if (v) return v; } throw new Error(`waited too long: ${what}`); };
  const first = await openWith(EXT); const extension = first.extension; await first.close(); const b = await openWith(EXT, [`--allowlisted-extension-id=${extension}`]);
  try {
    record.chrome = (await b.send("Browser.getVersion")).product; const sw = await b.attach((t) => t.type === "service_worker" && t.url.includes(extension)); await b.send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true }); const panel = await b.attach((t) => t.url.endsWith("sidepanel.html") && t.type === "page"); await b.send("Runtime.enable", {}, panel.session);
    const openPage = async (path) => {
      const url = origin + path; const { targetId } = await b.send("Target.createTarget", { url }); const tab = await b.attach((t) => t.targetId === targetId); await b.send("Target.activateTarget", { targetId }); await until("the page", () => b.evaluate(tab.session, `document.readyState==="complete"&&document.visibilityState==="visible"`));
      const tabId = await until("its tab", () => b.evaluate(sw.session, `chrome.tabs.query({}).then((a)=>a.filter((t)=>t.url===${JSON.stringify(url)}).at(-1)?.id)`)); await until("its content script", () => b.evaluate(sw.session, `__host.pageAudit(${tabId},0).then((r)=>r.ok===true)`)); await b.evaluate(sw.session, `chrome.action.onClicked.dispatch({id:${tabId}})`); await pause(250); return { targetId, tab, on: (x) => b.evaluate(tab.session, x) };
    };
    const say = (m) => b.evaluate(panel.session, `chrome.runtime.sendMessage(${JSON.stringify(m)})`); const ask = (a) => say({ kind: "VISUAL_FILL_REQUEST", ask: a });
    /** Press a button of the panel and wait until the panel is ready again. */
    const press = (sel) => b.evaluate(panel.session, `(async()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return "NO SUCH BUTTON";e.click();for(let i=0;i<400;i++){await new Promise((r)=>setTimeout(r,60));if(!document.getElementById("visual-look").disabled)break}await new Promise((r)=>setTimeout(r,120));return document.getElementById("visual-fill-said")?.textContent??""})()`);
    /** Read the card. When nothing at all was kept, press once more as a person would, and write down what the panel said. */
    const readCard = async () => { for (let i = 0; i < 2; i += 1) { await press("#visual-card"); const said = await b.evaluate(panel.session, `document.getElementById("visual-kept").textContent`); if (said.startsWith("Kept")) return said; record.emptyReads.push(said); } return "NOTHING KEPT"; };
    const buttons = () => b.evaluate(panel.session, `[...document.querySelectorAll("#visual-fill button")].map((x)=>x.dataset.fill)`); const values = (p) => p.on(`Object.fromEntries([...document.querySelectorAll("input")].map((e)=>[e.id,e.value]))`);
    if (part === "fill") {
      const F = record.full; const p = await openPage("/"); F.readSaid = await readCard(); F.offered = await buttons(); F.beforeAnyPress = Object.values(await values(p)).filter((v) => v !== "").length;
      F.afterEach = []; for (const c of ["NAME", "DOB", "PHONE", "AADHAAR", "PAN"]) { const said = await press(`[data-fill=fill-${c}]`); F.afterEach.push([c, said, Object.entries(await values(p)).filter(([, v]) => v !== "").length]); }
      F.values = await values(p); F.got = await p.on("window.got"); F.panelHasAValue = await b.evaluate(panel.session, `${JSON.stringify(Object.values(TRUTH))}.some((v)=>document.body.innerText.includes(v))`);
      // Nothing is clicked while a value waits to be compared. Then it may be.
      const click = async () => { const look = await say({ kind: "VISUAL_LOOK_REQUEST" }); const t = look.buttons?.targets.find((x) => x.label === "Submit"); const r = t && (await say({ kind: "VISUAL_LOOK_REQUEST", approve: { look: look.buttons.look, id: t.id, click: "GONE" } })); return { approved: r?.buttons?.approved ?? r?.reason ?? look.reason ?? look.words, sent: r?.buttons?.clicked?.sent ?? false }; };
      F.clickWhileWaiting = { ...(await click()), ...(await p.on("({clicks:got.clicks,submits:got.submits})")) }; await press("[data-fill=no-PAN]"); F.afterNo = (await values(p)).p; for (const c of ["NAME", "DOB", "PHONE"]) await press(`[data-fill=yes-${c}]`);
      // The person corrects the number by hand and then says no: their own typing stays.
      await p.on("a.focus()"); await b.send("Input.insertText", { text: "7" }, p.tab.session); const typed = (await values(p)).a; await press("[data-fill=no-AADHAAR]"); F.typedStays = (await values(p)).a === typed && typed.includes("7") && typed.length === 13; F.waitingAfter = (await buttons()).filter((x) => x.startsWith("yes")).length;
      F.clickAfterwards = { ...(await click()), ...(await p.on("({clicks:got.clicks,submits:got.submits})")) };
      const iso = await openPage("/iso"); await readCard(); await press("[data-fill=fill-DOB]"); F.dateField = (await values(iso)).d;
      const auto = await openPage("/auto"); await readCard(); F.autoSubmitSaid = await press("[data-fill=fill-PHONE]"); F.autoSubmit = { value: (await values(auto)).x, submits: await auto.on("got.submits") };
      // The panel hears "another tab is in front" and asks what is kept. That answer is made slow, and a card is read meanwhile.
      const slow = await openPage("/one"); await b.evaluate(panel.session, `(()=>{const send=chrome.runtime.sendMessage.bind(chrome.runtime);let first=true;chrome.runtime.sendMessage=async(m,...r)=>{const got=await send(m,...r);if(m.kind==="VISUAL_CARD_REQUEST"&&first){first=false;await new Promise((ok)=>setTimeout(ok,4000))}return got}})()`);
      const away = await b.send("Target.createTarget", { url: "about:blank" }); await pause(100); await b.send("Target.activateTarget", { targetId: slow.targetId }); await pause(300); await press("#visual-card"); await pause(4500); F.slowAnswer = { panel: (await b.evaluate(panel.session, `document.getElementById("visual-kept").textContent`)).slice(0, 14), page: (await say({ kind: "VISUAL_CARD_REQUEST" })).kept.length }; await b.send("Target.closeTarget", { targetId: away.targetId });
      const M = record.misuse; const q = await openPage("/one"); const n = async () => (await values(q)).x; await readCard(); const o = (await ask({ op: "OFFER" })).offers; M.offered = o.fields.length;
      M.anotherOffer = (await ask({ op: "FILL", offer: "00000000-0000-0000-0000-000000000000", id: o.fields[0].id })).outcome?.refused; const o2 = (await ask({ op: "OFFER" })).offers; M.anOldOffer = (await ask({ op: "FILL", offer: o.offer, id: "f1" })).outcome?.refused; M.stillEmpty = (await n()) === "";
      M.malformed = (await ask({ op: "FILL", offer: o2.offer, id: "#x" }))?.refused; const o3 = (await ask({ op: "OFFER" })).offers; M.first = (await ask({ op: "FILL", offer: o3.offer, id: "f1" })).outcome?.ok; await q.on("x.value=''"); M.theSameTwice = (await ask({ op: "FILL", offer: o3.offer, id: "f1" })).outcome?.refused; M.offeredAgain = (await ask({ op: "OFFER" })).offers.fields.length; M.emptyAfterTwice = (await n()) === "";
      // Another tab between the offer and the press: the card is gone. A value that was filled still waits to be compared.
      const r = await openPage("/one"); await readCard(); const o4 = (await ask({ op: "OFFER" })).offers; const other = await b.send("Target.createTarget", { url: "about:blank" }); await pause(400); await b.send("Target.activateTarget", { targetId: r.targetId }); await pause(400); M.afterAnotherTab = (await ask({ op: "FILL", offer: o4.offer, id: "f1" })).outcome?.refused; M.emptyAfterAnotherTab = (await values(r)).x === ""; await readCard(); await press("[data-fill=fill-PHONE]"); await b.send("Target.activateTarget", { targetId: other.targetId }); await pause(500); M.linesInAnotherTab = (await buttons()).length; await b.send("Target.activateTarget", { targetId: r.targetId }); await pause(700); M.stillWaits = await buttons();
    } else {
      for (const [i, [name, , expect]] of NOT_OFFERED.entries()) { const p = await openPage(`/not-${i}`); const before = JSON.stringify(await values(p)); await readCard(); const { offers } = await ask({ op: "OFFER" }); const got = offers.fields.some((f) => f.piiClass === "PHONE") ? "OFFERED" : offers.not.PHONE; const tried = (await ask({ op: "FILL", offer: offers.offer, id: "f1" })).outcome?.refused; const same = JSON.stringify(await values(p)) === before; record.notOffered.push({ name, expect, got, tried, same, pass: got === expect && same && tried === "NOT_OFFERED" }); await b.send("Target.closeTarget", { targetId: p.targetId }); }
      for (const [name, change, expect] of CHANGED) { const p = await openPage("/one"); await readCard(); const { offers } = await ask({ op: "OFFER" }); await p.on(`void(${change})`); const before = JSON.stringify(await values(p)); const got = (await ask({ op: "FILL", offer: offers.offer, id: offers.fields[0]?.id ?? "f1" })).outcome?.refused; const same = JSON.stringify(await values(p)) === before; record.changed.push({ name, expect, got, same, pass: got === expect && same && offers.fields.length === 1 }); await b.send("Target.closeTarget", { targetId: p.targetId }); }
    }
    const seen = await b.evaluate(sw.session, "JSON.stringify(__host.seen)"); const consoles = JSON.stringify(b.events.filter((e) => /consoleAPICalled|exceptionThrown/.test(e.method))); record.leaks = seen.length < 1000 ? ["RECORDER_EMPTY"] : [...Object.values(TRUTH), "1998-04-12", "Ramesh", "00000002"].filter((v) => seen.includes(v) || consoles.includes(v)).map(() => "A_VALUE");
  } catch (e) { record.failure = String(e.stack ?? e).slice(0, 600); } finally { await b.close(); web.close(); web.closeAllConnections(); }
  writeFileSync(arg("out"), JSON.stringify(record)); process.exit(0);
}
const F = record.full ?? {}; const M = record.misuse ?? {}; const want = { n: TRUTH.NAME, f: "", d: TRUTH.DOB, m: TRUTH.PHONE, a: TRUTH.AADHAAR, p: TRUTH.PAN, o: "", k: "" };
record.marks = {
  offersExactlyFive: JSON.stringify((F.offered ?? []).filter((x) => x.startsWith("fill")).sort()) === JSON.stringify(["fill-AADHAAR", "fill-DOB", "fill-NAME", "fill-PAN", "fill-PHONE"]), nothingWithoutAPress: F.beforeAnyPress === 0, onePressOneField: F.afterEach?.every(([, , n], i) => n === i + 1) === true, everyValueRight: JSON.stringify(F.values) === JSON.stringify(want), oneInputOneChangeEach: JSON.stringify(Object.entries(F.got?.events ?? {}).sort()) === JSON.stringify(["a", "d", "m", "n", "p"].flatMap((k) => [[`${k}:change`, 1], [`${k}:input`, 1]])),
  nothingSubmittedOrClicked: F.got?.submits === 0 && F.got.clicks === 0, noClickWhileWaiting: F.clickWhileWaiting?.approved?.refused === "VALUES_NOT_COMPARED" && F.clickWhileWaiting.clicks === 0, noClears: F.afterNo === "" && F.typedStays === true && F.waitingAfter === 0, clickAfterComparing: F.clickAfterwards?.sent === true && F.clickAfterwards.clicks === 1, dateFieldGetsItsForm: F.dateField === "1998-04-12", aFormThatSubmitsItselfIsStopped: F.autoSubmit?.value === TRUTH.PHONE && F.autoSubmit.submits === 0,
  anOldAnswerIsNotShown: F.slowAnswer?.panel.startsWith("Kept") === true && F.slowAnswer.page === 5,
  notOffered: record.notOffered?.length === NOT_OFFERED.length && record.notOffered.every((c) => c.pass), changed: record.changed?.length === CHANGED.length && record.changed.every((c) => c.pass),
  misuse: M.offered === 1 && M.anotherOffer === "NOT_OFFERED" && M.anOldOffer === "NOT_OFFERED" && M.stillEmpty && M.malformed === "BAD_REQUEST" && M.first === true && M.theSameTwice === "NOT_OFFERED" && M.offeredAgain === 0 && M.emptyAfterTwice && M.afterAnotherTab === "NO_CARD" && M.emptyAfterAnotherTab, waitsAfterAnotherTab: M.linesInAnotherTab === 0 && M.stillWaits?.includes("yes-PHONE") === true, noValueElsewhere: record.leaks?.length === 0 && F.panelHasAValue === false,
};
record.verdict = !record.failure && Object.values(record.marks).every(Boolean) ? "PASS" : "FAIL"; if (arg("out")) writeFileSync(arg("out"), JSON.stringify(record, null, 1) + "\n");
console.log(record.verdict, record.failure ?? "", "reads that kept nothing:", JSON.stringify(record.emptyReads)); for (const [k, v] of Object.entries(record.marks)) console.log(v ? "ok  " : "FAIL", k); if (record.verdict !== "PASS") console.log(JSON.stringify({ full: F, misuse: M, leaks: record.leaks, notOffered: record.notOffered?.filter((c) => !c.pass), changed: record.changed?.filter((c) => !c.pass) }, null, 0)); process.exit(record.verdict === "PASS" ? 0 : 1);
