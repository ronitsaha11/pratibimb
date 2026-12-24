/**
 * WHAT CROSSES BETWEEN THE REALMS OF THE VISUAL BUILD, and what each realm installs.
 *
 * NOTHING HERE CAN CARRY PAGE TEXT THROUGH THE SERVICE WORKER. What it relays is a look's id, a listed word,
 * a rectangle, a count, a class and a refusal code. Text read off the picture goes from the offscreen document to
 * the page's own content script as a REPLY to that script, behind a single-use capability (ADR-0017 §2.3).
 *
 * NOTHING IS SENT TO ANY MODEL. There is no planner address in this build and no sender in its bundle.
 */
import type { RevealPlan, RevealWord } from "@pratibimb/privacy";

type Reply = (response: unknown) => void;
type Sender = chrome.runtime.MessageSender;

/** Offscreen document → page, relayed by the worker. `WHO` is the worker's own: "say where you are". */
export type ToPage =
  | { readonly step: "WHO" }
  | { readonly step: "BEFORE"; readonly look: string }
  | { readonly step: "AFTER"; readonly look: string }
  /** "A question is waiting for you." The nonce releases nothing by itself. */
  | { readonly step: "ASK"; readonly look: string; readonly nonce: string }
  | { readonly step: "END"; readonly look: string };

export type FromPage =
  | { readonly ok: true; readonly step: "BEFORE"; readonly viewport: { readonly w: number; readonly h: number; readonly dpr: number } }
  | { readonly ok: true; readonly step: "AFTER"; readonly plan: RevealPlan }
  | { readonly ok: true; readonly step: "ASK"; readonly held: boolean; readonly piiClass: string | null }
  | { readonly ok: true; readonly step: "END" }
  | { readonly ok: true; readonly step: "WHO" }
  | { readonly ok: false; readonly refused: string };

/** What a person is told about one look. Words of our own list, counts and codes. */
export type LookReport =
  | { readonly looked: true; readonly verdict: "VERIFIED"; readonly words: readonly RevealWord[]; readonly attempts: number; readonly shownShare: number; readonly bytes: number; readonly ms: Readonly<Record<string, number>> }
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
