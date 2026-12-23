/** Tokenisers and decoding for the three candidates, over ONNX Runtime Web. Throwaway spike code. */
import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";

ort.env.wasm.numThreads = 1;
const MODELS = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../models/phase2");
const json = (p) => JSON.parse(readFileSync(join(MODELS, p), "utf8"));
const ints = (a) => BigInt64Array.from(a, BigInt);
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** Words with their offsets, by the reference splitter `\w+(?:[-_]\w+)*|\S` (Python's \w has no marks). */
export const words = (text) => [...text.matchAll(/[\p{L}\p{N}_]+(?:[-_][\p{L}\p{N}_]+)*|\S/gu)].map((m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));

/** GPT-2 style byte-level BPE. */
export function bpe(dir) {
  const { model } = json(`${dir}/tokenizer.json`);
  const rank = new Map(model.merges.map((m, i) => [Array.isArray(m) ? m.join(" ") : m, i]));
  const printable = [...Array(94).keys()].map((i) => i + 33).concat([...Array(12).keys()].map((i) => i + 161), [...Array(82).keys()].map((i) => i + 174));
  const toChar = new Map(); let extra = 0;
  for (let b = 0; b < 256; b += 1) toChar.set(b, String.fromCodePoint(printable.includes(b) ? b : 256 + extra++));
  const fromChar = new Map([...toChar].map(([b, c]) => [c, b]));
  const byId = new Map(Object.entries(model.vocab).map(([t, i]) => [i, t]));
  const encode = (word) => {
    const ids = [];
    for (const [piece] of ` ${word.normalize("NFC")}`.matchAll(/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu)) {
      let parts = [...new TextEncoder().encode(piece)].map((b) => toChar.get(b));
      for (;;) {
        let best = Infinity; let at = -1;
        for (let i = 0; i + 1 < parts.length; i += 1) { const r = rank.get(`${parts[i]} ${parts[i + 1]}`); if (r !== undefined && r < best) { best = r; at = i; } }
        if (at < 0) break;
        parts = [...parts.slice(0, at), parts[at] + parts[at + 1], ...parts.slice(at + 2)];
      }
      for (const p of parts) { const id = model.vocab[p]; if (id === undefined) throw new Error("token not in vocabulary"); ids.push(id); }
    }
    return ids;
  };
  const decode = (ids) => new TextDecoder().decode(Uint8Array.from([...ids.map((i) => byId.get(i)).join("")].map((c) => fromChar.get(c))));
  return { encode, decode };
}

/** SentencePiece unigram: the best-scoring segmentation of one word. */
export function unigram(dir) {
  const { model } = json(`${dir}/tokenizer.json`);
  const score = new Map(model.vocab.map(([t, s], i) => [t, [i, s]]));
  const worst = Math.min(...model.vocab.map(([, s]) => s)) - 10;
  const encode = (word) => {
    const chars = [...`▁${word.normalize("NFKC")}`];
    const best = [{ s: 0, from: -1, id: -1 }];
    for (let end = 1; end <= chars.length; end += 1) {
      for (let start = Math.max(0, end - 24); start < end; start += 1) {
        const hit = score.get(chars.slice(start, end).join(""));
        const [id, s] = hit ?? (end - start === 1 ? [model.unk_id, worst] : [null, 0]);
        if (id !== null && best[start] && (!best[end] || best[start].s + s > best[end].s)) best[end] = { s: best[start].s + s, from: start, id };
      }
    }
    const ids = [];
    for (let i = chars.length; i > 0; i = best[i].from) ids.unshift(best[i].id);
    return ids;
  };
  return { encode, decode: (ids) => ids.map((i) => model.vocab[i][0]).join("").replaceAll("▁", " ") };
}

const NAME_LABELS = ["person name"];
const ADDRESS_LABELS = ["address"];

/** Token-level GLiNER. Returns, per word, the best start/end/inside probability for names and addresses. */
export async function gliner(dir, file = "onnx/model_quint8.onnx") {
  const tok = bpe(dir); const cfg = json(`${dir}/gliner_config.json`);
  const special = Object.fromEntries(json(`${dir}/tokenizer.json`).added_tokens.map((t) => [t.content, t.id]));
  const session = await ort.InferenceSession.create(join(MODELS, dir, file), { executionProviders: ["wasm"] });
  const labels = [...NAME_LABELS, ...ADDRESS_LABELS];
  const prompt = [special["[CLS]"], ...labels.flatMap((l) => [special["<<ENT>>"], ...l.split(" ").flatMap((w) => tok.encode(w))]), special["<<SEP>>"]];
  return {
    tok, bytes: null, labels, cfg,
    async run(text) {
      const ws = words(text); const ids = [...prompt]; const mask = prompt.map(() => 0);
      ws.forEach((w, i) => tok.encode(w.text).forEach((id, k) => { ids.push(id); mask.push(k === 0 ? i + 1 : 0); }));
      ids.push(special["[SEP]"]); mask.push(0);
      const n = ids.length; const t = (a, d) => new ort.Tensor("int64", ints(a), d);
      const out = await session.run({ input_ids: t(ids, [1, n]), attention_mask: t(ids.map(() => 1), [1, n]), words_mask: t(mask, [1, n]), text_lengths: t([ws.length], [1, 1]) });
      return { words: ws, dims: out.logits.dims, data: out.logits.data };
    },
    async scores(text) {
      const { words: ws, dims, data } = await this.run(text);
      const [, W, C, K] = dims; const at = (w, c, k) => sigmoid(data[(w * C + c) * K + k]);
      const spanScores = (c) => {
        // The reference decoder: a span scores the least of its start, end and inside probabilities.
        const per = ws.map(() => 0);
        for (let i = 0; i < W; i += 1) { let inside = 1; for (let j = i; j < Math.min(W, i + 12); j += 1) { inside = Math.min(inside, at(j, c, 2)); const s = Math.min(at(i, c, 0), at(j, c, 1), inside); for (let k = i; k <= j; k += 1) per[k] = Math.max(per[k], s); } }
        return per;
      };
      return { words: ws, name: spanScores(0), address: spanScores(1) };
    },
  };
}

/** MeridianPII: BIO token classification. A word takes its highest-scoring piece. */
export async function meridian(dir, file = "onnx/model_quantized.onnx") {
  const tok = unigram(dir); const labels = json(`${dir}/config.json`).id2label; const L = Object.keys(labels).length;
  const session = await ort.InferenceSession.create(join(MODELS, dir, file), { executionProviders: ["wasm"] });
  const groups = { name: /GIVEN_NAME|SURNAME/, address: /BUILDING_NUMBER|STREET_NAME|SECONDARY_ADDRESS|CITY|STATE|ZIP_CODE/ };
  const index = Object.fromEntries(Object.entries(groups).map(([g, re]) => [g, Object.entries(labels).filter(([, l]) => re.test(l)).map(([i]) => Number(i))]));
  return {
    tok,
    async scores(text) {
      const ws = [...text.matchAll(/\S+/gu)].map((m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
      const ids = [0]; const owner = [-1];
      ws.forEach((w, i) => tok.encode(w.text).forEach((id) => { ids.push(id); owner.push(i); }));
      ids.push(2); owner.push(-1);
      const n = ids.length; const t = (a) => new ort.Tensor("int64", ints(a), [1, n]);
      const { logits } = await session.run({ input_ids: t(ids), attention_mask: t(ids.map(() => 1)), token_type_ids: t(ids.map(() => 0)) });
      const result = { words: ws, name: ws.map(() => 0), address: ws.map(() => 0) };
      for (let k = 0; k < n; k += 1) {
        if (owner[k] < 0) continue;
        const row = [...logits.data.slice(k * L, (k + 1) * L)]; const max = Math.max(...row); const e = row.map((x) => Math.exp(x - max)); const z = e.reduce((a, b) => a + b, 0);
        for (const g of ["name", "address"]) result[g][owner[k]] = Math.max(result[g][owner[k]], index[g].reduce((a, i) => a + e[i], 0) / z);
      }
      return result;
    },
  };
}
