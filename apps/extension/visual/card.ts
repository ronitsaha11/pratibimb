/**
 * WHAT A CARD SAYS ABOUT ITS HOLDER, from lines that were read off a picture (ADR-0017 §2.3). Pure: text in, entries out.
 * No text of a line leaves except as an entry, and an entry goes to the page's vault and nowhere else.
 *
 * NOTHING IS GUESSED AND NOTHING IS CORRECTED. A value counts when it stands where its label says, or is a number that proves
 * itself, and when it passes its class's own check. An "O" read as "0" makes a PAN that is not one, and it is dropped.
 *
 * TWO READINGS MUST AGREE. A phone number, a date and a name have no check digit, so a misread one looks as good as a right
 * one. Every line is read from two slightly different crops, and a value that depends on the crop is not kept.
 *
 * A PAYMENT CARD OR A ONE-TIME CODE IS NEVER AN ENTRY. Neither gets a reference (INV-07), so there is nothing to keep it for.
 */
import { isDateOfBirth, isPan, isPaymentCard, normaliseAadhaar, normaliseIndianMobile, revealWordFor, screenWords, type PixelRect } from "@pratibimb/privacy";

export const CARD_CLASSES = ["NAME", "DOB", "PHONE", "AADHAAR", "PAN"] as const;
export type CardClass = (typeof CARD_CLASSES)[number];
export interface CardLine {
  readonly text: string;
  readonly rect: PixelRect;
  /** Which picture of the page it is on. A label speaks only for its own picture. */
  readonly picture: number;
}
export interface CardEntry {
  readonly piiClass: CardClass;
  readonly value: string;
}
export interface CardReading {
  readonly entries: readonly CardEntry[];
  /** Something of this class is there, and it was not certain enough to keep. */
  readonly unsure: readonly CardClass[];
  /** Payment cards seen. Never kept. */
  readonly paymentCards: number;
}

/** Another person's name, or another date. The line below such a label is not the holder's either. */
const NOT_THE_HOLDER = /father|mother|husband|wife|spouse|guardian|nominee|\b[sdwc]\s?\/\s?o\b|issu|valid|expir|\bfrom\b|\btill\b|\buntil\b|address|signature|office|bank/i;
/** Text before a label, as on cards in two languages: "नाम / Name". */
const BEFORE = String.raw`^(?:[^/|]{0,24}[/|]\s*)?`;
/** After a label: a mark, a space, a digit, or nothing. "Panchal" does not start with the label PAN. */
const AFTER = String.raw`(?:\s*[:\-–.]+\s*|\s+|(?=\d)|$)`;
const LABELS: readonly (readonly [CardClass, RegExp])[] = [
  ["DOB", new RegExp(`${BEFORE}(?:date\\s*of\\s*birth|birth\\s*date|d\\.?\\s?o\\.?\\s?b)${AFTER}`, "i")],
  ["PHONE", new RegExp(`${BEFORE}(?:mobile|phone|mob|contact)\\.?(?:\\s*(?:number|no))?${AFTER}`, "i")],
  ["AADHAAR", new RegExp(`${BEFORE}(?:aadhaar|aadhar)(?:\\s*(?:number|no))?${AFTER}`, "i")],
  ["PAN", new RegExp(`${BEFORE}(?:pan|permanent\\s*account\\s*number)(?:\\s*(?:number|no|card))?${AFTER}`, "i")],
  ["NAME", new RegExp(`${BEFORE}(?:(?:full|(?:card\\s*)?holder(?:'?s)?)\\s*)?name${AFTER}`, "i")],
];

const pad = (n: string): string => n.padStart(2, "0");
/** Day first, as a card in India writes it, or the ISO order. Spaces may be lost or added by the reader. */
function isoDate(raw: string): string | null {
  const s = raw.replace(/\s+/g, "");
  const d = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  const y = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  const iso = d ? `${d[3]}-${pad(d[2]!)}-${pad(d[1]!)}` : y ? `${y[1]}-${pad(y[2]!)}-${pad(y[3]!)}` : null;
  return iso !== null && isDateOfBirth(iso) ? iso : null;
}
function personName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!/^\p{Lu}[\p{L}\p{M}.'’ -]{2,59}$/u.test(name) || name.split(" ").length > 5) return null;
  // Two words read as one: "RameshKumar" would be filled as it stands.
  if (/\p{Ll}\p{Lu}/u.test(name)) return null;
  // A heading is made of ordinary words. A name has at least one that is not.
  return revealWordFor(name) === null && screenWords(name).hidden ? name : null;
}
/** The value in its one stored form, or `null` when it does not pass its class's own check. */
export function cardValue(piiClass: CardClass, raw: string): string | null {
  if (piiClass === "NAME") return personName(raw);
  if (piiClass === "DOB") return isoDate(raw);
  if (/[^\d\s()+\-–.]/.test(raw) && piiClass !== "PAN") return null;
  if (piiClass === "PHONE") return normaliseIndianMobile(raw);
  if (piiClass === "AADHAAR") return normaliseAadhaar(raw);
  const pan = raw.replace(/[\s-]/g, "");
  return isPan(pan) && pan === pan.toUpperCase() ? pan : null;
}
/** Is this exactly an entry, in its stored form? Asked again by the realm that keeps it. */
export const isCardEntry = (e: unknown): e is CardEntry => {
  const { piiClass, value } = (e ?? {}) as { piiClass?: unknown; value?: unknown };
  return typeof value === "string" && (CARD_CLASSES as readonly unknown[]).includes(piiClass) && Object.keys(e as object).length === 2 && cardValue(piiClass as CardClass, value) === value;
};

const middle = (r: PixelRect): number => r.y + r.h / 2;
/** Where a value may stand that is not on its label's own line: right of it on the same row, or else just below it. */
function beside(label: CardLine, lines: readonly CardLine[]): CardLine | null {
  const others = lines.filter((l) => l !== label && l.picture === label.picture);
  const { x, y, w, h } = label.rect;
  const right = others.filter((l) => l.rect.x >= x + w - h / 2 && Math.abs(middle(l.rect) - middle(label.rect)) <= Math.min(h, l.rect.h) / 2).sort((a, b) => a.rect.x - b.rect.x)[0];
  if (right !== undefined) return right;
  return others.filter((l) => l.rect.y >= y + h / 2 && l.rect.y - (y + h) <= 1.5 * h && Math.abs(l.rect.x - x) <= 2 * h).sort((a, b) => a.rect.y - b.rect.y)[0] ?? null;
}

/** One reading of every line. */
export function readCardLines(lines: readonly CardLine[]): CardReading {
  const labelOf = (text: string): { piiClass: CardClass; rest: string } | null => {
    if (NOT_THE_HOLDER.test(text)) return null;
    for (const [piiClass, label] of LABELS) {
      const m = label.exec(text);
      if (m !== null) return { piiClass, rest: text.slice(m[0].length).trim() };
    }
    return null;
  };
  const found = new Map<CardClass, Set<string>>();
  const unsure = new Set<CardClass>();
  const add = (piiClass: CardClass, raw: string | null): void => {
    const value = raw === null ? null : cardValue(piiClass, raw);
    if (value === null) unsure.add(piiClass);
    else found.set(piiClass, (found.get(piiClass) ?? new Set()).add(value));
  };
  let paymentCards = 0;
  for (const line of lines) {
    const digits = line.text.replace(/[\s-]/g, "");
    if (/^\d{13,19}$/.test(digits.replace(/^\D+/, "")) && isPaymentCard(digits.replace(/^\D+/, ""))) paymentCards += 1;
    const label = labelOf(line.text);
    if (label !== null) {
      const next = label.rest !== "" ? null : beside(line, lines);
      add(label.piiClass, label.rest !== "" ? label.rest : next !== null && labelOf(next.text) === null && !NOT_THE_HOLDER.test(next.text) ? next.text.replace(/^[\s:.\-–]+/, "") : null);
      continue;
    }
    // Without a label, only what proves itself: a check digit in the usual grouping, or the letters and digits of a PAN.
    if (/^\s*\d{4}\s?\d{4}\s?\d{4}\s*$/.test(line.text) && cardValue("AADHAAR", line.text) !== null) add("AADHAAR", line.text);
    else if (/^\s*[A-Z]{5}\s?\d{4}\s?[A-Z]\s*$/.test(line.text) && cardValue("PAN", line.text) !== null) add("PAN", line.text);
  }
  const entries: CardEntry[] = [];
  for (const piiClass of CARD_CLASSES) {
    const values = [...(found.get(piiClass) ?? [])];
    // Two people on one screen, or one value read in two ways. Nobody can say which is meant.
    if (values.length === 1 && !unsure.has(piiClass)) entries.push({ piiClass, value: values[0]! });
    else if (values.length > 0) unsure.add(piiClass);
  }
  return { entries, unsure: CARD_CLASSES.filter((c) => unsure.has(c)), paymentCards };
}

/** Only what both readings say, in the same words. */
export function agree(a: CardReading, b: CardReading): CardReading {
  const entries = a.entries.filter((e) => b.entries.some((o) => o.piiClass === e.piiClass && o.value === e.value));
  const kept = new Set(entries.map((e) => e.piiClass));
  const seen = new Set([...a.entries, ...b.entries].map((e) => e.piiClass).concat(a.unsure, b.unsure));
  return { entries, unsure: CARD_CLASSES.filter((c) => seen.has(c) && !kept.has(c)), paymentCards: Math.max(a.paymentCards, b.paymentCards) };
}
