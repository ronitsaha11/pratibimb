/**
 * D2 — the Indian identifier validators the frozen table names beyond the first prototype scope
 * (`docs/architecture/manifest-schema.md`, "Indian identifier validators"): PAN, IFSC, UPI, payment
 * card, GSTIN and vehicle registration, plus email.
 *
 * Pure, synchronous, and decided from the value alone, like `validators.ts`. A `false` never means
 * "safe to transmit", only "not a well-formed instance of this class". Nothing here logs, throws with
 * or returns the value it was given (INV-21).
 *
 * HOW MUCH EACH ONE PROVES, because they are not equal:
 *
 * | Class | Evidence | Strength |
 * |---|---|---|
 * | GSTIN | state code, embedded PAN, mod-36 check digit | strong |
 * | CARD | issuer range, length, Luhn | strong |
 * | EMAIL, UPI | an `@` and a domain, or a known UPI handle | structural |
 * | PAN | holder-type letter | structure only: the check letter's algorithm is not public |
 * | IFSC | the fixed fifth character and a known bank code | table lookup |
 * | VEHICLE | state code | table lookup |
 *
 * THE TWO TABLES ARE NOT AUTHORITATIVE. `IFSC_BANKS` and `UPI_HANDLES` were written from general
 * knowledge, not imported from the RBI or NPCI registers. An entry missing from them is a MISS, not a
 * verdict, which is why an IFSC next to the word "IFSC" is accepted on structure alone.
 */
/**
 * The value without spacing, in capitals. A form written WITH spacing must already be in capitals:
 * "ABCPE 1234 F" is a PAN, "Route 1234 B" is a bus. Anything else compacts to nothing.
 */
const compact = (raw: string): string => {
  const value = raw.trim();
  const upper = value.toUpperCase();
  return /[\s-]/.test(value) && value !== upper ? "" : upper.replace(/[\s-]/g, "");
};

// ── PAN ──────────────────────────────────────────────────────────────────────────────────────

/** Fourth letter: the holder type. Person, company, HUF, firm, AOP, BOI, government, juridical, local, trust. */
const PAN = /^[A-Z]{3}[ABCFGHJLPT][A-Z][0-9]{4}[A-Z]$/;

export const isPan = (raw: string): boolean => PAN.test(compact(raw));

// ── GSTIN ────────────────────────────────────────────────────────────────────────────────────

const BASE36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The mod-36 check character over the first fourteen characters. */
export function gstinCheckCharacter(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const product = BASE36.indexOf(first14[i] as string) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return BASE36[(36 - (sum % 36)) % 36] as string;
}

/** 01–38, plus 97 (other territory) and 99 (centre). */
const isGstStateCode = (code: number): boolean => (code >= 1 && code <= 38) || code === 97 || code === 99;

export function isGstin(raw: string): boolean {
  const value = compact(raw);
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) return false;
  if (!isGstStateCode(Number(value.slice(0, 2))) || !PAN.test(value.slice(2, 12))) return false;
  return gstinCheckCharacter(value.slice(0, 14)) === value[14];
}

// ── IFSC ─────────────────────────────────────────────────────────────────────────────────────

const IFSC_BANKS = new Set(
  ("ABHY AIRP AUBL BARB BDBL BKID CBIN CITI CIUB CNRB COSB CSBK DBSS DCBL DEUT DLXB ESFB ESMF FDRL FINO HDFC HSBC " +
    "IBKL ICIC IDFB IDIB INDB IOBA IPOS JAKA JIOP JSFB KARB KKBK KVBL MAHB NKGS NSPB PSIB PUNB PYTM RATN SBIN SCBL " +
    "SIBL SRCB SVCB TJSB TMBL UBIN UCBA UJVN UTIB UTKS YESB").split(" ")
);

/** Four letters, a zero, six letters or digits. */
export const isIfscShaped = (raw: string): boolean => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(compact(raw));

export const isIfsc = (raw: string): boolean => isIfscShaped(raw) && IFSC_BANKS.has(compact(raw).slice(0, 4));

// ── UPI and email ────────────────────────────────────────────────────────────────────────────

const UPI_HANDLES = new Set(
  ("apl axisb axisbank axl barodampay boi cboi cnrb fam federal freecharge hdfcbank ibl icici idfcbank ikwik indianbank " +
    "indus iob jio kotak mahb naviaxis okaxis okhdfcbank okicici oksbi paytm pnb ptaxis pthdfc ptsbi ptyes rapl sbi " +
    "slice superyes uboi unionbank upi waaxis wahdfcbank waicici wasbi yapl ybl yescred").split(" ")
);

/** `name@handle`, where the handle is a known one. A handle has no dot, which is what separates it from email. */
export function isUpiId(raw: string): boolean {
  const match = /^[\p{L}\p{N}._-]{2,64}@([a-z]{2,20})$/iu.exec(raw.trim());
  return match !== null && UPI_HANDLES.has((match[1] as string).toLowerCase());
}

export const isEmail = (raw: string): boolean =>
  /^[\p{L}\p{N}._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,4}\p{L}{2,24}$/u.test(raw.trim());

// ── Payment card ─────────────────────────────────────────────────────────────────────────────

export function luhnValid(digits: string): boolean {
  if (!/^[0-9]+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit > 4 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Issuer ranges with the lengths each one issues. */
const CARD_ISSUERS: readonly (readonly [RegExp, readonly number[]])[] = [
  [/^4/, [13, 16, 19]], // Visa
  [/^(?:5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, [16]], // Mastercard
  [/^3[47]/, [15]], // American Express
  [/^(?:60|65|81|82|508|353|356)/, [16]], // RuPay, Discover
  [/^(?:30[0-5]|36|38)/, [14]], // Diners
  [/^(?:50|5[6-9]|6)/, [16, 18, 19]], // Maestro
];

export function isPaymentCard(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, "");
  if (!/^[0-9]{13,19}$/.test(digits)) return false;
  return CARD_ISSUERS.some(([range, lengths]) => range.test(digits) && lengths.includes(digits.length)) && luhnValid(digits);
}

// ── Vehicle registration ─────────────────────────────────────────────────────────────────────

const VEHICLE_STATES = new Set(
  "AN AP AR AS BR CG CH DD DL DN GA GJ HP HR JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UA UK UP WB".split(" ")
);

/** `DL 01 AB 1234`, or the national `22 BH 1234 AA`. RTO numbers are not looked up. */
export function isVehicleRegistration(raw: string): boolean {
  const value = compact(raw);
  if (/^[0-9]{2}BH[0-9]{4}[A-HJ-NP-Z]{1,2}$/.test(value)) return true;
  return /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/.test(value) && VEHICLE_STATES.has(value.slice(0, 2));
}
