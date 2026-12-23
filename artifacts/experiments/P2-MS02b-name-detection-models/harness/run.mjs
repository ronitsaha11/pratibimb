#!/usr/bin/env node
/** P2-MS02b. Scores the three candidates and writes logs/run.json. Throwaway spike code: it does not ship. */
import { statSync, writeFileSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { corpus } from "./corpus.mjs";
import { gliner, meridian } from "./models.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODELS = resolve(HERE, "../../../../models/phase2");
const { dev, test } = corpus();
const CANDIDATES = [
  ["gliner-pii-edge", gliner, "onnx/model_quint8.onnx"],
  ["gliner-pii-small", gliner, "onnx/model_quint8.onnx"],
  ["meridianpii-hi-v2", meridian, "onnx/model_quantized.onnx"],
];
const only = process.argv[2];

/** The weakest word of the secret, and the strongest word of a clean label: what a threshold must separate. */
const weakest = (s, text, secret, kind) => {
  const from = text.indexOf(secret); const to = from + secret.length;
  const inside = s.words.map((w, i) => [w, s[kind][i]]).filter(([w]) => w.end > from && w.start < to && /[\p{L}\p{N}]/u.test(text.slice(Math.max(w.start, from), Math.min(w.end, to))));
  return Math.min(...inside.map(([, p]) => p));
};
const strongest = (s, kind) => Math.max(0, ...s[kind]);
const rate = (n, of) => ({ n, of, rate: +(n / of).toFixed(3) });

for (const [dir, load, file] of CANDIDATES) {
  if (only && only !== dir) continue;
  const t0 = performance.now(); const model = await load(dir, file); const loadMs = Math.round(performance.now() - t0);
  const times = [];
  const score = async (item) => { const t = performance.now(); const s = await model.scores(item.text); times.push(performance.now() - t); return s; };
  await model.scores("warm up"); 
  const devClean = []; for (const c of dev.clean) devClean.push(strongest(await score(c), "name"));
  const devNames = []; for (const c of dev.names) devNames.push(weakest(await score(c), c.text, c.secret, "name"));
  const devAddr = []; const devCleanAddr = []; for (const c of dev.clean) devCleanAddr.push(strongest(await model.scores(c.text), "address")); for (const c of dev.addresses) devAddr.push(weakest(await score(c), c.text, c.secret, "address"));
  // The lowest threshold, on a 0.01 grid, whose development false-alarm rate is at most 5%.
  const choose = (clean) => { for (let t = 1; t <= 99; t += 1) if (clean.filter((p) => p >= t / 100).length / clean.length <= 0.05) return t / 100; return 1; };
  const T = choose(devClean); const TA = choose(devCleanAddr);
  const forms = {}; const missed = [];
  for (const c of test.names) { const p = weakest(await score(c), c.text, c.secret, "name"); (forms[c.form] ??= []).push(p); if (p < T) missed.push([c.form, +p.toFixed(2), c.text]); }
  const addr = []; for (const c of test.addresses) addr.push(weakest(await score(c), c.text, c.secret, "address"));
  const alarms = []; const clean = []; for (const c of test.clean) { const p = strongest(await score(c), "name"); clean.push(p); if (p >= T) alarms.push([+p.toFixed(2), c.text]); }
  const all = Object.values(forms).flat(); times.sort((a, b) => a - b);
  const record = {
    spike: "P2-MS02b", model: dir, at: new Date().toISOString(), environment: { cpu: cpus()[0].model, node: process.version, runtime: "onnxruntime-web 1.29.0, wasm, 1 thread, Node" },
    fileMB: +(statSync(join(MODELS, dir, file)).size / 1e6).toFixed(1), loadMs, rssMB: Math.round(process.memoryUsage().rss / 1e6),
    threshold: { name: T, address: TA }, dev: { nameRecall: rate(devNames.filter((p) => p >= T).length, devNames.length), falseAlarms: rate(devClean.filter((p) => p >= T).length, devClean.length) },
    heldOut: {
      nameRecall: rate(all.filter((p) => p >= T).length, all.length),
      byForm: Object.fromEntries(Object.entries(forms).map(([f, ps]) => [f, rate(ps.filter((p) => p >= T).length, ps.length)])),
      addressRecall: rate(addr.filter((p) => p >= TA).length, addr.length), falseAlarms: rate(alarms.length, clean.length),
    },
    latencyMs: { n: times.length, p50: +times[Math.ceil(times.length * 0.5) - 1].toFixed(1), p95: +times[Math.ceil(times.length * 0.95) - 1].toFixed(1) },
    missed, alarms,
  };
  mkdirSync(join(HERE, "../logs"), { recursive: true });
  writeFileSync(join(HERE, `../logs/${dir}.json`), JSON.stringify(record, null, 1) + "\n");
  console.log(JSON.stringify({ model: dir, T, TA, dev: record.dev, heldOut: record.heldOut, latency: record.latencyMs, rssMB: record.rssMB }));
}
