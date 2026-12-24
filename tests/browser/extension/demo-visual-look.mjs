#!/usr/bin/env node
/**
 * TRY THE PHASE 2 VISUAL BUILD YOURSELF. One command, and every click is yours.
 *
 *   node tests/browser/extension/demo-visual-look.mjs          builds it if needed, opens Chrome, waits until you close it
 *   node tests/browser/extension/demo-visual-look.mjs --dry    no person: checks that the demo itself works
 *
 * A separate Chrome with a temporary profile, a made-up form on this machine, and NOT the test switch that allows capture: only a
 * real click on the extension's button lets it take a picture. The script watches the side panel's own message and whether each press
 * was a person's. It does not attach to the service worker, because that would keep it from going to sleep as it does
 * for a person. When you close Chrome, it prints what happened and saves it. Of the page it holds only the listed labels that
 * the panel names, which are the build's own words.
 */
import { spawn, execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DRY = process.argv.includes("--dry"); const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../.."); const APP = join(ROOT, "apps/extension"); const EXT = join(APP, ".output/visual/chrome-mv3"); const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p)); if (!CHROME) { console.error("Chrome was not found. Set CHROME_PATH."); process.exit(2); }
if (!DRY || !existsSync(join(EXT, "manifest.json"))) { console.log("Building the Phase 2 extension…"); try { execSync("npm run -s build", { cwd: APP, env: { ...process.env, PHASE2_VISUAL: "1" }, stdio: "pipe" }); } catch (e) { console.error(`The build failed:\n${String(e.stdout ?? "").slice(-600)}${String(e.stderr ?? "").slice(-600)}`); process.exit(2); } }

const FORM = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Scholarship form (made up)</title><style>
body{margin:0;font:16px/1.4 "Segoe UI",Arial,sans-serif;color:#1c2733;background:#f3f6fa}main{display:flex;gap:32px;padding:28px;align-items:flex-start}form{background:#fff;border:1px solid #d5dde6;border-radius:8px;padding:24px;width:380px}h1{font-size:22px;margin:0 0 4px}label{display:block;margin:14px 0 4px;font-weight:600}
input,select{font:inherit;width:100%;box-sizing:border-box;padding:8px;border:1px solid #b8c4d0;border-radius:4px}button{font:inherit;padding:9px 18px;margin:18px 8px 0 0;border:1px solid #1456c4;border-radius:4px;background:#1456c4;color:#fff}aside{max-width:360px}aside h2{font-size:18px;margin:0 0 8px}li{margin:0 0 10px}kbd{background:#e3e9f0;padding:1px 6px;border-radius:4px}.who{margin:0 0 10px;color:#5a6b7c}</style>
<main><form onsubmit="return false"><h1>Address</h1><p class="who">Signed in as Ramesh Kumar</p><label for="n">Full name</label><input id="n" autocomplete="name" value="Ramesh Kumar"><label for="m">Mobile number</label><input id="m" type="tel" autocomplete="tel" value="90000 00002"><label for="p">PAN</label><input id="p" value="ABCPE1284F"><label for="d">Date of birth</label><input id="d" value="12/04/1998"><label for="s">State</label><select id="s"><option>Punjab</option><option>Kerala</option></select><button>Submit</button><button type="button">Cancel</button><p class="who" style="margin:22px 0 6px">Drawn in a picture:</p><canvas id="c" width="300" height="60"></canvas></form>
<aside><h2>What to do</h2><ol><li>Click the <b>puzzle piece</b> at the top right of Chrome, then <b>PratiBimb</b>. Or press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Y</kbd>. A panel opens.</li><li>In the panel, press <b>Show what would be shared</b>.</li><li>Under the picture, press one of the <b>numbered buttons</b>. It says whether that button is still the same. It does not click it.</li><li>Press <b>Shift the drawn button</b> below, then choose <b>Continue (drawn in a picture)</b> in the panel. It should refuse.<br><button type="button" id="shift" style="margin-top:6px">Shift the drawn button</button></li><li>Change something in the form, then press it again.</li><li>Reload this page with <kbd>F5</kbd> and press it. It should now ask you to click PratiBimb first.</li><li>Click PratiBimb again, then press the button.</li><li>Close this Chrome window. You are done.</li></ol><p>All details here are made up. Nothing is sent anywhere.</p></aside></main><script>let x=10;const draw=()=>{const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,300,60);g.fillStyle="#1456c4";g.fillRect(x,8,140,44);g.fillStyle="#fff";g.font="20px Arial";g.fillText("Continue",x+28,37)};draw();shift.onclick=()=>{x=x===10?60:10;draw()}</script></html>`;
const log = []; const web = createServer((q, r) => { if (q.url === "/") { log.push({ what: log.some((e) => e.what === "page opened") ? "page reloaded" : "page opened" }); r.setHeader("content-type", "text/html; charset=utf-8"); r.end(FORM); } else { r.statusCode = 404; r.end(); } }); await new Promise((ok) => web.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${web.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), "pratibimb-demo-")); const chrome = spawn(CHROME, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--window-size=1320,900", ...(DRY ? ["--headless=new"] : []), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }); let closed = false; const gone = new Promise((ok) => chrome.on("exit", () => { closed = true; ok(); })); chrome.stdio[3].on("error", () => 0);
let id = 0; let buffer = ""; const waiting = new Map(); chrome.stdio[4].on("data", (d) => { buffer += d; for (let i; (i = buffer.indexOf("\0")) >= 0; ) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } });
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { if (closed) return no(new Error("closed")); const n = ++id; const t = setTimeout(() => no(new Error("no answer")), 8_000); waiting.set(n, (m) => { clearTimeout(t); if (m.error) no(new Error(m.error.message)); else ok(m.result); }); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
const evaluate = async (s, expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s)).result.value;
/** In the panel: was the press a person's, and what did OUR message say? Nothing else is read. */
const WATCH = `(()=>{if(window.__demo||!document.getElementById("visual-status"))return Boolean(window.__demo);const seen=window.__demo=[];let trusted=null;document.getElementById("visual-look").addEventListener("click",(e)=>{trusted=e.isTrusted;seen.push({press:trusted?"a person's":"scripted"})},true);new MutationObserver(()=>{const t=document.getElementById("visual-status").textContent;if(t&&t!=="Looking…")seen.push({press:trusted?"a person's":"scripted",said:t})}).observe(document.getElementById("visual-status"),{childList:true,characterData:true,subtree:true});const c=document.getElementById("visual-choice");new MutationObserver(()=>{if(/^Refused|is still the same/.test(c.textContent))seen.push({chose:c.textContent})}).observe(c,{childList:true,characterData:true,subtree:true});return true})()`;
let code = 0;
try {
  const { id: extension } = await send("Extensions.loadUnpacked", { path: EXT }); await send("Target.createTarget", { url }); for (const t of (await send("Target.getTargets")).targetInfos) if (t.url === "about:blank" && t.type === "page") await send("Target.closeTarget", { targetId: t.targetId });
  console.log(DRY ? "Dry run…" : "\nChrome is open. Follow the steps on the page. Close Chrome when you are done.\n"); const panels = new Map(); let dryLeft = DRY ? 2 : 0;
  if (DRY) await send("Target.createTarget", { url: `chrome-extension://${extension}/sidepanel.html`, background: true });
  for (const until = Date.now() + (DRY ? 15_000 : 30 * 60_000); !closed && Date.now() < until; await pause(400)) {
    const targets = await send("Target.getTargets").then((r) => r.targetInfos, () => []);
    for (const t of targets.filter((x) => x.url.endsWith("/sidepanel.html"))) {
      if (!panels.has(t.targetId)) { const s = await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }).then((r) => r.sessionId, () => null); if (s === null) continue; panels.set(t.targetId, s); log.push({ what: "panel opened" }); }
      const s = panels.get(t.targetId); if (!(await evaluate(s, WATCH).catch(() => false))) continue;
      for (const e of (await evaluate(s, "window.__demo.splice(0)").catch(() => [])) ?? []) { if (e.chose) { log.push({ what: "button chosen", said: e.chose }); console.log(`     ${e.chose}`); continue; } if (e.said === undefined) { log.push({ what: "press started", ...e }); continue; } log.push({ what: "button pressed", ...e }); console.log(`  ${log.filter((x) => x.what === "button pressed").length}. ${e.said}`); }
      if (dryLeft > 0) { dryLeft -= 1; await evaluate(s, `document.getElementById("visual-look").click()`); await pause(2_000); }
    }
    if (DRY && log.filter((e) => e.what === "button pressed").length >= 2) break;
  }
} catch (e) { if (!closed) { console.error(`The demo stopped: ${e.message}`); code = 1; } }
finally { if (!closed) await Promise.race([send("Browser.close").catch(() => 0), gone]); await gone; web.close(); web.closeAllConnections(); rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); }

const presses = log.filter((e) => e.what === "button pressed"); const ok = (e) => e?.said.startsWith("Checked."); const reload = log.findIndex((e) => e.what === "page reloaded"); const before = presses.filter((p) => reload < 0 || log.indexOf(p) < reload); const after = presses.filter((p) => reload >= 0 && log.indexOf(p) > reload);
const summary = { pressesStarted: log.filter((e) => e.what === "press started").length, presses: presses.length, everyPressAPersons: presses.length > 0 && presses.every((p) => p.press === "a person's"), firstPictureWorked: ok(before[0]) ?? false, secondPictureWithoutANewClick: before.length >= 2 ? ok(before[0]) && ok(before[1]) : null, askedAgainAfterReload: after.length > 0 ? /toolbar button/.test(after[0].said) : null, workedAfterANewClick: after.length > 1 ? after.slice(1).some(ok) : null };
if (DRY) { const works = presses.length >= 2 && presses.every((p) => p.press === "scripted" && /toolbar button on this page first/.test(p.said)); console.log(works ? "The demo works. Without a real click it refuses, as it should." : `The demo does NOT work: ${JSON.stringify(log)}`); process.exit(works && code === 0 ? 0 : 1); }
if (presses.length === 0 && summary.pressesStarted === 0) { console.log("\nNo press of the button was seen, so nothing was recorded. You can start it again."); process.exit(1); }
const out = join(ROOT, "artifacts/experiments/P2-MS03b-visual-build/logs"); mkdirSync(out, { recursive: true }); const file = join(out, `person-${new Date().toISOString().replace(/[:.]/g, "-")}.json`); writeFileSync(file, JSON.stringify({ what: "a person used the visual build, on a made-up page", at: new Date().toISOString(), summary, log }, null, 1) + "\n");
const say = (v) => (v === true ? "yes" : v === false ? "NO" : "not tried"); console.log(`\nWhat happened:\n  The first picture worked:                       ${say(summary.firstPictureWorked)}\n  A second one worked without clicking PratiBimb: ${say(summary.secondPictureWithoutANewClick)}\n  It asked again after a reload:                  ${say(summary.askedAgainAfterReload)}\n  It worked after a new click:                    ${say(summary.workedAfterANewClick)}${summary.pressesStarted > presses.length ? `\n  PRESSES WITHOUT AN ANSWER:                     ${summary.pressesStarted - presses.length}` : ""}\n\nSaved. You can close this terminal.`); process.exit(code);
