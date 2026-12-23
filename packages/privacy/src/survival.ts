/**
 * DID A SECRET SURVIVE? — the verifier's value check, step 5 of the frozen sequence (ADR-0017 §2.6). Pure.
 *
 * `containsSecret` (`normalise.ts`) asks whether a string repeats a secret. This asks something looser:
 * whether what a text recogniser read off an image is a secret, read badly. One wrong digit, `Rarnesh`
 * for `Ramesh`, or a first name alone is still a leak, and the exact check misses all three.
 *
 * NEVER USED ON WHAT A MODEL WRITES. The literal check (INV-10) keeps its own rule: there, a near match
 * would stop ordinary words.
 *
 * Returns a boolean and nothing else: never the match, its place, or the secret (INV-21).
 */
import type { PiiClass } from "./classes.js";

const asDigits = (s: string): string =>
  s.replace(/[OoQD]/g, "0").replace(/[Il|!]/g, "1").replace(/[Zz]/g, "2").replace(/[Ss]/g, "5").replace(/[Gb]/g, "6").replace(/B/g, "8").replace(/\D/g, "");
/** Letters and digits that a recogniser swaps become one symbol, on both sides. */
const asCode = (s: string): string =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/Z/g, "2").replace(/S/g, "5").replace(/G/g, "6").replace(/B/g, "8");
const asLetters = (s: string): string => s.normalize("NFC").toLowerCase().replace(/rn/g, "m").replace(/vv/g, "w");
const wordsOf = (s: string): string[] => asLetters(s).split(/[^\p{L}\p{M}]+/u).filter((w) => w !== "");

/** Fewest edits between `needle` and ANY part of `hay`. */
export function nearestEdits(hay: string, needle: string): number {
  let row: number[] = new Array<number>(hay.length + 1).fill(0);
  for (let i = 1; i <= needle.length; i += 1) {
    const now = [i];
    for (let j = 1; j <= hay.length; j += 1) now.push(Math.min(row[j - 1]! + (hay[j - 1] === needle[i - 1] ? 0 : 1), row[j]! + 1, now[j - 1]! + 1));
    row = now;
  }
  return Math.min(...row);
}

/** Fewest edits between two whole strings. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const now = [i];
    for (let j = 1; j <= b.length; j += 1) now.push(Math.min(row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), row[j]! + 1, now[j - 1]! + 1));
    row = now;
  }
  return row[b.length]!;
}

const sharesRun = (hay: string, needle: string, n: number): boolean => {
  for (let i = 0; i + n <= needle.length; i += 1) if (hay.includes(needle.slice(i, i + n))) return true;
  return false;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Every date a text could be read as, as `yyyymmdd`. Both day orders: either would give it away. */
function datesIn(text: string): Set<string> {
  const out = new Set<string>();
  const add = (y: number, m: number, d: number): void => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.add(`${y}${String(m).padStart(2, "0")}${String(d).padStart(2, "0")}`);
  };
  const named = text.toLowerCase().replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/g, (_, m: string) => ` ${MONTHS.indexOf(m) + 1} `);
  const digits = asDigits(named.replace(/[^0-9OoQDIl|!ZzSsGbB]/g, ""));
  const parts = named.split(/[^0-9OoIl|]+/).map(asDigits).filter((p) => p !== "").map(Number);
  for (let i = 0; i + 3 <= parts.length; i += 1) {
    const [a, b, c] = parts.slice(i, i + 3) as [number, number, number];
    if (a > 31) add(a, b, c);
    else { add(c, b, a); add(c, a, b); }
  }
  for (let i = 0; i + 8 <= digits.length; i += 1) {
    const s = digits.slice(i, i + 8);
    add(+s.slice(4), +s.slice(2, 4), +s.slice(0, 2));
    add(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6));
  }
  return out;
}

/** Is `secret`, of this class, readable in `recovered`? The starting limits of ADR-0017 §2.6. */
export function survives(recovered: string, secret: string, piiClass: PiiClass): boolean {
  if (recovered.trim() === "" || secret.trim() === "") return false;
  switch (piiClass) {
    case "PHONE":
    case "AADHAAR":
    case "CARD":
    case "OTP": {
      const hay = asDigits(recovered);
      const value = secret.replace(/\D/g, "");
      if (value.length < 4) return false;
      if (value.length < 8) return hay.includes(value);
      return nearestEdits(hay, value) <= (value.length >= 13 ? 2 : 1) || sharesRun(hay, value, 6);
    }
    case "PAN":
    case "IFSC":
    case "GSTIN":
    case "VEHICLE":
      return nearestEdits(asCode(recovered), asCode(secret)) <= 1;
    case "EMAIL":
    case "UPI": {
      const local = asCode(secret.split("@")[0]!);
      return nearestEdits(asCode(recovered), local) <= (local.length >= 4 ? 1 : 0);
    }
    case "DOB": {
      const mine = datesIn(secret);
      return [...datesIn(recovered)].some((d) => mine.has(d));
    }
    default: {
      // NAME, and any class without a rule of its own: judged word by word, which catches a part.
      const read = wordsOf(recovered);
      const joined = read.join("");
      return wordsOf(secret).some((w) => (w.length >= 4 ? read.some((r) => editDistance(r, w) <= 1) || joined.includes(w) : read.includes(w)));
    }
  }
}
