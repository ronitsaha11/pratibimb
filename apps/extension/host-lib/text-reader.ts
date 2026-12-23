/**
 * THE TEXT READER — pixels of one known line in, a string out (ADR-0017). Pure, apart from the session
 * it is given.
 *
 * WHAT IT IS FOR. The read-back verifier (ADR-0024) hands it the regions a frame still shows. It does
 * not FIND text: a line it is not pointed at is a line it does not read.
 *
 * NO CANVAS. The crop and the resize are arithmetic, so the same pixels give the same input in every
 * browser and in Node, and no drawing surface keeps a copy.
 *
 * WHAT IT READS IS PRIVATE UNTIL PROVEN OTHERWISE. It returns text to its caller and to nobody else. No
 * error it throws carries text, and nothing here logs (INV-21). A malformed model output THROWS: it is
 * never an empty string, which would look like a line that says nothing.
 *
 * NOT WIRED, AND THE MODEL IS NOT ADOPTED (`agentos/registry/model-registry.md`).
 */
import type { PixelRect, RgbaFrame } from "@pratibimb/privacy";

export const TEXT_READER = Object.freeze({
  modelId: "en_PP-OCRv5_mobile_rec",
  revision: "3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b",
  /** The height the model was trained at. */
  inputHeight: 48,
  /** The model shrinks width by 8, so a width is rounded up to a multiple of it. */
  widthStep: 8,
  /** Blank columns added on the right. The model card pads every line to 320, whatever its length. */
  tailPx: 16,
  /** A line longer than this is refused, not squeezed. */
  maxWidth: 3_200,
} as const);

export class TextReaderError extends Error {
  override readonly name = "TextReaderError";
  constructor(readonly code: "REGION_INVALID" | "OUTPUT_MALFORMED" | "DICTIONARY_INVALID") {
    super(code);
  }
}

export interface LineTensor {
  /** BGR planes, (x / 255 − 0.5) / 0.5. */
  readonly data: Float32Array;
  readonly dims: readonly [1, 3, number, number];
}

/** Triangle-filter weights: bilinear when growing, an area average when shrinking. */
function weights(from: number, to: number): readonly { readonly at: number; readonly w: readonly number[] }[] {
  const scale = from / to;
  const reach = Math.max(1, scale);
  return Array.from({ length: to }, (_, i) => {
    const centre = (i + 0.5) * scale;
    const lo = Math.max(0, Math.floor(centre - reach));
    const hi = Math.min(from, Math.ceil(centre + reach));
    const w: number[] = [];
    for (let k = lo; k < hi; k += 1) w.push(Math.max(0, 1 - Math.abs(k + 0.5 - centre) / reach));
    const sum = w.reduce((a, b) => a + b, 0);
    return { at: lo, w: w.map((v) => v / sum) };
  });
}

/**
 * One line of a frame as the model's input.
 *
 * The blank columns repeat the line's own last column, so the paper simply goes on. A bar of another
 * colour is an edge, and an edge is read as a stroke.
 */
export function lineTensor(frame: RgbaFrame, rect: PixelRect): LineTensor {
  const { x, y, w, h } = rect;
  if (![x, y, w, h].every(Number.isInteger) || w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > frame.width || y + h > frame.height) throw new TextReaderError("REGION_INVALID");
  const H = TEXT_READER.inputHeight;
  const content = Math.max(1, Math.round((w * H) / h));
  const W = Math.ceil((content + TEXT_READER.tailPx) / TEXT_READER.widthStep) * TEXT_READER.widthStep;
  if (W > TEXT_READER.maxWidth) throw new TextReaderError("REGION_INVALID");
  const across = weights(w, content);
  const down = weights(h, H);
  const data = new Float32Array(3 * H * W);
  const mid = new Float32Array(h * content);
  for (let c = 0; c < 3; c += 1) {
    const channel = 2 - c;
    for (let r = 0; r < h; r += 1) for (let i = 0; i < content; i += 1) {
      const f = across[i]!;
      let v = 0;
      for (let k = 0; k < f.w.length; k += 1) v += f.w[k]! * (frame.rgba[((y + r) * frame.width + x + f.at + k) * 4 + channel] as number);
      mid[r * content + i] = v;
    }
    for (let j = 0; j < H; j += 1) {
      const f = down[j]!;
      const row = c * H * W + j * W;
      for (let i = 0; i < content; i += 1) {
        let v = 0;
        for (let k = 0; k < f.w.length; k += 1) v += f.w[k]! * mid[(f.at + k) * content + i]!;
        data[row + i] = v / 127.5 - 1;
      }
      data.fill(data[row + content - 1]!, row + content, row + W);
    }
  }
  return { data, dims: [1, 3, H, W] };
}

/**
 * The model's alphabet, from its own `inference.yml`: a blank, the listed characters, and a space.
 * The caller verifies the file's hash first.
 */
export function readDictionary(yml: string): readonly string[] {
  const start = yml.indexOf("character_dict:");
  if (start < 0) throw new TextReaderError("DICTIONARY_INVALID");
  const chars: string[] = [];
  for (const line of yml.slice(start).split("\n").slice(1)) {
    const item = /^\s*- (.*?)\r?$/.exec(line);
    if (item === null) break;
    const s = item[1]!;
    chars.push(s.startsWith("'") ? s.slice(1, -1).replaceAll("''", "'") : s.startsWith('"') ? (JSON.parse(s) as string) : s);
  }
  if (chars.length === 0) throw new TextReaderError("DICTIONARY_INVALID");
  return ["", ...chars, " "];
}

/** CTC, greedily: the best symbol of each step, repeats joined, blanks dropped. */
export function decodeLine(data: Float32Array, dims: readonly number[], dictionary: readonly string[]): string {
  const [batch, steps, symbols] = dims;
  if (dims.length !== 3 || batch !== 1 || symbols !== dictionary.length || steps === undefined || steps <= 0 || data.length !== steps * dictionary.length) throw new TextReaderError("OUTPUT_MALFORMED");
  let text = "";
  let last = 0;
  for (let t = 0; t < steps; t += 1) {
    let best = 0;
    for (let k = 0; k < symbols; k += 1) {
      const v = data[t * symbols + k]!;
      if (!Number.isFinite(v)) throw new TextReaderError("OUTPUT_MALFORMED");
      if (v > data[t * symbols + best]!) best = k;
    }
    if (best !== 0 && best !== last) text += dictionary[best]!;
    last = best;
  }
  return text;
}

export type InferLine = (input: LineTensor) => Promise<{ readonly data: Float32Array; readonly dims: readonly number[] }>;

/** Read every region, in order. One failure fails them all: a missing answer must never look like one. */
export async function readLines(frame: RgbaFrame, regions: readonly PixelRect[], infer: InferLine, dictionary: readonly string[]): Promise<readonly string[]> {
  const texts: string[] = [];
  for (const region of regions) {
    const out = await infer(lineTensor(frame, region));
    texts.push(decodeLine(out.data, out.dims, dictionary));
  }
  return texts;
}
