/**
 * COVER A FRAME, THEN LEAVE THE PROVEN WORDS SHOWING (ADR-0019). Pure: geometry and pixels.
 *
 * Runs in the realm that owns the frame, with the plan the content script made. The plan has crossed a
 * realm, so it is untrusted here: a word that is not on the list, a rectangle that is not one, or a
 * viewport that is not this frame's means that NOTHING is revealed. A reveal is rounded inward, so it
 * can only shrink.
 *
 * Every outcome leaves the caller's own buffer covered. There is no path that returns raw pixels.
 *
 * NOT WIRED, and no egress. Layered over TR-01's masking (ADR-0019 §2.4), never instead of it.
 */
import { cssBox, cssToCapturePixelRectInside, type CaptureGeometry } from "@pratibimb/perception";
import { assertRgbaFrame, fillAllExcept, isRevealWord, wipeFrame, type PixelRect, type Rect, type RevealPlan, type RevealWord, type RgbaFrame } from "@pratibimb/privacy";

export interface RevealedRegion {
  readonly word: RevealWord;
  readonly pixelRects: readonly PixelRect[];
}

export type CoverOutcome =
  | {
      readonly outcome: "COVERED";
      /** The SAME frame object that was passed in, now covered in place. */
      readonly frame: RgbaFrame;
      readonly regions: readonly RevealedRegion[];
      readonly revealedPixels: number;
      /** Why nothing could be revealed, or `null` when the plan was applied. */
      readonly nothing: "PLAN_INVALID" | "GEOMETRY_INEXACT" | RevealPlan["nothing"];
    }
  | { readonly outcome: "REFUSED"; readonly code: "FRAME_INVALID" };

const isBox = (r: Rect | null | undefined): boolean => r != null && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0;

const validPlan = (plan: RevealPlan): boolean =>
  typeof plan === "object" && plan !== null && Array.isArray(plan.reveals) &&
  plan.reveals.every((r) => isRevealWord(r?.word) && Array.isArray(r.rects) && r.rects.length > 0 && r.rects.every(isBox));

export function coverFrame(input: { readonly frame: RgbaFrame; readonly geometry: CaptureGeometry; readonly plan: RevealPlan }): CoverOutcome {
  const { frame, geometry, plan } = input;
  try {
    assertRgbaFrame(frame);
  } catch {
    return { outcome: "REFUSED", code: "FRAME_INVALID" };
  }
  const coverAll = (nothing: Extract<CoverOutcome, { outcome: "COVERED" }>["nothing"]): CoverOutcome => {
    wipeFrame(frame);
    return { outcome: "COVERED", frame, regions: [], revealedPixels: 0, nothing };
  };
  if (!validPlan(plan)) return coverAll("PLAN_INVALID");
  if (plan.nothing !== null) return coverAll(plan.nothing);
  try {
    if (geometry.captureSize.w !== frame.width || geometry.captureSize.h !== frame.height || geometry.viewportCss.w !== plan.viewport.w || geometry.viewportCss.h !== plan.viewport.h) return coverAll("GEOMETRY_INEXACT");
    const regions = plan.reveals.map((r) => ({
      word: r.word,
      pixelRects: r.rects.map((b) => cssToCapturePixelRectInside(cssBox(b.x, b.y, b.w, b.h), geometry)).filter((p): p is PixelRect => p !== null),
    }));
    const { revealedPixels } = fillAllExcept(frame, regions.flatMap((r) => r.pixelRects));
    return { outcome: "COVERED", frame, regions, revealedPixels, nothing: null };
  } catch {
    return coverAll("GEOMETRY_INEXACT");
  }
}
