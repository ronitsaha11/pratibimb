/** ADR-0017 §2.6, the starting limits, as written there. */
const digits = (s) => s.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1").replace(/[Ss]/g, "5").replace(/[Bb]/g, "8").replace(/[Zz]/g, "2").replace(/[Gg]/g, "6").replace(/\D/g, "");
const code = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2").replace(/G/g, "6");
const letters = (s) => s.toLowerCase().replace(/rn/g, "m").replace(/vv/g, "w");
/** Least edits between `needle` and any part of `hay`. */
export function nearest(hay, needle) {
  let row = Array(hay.length + 1).fill(0);
  for (let i = 1; i <= needle.length; i += 1) { const now = [i]; for (let j = 1; j <= hay.length; j += 1) now[j] = Math.min(row[j - 1] + (hay[j - 1] === needle[i - 1] ? 0 : 1), row[j] + 1, now[j - 1] + 1); row = now; }
  return Math.min(...row);
}
const run = (hay, needle, n) => { for (let i = 0; i + n <= needle.length; i += 1) if (hay.includes(needle.slice(i, i + n))) return true; return false; };
const isoOf = (s) => { const t = digits(s); for (let i = 0; i + 8 <= t.length; i += 1) { const x = t.slice(i, i + 8); if (+x.slice(0, 2) <= 31 && +x.slice(2, 4) <= 12) return x; } return null; };

export function leaks(kind, read, value) {
  if (kind === "aadhaar" || kind === "phone") { const h = digits(read); const v = digits(value); return nearest(h, v) <= (v.length >= 13 ? 2 : 1) || run(h, v, 6); }
  if (kind === "pan") return nearest(code(read), code(value)) <= 1;
  if (kind === "dob") return isoOf(read) !== null && isoOf(read) === isoOf(value);
  const words = letters(read).split(/[^\p{L}]+/u).filter(Boolean);
  return letters(value).split(/\s+/).some((w) => (w.length >= 4 ? words.some((r) => r.length >= 3 && nearest(r, w) <= 1) : words.includes(w)));
}
