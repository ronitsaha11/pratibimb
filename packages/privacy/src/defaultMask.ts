/**
 * MASK BY DEFAULT (ADR-0019) — which regions of a frame may be revealed. Pure.
 *
 * The answer to "may this pixel be shown?" is no, unless everything below says yes. Listing what is
 * dangerous fails silently for whatever the list forgets. Listing what is safe fails visibly, as a
 * frame that shows too little.
 *
 * TWO READINGS, ONE BEFORE THE CAPTURE AND ONE AFTER. A frame is not taken at the instant the page is
 * read. The structural signal sees DOM edits but not a stylesheet change or an animation, so a private
 * value could move over a safe label unseen. A label is revealed only if both readings found it in
 * exactly the same place, and it is checked against what was in the way in EITHER of them.
 *
 * THIS DECIDES WHAT IS OFFERED TO THE VERIFIER, AND REPLACES NONE OF IT. A web font can draw glyphs that
 * differ from the text, and only re-reading the encoded pixels can notice.
 *
 * NO PAGE TEXT enters or leaves. A candidate carries a word from our own list (`revealWords.ts`), and a
 * blocker is a rectangle. Nothing here logs or throws with either.
 */
import { clipTo, type Rect } from "./redactionGeometry.js";
import { isRevealWord, type RevealWord } from "./revealWords.js";
import type { LiteralOracle } from "./vaultView.js";

/** One text node whose whole text is a listed word. */
export interface RevealCandidate {
  readonly word: RevealWord;
  /** The TEXT NODE's own client rectangles, in CSS viewport pixels. Never its element's box. */
  readonly rects: readonly Rect[];
  readonly visible: boolean;
  /** The text's own element was on top at every sampled point of every rectangle. */
  readonly topmost: boolean;
}

/** What one pass over the page found. Geometry, listed words and flags. */
export interface FrameReading {
  readonly candidates: readonly RevealCandidate[];
  /** Everything that is not a listed word and may paint something: other text, fields, images, frames. */
  readonly blockers: readonly Rect[];
  /** The page contains something whose position cannot be known. Nothing may then be revealed. */
  readonly unmeasurable: boolean;
  /** The structural signal's sequence number at this reading. */
  readonly structure: number;
  readonly viewport: { readonly w: number; readonly h: number; readonly dpr: number; readonly scrollX: number; readonly scrollY: number };
}

export interface Reveal {
  readonly word: RevealWord;
  readonly rects: readonly Rect[];
}

/** Why the whole frame stays covered. */
export type NothingRevealedReason = "UNMEASURABLE" | "PAGE_CHANGED" | "READING_MALFORMED" | "CHECK_FAILED";
/** Why one candidate stays covered. */
export type WithheldReason = "NOT_LISTED" | "HELD_BY_VAULT" | "NOT_VISIBLE" | "NOT_TOPMOST" | "OUTSIDE_FRAME" | "MOVED" | "OVERLAPPED";

export interface RevealPlan {
  readonly reveals: readonly Reveal[];
  /** The viewport the rectangles are measured in. The frame must match it. */
  readonly viewport: { readonly w: number; readonly h: number };
  /** Set when no candidate was even considered. */
  readonly nothing: NothingRevealedReason | null;
  readonly withheld: Readonly<Partial<Record<WithheldReason, number>>>;
}

const isRect = (r: unknown): r is Rect => {
  if (typeof r !== "object" || r === null) return false;
  const { x, y, w, h } = r as Rect;
  return [x, y, w, h].every(Number.isFinite) && w >= 0 && h >= 0;
};

const wellFormed = (r: FrameReading): boolean =>
  Array.isArray(r.blockers) && r.blockers.every(isRect) &&
  Array.isArray(r.candidates) && r.candidates.every((c) => Array.isArray(c.rects) && c.rects.length > 0 && c.rects.every((x: unknown) => isRect(x) && x.w > 0 && x.h > 0)) &&
  typeof r.unmeasurable === "boolean" && Number.isInteger(r.structure) &&
  [r.viewport.w, r.viewport.h, r.viewport.dpr].every((n) => Number.isFinite(n) && n > 0) &&
  [r.viewport.scrollX, r.viewport.scrollY].every(Number.isFinite);

const sameView = (a: FrameReading, b: FrameReading): boolean =>
  a.structure === b.structure && a.viewport.w === b.viewport.w && a.viewport.h === b.viewport.h && a.viewport.dpr === b.viewport.dpr &&
  a.viewport.scrollX === b.viewport.scrollX && a.viewport.scrollY === b.viewport.scrollY;

const placeOf = (c: RevealCandidate): string => JSON.stringify([c.word, c.rects.map((r) => [r.x, r.y, r.w, r.h])]);

/**
 * Decide what may be revealed. Never throws: any error reveals nothing.
 *
 * Runs where the vault is, in the content script, so the vault question needs no message. Only listed
 * words and rectangles have to travel to the realm that holds the frame.
 */
export function planReveals(input: { readonly before: FrameReading; readonly after: FrameReading; readonly vault: LiteralOracle }): RevealPlan {
  const viewport = { w: input.before?.viewport?.w ?? 0, h: input.before?.viewport?.h ?? 0 };
  const none = (nothing: NothingRevealedReason): RevealPlan => ({ reveals: [], viewport, nothing, withheld: {} });
  try {
    const { before, after, vault } = input;
    if (!wellFormed(before) || !wellFormed(after)) return none("READING_MALFORMED");
    if (before.unmeasurable || after.unmeasurable) return none("UNMEASURABLE");
    if (!sameView(before, after)) return none("PAGE_CHANGED");

    const frame: Rect = { x: 0, y: 0, w: viewport.w, h: viewport.h };
    const inside = (r: Rect): boolean => r.x >= 0 && r.y >= 0 && r.x + r.w <= frame.w && r.y + r.h <= frame.h;
    const blockers = [...before.blockers, ...after.blockers];
    // A place counts only if the later reading judged it safe as well.
    const later = new Map(after.candidates.map((c) => [placeOf(c), c]));

    const judge = (c: RevealCandidate): WithheldReason | null => {
      if (!isRevealWord(c.word)) return "NOT_LISTED";
      const again = later.get(placeOf(c));
      if (again === undefined) return "MOVED";
      if (c.visible !== true || again.visible !== true) return "NOT_VISIBLE";
      if (c.topmost !== true || again.topmost !== true) return "NOT_TOPMOST";
      if (!c.rects.every(inside)) return "OUTSIDE_FRAME";
      if (c.rects.some((r) => blockers.some((b) => clipTo(r, b) !== null))) return "OVERLAPPED";
      if (vault.holdsLiteral(c.word).held) return "HELD_BY_VAULT";
      return null;
    };

    const reveals: Reveal[] = [];
    const withheld: Partial<Record<WithheldReason, number>> = {};
    for (const c of before.candidates) {
      const reason = judge(c);
      if (reason === null) reveals.push({ word: c.word, rects: c.rects.map(({ x, y, w, h }) => ({ x, y, w, h })) });
      else withheld[reason] = (withheld[reason] ?? 0) + 1;
    }
    return { reveals, viewport, nothing: null, withheld };
  } catch {
    return none("CHECK_FAILED");
  }
}
