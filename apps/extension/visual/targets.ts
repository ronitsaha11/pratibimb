/**
 * WHICH BUTTON, AND IS IT STILL THE SAME ONE? (ADR-0018 §2.3, ADR-0020 §2.2 and §2.4.) Pure: words of our list and
 * rectangles, in CSS pixels.
 *
 * A TARGET'S LABEL IS OUR LIST'S ENTRY. Text read from a drawing is compared here, whole and exactly, and goes no
 * further. A near miss is not a target: "Submlt" is nothing, and is reported to nobody.
 *
 * NOTHING IS EVER RETARGETED. A button that moved is refused, also when another one like it is close by.
 */
import { isActionWord, revealWordFor, type ActionWord, type PixelRect, type Rect, type RgbaFrame, type ShownRegion } from "@pratibimb/privacy";

/** `label`: a word of the page that the verified picture shows. `drawn`: read from a canvas or an image, and covered. */
export type TargetSource = "label" | "drawn";
export interface VisualTarget {
  readonly id: string;
  readonly label: ActionWord;
  readonly source: TargetSource;
  readonly rect: Rect;
}
export type StillThereRefusal = "GONE" | "MOVED" | "PAGE_CHANGED" | "ANOTHER_ELEMENT" | "NOT_CHECKED";

export const MAX_TARGETS = 50;
/** A page with more drawings than this, or a drawing with more lines, is not searched further. */
export const MAX_SURFACES = 20;
export const MAX_LINES = 100;
/** ADR-0005's tolerances, as ADR-0018 §2.3 names them. */
export const SAME_PLACE = Object.freeze({ centreShiftPx: 2, iou: 0.8 });

export const overlap = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export const contains = (outer: Rect, inner: Rect, slack = 0): boolean => inner.x >= outer.x - slack && inner.y >= outer.y - slack && inner.x + inner.w <= outer.x + outer.w + slack && inner.y + inner.h <= outer.y + outer.h + slack;

export function samePlace(a: Rect, b: Rect): boolean {
  const shift = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  const both = overlap(a, b);
  return shift <= SAME_PLACE.centreShiftPx && both / (a.w * a.h + b.w * b.h - both) >= SAME_PLACE.iou;
}

/** The drawings' own pixels on black, so that neither model is given anything else of the page. */
export function onlySurfaces(frame: RgbaFrame, surfaces: readonly PixelRect[]): { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray } {
  const rgba = new Uint8ClampedArray(frame.width * frame.height * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  for (const s of surfaces) for (let y = s.y; y < s.y + s.h; y += 1) {
    const from = (y * frame.width + s.x) * 4;
    rgba.set(frame.rgba.subarray(from, from + s.w * 4), from);
  }
  return { width: frame.width, height: frame.height, rgba };
}

/** A box of the page, in whole pixels of the frame, or `null` when nothing of it is inside. */
export function inFrame(r: Rect, scale: number, frame: { readonly width: number; readonly height: number }): PixelRect | null {
  const x = Math.max(0, Math.floor(r.x * scale));
  const y = Math.max(0, Math.floor(r.y * scale));
  const w = Math.min(frame.width, Math.ceil((r.x + r.w) * scale)) - x;
  const h = Math.min(frame.height, Math.ceil((r.y + r.h) * scale)) - y;
  return [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** Every button this picture offers, numbered as a person reads: from the top, then from the left. */
export function targetsOf(input: { readonly shown: readonly ShownRegion[]; readonly drawn: readonly { readonly text: string; readonly rect: PixelRect }[]; readonly scale: number }): readonly VisualTarget[] {
  const css = (r: PixelRect): Rect => ({ x: r.x / input.scale, y: r.y / input.scale, w: r.w / input.scale, h: r.h / input.scale });
  const found: Omit<VisualTarget, "id">[] = [];
  for (const s of input.shown) if (s.partial !== true && isActionWord(s.word)) found.push({ label: s.word, source: "label", rect: css(s.rect) });
  for (const d of input.drawn) {
    const word = revealWordFor(d.text);
    if (word !== null && isActionWord(word)) found.push({ label: word, source: "drawn", rect: css(d.rect) });
  }
  if (found.length > MAX_TARGETS) return [];
  return found.sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x).map((t, i) => ({ id: `v${i + 1}`, ...t }));
}

/** The approved button in the new picture: the same word, of the same kind, in the same place, and only one. */
export function findAgain(was: VisualTarget, now: readonly VisualTarget[]): { readonly ok: true; readonly target: VisualTarget } | { readonly ok: false; readonly refused: StillThereRefusal } {
  const alike = now.filter((t) => t.label === was.label && t.source === was.source);
  const here = alike.filter((t) => samePlace(was.rect, t.rect));
  if (here.length === 1) return { ok: true, target: here[0]! };
  return { ok: false, refused: alike.length === 0 ? "GONE" : "MOVED" };
}
