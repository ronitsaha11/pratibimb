/**
 * WHAT CROSSES BETWEEN THE REALMS OF THE VISUAL BUILD, and what each realm installs.
 *
 * NOTHING HERE CAN CARRY PAGE TEXT THROUGH THE SERVICE WORKER. What it relays is a look's id, a listed word,
 * a rectangle, a count, a class and a refusal code. Text read off the picture goes from the offscreen document to
 * the page's own content script as a REPLY to that script, behind a single-use capability (ADR-0017 §2.3).
 *
 * NOTHING IS SENT TO ANY MODEL. There is no planner address in this build and no sender in its bundle.
 */
import type { PageReply, PageRequest } from "@pratibimb/extension-transport";
import type { Rect, RevealPlan, RevealWord } from "@pratibimb/privacy";
import type { CardClass } from "./card";
import type { FillOutcome, Offers } from "./fill";
import type { StillThereRefusal, VisualTarget } from "./targets";

type Reply = (response: unknown) => void;
type Sender = chrome.runtime.MessageSender;

/** Offscreen document → page, relayed by the worker. `WHO` is the worker's own: "say where you are". */
export type ToPage =
  | { readonly step: "WHO" }
  | { readonly step: "BEFORE"; readonly look: string }
  | { readonly step: "AFTER"; readonly look: string }
  /** "A question is waiting for you." The nonce releases nothing by itself. */
  | { readonly step: "ASK"; readonly look: string; readonly nonce: string }
  /** "What is at these places?" `was` names the button a person approved in an earlier look, and what it is now. */
  | { readonly step: "AIM"; readonly look: string; readonly targets: readonly VisualTarget[]; readonly was: { readonly look: string; readonly id: string; readonly now: string; readonly click: boolean } | null }
  /** One question of the click gate, for the one element that was just found to be the same. */
  | { readonly step: "HAND"; readonly look: string; readonly body: PageRequest }
  /** "Values off a card are waiting for you." As with a question, the nonce releases nothing by itself. */
  | { readonly step: "STORE"; readonly look: string; readonly nonce: string }
  /** What is kept of a card? And: forget it. Asked for the person, not for a look. */
  | { readonly step: "CARD"; readonly forget: boolean }
  /** Which fields could take a value of the card; fill one; and what the person saw when they compared it. */
  | { readonly step: "FILL"; readonly ask: FillAsk }
  | { readonly step: "END"; readonly look: string };
export type FillAsk =
  | { readonly op: "OFFER" }
  | { readonly op: "FILL"; readonly offer: string; readonly id: string }
  | { readonly op: "COMPARED"; readonly id: string; readonly matches: boolean };
const only = (o: object, keys: string): boolean => Object.keys(o).sort().join() === keys;
export const isFillAsk = (a: unknown): a is FillAsk => {
  if (typeof a !== "object" || a === null) return false;
  const { op, offer, id, matches } = a as { op?: unknown; offer?: unknown; id?: unknown; matches?: unknown };
  if (op === "OFFER") return only(a, "op");
  if (op === "FILL") return only(a, "id,offer,op") && /^[0-9a-f-]{36}$/.test(String(offer)) && /^f[1-9]$/.test(String(id));
  return op === "COMPARED" && only(a, "id,matches,op") && /^w[1-9]\d{0,2}$/.test(String(id)) && typeof matches === "boolean";
};

/** Why a word that names an action is not offered as a button. */
export type NotAButton = "NOT_A_CONTROL" | "DISABLED" | "COVERED" | "HELD_BY_VAULT" | "SAYS_MORE" | "LEAVES_THE_SITE";

/** A value in the page's vault, by its reference and class. Never the value. */
export interface Kept {
  readonly ref: string;
  readonly piiClass: CardClass;
}
/** What came of reading a card. */
export interface CardReport {
  readonly kept: readonly Kept[];
  /** Seen, and not certain enough to keep. */
  readonly unsure: readonly CardClass[];
  readonly paymentCards: number;
  /** How many pictures of the page were read, or why none could be. */
  readonly pictures: number | string;
}

/** The window, and where in the page it is. */
export interface View {
  readonly w: number;
  readonly h: number;
  readonly dpr: number;
  readonly scrollX: number;
  readonly scrollY: number;
}

export type FromPage =
  | { readonly ok: true; readonly step: "BEFORE"; readonly viewport: View }
  | { readonly ok: true; readonly step: "AFTER"; readonly plan: RevealPlan; readonly surfaces: readonly Rect[] }
  | { readonly ok: true; readonly step: "ASK"; readonly held: boolean; readonly piiClass: string | null }
  | { readonly ok: true; readonly step: "AIM"; readonly buttons: readonly string[]; readonly not: Readonly<Partial<Record<NotAButton, number>>>; readonly same: true | StillThereRefusal | null }
  | { readonly ok: true; readonly step: "STORE" | "CARD"; readonly kept: readonly Kept[] }
  | { readonly ok: true; readonly step: "FILL"; readonly outcome: FillOutcome | null; readonly offers: Offers }
  | { readonly ok: true; readonly step: "HAND"; readonly origin: string; readonly reply: PageReply | null }
  | { readonly ok: true; readonly step: "END" }
  | { readonly ok: true; readonly step: "WHO" }
  | { readonly ok: false; readonly refused: string };

/** A person's press on one button of an earlier look (ADR-0018 §2.1, fourth row). Good for one new picture. */
export interface Approval {
  readonly look: string;
  readonly id: string;
  /** Click it once, if it is still the same. The person says beforehand what that should do. */
  readonly click?: Expectation;
}
/** `UNAVAILABLE`: the page can report it. `GONE`: only the next picture can show it. */
export type Expectation = "UNAVAILABLE" | "GONE";
/** What became of one click. `sent: "UNKNOWN"`: it may have arrived. */
export type ClickReport =
  | { readonly label: RevealWord; readonly sent: false; readonly refused: string }
  | { readonly label: RevealWord; readonly sent: true; readonly result: "CONFIRMED" | "NOT_CONFIRMED" | "UNKNOWN" | "LOOK_AGAIN" }
  | { readonly label: RevealWord; readonly sent: "UNKNOWN"; readonly result: "UNKNOWN" };
/** Whether a clicked button is gone, as this picture shows it. */
export interface AfterClick {
  readonly label: RevealWord;
  readonly result: "CONFIRMED" | "NOT_CONFIRMED" | "UNKNOWN";
}
export const isApproval = (a: unknown): a is Approval => typeof a === "object" && a !== null && /^[0-9a-f-]{36}$/.test(String((a as Approval).look)) && /^v[1-9]\d?$/.test(String((a as Approval).id)) && [undefined, "UNAVAILABLE", "GONE"].includes((a as Approval).click);

/** The buttons of a verified picture, and what became of the one that was approved. */
export interface Buttons {
  readonly look: string;
  readonly viewport: { readonly w: number; readonly h: number };
  readonly targets: readonly VisualTarget[];
  /** Words that name an action and are not offered, counted by reason. */
  readonly not: Readonly<Partial<Record<NotAButton, number>>>;
  /** Of the drawings: how many were searched, or why none could be. */
  readonly drawings: number | string;
  readonly approved: { readonly ok: true; readonly id: string } | { readonly ok: false; readonly refused: StillThereRefusal } | null;
  readonly clicked: ClickReport | null;
}

/** What a person is told about one look. Words of our own list, counts and codes. */
export type LookReport =
  | { readonly looked: true; readonly verdict: "VERIFIED"; readonly words: readonly RevealWord[]; readonly buttons: Buttons; readonly after: AfterClick | null; readonly attempts: number; readonly shownShare: number; readonly bytes: number; readonly ms: Readonly<Record<string, number>> }
  | { readonly looked: true; readonly verdict: "BLOCKED"; readonly reason: string; readonly after: AfterClick | null; readonly attempts: number; readonly ms: Readonly<Record<string, number>> }
  /** A click on a drawn button was asked for. Its picture is compared and thrown away, and none is shown. */
  | { readonly looked: true; readonly verdict: "ACTED"; readonly clicked: ClickReport; readonly after: AfterClick | null; readonly ms: Readonly<Record<string, number>> }
  /** A card was read. Its picture is wiped, and none is shown. */
  | { readonly looked: true; readonly verdict: "READ"; readonly card: CardReport; readonly ms: Readonly<Record<string, number>> }
  | { readonly looked: false; readonly refused: string };

export interface VisualBuild {
  /** Service worker. `toolbar` records a person's click; `serve` answers only this build's own messages. */
  worker(host: { readonly ensureOffscreen: () => Promise<unknown> }): {
    toolbar(tab: { readonly id?: number | undefined }): void;
    serve(message: unknown, sender: Sender, reply: Reply): boolean;
  };
  /** Offscreen document: the only realm that holds pixels. */
  realm(): { serve(message: unknown, sender: Sender, reply: Reply): boolean };
  /** Content script: the only realm that holds the page's values. */
  page(): { serve(message: unknown, reply: Reply): boolean };
  /** Side panel. */
  panel(): void;
}
