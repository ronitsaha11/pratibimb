#!/usr/bin/env node
/** EXPLORATORY, after the registered run: the recogniser's WASM linear memory, which the 200 MB gate is about. */
const memories = []; const Native = WebAssembly.Memory;
WebAssembly.Memory = function (d) { const m = new Native(d); memories.push(m); return m; }; WebAssembly.Memory.prototype = Native.prototype;
const inst = WebAssembly.instantiate; WebAssembly.instantiate = async (...a) => { const r = await inst(...a); for (const v of Object.values((r.instance ?? r).exports)) if (v instanceof Native) memories.push(v); return r; };
const ort = await import("onnxruntime-web"); ort.env.wasm.numThreads = 1; const { dirname, resolve } = await import("node:path"); const { fileURLToPath } = await import("node:url");
const MB = () => Math.max(0, ...memories.map((m) => m.buffer.byteLength)) / 1e6;
const s = await ort.InferenceSession.create(resolve(dirname(fileURLToPath(import.meta.url)), "../../../../models/phase2/en-ppocrv5-mobile-rec/inference.onnx"), { executionProviders: ["wasm"], logSeverityLevel: 3, ...(process.argv[2] === "no-arena" ? { enableCpuMemArena: false, enableMemPattern: false } : {}) });
const go = async (w) => { await s.run({ x: new ort.Tensor("float32", new Float32Array(3 * 48 * w), [1, 3, 48, w]) }); };
const out = [`after load ${MB().toFixed(0)} MB`]; for (const w of [320, 480, 640, 960]) { await go(w); out.push(`width ${w}: ${MB().toFixed(0)}`); } for (let i = 0; i < 200; i += 1) await go(320 + ((i * 37) % 640)); out.push(`after 200 varied widths: ${MB().toFixed(0)}`); for (let i = 0; i < 100; i += 1) await go(640); out.push(`after 100 more at one width: ${MB().toFixed(0)}`);
console.log(process.argv[2] ?? "default", "|", out.join(" | "));
