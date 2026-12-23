/**
 * NAMES, BY EXCEPTION (D3 for text). Pure.
 *
 * A model that looks for names has to recognise each one, and the best of three missed 28 of 250
 * (P2-MS02b). This asks the opposite question, as mask by default does for pixels: is every word of this
 * text an ORDINARY WORD? What is not is hidden. A name does not have to be known. It only has to be
 * absent from a list we wrote.
 *
 * IT FAILS VISIBLY. A word the list lacks is hidden although it was harmless, and the planner sees a gap.
 * That is the direction of error this project accepts.
 *
 * WHAT IT CANNOT CATCH: a name that is also an ordinary word, on its own. "Bill" and "Will" cannot be left
 * out of a list for forms. Beside a hidden word they are hidden too, so "Mark Fernandes" goes whole.
 *
 * NOT WIRED. The current product uses `scrubText`. This belongs to the Phase 2 visual build.
 */
import { ALSO_NAMES, DEVANAGARI, LATIN } from "./ordinaryWordList.js";

const split = (list: string): string[] => list.split(/\s+/).filter((w) => w !== "");
const WORDS: ReadonlySet<string> = new Set([...split(LATIN), ...split(DEVANAGARI).map((w) => w.normalize("NFC"))]);
const NAMES_TOO: ReadonlySet<string> = new Set(split(ALSO_NAMES));

/** What stands where words were. One mark for a run of them, so it does not say how many. */
export const HIDDEN_WORDS = "⟨hidden⟩";

const WORD = /[\p{L}\p{M}\u200c\u200d]+(?:['’][\p{L}\p{M}]+)*/gu;
const ENDINGS = ["'s", "s", "es", "ed", "d", "ing", "ly"];

function isOrdinary(raw: string): boolean {
  const word = raw.normalize("NFC").toLowerCase().replace(/’/g, "'").replace(/[\u200c\u200d]/g, "");
  // "a" and "I". Any other single letter may be somebody's initial.
  if (word.length === 1) return word === "a" || word === "i";
  if (WORDS.has(word)) return true;
  if (/^(?:[a-z]+n't|(?:i|you|we|they|he|she|it|that|there|what|who|let|here)'(?:m|re|ve|ll|d|s))$/.test(word)) return true;
  return ENDINGS.some((e) => {
    if (!word.endsWith(e)) return false;
    const stem = word.slice(0, -e.length);
    // "saved" is save + d. "Rashid" is not rashi + d (P2-MS08a, first run).
    if (e === "d" && !stem.endsWith("e")) return false;
    return stem.length >= 3 && (WORDS.has(stem) || (e === "ing" && WORDS.has(`${stem}e`)));
  });
}

export interface ScreenedText {
  readonly text: string;
  /** Whether anything was hidden. Never what, and never how much. */
  readonly hidden: boolean;
}

/**
 * `text` with every word that is not ordinary hidden. Digits and punctuation are left alone: values made of
 * them are `scrubText`'s to find, and both are to be applied.
 */
export function screenWords(text: string): ScreenedText {
  const found = [...text.matchAll(WORD)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: m[0], hide: !isOrdinary(m[0]) }));
  if (!found.some((f) => f.hide)) return { text, hidden: false };
  // Only spaces, a dot or a hyphen between two words make them neighbours.
  const joined = (a: number, b: number): boolean => found[a] !== undefined && found[b] !== undefined && /^[\s.\-]*$/.test(text.slice(found[a]!.end, found[b]!.at));
  const unknown = found.map((f) => f.hide);
  found.forEach((f, i) => {
    if (!f.hide && NAMES_TOO.has(f.word.toLowerCase()) && ((unknown[i - 1] && joined(i - 1, i)) || (unknown[i + 1] && joined(i, i + 1)))) f.hide = true;
  });
  let out = "";
  let at = 0;
  for (let i = 0; i < found.length; i += 1) {
    if (!found[i]!.hide) continue;
    let last = i;
    while (found[last + 1]?.hide && joined(last, last + 1)) last += 1;
    out += text.slice(at, found[i]!.at) + HIDDEN_WORDS;
    at = found[last]!.end;
    i = last;
  }
  return { text: out + text.slice(at), hidden: true };
}
