/**
 * ONE VALUE OF A CARD INTO ONE FIELD, because a person pressed for that field (ADR-0017 §4). Runs in the page's own script, the
 * only place the values are.
 *
 * PHASE 1'S BINDER DECIDES. `rehydrate` asks for the class, the session, the origin, the grant and a reference that was not used
 * before, and only then gives the value. What is here comes before it: is this a field a person can see and would expect?
 *
 * A FIELD THAT CANNOT BE SEEN IS NEVER OFFERED. A page can hide a field and let it be filled. So it must be in the window, and
 * the topmost thing at its middle, when it is offered and again when it is filled.
 *
 * WHAT WAS FILLED IS UNCHECKED until the person says that it matches the card. A misread phone number looks like any other,
 * and only the person can compare. Until then this build clicks nothing on the page.
 *
 * NOTHING IS SUBMITTED. Two events tell the page that the field changed. If the page answers them by submitting its form, that is
 * stopped. A page that calls `form.submit()` by itself cannot be stopped from here.
 *
 * WHAT GOES OUT is ids of our own, classes and codes.
 */
import { classOriginKey, classifyField, fingerprintOf, rehydrate, type Vault } from "@pratibimb/privacy";
import { nameOf, referenceOf, roleOf } from "../host-lib/page-surface-dom";
import type { CardClass } from "./card";
import type { Kept } from "./contract";

export type NoField = "NO_FIELD" | "SEVERAL_FIELDS" | "ALREADY_FILLED" | "NOT_VISIBLE" | "LOCKED" | "LEAVES_THE_SITE";
export interface FieldOffer {
  readonly id: string;
  readonly piiClass: CardClass;
}
export interface Offers {
  readonly offer: string;
  readonly fields: readonly FieldOffer[];
  /** Why a kept value has no field. */
  readonly not: Readonly<Partial<Record<CardClass, NoField>>>;
  /** Filled, and not yet compared by the person. */
  readonly unchecked: readonly FieldOffer[];
}
export type FillOutcome = { readonly ok: true; readonly filled: FieldOffer; readonly submitStopped: boolean } | { readonly ok: false; readonly refused: string };

/** The kinds of <input> a value can be typed into. */
const TYPED = ["text", "tel", "date", "number", "search", ""];
const GRANT_MS = 5_000;

/** A date as the field wants it. A date field takes only the ISO form, and a person in India writes the day first. */
export function writtenAs(piiClass: CardClass, value: string, field: { readonly type: string; readonly placeholder: string }): string {
  if (piiClass !== "DOB" || field.type === "date" || /^\s*y{4}-m{2}-d{2}\s*$/i.test(field.placeholder)) return value;
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

const accepts = (e: HTMLInputElement): string => classifyField({ tag: "input", type: e.getAttribute("type") ?? "", autocomplete: e.getAttribute("autocomplete") ?? "", name: e.getAttribute("name") ?? "", label: nameOf(e) });
const fingerprint = (e: HTMLInputElement): string => fingerprintOf(referenceOf(e).selector, roleOf(e), nameOf(e));

/** Why this field may not be filled now, or `null`. */
function problemWith(e: HTMLInputElement): NoField | null {
  if (e.value !== "") return "ALREADY_FILLED";
  if (e.matches(":disabled") || e.readOnly || e.closest("[inert]") !== null || !TYPED.includes((e.getAttribute("type") ?? "").toLowerCase())) return "LOCKED";
  const r = e.getBoundingClientRect();
  const inWindow = r.width >= 20 && r.height >= 8 && r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  const seen = e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e;
  if (!inWindow || !seen) return "NOT_VISIBLE";
  if (e.form !== null && new URL(e.form.getAttribute("action") ?? "", location.href).origin !== location.origin) return "LEAVES_THE_SITE";
  return null;
}

export interface Filling {
  offers(card: { readonly vault: Vault; readonly kept: readonly Kept[] } | null): Offers;
  fill(card: { readonly vault: Vault; readonly kept: readonly Kept[] } | null, offer: string, id: string): FillOutcome;
  /** The person compared it. `false` empties the field again, unless they have typed in it since. */
  checked(id: string, matches: boolean): boolean;
  /** Is there a filled field nobody has compared yet? */
  waiting(): boolean;
  /** Offers end with the card. What was filled still waits for the person. */
  forget(): void;
}

export function createFilling(): Filling {
  let offered: { readonly offer: string; readonly fields: ReadonlyMap<string, { readonly element: HTMLInputElement; readonly kept: Kept; readonly fingerprint: string }> } | null = null;
  const unchecked = new Map<string, { readonly element: HTMLInputElement; readonly piiClass: CardClass; typed: boolean }>();
  let filled = 0;
  const waitingFor = (): FieldOffer[] => {
    // Gone from the page, or emptied by the person: there is nothing left to compare.
    for (const [id, u] of unchecked) if (!u.element.isConnected || u.element.value === "") unchecked.delete(id);
    return [...unchecked].map(([id, u]) => ({ id, piiClass: u.piiClass }));
  };

  return {
    offers(card) {
      const offer = crypto.randomUUID();
      const fields = new Map<string, { element: HTMLInputElement; kept: Kept; fingerprint: string }>();
      const not: Partial<Record<CardClass, NoField>> = {};
      const inputs = Array.from(document.querySelectorAll("input"));
      for (const kept of card?.kept ?? []) {
        if (card!.vault.isConsumed(kept.ref)) continue;
        const fitting = inputs.filter((e) => accepts(e) === kept.piiClass);
        const free = fitting.filter((e) => problemWith(e) === null);
        // Two places for one number: the page means something by that, and only the person knows what.
        if (free.length === 1) fields.set(`f${fields.size + 1}`, { element: free[0]!, kept, fingerprint: fingerprint(free[0]!) });
        else not[kept.piiClass] = free.length > 1 ? "SEVERAL_FIELDS" : fitting.length === 0 ? "NO_FIELD" : problemWith(fitting[0]!)!;
      }
      offered = { offer, fields };
      return { offer, fields: [...fields].map(([id, f]) => ({ id, piiClass: f.kept.piiClass })), not, unchecked: waitingFor() };
    },

    fill(card, offer, id) {
      const refuse = (refused: string): FillOutcome => ({ ok: false, refused });
      if (card === null) return refuse("NO_CARD");
      const field = offered?.offer === offer ? offered.fields.get(id) : undefined;
      if (field === undefined) return refuse("NOT_OFFERED");
      // One press, one try.
      offered = { offer, fields: new Map([...offered!.fields].filter(([other]) => other !== id)) };
      const { element, kept } = field;
      if (!element.isConnected || fingerprint(element) !== field.fingerprint || accepts(element) !== kept.piiClass) return refuse("FIELD_CHANGED");
      const problem = problemWith(element);
      if (problem !== null) return refuse(problem);
      const now = Date.now();
      const { origin } = location;
      const out = rehydrate(
        { ref: kept.ref, targetId: id, viewId: offer },
        {
          vault: card.vault,
          sessionId: card.vault.sessionId,
          view: { viewId: offer, documentId: offer, fields: new Map([[id, { accepts: kept.piiClass, origin, fingerprint: field.fingerprint }]]) },
          currentDocumentId: offer,
          classOriginGrants: new Set([classOriginKey(kept.piiClass, origin)]),
          useGrants: [{ ref: kept.ref, piiClass: kept.piiClass, fingerprint: field.fingerprint, origin, sessionId: card.vault.sessionId, purpose: "Fill this field from the card", actionContext: "FILL_ONE_FIELD", grantedAt: now, expiresAt: now + GRANT_MS, used: false }],
          now,
        }
      );
      if (!out.ok) return refuse("cause" in out.decision ? out.decision.cause : out.decision.decision);
      const text = writtenAs(kept.piiClass, out.value, { type: element.type, placeholder: element.placeholder });
      if (element.maxLength >= 0 && text.length > element.maxLength) return refuse("TOO_LONG_FOR_THE_FIELD");

      let submitStopped = false;
      const stop = (e: Event): void => {
        e.preventDefault();
        e.stopImmediatePropagation();
        submitStopped = true;
      };
      window.addEventListener("submit", stop, { capture: true });
      try {
        element.value = text;
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
      } finally {
        window.removeEventListener("submit", stop, { capture: true });
      }
      if (element.value === "") return refuse("FIELD_DID_NOT_TAKE_IT");
      const entry = { element, piiClass: kept.piiClass, typed: false };
      element.addEventListener("input", (e) => {
        if (e.isTrusted) entry.typed = true;
      });
      const mine = `w${(filled += 1)}`;
      unchecked.set(mine, entry);
      // The page changed it on the way in. The person sees it, and compares what is there.
      return { ok: true, filled: { id: mine, piiClass: kept.piiClass }, submitStopped };
    },

    checked(id, matches) {
      const u = unchecked.get(id);
      if (u === undefined) return false;
      unchecked.delete(id);
      if (!matches && !u.typed && u.element.isConnected) {
        u.element.value = "";
        u.element.dispatchEvent(new Event("input", { bubbles: true }));
        u.element.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return true;
    },
    waiting: () => waitingFor().length > 0,
    forget() {
      offered = null;
    },
  };
}
