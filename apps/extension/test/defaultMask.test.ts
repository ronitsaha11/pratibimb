/** ADR-0019 in the realm that owns the frame: the buffer handed in is always covered on the way out. */
import { describe, expect, it } from "vitest";
import type { CaptureGeometry } from "@pratibimb/perception";
import type { RevealPlan, RgbaFrame } from "@pratibimb/privacy";
import { coverFrame } from "../host-lib/default-mask";

const frame = (width: number, height: number): RgbaFrame => ({ width, height, rgba: new Uint8ClampedArray(width * height * 4).fill(255) });
const geometry = (w: number, h: number, cw: number, ch: number): CaptureGeometry => ({ dpr: cw / w, zoom: 1, viewportCss: { w, h }, captureSize: { w: cw, h: ch }, scroll: { x: 0, y: 0 }, origin: "https://form.test" });
const plan = (over: Partial<RevealPlan> = {}): RevealPlan => ({ reveals: [{ word: "Submit", rects: [{ x: 10.2, y: 10.2, w: 20, h: 10 }] }], viewport: { w: 100, h: 50 }, nothing: null, withheld: {}, ...over });
const bright = (f: RgbaFrame): number => { let n = 0; for (let i = 0; i < f.rgba.length; i += 4) if (f.rgba[i] !== 0) n += 1; return n; };

describe("coverFrame", () => {
  it("leaves only the word's own whole pixels, in the caller's buffer", () => {
    const f = frame(150, 75);
    const out = coverFrame({ frame: f, geometry: geometry(100, 50, 150, 75), plan: plan() });
    // 10.2 × 1.5 = 15.3 → 16, and 30.2 × 1.5 = 45.3 → 45: inward on both sides.
    expect(out).toMatchObject({ outcome: "COVERED", nothing: null, regions: [{ word: "Submit", pixelRects: [{ x: 16, y: 16, w: 29, h: 14 }] }], revealedPixels: 29 * 14 });
    expect(out.outcome === "COVERED" && out.frame).toBe(f);
    expect(bright(f)).toBe(29 * 14);
  });

  const cases: readonly [string, RevealPlan, CaptureGeometry, string][] = [
    ["the plan says so", plan({ reveals: [], nothing: "UNMEASURABLE" }), geometry(100, 50, 150, 75), "UNMEASURABLE"],
    ["the plan names a word that is not listed", plan({ reveals: [{ word: "Ramesh Kumar" as never, rects: [{ x: 1, y: 1, w: 9, h: 9 }] }] }), geometry(100, 50, 150, 75), "PLAN_INVALID"],
    ["a rectangle is not one", plan({ reveals: [{ word: "Submit", rects: [{ x: NaN, y: 1, w: 9, h: 9 }] }] }), geometry(100, 50, 150, 75), "PLAN_INVALID"],
    ["there is no plan", null as never, geometry(100, 50, 150, 75), "PLAN_INVALID"],
    ["the plan was made for another viewport", plan({ viewport: { w: 101, h: 50 } }), geometry(100, 50, 150, 75), "GEOMETRY_INEXACT"],
    ["the geometry describes another frame", plan(), geometry(100, 50, 100, 50), "GEOMETRY_INEXACT"],
  ];
  it.each(cases)("covers everything when %s", (_name, p, g, nothing) => {
    const f = frame(150, 75);
    expect(coverFrame({ frame: f, geometry: g, plan: p })).toMatchObject({ outcome: "COVERED", regions: [], revealedPixels: 0, nothing });
    expect(bright(f)).toBe(0);
  });

  it("covers everything when a scroll bar was counted on one side only, which a mask would tolerate", () => {
    const f = frame(1920, 1080);
    const out = coverFrame({ frame: f, geometry: geometry(1905, 1080, 1920, 1080), plan: plan({ viewport: { w: 1905, h: 1080 } }) });
    expect(out).toMatchObject({ nothing: "GEOMETRY_INEXACT", revealedPixels: 0 });
    expect(bright(f)).toBe(0);
  });

  it("refuses a buffer that is not a frame", () => {
    expect(coverFrame({ frame: { width: 10, height: 10, rgba: new Uint8Array(3) }, geometry: geometry(10, 10, 10, 10), plan: plan() })).toEqual({ outcome: "REFUSED", code: "FRAME_INVALID" });
  });
});
