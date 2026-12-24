/**
 * D2 over TEXT — the same deterministic validators, applied to a value that sits INSIDE a longer
 * string.
 *
 * WHY THIS EXISTS. `classifyValue` answers "is this whole string a phone number?". An accessible name
 * is rarely the whole value: it is "Mobile: <number>" or "Signed in as <name>". Every such string
 * answered UNKNOWN and was forwarded verbatim, inside a verified handoff. The person's own goal was
 * forwarded without any shape check at all.
 *
 * WHAT IT DOES NOT DO. It invents no new idea of what a phone or an Aadhaar number is: a candidate is
 * cut out of the text and handed to `validators.ts`, whose answer stands. This file decides only where
 * a candidate begins and ends.
 *
 * CANDIDATES ARE CUT AT DIGIT-GROUP BOUNDARIES, NEVER INSIDE A GROUP. "19000000002" is one group of
 * eleven digits, so the ten-digit number inside it is not reported. "+91 90000 00002" is three groups,
 * and every run of neighbouring groups is offered to the validators.
 *
 * NAMES ARE A STOPGAP, AND ARE NOT CLAIMED AS MORE. Recognising a name in running text is the D3
 * channel, which does not exist yet. What is here is a short list of phrases after which a page prints
 * a person's name. A name in any other sentence, a name in lower case, and a name in a script without
 * capital letters are all MISSED. The name leak stays open until D3 is adopted.
 *
 * NOTHING HERE LOGS, THROWS WITH, OR RETURNS THE TEXT IT FOUND (INV-21): a span is a position and a
 * class.
 */
import { mostProtective, protectionRank, type PiiClass } from "./classes.js";
import { classifyValue } from "./classify.js";
import { isEmail, isGstin, isIfsc, isIfscShaped, isPan, isPaymentCard, isUpiId, isVehicleRegistration } from "./identifiers.js";
import { isAadhaarNumber, isDateOfBirth, normaliseIndianMobile } from "./validators.js";

/** Where a detected value sits, and what it is. Half-open: `[start, end)` in UTF-16 units. */
export interface PiiSpan {
  readonly start: number;
  readonly end: number;
  readonly piiClass: PiiClass;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Digits, in the scripts an Indian page uses
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Code point of the digit zero in each supported script. Nine more digits follow each of them. */
const DIGIT_ZEROS: readonly number[] = [
  0x0030, // ASCII
  0x0660, // Arabic-Indic
  0x06f0, // Extended Arabic-Indic (Urdu)
  0x0966, // Devanagari
  0x09e6, // Bengali
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Odia
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0xff10, // full-width
];

/** The ASCII digit a character stands for, or `null`. */
const asciiDigit = (ch: string): string | null => {
  const code = ch.charCodeAt(0);
  for (const zero of DIGIT_ZEROS) if (code >= zero && code <= zero + 9) return String(code - zero);
  return null;
};

/** What may stand between two groups of one number: spacing, hyphens, dots, brackets, zero-width marks. */
const SEPARATORS = /^[\s().\-\u00ad\u2010-\u2015\u2212\u200b-\u200d\u2060\ufeff]{1,3}$/;

/** No supported number is longer than a nineteen-digit card, so no candidate needs more. */
const MAX_DIGITS = 19;

interface DigitGroup {
  readonly start: number;
  readonly end: number;
  readonly digits: string;
}

function digitGroups(text: string): DigitGroup[] {
  const groups: DigitGroup[] = [];
  let i = 0;
  while (i < text.length) {
    let digit = asciiDigit(text[i] as string);
    if (digit === null) {
      i += 1;
      continue;
    }
    const start = i;
    let digits = "";
    while (digit !== null) {
      digits += digit;
      i += 1;
      digit = i < text.length ? asciiDigit(text[i] as string) : null;
    }
    groups.push({ start, end: i, digits });
  }
  return groups;
}

function numberSpans(text: string): PiiSpan[] {
  const groups = digitGroups(text);
  const spans: PiiSpan[] = [];
  for (let first = 0; first < groups.length; first += 1) {
    const from = groups[first] as DigitGroup;
    const plus = from.start > 0 && text[from.start - 1] === "+";
    let digits = "";
    for (let last = first; last < groups.length; last += 1) {
      const group = groups[last] as DigitGroup;
      if (last > first && !SEPARATORS.test(text.slice((groups[last - 1] as DigitGroup).end, group.start))) break;
      digits += group.digits;
      if (digits.length > MAX_DIGITS) break;
      const start = plus ? from.start - 1 : from.start;
      if (isPaymentCard(digits)) spans.push({ start: from.start, end: group.end, piiClass: "CARD" });
      if (isAadhaarNumber(digits)) spans.push({ start: from.start, end: group.end, piiClass: "AADHAAR" });
      if (normaliseIndianMobile(plus ? `+${digits}` : digits) !== null) spans.push({ start, end: group.end, piiClass: "PHONE" });
    }
  }
  return spans;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Identifiers made of letters and digits
// ─────────────────────────────────────────────────────────────────────────────────────────────

const START = String.raw`(?<![\p{L}\p{N}])`;
const END = String.raw`(?![\p{L}\p{N}])`;

/**
 * Where a candidate may sit, and the validator that decides. A form with spaces in it must be in
 * capitals: "Route 1234 B" is a bus, "ABCPE 1234 F" is not.
 */
const SHAPES: readonly (readonly [PiiClass, RegExp, (candidate: string) => boolean])[] = [
  ["GSTIN", new RegExp(`${START}[0-9]{2}[a-z]{5}[0-9]{4}[a-z][0-9a-z]z[0-9a-z]${END}`, "giu"), isGstin],
  ["PAN", new RegExp(`${START}[a-z]{5}[0-9]{4}[a-z]${END}`, "giu"), isPan],
  ["PAN", new RegExp(`${START}[A-Z]{5}[ -]?[0-9]{4}[ -]?[A-Z]${END}`, "gu"), isPan],
  ["IFSC", new RegExp(`${START}[a-z]{4}0[a-z0-9]{6}${END}`, "giu"), isIfsc],
  // Beside the word itself, structure is enough: the bank table is known to be incomplete.
  ["IFSC", new RegExp(`(?<=\\bifsc(?: code)?[\\s:.-]{0,4})[a-z]{4}0[a-z0-9]{6}${END}`, "giu"), isIfscShaped],
  ["VEHICLE", new RegExp(`${START}[a-z]{2}[0-9]{1,2}[a-z]{1,3}[0-9]{4}${END}`, "giu"), isVehicleRegistration],
  ["VEHICLE", new RegExp(`${START}[A-Z]{2}[ -]?[0-9]{1,2}[ -]?[A-Z]{1,3}[ -]?[0-9]{4}${END}`, "gu"), isVehicleRegistration],
  ["VEHICLE", new RegExp(`${START}[0-9]{2}[ -]?BH[ -]?[0-9]{4}[ -]?[A-Z]{1,2}${END}`, "gu"), isVehicleRegistration],
  ["EMAIL", /[\p{L}\p{N}._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,4}\p{L}{2,24}/gu, isEmail],
  ["UPI", /[\p{L}\p{N}._-]{2,64}@[a-z]{2,20}(?![\p{L}\p{N}@-]|\.[\p{L}\p{N}])/giu, isUpiId],
];

const identifierSpans = (text: string): PiiSpan[] =>
  SHAPES.flatMap(([piiClass, pattern, valid]) =>
    [...text.matchAll(pattern)].filter((match) => valid(match[0])).map((match) => ({ start: match.index, end: match.index + match[0].length, piiClass }))
  );

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Dates of birth
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** A date is a date of birth only where the text says so. "Due on 2026-10-02" is not one. */
const BIRTH_CONTEXT = /(?:\bdate of birth\b|\bd\.?o\.?b\b\.?|\bbirth ?(?:date|day)\b|\bborn(?: on)?\b)[\s:.\-–—()]{0,6}/giu;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: string): string => n.padStart(2, "0");

/** The date at the start of `text` as ISO forms to validate, with its length. Day-first, as India writes it. */
function leadingDate(text: string): { readonly length: number; readonly iso: string } | null {
  const ymd = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(text);
  if (ymd) return { length: ymd[0].length, iso: `${ymd[1]}-${pad(ymd[2] as string)}-${pad(ymd[3] as string)}` };
  const dmy = /^(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{4})(?!\d)/.exec(text);
  if (dmy) return { length: dmy[0].length, iso: `${dmy[3]}-${pad(dmy[2] as string)}-${pad(dmy[1] as string)}` };
  const named = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4})(?!\d)/i.exec(text);
  if (named) {
    const month = MONTHS.indexOf((named[2] as string).slice(0, 3).toLowerCase());
    if (month >= 0) return { length: named[0].length, iso: `${named[3]}-${pad(String(month + 1))}-${pad(named[1] as string)}` };
  }
  return null;
}

function birthDateSpans(text: string, today: Date): PiiSpan[] {
  const spans: PiiSpan[] = [];
  for (const match of text.matchAll(BIRTH_CONTEXT)) {
    const start = match.index + match[0].length;
    const date = leadingDate(text.slice(start));
    if (date !== null && isDateOfBirth(date.iso, today)) spans.push({ start, end: start + date.length, piiClass: "DOB" });
  }
  return spans;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Names — a stopgap until D3
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Phrases after which a page prints the signed-in person's name, and honorifics, which precede one. */
const NAME_CONTEXT =
  /(?:\b(?:signed|logged)[ -]in as\b|\b(?:welcome(?: back)?|hello|hi|dear|namaste)\b|\b(?:account|profile) of\b|\b(?:applicant|holder|beneficiary|customer|full)(?:'s)? name\b(?=\s*[:\-–])|\bname\b(?=\s*[:–])|\b(?:shri|smt|kumari|mr|mrs|ms|dr)\b\.?)[\s,:\-–]*/giu;

/** One to four capitalised words. `ALL CAPS` and initials count. */
const CAPITALISED = /^\p{Lu}[\p{L}\p{M}'’.]*(?:[ \u00a0]\p{Lu}[\p{L}\p{M}'’.]*){0,3}/u;

/** Words that follow the same phrases and name nobody. */
const NOT_A_NAME = new Set(["applicant", "admin", "back", "citizen", "customer", "guest", "member", "sir", "madam", "there", "to", "user", "world"]);

function nameSpans(text: string): PiiSpan[] {
  const spans: PiiSpan[] = [];
  for (const match of text.matchAll(NAME_CONTEXT)) {
    const start = match.index + match[0].length;
    const name = CAPITALISED.exec(text.slice(start));
    if (name === null) continue;
    const words = name[0].split(/[ \u00a0]/).map((word) => word.replace(/[.'’]/g, "").toLowerCase());
    if (words.every((word) => word === "" || NOT_A_NAME.has(word))) continue;
    spans.push({ start, end: start + name[0].length, piiClass: "NAME" });
  }
  return spans;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The two questions callers ask
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Every detected value in `text`, in order and without overlaps.
 *
 * Overlapping candidates are JOINED, and the joined span takes the more protective class: the union
 * rule, applied to positions. Dropping the shorter of two would leave characters of one uncovered.
 */
export function findPii(text: string, today: Date = new Date()): readonly PiiSpan[] {
  const found = [...numberSpans(text), ...identifierSpans(text), ...birthDateSpans(text, today), ...nameSpans(text)].sort((a, b) => a.start - b.start || b.end - a.end);
  const joined: PiiSpan[] = [];
  for (const span of found) {
    const previous = joined[joined.length - 1];
    if (previous === undefined || span.start >= previous.end) joined.push(span);
    else joined[joined.length - 1] = { start: previous.start, end: Math.max(previous.end, span.end), piiClass: mostProtective(previous.piiClass, span.piiClass) };
  }
  return joined;
}

/** The most protective class anywhere in `text`: the whole string, or any value inside it. */
export function classifyText(text: string, today: Date = new Date()): PiiClass {
  return findPii(text, today).reduce<PiiClass>((worst, span) => (protectionRank(span.piiClass) > protectionRank(worst) ? span.piiClass : worst), classifyValue(text, today));
}

/** What stands where a value was: its class, never its characters or its length. */
export const classMarker = (piiClass: PiiClass): string => `⟨redacted:${piiClass}⟩`;

export interface ScrubbedText {
  readonly text: string;
  /** The most protective class that was removed, or `UNKNOWN` when nothing was. */
  readonly piiClass: PiiClass;
}

/**
 * `text` with every detected value replaced by its class marker.
 *
 * When the WHOLE string is a value, the whole string goes, as before. Otherwise only the value goes,
 * so "Call <number>" still tells the planner that the control is a call button. The result is checked
 * again: if removing one value exposed another, nothing of the original survives.
 */
export function scrubText(text: string, today: Date = new Date()): ScrubbedText {
  const whole = classifyValue(text, today);
  if (whole !== "UNKNOWN") return { text: classMarker(whole), piiClass: whole };
  return scrubSpans(text, today);
}

/**
 * The person's goal, scrubbed. The same rule, minus one: a goal is an instruction, so "Book Ticket" is
 * not read as a two-word name. A name inside a goal is found only by its phrase, like any other.
 */
export function scrubGoal(goal: string, today: Date = new Date()): ScrubbedText {
  const whole = classifyValue(goal, today);
  if (whole !== "UNKNOWN" && whole !== "NAME") return { text: classMarker(whole), piiClass: whole };
  return scrubSpans(goal, today);
}

function scrubSpans(text: string, today: Date): ScrubbedText {
  const spans = findPii(text, today);
  if (spans.length === 0) return { text, piiClass: "UNKNOWN" };
  const worst = spans.reduce<PiiClass>((acc, span) => mostProtective(acc, span.piiClass), "UNKNOWN");
  let out = "";
  let at = 0;
  for (const span of spans) {
    out += text.slice(at, span.start) + classMarker(span.piiClass);
    at = span.end;
  }
  out += text.slice(at);
  return findPii(out, today).length === 0 ? { text: out, piiClass: worst } : { text: classMarker(worst), piiClass: worst };
}
