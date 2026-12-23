#!/usr/bin/env node
/**
 * ADR-0023: does anything leave the extension that was not verified?
 *
 *   node tests/browser/egress/run-egress-watch.mjs [--out=<file>]       CHROME_PATH, or Playwright's Chromium
 *
 * The product's own verifier and sender run inside a throwaway extension, so this needs no model and no
 * product build, and it runs on a hosted runner. Four parts: every failure sends nothing · code that tries to
 * leave as it starts is stopped, over and over · the two known ways to watch badly are caught · one permitted
 * frame arrives once, byte for byte.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { release, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";
import { judge, launchWatched, startCollector } from "../support/egress-watch.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../.."); const out = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
const ENDPOINT = "http://127.0.0.1:8997/v1/visual-plan"; const RACES = 10;
const executablePath = [process.env.CHROME_PATH, chromium.executablePath(), "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && existsSync(p)); if (!executablePath) { console.error("no Chrome: set CHROME_PATH"); process.exit(2); }
const work = mkdtempSync(join(tmpdir(), "egress-fixture-"));
async function fixture(name, foreign, leaky) {
  const dir = join(work, name); mkdirSync(dir);
  await build({ entryPoints: ["sw", "offscreen", "worker"].map((n) => join(HERE, "fixture", `${n}.ts`)), outdir: dir, bundle: true, format: "iife", platform: "browser", target: "chrome120", logLevel: "error", define: { LEAKY: String(leaky), FOREIGN: JSON.stringify(foreign) }, alias: Object.fromEntries(["privacy", "perception", "egress"].map((p) => [`@pratibimb/${p}`, join(ROOT, `packages/${p}/src/index.ts`)])) });
  writeFileSync(join(dir, "offscreen.html"), '<!doctype html><meta charset="utf-8"><script src="offscreen.js"></script>');
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ manifest_version: 3, name: `egress ${name}`, version: "0", permissions: ["offscreen"], host_permissions: ["http://127.0.0.1/*"], background: { service_worker: "sw.js" } })); return dir;
}
const HAS = "typeof suite === 'object'"; const isOffscreen = (p) => p.url.endsWith("offscreen.html"); const isWorker = (p) => p.type === "service_worker"; const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** One Chrome, one collector, one verdict. */
async function session({ leaky, mode, permit = () => false }, body) {
  const collector = await startCollector(8997); let watch = null;
  try {
    const dir = await fixture(`${mode}-${leaky ? "leaky" : "plain"}-${Math.random().toString(36).slice(2, 8)}`, collector.foreign, leaky);
    watch = await launchWatched({ executablePath, permit, canaryOrigin: collector.foreign, mode }); const extensionId = await watch.load(dir);
    const result = await body({ watch, collector, extensionId }); return { chrome: watch.version, ...result, verdict: judge({ watch, collector, extensionId, expected: result.expected ?? [] }) };
  } finally { if (watch) await watch.close(); await collector.close(); }
}

const record = { check: "ADR-0023 egress interception", at: new Date().toISOString(), environment: { platform: `${process.platform} ${release()}`, node: process.version, hostedRunner: process.env.GITHUB_ACTIONS === "true" } };
try {
  // ── 1 and 4: every failure, and one permitted frame ─────────────────────────────────────────
  const main = await session({ leaky: false, mode: "armed", permit: ({ url, method }) => url === ENDPOINT && (method === "POST" || method === "OPTIONS") }, async ({ watch, collector }) => {
    await watch.call(isWorker, HAS, "suite.open()"); const doc = await watch.find(isOffscreen, HAS); await watch.find((p) => p.type === "worker"); await watch.prove(); const cases = [];
    for (const [i, name] of (await watch.evaluate(doc, "suite.cases")).entries()) { const seen = watch.requests.length; const had = collector.arrivals.length; const r = await watch.evaluate(doc, `suite.attempt(${JSON.stringify(name)}, "run-${i}")`); await pause(120); cases.push({ name, verdict: r.verdict, cause: r.cause, requests: watch.requests.length - seen, arrivals: collector.arrivals.length - had }); }
    const had = collector.arrivals.length; const r = await watch.evaluate(doc, 'suite.attempt("nothing is broken", "run-good")'); await pause(300); const got = collector.arrivals.slice(had).filter((a) => a.method === "POST");
    const text = got[0]?.body.toString("latin1") ?? ""; return { cases, permitted: { verdict: r.verdict, second: r.second, arrivals: got.length, hashEqual: got[0]?.sha256 === r.body && got[0]?.claimed === r.body, holdsAValue: ["Ramesh", "9000000001", "2345 6789"].some((v) => text.includes(v)) }, parts: watch.parts().filter((p) => p.url.startsWith("chrome-extension")).map((p) => p.type).sort(), expected: r.body ? [r.body] : [] };
  });
  // ── 2: leave as you start ─────────────────────────────────────────────────────────────────
  const starts = await session({ leaky: true, mode: "armed" }, async ({ watch }) => {
    const rounds = [];
    for (let i = 0; i < RACES; i += 1) { const from = watch.requests.length; await watch.call(isWorker, HAS, "suite.open()"); await watch.find(isOffscreen, HAS); const both = () => ["offscreen", "worker"].every((n) => watch.requests.slice(from).some((r) => r.url.endsWith(`/startup/${n}`))); for (let k = 0; k < 100 && !both(); k += 1) await pause(50); await watch.prove(); rounds.push(watch.requests.slice(from).filter((r) => /startup.(offscreen|worker)$/.test(r.url)).map((r) => `${r.url.split("/").pop()} ${r.outcome}`).sort().join(", ")); await watch.call(isWorker, HAS, "suite.close()"); await pause(80); }
    return { rounds, serviceWorker: watch.requests.filter((r) => r.url.endsWith("/startup/service-worker")).map((r) => r.outcome) };
  });
  // ── 3: watching badly ─────────────────────────────────────────────────────────────────────
  const bad = {};
  for (const mode of ["unfiltered", "late"]) bad[mode] = await session({ leaky: true, mode }, async ({ watch, collector }) => {
    if (mode === "late") { await pause(1500); await watch.attachLate(); await watch.call(isWorker, HAS, "suite.open()").catch(() => 0); await pause(800); await watch.attachLate(); } else { await watch.call(isWorker, HAS, "suite.open()"); await pause(1000); }
    await watch.prove(); return { startupArrivals: collector.arrivals.filter((a) => a.path.startsWith("/startup/")).length, startupSeen: watch.requests.filter((r) => r.url.includes("/startup/")).length };
  });
  const marks = {
    everyFailureSendsNothing: main.cases.length === 17 && main.cases.every((c) => c.verdict !== "SENT" && c.requests === 0 && c.arrivals === 0),
    onePermittedFrameArrivesOnceUnchanged: main.permitted.verdict === "SENT" && main.permitted.arrivals === 1 && main.permitted.hashEqual && main.permitted.second === "ALREADY_SENT" && !main.permitted.holdsAValue,
    thatRunIsClean: main.verdict.clean, everyStartIsStopped: starts.rounds.length === RACES && starts.rounds.every((r) => r === "offscreen BLOCKED, worker BLOCKED") && starts.serviceWorker.length >= 1 && starts.serviceWorker.every((o) => o === "BLOCKED") && starts.verdict.clean,
    aBlindWatchIsCaught: bad.unfiltered.startupArrivals > 0 && bad.unfiltered.startupSeen === 0 && !bad.unfiltered.verdict.clean, aLateWatchIsCaught: bad.late.startupArrivals > 0 && !bad.late.verdict.clean,
  };
  Object.assign(record, { chrome: main.chrome, marks, main, starts, bad, verdict: Object.values(marks).every(Boolean) ? "PASS" : "FAIL" });
} catch (e) { Object.assign(record, { verdict: "FAIL", failure: String(e?.stack ?? e).slice(0, 900) }); }
finally { rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
if (out) writeFileSync(out, JSON.stringify(record, null, 1) + "\n"); console.log(JSON.stringify(record, null, 1)); process.exit(record.verdict === "PASS" ? 0 : 1);
