/**
 * THE VISUAL BUILD'S PAGE PART. It reads the page twice, decides what may show, and answers for the vault.
 *
 * ITS VAULT IS ITS OWN, AND LIVES FOR ONE LOOK. A task has the run's vault and this does not touch it. This one is
 * filled from the page's fields when a look starts and destroyed when it ends, when the next one starts, or when
 * the person leaves the tab (INV-06).
 *
 * THE BUTTONS A PERSON CAN CHOOSE FROM are remembered here as elements, never as text, until the next look or until the
 * person leaves the tab. Only this realm can say that a button is the very same element as before (ADR-0020 §2.4).
 *
 * WHAT WAS READ OFF A CARD HAS A SECOND VAULT, because it must outlive the look that read it. It ends with the document, when
 * the person leaves the tab, asks to forget it, or reads another card. Every later look asks both vaults what may show.
 *
 * WHAT GOES OUT is listed words, rectangles, ids, a boolean and a class. The text it is asked about comes in as a reply
 * to its own question, and is never repeated.
 */
import { createPageAgent, type PageAgent } from "@pratibimb/extension-transport";
import { classifyObserved, createVault, planReveals, revealWordFor, type FrameReading, type Rect, type Vault } from "@pratibimb/privacy";
import { observedFieldsFromDom } from "../host-lib/page-privacy-boundary";
import { domPageSurface, roleOf, textWithoutValues } from "../host-lib/page-surface-dom";
import { readFrame } from "../host-lib/reveal-reading";
import { isCardEntry, type CardClass } from "./card";
import { createFilling } from "./fill";
import { isFillAsk } from "./contract";
import type { FromPage, Kept, NotAButton, ToPage, VisualBuild } from "./contract";
import { contains, MAX_SURFACES, overlap, type StillThereRefusal, type VisualTarget } from "./targets";

/** The attributes that can move or show something. As in `page-surface-dom.ts`, plus what a field shows. */
const WATCHED = ["class", "style", "hidden", "disabled", "open", "src", "value", "placeholder", "dir", "lang"];

const CONTROLS = "button,a[href],summary,input:is([type=submit],[type=button],[type=reset],[type=image]),[role=button],[role=link],[role=menuitem],[role=tab]";
const DRAWINGS = "canvas,img";
const ROLES = ["button", "link", "menuitem", "tab"];
const boxOf = (e: Element): Rect => {
  const { x, y, width: w, height: h } = e.getBoundingClientRect();
  return { x, y, w, h };
};
const sameBox = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Where this page shows a drawing that could hold a word. Rectangles, and nothing about the drawing. */
function drawings(): readonly Rect[] {
  const view: Rect = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  const found = Array.from(document.querySelectorAll(DRAWINGS)).filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(boxOf).filter((r) => r.w >= 16 && r.h >= 8 && overlap(r, view) > 0);
  return found.length > MAX_SURFACES ? [] : found;
}

/** The element all of this place belongs to, or `null`: the middle and the four corners must agree. */
function elementAt(r: Rect, wanted: string): Element | null {
  const dx = Math.min(2, r.w / 4);
  const dy = Math.min(2, r.h / 4);
  const points = [[r.x + r.w / 2, r.y + r.h / 2], [r.x + dx, r.y + dy], [r.x + r.w - dx, r.y + dy], [r.x + dx, r.y + r.h - dy], [r.x + r.w - dx, r.y + r.h - dy]] as const;
  const found = points.map(([x, y]) => document.elementFromPoint(x, y)?.closest(wanted) ?? null);
  return found.every((e) => e === found[0]) ? found[0]! : null;
}

export const visualPage: VisualBuild["page"] = () => {
  let now: { readonly look: string; readonly vault: Vault; readonly before: FrameReading; readonly surfaces: readonly Rect[]; after: FrameReading | null; readonly changes: MutationObserver; changed: number } | null = null;
  let offered: { readonly look: string; readonly elements: ReadonlyMap<string, Element>; readonly changes: MutationObserver; changed: number; hand: PageAgent | null } | null = null;
  const forget = (): void => {
    offered?.changes.disconnect();
    offered = null;
  };
  let card: { readonly vault: Vault; readonly kept: readonly Kept[] } | null = null;
  const filling = createFilling();
  const forgetCard = (): void => {
    filling.forget();
    card?.vault.destroy();
    card = null;
  };
  /** Both vaults, asked as one. */
  const eitherHolds = (vault: Vault, how: "holdsLiteral" | "holdsSurvivor", text: string): ReturnType<Vault["holdsLiteral"]> => {
    const own = vault[how](text);
    return own.held || card === null ? own : card.vault[how](text);
  };
  const oracle = (vault: Vault): { holdsLiteral: Vault["holdsLiteral"] } => ({ holdsLiteral: (text) => eitherHolds(vault, "holdsLiteral", text) });
  const end = (): void => {
    now?.vault.destroy();
    now?.changes.disconnect();
    now = null;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") end(), forget(), forgetCard();
  });
  const refuse = (refused: string): FromPage => ({ ok: false, refused });

  function watch(count: (records: number) => void): MutationObserver {
    const changes = new MutationObserver((records) => count(records.length));
    changes.observe(document, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: WATCHED });
    return changes;
  }

  /** Is this a place a click would reach as one control, or as one drawing with nothing of the page over it? */
  function buttonAt(t: VisualTarget, reading: FrameReading, vault: Vault): Element | NotAButton {
    if (eitherHolds(vault, "holdsLiteral", t.label).held) return "HELD_BY_VAULT";
    const element = elementAt(t.rect, t.source === "label" ? CONTROLS : DRAWINGS);
    if (element === null) return "NOT_A_CONTROL";
    if (element.closest(":disabled,[aria-disabled=true],[inert]") !== null) return "DISABLED";
    // The person sees one word of it, and would approve all of it.
    if (t.source === "label" && revealWordFor(textWithoutValues(element)) !== t.label) return "SAYS_MORE";
    const link = element.closest("a[href]");
    if (link instanceof HTMLAnchorElement && link.origin !== location.origin) return "LEAVES_THE_SITE";
    if (t.source === "drawn") {
      // An overlay that ignores the pointer is not in a hit test, and is in the picture. So the word must be the drawing's own.
      const own = boxOf(element);
      const others = [...reading.blockers.filter((b) => !sameBox(b, own)), ...reading.candidates.flatMap((c) => c.rects)];
      if (!contains(own, t.rect, 1) || others.some((b) => overlap(b, t.rect) > 0)) return "COVERED";
    }
    return element;
  }

  /**
   * THE ONLY HAND THIS BUILD HAS: Phase 1's page agent, over ONE element. It tells of that element a word of our list, a
   * role, a box and whether it is enabled, and of anything else that it is something else.
   */
  function handFor(element: Element, t: VisualTarget): PageAgent {
    const role = t.source === "drawn" ? element.tagName.toLowerCase() : ROLES.find((r) => r === roleOf(element)) ?? "generic";
    const own = (e: Element): boolean => e === element || (element.contains(e) && e.closest(CONTROLS) === element);
    const name = (): string => (t.source === "drawn" || revealWordFor(textWithoutValues(element)) === t.label ? t.label : "");
    return createPageAgent<Element>({
      now: domPageSurface.now,
      viewport: domPageSurface.viewport,
      elementAt: domPageSurface.elementAt,
      prepareClick: domPageSurface.prepareClick,
      describe: (e) => (own(e) ? { selector: "#target", role, name: name(), box: boxOf(element) } : { selector: "#other", role: "generic", name: "", box: boxOf(e) }),
      measure: () => ({
        measurements: element.isConnected ? [{ selector: "#target", role, name: name(), rect: boxOf(element), enabled: element.closest(":disabled,[aria-disabled=true],[inert]") === null, cssHidden: !element.checkVisibility({ visibilityProperty: true }), parentIndex: -1 }] : [],
        focus: { state: "UNESTABLISHED" },
      }),
      visualRegions: () => [],
      watchStructure: (changed) => {
        const observer = watch(() => changed({ nodes: true, attributes: false, text: false, resized: false }));
        return () => observer.disconnect();
      },
    });
  }

  function aim(m: Extract<ToPage, { step: "AIM" }>, look: NonNullable<typeof now>): FromPage {
    const quiet = look.changed + look.changes.takeRecords().length === 0 && look.after !== null;
    const elements = new Map<string, Element>();
    const not: Partial<Record<NotAButton, number>> = {};
    for (const t of quiet ? m.targets : []) {
      const found = buttonAt(t, look.after!, look.vault);
      if (typeof found === "string") not[found] = (not[found] ?? 0) + 1;
      else elements.set(t.id, found);
    }
    let same: true | StillThereRefusal | null = null;
    if (m.was !== null) {
      const then = offered?.look === m.was.look ? offered : null;
      const element = then?.elements.get(m.was.id);
      if (then === null || element === undefined) same = "NOT_CHECKED";
      else if (!quiet || then.changed + then.changes.takeRecords().length > 0) same = "PAGE_CHANGED";
      else same = elements.get(m.was.now) === element && element.isConnected ? true : "ANOTHER_ELEMENT";
      // A click may send the form. No value of a card goes with it that the person has not compared.
      if (same === true && m.was.click && filling.waiting()) same = "VALUES_NOT_COMPARED";
    }
    forget();
    const mine = { look: m.look, elements, changed: 0, changes: watch((n) => { mine.changed += n; }), hand: null as PageAgent | null };
    const chosen = m.was?.click === true && same === true ? m.targets.find((t) => t.id === m.was!.now) : undefined;
    if (chosen !== undefined) mine.hand = handFor(elements.get(chosen.id)!, chosen);
    offered = mine;
    return { ok: true, step: "AIM", buttons: [...elements.keys()], not, same };
  }

  function begin(look: string): FromPage {
    end();
    if (document.visibilityState !== "visible") return refuse("PAGE_HIDDEN");
    const vault = createVault({ sessionId: look, origin: location.origin });
    for (const field of observedFieldsFromDom(location.origin)) if (field.value.trim() !== "") vault.store({ piiClass: classifyObserved(field).effective, value: field.value });
    const changes = watch((n) => {
      if (now !== null) now.changed += n;
    });
    now = { look, vault, before: readFrame(0), surfaces: drawings(), after: null, changes, changed: 0 };
    const { w, h, dpr, scrollX, scrollY } = now.before.viewport;
    return { ok: true, step: "BEFORE", viewport: { w, h, dpr, scrollX, scrollY } };
  }

  /** Checked again here, by the realm that keeps them. One that is not exactly an entry means that none is kept. */
  function keep(look: string, entries: unknown): FromPage {
    forgetCard();
    if (!Array.isArray(entries) || !entries.every(isCardEntry) || new Set(entries.map((e) => e.piiClass)).size !== entries.length) return refuse("NOT_CARD_ENTRIES");
    const vault = createVault({ sessionId: `card-${look}`, origin: location.origin });
    const kept = entries.flatMap((e) => {
      const stored = vault.store(e);
      return stored.issued ? [{ ref: stored.ref, piiClass: stored.piiClass as CardClass }] : [];
    });
    card = { vault, kept };
    return { ok: true, step: "STORE", kept };
  }

  async function answer(m: ToPage): Promise<FromPage> {
    if (m.step === "WHO") return void chrome.runtime.sendMessage({ kind: "VISUAL_HERE" }), { ok: true, step: "WHO" };
    if (m.step === "BEFORE") return begin(m.look);
    if (m.step === "CARD") {
      if (m.forget) forgetCard();
      return { ok: true, step: "CARD", kept: card?.kept ?? [] };
    }
    if (m.step === "FILL") {
      if (!isFillAsk(m.ask)) return refuse("BAD_REQUEST");
      if (document.visibilityState !== "visible") return refuse("PAGE_HIDDEN");
      const outcome = m.ask.op === "FILL" ? filling.fill(card, m.ask.offer, m.ask.id) : null;
      if (m.ask.op === "COMPARED") filling.checked(m.ask.id, m.ask.matches);
      return { ok: true, step: "FILL", outcome, offers: filling.offers(card) };
    }
    if (now === null || now.look !== m.look) return refuse("NO_SUCH_LOOK");
    if (m.step === "END") {
      if (offered !== null) offered.hand = null;
      return end(), { ok: true, step: "END" };
    }
    if (m.step === "HAND") return offered?.look === m.look && offered.hand !== null ? { ok: true, step: "HAND", origin: location.origin, reply: offered.hand.handle(m.body) } : refuse("NOTHING_APPROVED");
    if (m.step === "AFTER") {
      const changed = now.changed + now.changes.takeRecords().length;
      now.after = readFrame(changed);
      // A drawing counts only where both readings found it, as a label does.
      const again = drawings();
      const surfaces = now.surfaces.filter((s) => again.some((r) => sameBox(r, s)));
      return { ok: true, step: "AFTER", plan: planReveals({ before: now.before, after: now.after, vault: oracle(now.vault) }), surfaces };
    }
    if (m.step === "AIM") return aim(m, now);
    const got = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_COLLECT", look: m.step === "STORE" ? `${m.look}/store` : m.look, nonce: m.nonce })) as { released?: boolean; text?: string; entries?: unknown } | undefined;
    if (m.step === "STORE") return got?.released === true && now?.look === m.look && document.visibilityState === "visible" ? keep(m.look, got.entries) : refuse("NOT_RELEASED");
    if (got?.released !== true || typeof got.text !== "string") return refuse("NOT_RELEASED");
    // The look may have ended while the question was on its way. Then there is no vault to ask.
    if (now === null || now.look !== m.look) return refuse("NO_SUCH_LOOK");
    const held = eitherHolds(now.vault, "holdsSurvivor", got.text);
    return { ok: true, step: "ASK", held: held.held, piiClass: held.held ? held.piiClass : null };
  }

  return {
    serve(message, reply) {
      const m = message as { kind?: unknown; body?: ToPage };
      if (m?.kind !== "VISUAL" || m.body === undefined) return false;
      answer(m.body).then(reply, () => reply(refuse("FAILED")));
      return true;
    },
  };
};
