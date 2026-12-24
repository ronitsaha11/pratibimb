/**
 * WHAT CROSSES BETWEEN THE REALMS OF THE VISUAL BUILD, and what each realm installs.
 *
 * NOTHING HERE CAN CARRY PAGE TEXT THROUGH THE SERVICE WORKER. What it relays is a look's id, a listed word,
 * a rectangle, a count, a class and a refusal code. Text read off the picture goes from the offscreen document to
 * the page's own content script as a REPLY to that script, behind a single-use capability (ADR-0017 §2.3).
 *
 * NOTHING IS SENT TO ANY MODEL. There is no planner address in this build and no sender in its bundle.
 */
import type { Rect, RevealPlan, RevealWord } from "@pratibimb/privacy";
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
  | { readonly step: "AIM"; readonly look: string; readonly targets: readonly VisualTarget[]; readonly was: { readonly look: string; readonly id: string; readonly now: string } | null }
  | { readonly step: "END"; readonly look: string };

/** Why a word that names an action is not offered as a button. */
export type NotAButton = "NOT_A_CONTROL" | "DISABLED" | "COVERED" | "HELD_BY_VAULT";

export type FromPage =
  | { readonly ok: true; readonly step: "BEFORE"; readonly viewport: { readonly w: number; readonly h: number; readonly dpr: number } }
  | { readonly ok: true; readonly step: "AFTER"; readonly plan: RevealPlan; readonly surfaces: readonly Rect[] }
  | { readonly ok: true; readonly step: "ASK"; readonly held: boolean; readonly piiClass: string | null }
  | { readonly ok: true; readonly step: "AIM"; readonly buttons: readonly string[]; readonly not: Readonly<Partial<Record<NotAButton, number>>>; readonly same: true | StillThereRefusal | null }
  | { readonly ok: true; readonly step: "END" }
  | { readonly ok: true; readonly step: "WHO" }
  | { readonly ok: false; readonly refused: string };

/** A person's press on one button of an earlier look (ADR-0018 §2.1, fourth row). Good for one new picture. */
export interface Approval {
  readonly look: string;
  readonly id: string;
}
export const isApproval = (a: unknown): a is Approval => typeof a === "object" && a !== null && /^[0-9a-f-]{36}$/.test(String((a as Approval).look)) && /^v[1-9]\d?$/.test(String((a as Approval).id));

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
}

/** What a person is told about one look. Words of our own list, counts and codes. */
export type LookReport =
  | { readonly looked: true; readonly verdict: "VERIFIED"; readonly words: readonly RevealWord[]; readonly buttons: Buttons; readonly attempts: number; readonly shownShare: number; readonly bytes: number; readonly ms: Readonly<Record<string, number>> }
  | { readonly looked: true; readonly verdict: "BLOCKED"; readonly reason: string; readonly attempts: number; readonly ms: Readonly<Record<string, number>> }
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
