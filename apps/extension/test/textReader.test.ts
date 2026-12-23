/** ADR-0017: the arithmetic around the recogniser. What the model itself reads is measured, not tested here. */
import { describe, expect, it } from "vitest";
import type { RgbaFrame } from "@pratibimb/privacy";
import { TEXT_READER, decodeLine, lineTensor, readDictionary, readLines } from "../host-lib/text-reader";

const frame = (w: number, h: number, colour: (x: number, y: number) => readonly [number, number, number]): RgbaFrame => { const rgba = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) rgba.set([...colour(x, y), 255], (y * w + x) * 4); return { width: w, height: h, rgba }; };
const DICT = ["", "a", "b", " "];
const steps = (...best: number[]): Float32Array => { const d = new Float32Array(best.length * 4); best.forEach((b, i) => { d[i * 4 + b] = 1; }); return d; };

describe("lineTensor", () => {
  it("is 48 high, a multiple of 8 wide, BGR, and centred on zero", () => {
    const t = lineTensor(frame(50, 24, () => [255, 0, 127.5]), { x: 0, y: 0, w: 50, h: 24 });
    expect(t.dims).toEqual([1, 3, 48, 120]);
    const plane = 48 * 120;
    expect([t.data[0], t.data[plane], t.data[2 * plane]].map((v) => Math.round(v! * 100) / 100)).toEqual([0, -1, 1]);
  });
  it("sees the region and nothing beside it", () => {
    const t = lineTensor(frame(60, 60, (x, y) => (x >= 10 && x < 40 && y >= 20 && y < 36 ? [255, 255, 255] : [0, 0, 0])), { x: 10, y: 20, w: 30, h: 16 });
    expect(Math.min(...t.data)).toBeCloseTo(1, 5);
  });
  it("continues the line's own last column instead of drawing an edge", () => {
    const t = lineTensor(frame(48, 48, (x) => (x < 24 ? [0, 0, 0] : [200, 200, 200])), { x: 0, y: 0, w: 48, h: 48 });
    expect(new Set(Array.from(t.data.slice(47, 64)).map((v) => v.toFixed(4))).size).toBe(1);
  });
  it.each([[{ x: -1, y: 0, w: 5, h: 5 }], [{ x: 0, y: 0, w: 0, h: 5 }], [{ x: 0.5, y: 0, w: 5, h: 5 }], [{ x: 8, y: 0, w: 5, h: 5 }], [{ x: 0, y: 0, w: 10, h: 0 }]])("refuses %j", (rect) => {
    expect(() => lineTensor(frame(10, 10, () => [0, 0, 0]), rect)).toThrow("REGION_INVALID");
  });
  it("refuses a line too long to read, and does not squeeze it", () => {
    expect(() => lineTensor(frame(400, 2, () => [0, 0, 0]), { x: 0, y: 0, w: 400, h: 2 })).toThrow("REGION_INVALID");
    expect(TEXT_READER.maxWidth).toBe(3_200);
  });
});

describe("decodeLine", () => {
  it("joins repeats, drops blanks, and keeps a letter doubled across a blank", () => {
    expect(decodeLine(steps(1, 1, 0, 1, 2, 2, 3, 1), [1, 8, 4], DICT)).toBe("aab a");
    expect(decodeLine(steps(0, 0), [1, 2, 4], DICT)).toBe("");
  });
  it("throws on an output it does not recognise, without quoting it", () => {
    for (const [data, dims] of [[steps(1), [1, 1, 5]], [steps(1), [1, 2, 4]], [steps(1), [2, 1, 4]], [steps(1), [1, 4]], [new Float32Array(0), [1, 0, 4]], [Float32Array.of(0, NaN, 0, 0), [1, 1, 4]]] as const) expect(() => decodeLine(data, dims, DICT)).toThrow("OUTPUT_MALFORMED");
  });
});

describe("readDictionary", () => {
  it("reads quoted and plain entries, and adds the blank and the space", () => {
    expect(readDictionary("PostProcess:\n  character_dict:\n  - '0'\n  - A\n  - ''''\n  - \"\\\\\"\n  - '-'\nOther: 1\n")).toEqual(["", "0", "A", "'", "\\", "-", " "]);
  });
  it("refuses a file without one", () => {
    expect(() => readDictionary("nothing")).toThrow("DICTIONARY_INVALID");
    expect(() => readDictionary("character_dict:\nx: 1")).toThrow("DICTIONARY_INVALID");
  });
});

describe("readLines", () => {
  const f = frame(40, 40, () => [255, 255, 255]);
  it("answers one string per region, in order", async () => {
    let n = 0;
    const out = await readLines(f, [{ x: 0, y: 0, w: 9, h: 9 }, { x: 0, y: 10, w: 9, h: 9 }], async () => { n += 1; return { data: steps(n), dims: [1, 1, 4] }; }, DICT);
    expect(out).toEqual(["a", "b"]);
  });
  it("fails whole when one region fails", async () => {
    let n = 0;
    await expect(readLines(f, [{ x: 0, y: 0, w: 9, h: 9 }, { x: 0, y: 10, w: 9, h: 9 }], async () => { n += 1; if (n === 2) throw new Error("lost device"); return { data: steps(1), dims: [1, 1, 4] }; }, DICT)).rejects.toThrow("lost device");
  });
});
