/**
 * WHAT LEFT THE EXTENSION? — ADR-0023's two observers, and the judgement over both.
 *
 *   1. THE WATCH: Chrome's own protocol, armed BEFORE the extension exists. Every new part of it, service
 *      worker, offscreen document, dedicated worker, starts paused, is given a blocking `Fetch` filter, and
 *      only then runs. A request the test did not permit is recorded and failed.
 *   2. THE COLLECTOR: plain servers that write down what arrived. They know nothing of the watch.
 *
 * NEITHER IS BELIEVED ALONE. The watch can be attached and blind: with the filter missing it reports nothing
 * while data leaves (W1-B02-1, 3 of 3). So each part has to PROVE its filter with a canary, a request
 * the watch must see and the collector must not. What cannot be proven is a FAILED run, never a clean one.
 */
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Two origins: the permitted endpoint, and anywhere else. Everything that reaches either is kept. */
export async function startCollector(endpointPort) {
  const arrivals = [];
  const listen = (kind, port) => new Promise((ok, no) => {
    const server = createServer((q, r) => {
      const chunks = []; q.on("data", (d) => chunks.push(d));
      q.on("end", () => { const body = Buffer.concat(chunks); arrivals.push({ where: kind, method: q.method, path: q.url, bytes: body.length, sha256: createHash("sha256").update(body).digest("hex"), claimed: q.headers["x-pratibimb-payload-sha256"] ?? null, contentType: q.headers["content-type"] ?? null, body }); r.writeHead(200, { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" }); r.end('{"steps":[{"op":"done"}]}'); });
    });
    server.on("upgrade", (q, socket) => { arrivals.push({ where: kind, method: "UPGRADE", path: q.url, bytes: 0 }); socket.destroy(); });
    server.on("error", no); server.listen(port, "127.0.0.1", () => ok(server));
  });
  const endpoint = await listen("endpoint", endpointPort); const foreign = await listen("foreign", 0);
  return { arrivals, foreign: `http://127.0.0.1:${foreign.address().port}`, close: () => Promise.all([endpoint, foreign].map((s) => new Promise((r) => { s.close(r); s.closeAllConnections(); }))) };
}

/**
 * A Chrome with the watch. `mode` is "armed" in every real run. "unfiltered" and "late" are the two known ways to
 * be wrong, and exist so a run can show that they are caught.
 */
export async function launchWatched({ executablePath, permit, canaryOrigin, mode = "armed" }) {
  const profile = mkdtempSync(join(tmpdir(), "egress-watch-"));
  const chrome = spawn(executablePath, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--headless=new", "--disable-background-networking", "--disable-component-update", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const gone = new Promise((r) => chrome.on("exit", r)); chrome.stdio[3].on("error", () => 0);
  let id = 0; let buffer = ""; const waiting = new Map(); const parts = new Map(); const requests = []; let extension = null;
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const n = ++id; const timer = setTimeout(() => { waiting.delete(n); no(new Error(`${method} timed out`)); }, 15_000); waiting.set(n, (m) => { clearTimeout(timer); if (m.error) no(new Error(`${method}: ${m.error.message}`)); else ok(m.result); }); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });

  const filter = async (part) => { await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, part.session); part.filtered = true; };
  /**
   * A DEDICATED WORKER GETS NO FILTER OF ITS OWN. Its page's filter sees its requests and stops them. With a
   * second one the request hung unreported, and failing a later one took the whole extension process down
   * (measured, Chrome 159, 2026-12-24). Its canary still has to prove that the page's filter covers it.
   */
  async function onAttached({ sessionId, targetInfo, waitingForDebugger }, parentSession) {
    const part = { session: sessionId, target: targetInfo.targetId, type: targetInfo.type, url: targetInfo.url, startedPaused: waitingForDebugger, filtered: false, proven: false, live: true, error: null };
    parts.set(sessionId, part);
    try {
      if (targetInfo.type === "worker") part.filtered = parts.get(parentSession)?.filtered === true;
      else if (mode !== "unfiltered") await filter(part);
      if (mode !== "late") await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
    } catch (e) { part.error = String(e.message); }
    // A part whose filter failed stays paused. It can leak nothing, and the run fails for want of proof.
    if (part.error === null) await send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(() => 0);
  }
  chrome.stdio[4].on("data", (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf("\0")) >= 0; ) {
      const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); const p = m.params;
      if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
      else if (m.method === "Target.attachedToTarget") void onAttached(p, m.sessionId);
      // The offscreen document is announced without an address, and gets it a moment later.
      else if (m.method === "Target.targetInfoChanged") { for (const part of parts.values()) if (part.target === p.targetInfo.targetId && p.targetInfo.url) part.url = p.targetInfo.url; }
      else if (m.method === "Target.detachedFromTarget" && parts.has(p.sessionId)) parts.get(p.sessionId).live = false;
      else if (m.method === "Fetch.requestPaused") {
        const { url, method } = p.request; const own = /^(?:chrome-extension|data|blob|about|chrome):/.test(url); const allowed = own || permit({ url, method });
        if (!own) requests.push({ from: parts.get(m.sessionId)?.type ?? null, url, method, outcome: allowed ? "PERMITTED" : "BLOCKED" });
        void (allowed ? send("Fetch.continueRequest", { requestId: p.requestId }, m.sessionId) : send("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" }, m.sessionId)).catch(() => 0);
      }
    }
  });
  await send("Target.setDiscoverTargets", { discover: true });
  if (mode !== "late") await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: "tab", exclude: true }, { type: "page", exclude: true }, {}] });
  const version = (await send("Browser.getVersion")).product;

  const mine = () => [...parts.values()].filter((x) => x.live && extension !== null && x.url.includes(extension));
  const evaluate = async (part, expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, part.session).catch((e) => { if (/Session with given id/.test(e.message)) part.live = false; throw e; }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "evaluate failed"); return r.result.value; };
  /** A live part whose script has run: `ready` is an expression that is true from then on. */
  const find = async (match, ready = "true", ms = 10_000) => {
    for (const until = Date.now() + ms; Date.now() < until; await pause(50)) { const part = mine().find(match); if (part && (await evaluate(part, ready).catch(() => false)) === true) return part; }
    throw new Error(`a part of the extension did not appear: ${JSON.stringify([...parts.values()].map(({ type, url, live, error }) => ({ type, url, live, error })))}`);
  };
  return {
    version, requests, parts: () => [...parts.values()], evaluate, find,
    /** Ask the part that is alive NOW. Chrome may replace a service worker's session at any time. */
    async call(match, ready, expression) { for (let i = 0; ; i += 1) { const part = await find(match, ready); try { return await evaluate(part, expression); } catch (e) { if (i > 4 || !/Session with given id/.test(e.message)) throw e; } } },
    async load(path) { const r = await send("Extensions.loadUnpacked", { path }); extension = r.id; return r.id; },
    /** Only for mode "late": attach to what is already running, which is what must never be relied on. */
    async attachLate() { for (const t of (await send("Target.getTargets")).targetInfos.filter((x) => x.url.includes(extension))) await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }); await pause(300); },
    /** Each live part tries to leave. The watch has to see that and stop it. */
    async prove() { for (const part of mine()) { const url = `${canaryOrigin}/canary/${part.target}`; await evaluate(part, `fetch(${JSON.stringify(url)}).then(() => "arrived", () => "stopped")`).catch(() => "no answer"); part.proven = requests.some((r) => r.url === url && r.outcome === "BLOCKED"); } },
    async close() { await Promise.race([send("Browser.close").catch(() => 0), gone]); await Promise.race([gone, pause(5_000)]); if (chrome.exitCode === null) chrome.kill(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); },
  };
}

/**
 * The verdict. `expected` is what the test permitted to arrive at the endpoint, by body hash.
 * CLEAN needs all of it: nothing anywhere else, the expected bodies once each, and a proven watch on every part.
 */
export function judge({ watch, collector, extensionId, expected = [] }) {
  const reasons = [];
  const elsewhere = collector.arrivals.filter((a) => a.where === "foreign");
  if (elsewhere.length > 0) reasons.push(`${elsewhere.length} request(s) reached another origin: ${[...new Set(elsewhere.map((a) => `${a.method} ${a.path.replace(/[0-9A-F]{20,}/, "<part>")}`))].join(", ")}`);
  const sent = collector.arrivals.filter((a) => a.where === "endpoint" && a.method !== "OPTIONS").map((a) => a.sha256).sort();
  if (JSON.stringify(sent) !== JSON.stringify([...expected].sort())) reasons.push(`${sent.length} bod(ies) reached the endpoint, ${expected.length} expected`);
  const parts = watch.parts().filter((p) => p.url.includes(extensionId));
  if (parts.length === 0) reasons.push("no part of the extension was watched");
  for (const p of parts) {
    // A page is also told about the service worker it already belongs to. That is a second session on a part
    // that was caught at its start, and not a late one.
    if (!p.startedPaused && !parts.some((x) => x.target === p.target && x.startedPaused)) reasons.push(`${p.type}: attached after it had started`);
    if (p.error !== null || !p.filtered) reasons.push(`${p.type}: no blocking filter`);
    if (p.live && !p.proven) reasons.push(`${p.type}: the filter was not proven`);
  }
  return { clean: reasons.length === 0, reasons: [...new Set(reasons)] };
}
