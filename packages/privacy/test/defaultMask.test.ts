/** ADR-0019: a region is revealed only when every condition holds. Removing any one fails a test here. */
import { describe, expect, it } from "vitest";
import { MASK_FILL, checkDecodedCover, fillAllExcept, isRevealWord, planReveals, revealWordFor, type FrameReading, type LiteralOracle, type RevealCandidate, type RgbaFrame } from "../src/index.js";

const EMPTY: LiteralOracle = { holdsLiteral: () => ({ held: false }) } as unknown as LiteralOracle;
const label = (over: Partial<RevealCandidate> = {}): RevealCandidate => ({ word: "Submit", rects: [{ x: 100, y: 100, w: 50, h: 16 }], visible: true, topmost: true, ...over });
const reading = (over: Partial<FrameReading> = {}): FrameReading => ({ candidates: [label()], blockers: [], unmeasurable: false, structure: 7, viewport: { w: 800, h: 600, dpr: 1, scrollX: 0, scrollY: 0 }, ...over });
const plan = (before: FrameReading, after: FrameReading = before, vault = EMPTY) => planReveals({ before, after, vault });

describe("the word list", () => {
  it("forgives case, spacing and a trailing mark, and returns the list's own spelling", () => {
    for (const text of ["Submit", "SUBMIT", "  submit \n", "Submit:", "Submit *"]) expect(revealWordFor(text)).toBe("Submit");
    expect(revealWordFor("Mobile\u00a0 number *")).toBe("Mobile number");
  });
  it("never matches a part of a text, a value or a name", () => {
    for (const text of ["Submit Ramesh Kumar", "Name: Ramesh", "Ramesh Kumar", "9000000002", "Sub\u200bmit", "Subm\u0456t", "", ":", "Submit".padEnd(300)]) expect(revealWordFor(text)).toBeNull();
    expect(isRevealWord("submit")).toBe(false);
    expect(isRevealWord("Ramesh")).toBe(false);
  });
});

describe("planReveals", () => {
  it("reveals a listed word's own rectangles when everything holds", () => {
    expect(plan(reading())).toEqual({ reveals: [{ word: "Submit", rects: [{ x: 100, y: 100, w: 50, h: 16 }] }], viewport: { w: 800, h: 600 }, nothing: null, withheld: {} });
  });

  const one: readonly [string, FrameReading, FrameReading | null, string][] = [
    ["a word that is not on the list", reading({ candidates: [label({ word: "Ramesh Kumar" as never })] }), null, "NOT_LISTED"],
    ["an invisible label", reading({ candidates: [label({ visible: false })] }), null, "NOT_VISIBLE"],
    ["a label that is not on top", reading({ candidates: [label({ topmost: false })] }), null, "NOT_TOPMOST"],
    ["a label only the second reading saw covered", reading(), reading({ candidates: [label({ topmost: false })] }), "NOT_TOPMOST"],
    ["a label partly outside the frame", reading({ candidates: [label({ rects: [{ x: 780, y: 100, w: 50, h: 16 }] })] }), null, "OUTSIDE_FRAME"],
    ["a label that moved by half a pixel", reading(), reading({ candidates: [label({ rects: [{ x: 100.5, y: 100, w: 50, h: 16 }] })] }), "MOVED"],
    ["a label that is gone", reading(), reading({ candidates: [] }), "MOVED"],
    ["a label something overlaps", reading({ blockers: [{ x: 149, y: 115, w: 300, h: 40 }] }), null, "OVERLAPPED"],
    ["a label something overlapped only afterwards", reading(), reading({ blockers: [{ x: 90, y: 90, w: 30, h: 30 }] }), "OVERLAPPED"],
    ["a label whose second line is overlapped", reading({ candidates: [label({ rects: [{ x: 100, y: 100, w: 50, h: 16 }, { x: 10, y: 120, w: 20, h: 16 }] })], blockers: [{ x: 0, y: 125, w: 15, h: 5 }] }), null, "OVERLAPPED"],
  ];
  it.each(one)("keeps %s covered", (_name, before, after, reason) => {
    expect(plan(before, after ?? before)).toMatchObject({ reveals: [], nothing: null, withheld: { [reason]: 1 } });
  });

  it("does not count a neighbour that only touches", () => {
    expect(plan(reading({ blockers: [{ x: 150, y: 100, w: 80, h: 16 }, { x: 100, y: 116, w: 80, h: 30 }] })).reveals).toHaveLength(1);
  });

  it("keeps a listed word covered when the vault holds it", () => {
    const vault = { holdsLiteral: (s: string) => (s === "Submit" ? { held: true, piiClass: "NAME" } : { held: false }) } as unknown as LiteralOracle;
    expect(plan(reading({ candidates: [label(), label({ word: "Next", rects: [{ x: 300, y: 100, w: 30, h: 16 }] })] }), undefined, vault)).toMatchObject({ reveals: [{ word: "Next" }], withheld: { HELD_BY_VAULT: 1 } });
  });

  const view = reading().viewport;
  const whole: readonly [string, FrameReading, FrameReading, string][] = [
    ["something has no measurable place", reading({ unmeasurable: true }), reading(), "UNMEASURABLE"],
    ["it became unmeasurable afterwards", reading(), reading({ unmeasurable: true }), "UNMEASURABLE"],
    ["the structure changed", reading(), reading({ structure: 8 }), "PAGE_CHANGED"],
    ["the page scrolled", reading(), reading({ viewport: { ...view, scrollY: 1 } }), "PAGE_CHANGED"],
    ["the window was resized", reading(), reading({ viewport: { ...view, w: 799 } }), "PAGE_CHANGED"],
    ["the zoom changed", reading(), reading({ viewport: { ...view, dpr: 1.25 } }), "PAGE_CHANGED"],
    ["a blocker is not a rectangle", reading({ blockers: [{ x: NaN, y: 0, w: 1, h: 1 }] }), reading(), "READING_MALFORMED"],
    ["a blocker has a negative size", reading(), reading({ blockers: [{ x: 0, y: 0, w: -1, h: 1 }] }), "READING_MALFORMED"],
    ["a label has no rectangle", reading({ candidates: [label({ rects: [] })] }), reading(), "READING_MALFORMED"],
    ["a reading is missing", undefined as never, reading(), "CHECK_FAILED"],
  ];
  it.each(whole)("reveals nothing at all when %s", (_name, before, after, nothing) => {
    expect(plan(before, after)).toMatchObject({ reveals: [], nothing });
  });

  it("reveals nothing when the vault cannot answer, and does not repeat why", () => {
    const vault = { holdsLiteral: () => { throw new Error("9000000002"); } } as unknown as LiteralOracle;
    const out = plan(reading(), undefined, vault);
    expect(out).toMatchObject({ reveals: [], nothing: "CHECK_FAILED" });
    expect(JSON.stringify(out)).not.toContain("9000000002");
  });
});

const white = (width: number, height: number): RgbaFrame => ({ width, height, rgba: new Uint8ClampedArray(width * height * 4).fill(255) });
const isFill = (f: RgbaFrame, x: number, y: number): boolean => f.rgba[(y * f.width + x) * 4] === MASK_FILL.r && f.rgba[(y * f.width + x) * 4 + 3] === 255;

describe("fillAllExcept", () => {
  it("covers every pixel that is in no reveal, and only those", () => {
    const rects = [{ x: 2, y: 1, w: 5, h: 3 }, { x: 4, y: 2, w: 8, h: 4 }, { x: -3, y: 8, w: 5, h: 90 }, { x: 40, y: 0, w: 3, h: 3 }];
    const f = white(20, 12);
    const { revealedPixels } = fillAllExcept(f, rects);
    let shown = 0;
    for (let y = 0; y < 12; y += 1) for (let x = 0; x < 20; x += 1) {
      const inside = rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      expect(isFill(f, x, y)).toBe(!inside);
      if (inside) shown += 1;
    }
    expect(revealedPixels).toBe(shown);
  });
  it("covers the whole frame when nothing is revealed", () => {
    const f = white(9, 9);
    expect(fillAllExcept(f, []).revealedPixels).toBe(0);
    for (let i = 0; i < 81; i += 1) expect(isFill(f, i % 9, Math.floor(i / 9))).toBe(true);
  });
  it("refuses a rectangle that is not whole pixels before writing anything", () => {
    const f = white(9, 9);
    expect(() => fillAllExcept(f, [{ x: 0.5, y: 0, w: 2, h: 2 }])).toThrow();
    expect(isFill(f, 0, 0)).toBe(false);
  });
});

describe("checkDecodedCover", () => {
  const covered = (): RgbaFrame => { const f = white(60, 40); fillAllExcept(f, [{ x: 20, y: 10, w: 20, h: 10 }]); return f; };
  const check = (decoded: RgbaFrame, before = covered()) => checkDecodedCover({ covered: before, decoded, reveals: [{ x: 20, y: 10, w: 20, h: 10 }] });
  const paint = (f: RgbaFrame, x: number, y: number, v: number): RgbaFrame => { f.rgba[(y * f.width + x) * 4 + 1] = v; return f; };

  it("holds for a clean cover, whatever the reveal shows", () => {
    expect(check(covered())).toMatchObject({ held: true, coveredMax: 0, edgeMax: 0 });
  });
  it("fails on one bright pixel anywhere else", () => {
    expect(check(paint(covered(), 59, 39, 9))).toMatchObject({ held: false, coveredMax: 9 });
    expect(check(paint(covered(), 59, 39, 8)).held).toBe(true);
  });
  it("reports the codec's bleed beside a reveal without failing on it", () => {
    expect(check(paint(covered(), 12, 12, 40))).toMatchObject({ held: true, edgeMax: 40 });
    expect(check(paint(covered(), 11, 12, 40)).held).toBe(false);
  });
  it("fails when the size changed", () => {
    expect(check(white(61, 40))).toMatchObject({ held: false, dimensionsMatch: false });
  });
  it("fails on one level of one pixel before encoding, even right beside a reveal", () => {
    expect(check(covered(), paint(covered(), 19, 12, 1))).toMatchObject({ held: false, barePixels: 1 });
  });
});
