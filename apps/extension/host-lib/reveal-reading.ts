/**
 * THE PAGE READING BEHIND MASK BY DEFAULT (ADR-0019). DOM only, and no decision about revealing.
 *
 * It answers two questions: where are the text nodes whose whole text is on our word list, and what
 * else on this page may paint something? `planReveals` in `@pratibimb/privacy` decides from the answer.
 *
 * PAGE TEXT IS READ AND NEVER KEPT. A text node is compared with the list where it stands. What leaves
 * is the LIST'S entry or a rectangle (INV-21). No field value, attribute, `src` or pixel is read.
 *
 * WHY EVERYTHING ELSE IS A BLOCKER, AND NOT ONLY WHAT `elementFromPoint` RETURNS. An overlay with
 * `pointer-events: none` is invisible to a hit test and perfectly visible in a picture. So the hit test
 * is one check, and every other text, field, image and frame on the page is handed over as a rectangle.
 *
 * UNMEASURABLE MEANS NOTHING IS REVEALED. Some paint has no rectangle a script can ask for: a
 * positioned `::after`, a `drop-shadow`, a reflection. Guessing its place would be guessing where a
 * private value is, so one such thing keeps the whole frame covered.
 *
 * NOT WIRED. Nothing in the product calls this. It belongs to the Phase 2 visual build (ADR-0016).
 */
import { revealWordFor, type FrameReading, type Rect, type RevealCandidate } from "@pratibimb/privacy";

/** Reading a page is not free. Beyond this many elements nothing is revealed. */
export const MAX_ELEMENTS = 5_000;

const PAINTED = new Set(["IMG", "CANVAS", "VIDEO", "AUDIO", "PICTURE", "OBJECT", "EMBED", "IFRAME", "FRAME", "FENCEDFRAME", "INPUT", "TEXTAREA", "SELECT", "METER", "PROGRESS", "MATH"]);
const REPLACED = new Set(["IMG", "CANVAS", "VIDEO", "OBJECT", "EMBED", "IFRAME"]);
const NOT_PAINTED_TEXT = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TITLE", "OPTION", "TEXTAREA"]);
/** Marks that say nothing: a required star, a separator, a bullet. */
const ONLY_MARKS = /^[\s*:•·|/\\\-–—.,()]*$/;
/** Functions that can appear in a background and paint no picture. Anything else is an image. */
const PAINTS_NO_IMAGE = /^(?:(?:repeating-)?(?:linear|radial|conic)-gradient|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|calc|min|max|clamp)$/;

const paintsImage = (value: string): boolean => value !== "" && value !== "none" && (!value.includes("(") || [...value.matchAll(/([\w-]+)\(/g)].some((m) => !PAINTS_NO_IMAGE.test(m[1]!)));
const zero = (value: string): boolean => value === "auto" || value === "none" || value === "normal" || parseFloat(value) === 0;

/** Closed shadow roots are visible to an extension, and to nobody else. `undefined`: cannot be asked. */
export type ShadowRootOf = (element: Element) => ShadowRoot | null | undefined;

const extensionShadowRootOf: ShadowRootOf = (element) => {
  if (!(element instanceof HTMLElement)) return null;
  const chromeDom = (globalThis as unknown as { chrome?: { dom?: { openOrClosedShadowRoot?: (e: HTMLElement) => ShadowRoot | null } } }).chrome?.dom;
  if (chromeDom?.openOrClosedShadowRoot) return chromeDom.openOrClosedShadowRoot(element);
  if ("openOrClosedShadowRoot" in element) return (element as unknown as { openOrClosedShadowRoot: ShadowRoot | null }).openOrClosedShadowRoot;
  return undefined;
};

/** The farthest a text shadow reaches from its text, in CSS px. */
function shadowReach(textShadow: string): number {
  if (textShadow === "none" || textShadow === "") return 0;
  const lengths = [...textShadow.replace(/[\w-]+\([^)]*\)/g, " ").matchAll(/-?[\d.]+(?=px)/g)].map((m) => Math.abs(Number(m[0])));
  return lengths.reduce((a, b) => a + b, 0);
}

/** Does this pseudo-element paint something, and is it surely inside its element's own box? */
function pseudoPaint(element: Element, which: "::before" | "::after"): "NONE" | "IN_BOX" | "ANYWHERE" {
  const s = getComputedStyle(element, which);
  if (s.content === "none" || s.content === "normal" || s.display === "none" || s.visibility !== "visible" || s.opacity === "0") return "NONE";
  const empty = /^(?:""|'')$/.test(s.content);
  if (empty && !paintsImage(s.backgroundImage) && !paintsImage(s.borderImageSource)) return "NONE";
  const still =
    s.position === "static" && s.cssFloat === "none" && s.transform === "none" && zero(s.translate) && zero(s.rotate) && zero(s.scale) &&
    [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft, s.textIndent].every((m) => !m.startsWith("-")) && !paintsImage(s.borderImageSource) && shadowReach(s.textShadow) === 0;
  const spills = element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
  return still && !spills ? "IN_BOX" : "ANYWHERE";
}

/** A running animation that can carry text or a picture somewhere else between two readings. */
function movesContent(animation: Animation): boolean {
  if (animation.playState !== "running") return false;
  const effect = animation.effect;
  if (!(effect instanceof KeyframeEffect) || effect.target === null) return true;
  const target = effect.target;
  if (effect.pseudoElement === "::before" || effect.pseudoElement === "::after") return pseudoPaint(target, effect.pseudoElement) !== "NONE";
  return !ONLY_MARKS.test(target.textContent ?? "") || PAINTED.has(target.tagName.toUpperCase()) || target.querySelector("img,canvas,video,svg,iframe,object,embed,input,textarea,select") !== null;
}

/** Read the page once. `structure` is the structural signal's current sequence number. */
export function readFrame(structure: number, shadowRootOf: ShadowRootOf = extensionShadowRootOf): FrameReading {
  const viewport = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, scrollX: window.scrollX, scrollY: window.scrollY };
  const candidates: RevealCandidate[] = [];
  const blockers: Rect[] = [];
  let unmeasurable = (window.visualViewport?.scale ?? 1) !== 1;
  let seen = 0;

  const block = (r: DOMRect, grow = 0): void => {
    if (r.width > 0 && r.height > 0) blockers.push({ x: r.x - grow, y: r.y - grow, w: r.width + 2 * grow, h: r.height + 2 * grow });
  };
  const blockBox = (element: Element): void => {
    block(element.getBoundingClientRect());
  };
  const textRects = (node: Text): DOMRect[] => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  };
  const onTop = (r: DOMRect, owner: Element): boolean => {
    const dx = Math.min(1, r.width / 2);
    const dy = Math.min(1, r.height / 2);
    const points = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + dx, r.y + dy], [r.right - dx, r.y + dy], [r.x + dx, r.bottom - dy], [r.right - dx, r.bottom - dy]] as const;
    return points.every(([x, y]) => document.elementFromPoint(x, y) === owner);
  };

  const rendered = new WeakSet<Element>();
  const visit = (root: Document | ShadowRoot, covered: boolean): void => {
    if (root.getAnimations().some(movesContent)) unmeasurable = true;
    for (const element of Array.from(root.querySelectorAll("*"))) {
      seen += 1;
      if (seen > MAX_ELEMENTS) {
        unmeasurable = true;
        return;
      }
      const style = getComputedStyle(element);
      const parent = element.parentElement;
      const isRendered = element.checkVisibility() || (style.display === "contents" && (parent === null || rendered.has(parent)));
      if (!isRendered) continue;
      rendered.add(element);

      const tag = element.tagName.toUpperCase();
      const svg = element.namespaceURI === "http://www.w3.org/2000/svg";
      const editable = (element as HTMLElement).isContentEditable === true;
      if (covered || svg || editable || PAINTED.has(tag)) blockBox(element);
      if (REPLACED.has(tag) && style.overflowX === "visible") unmeasurable = true;
      if (style.content !== "normal" && style.content !== "none") blockBox(element);

      if (paintsImage(style.backgroundImage)) {
        // The root's and the body's background is painted over the whole canvas, whatever their boxes.
        if (tag === "HTML" || tag === "BODY") blockers.push({ x: 0, y: 0, w: viewport.w, h: viewport.h });
        else for (const r of Array.from(element.getClientRects())) block(r);
      }
      if (paintsImage(style.borderImageSource) || /drop-shadow|url\(/.test(style.filter)) unmeasurable = true;
      const reflect = style.getPropertyValue("-webkit-box-reflect");
      if (reflect !== "" && reflect !== "none") unmeasurable = true;
      if (element.matches(":modal, :popover-open") && paintsImage(getComputedStyle(element, "::backdrop").backgroundImage)) unmeasurable = true;
      if (style.display.includes("list-item")) {
        const marker = getComputedStyle(element, "::marker").content;
        if (paintsImage(style.listStyleImage) || /^["']/.test(style.listStyleType) || (marker !== "normal" && marker !== "none" && marker !== "")) unmeasurable = true;
      }
      for (const which of ["::before", "::after"] as const) {
        const paint = pseudoPaint(element, which);
        if (paint === "ANYWHERE") unmeasurable = true;
        else if (paint === "IN_BOX") for (const r of Array.from(element.getClientRects())) block(r);
      }

      const shadow = shadowRootOf(element);
      if (shadow === undefined) unmeasurable = true;
      else if (shadow !== null) {
        blockBox(element);
        visit(shadow, true);
      }

      if (NOT_PAINTED_TEXT.has(tag)) continue;
      for (const node of Array.from(element.childNodes)) {
        if (node.nodeType !== Node.TEXT_NODE || ONLY_MARKS.test((node as Text).data)) continue;
        const visible = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        const rects = textRects(node as Text);
        if (rects.length === 0) continue;
        const word = covered || svg || editable ? null : revealWordFor((node as Text).data);
        if (word !== null) {
          candidates.push({ word, rects: rects.map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })), visible, topmost: visible && rects.every((r) => onTop(r, element)) });
        } else if (visible) {
          for (const r of rects) block(r, shadowReach(style.textShadow));
        }
      }
    }
  };
  visit(document, false);
  return { candidates, blockers, unmeasurable, structure, viewport };
}
