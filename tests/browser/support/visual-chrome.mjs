/** A Chrome with one unpacked extension, driven over the debugging pipe. A temporary profile, removed at the end. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p));
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function openWith(EXT, flags = []) {
  const profile = mkdtempSync(join(tmpdir(), "visual-look-")); const chrome = spawn(CHROME, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--headless=new", "--window-size=1280,860", ...flags, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }); const gone = new Promise((ok) => chrome.on("exit", ok)); chrome.stdio[3].on("error", () => 0);
  let id = 0; let buffer = ""; const waiting = new Map(); const events = []; chrome.stdio[4].on("data", (d) => { buffer += d; for (let i; (i = buffer.indexOf("\0")) >= 0; ) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else if (m.method) events.push(m); } });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const n = ++id; waiting.set(n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
  const attach = async (match) => { for (let i = 0; i < 80; i += 1) { const t = (await send("Target.getTargets")).targetInfos.find(match); if (t) return { targetId: t.targetId, session: (await send("Target.attachToTarget", { targetId: t.targetId, flatten: true })).sessionId }; await pause(100); } throw new Error("target not found"); };
  const evaluate = async (s, expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed"); return r.result.value; };
  return { send, attach, evaluate, events, extension: (await send("Extensions.loadUnpacked", { path: EXT })).id, async close() { await Promise.race([send("Browser.close").catch(() => 0), gone]); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } };
}
