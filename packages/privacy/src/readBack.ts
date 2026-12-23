/**
 * THE READ-BACK VERIFIER — steps 2 to 6 of the frozen sequence, for a frame that is covered by default.
 *
 *   2 Encode         and decode the bytes back
 *   3 Re-read        every region that shows anything, from the DECODED bytes
 *   4 Re-detect      D1/D2 rules over what was read
 *   5 Value check    `survives`, against the vault, in the vault's own realm
 *   6 Decide         clean → verified · survivor → cover it, 12 px wider, and repeat · 3 failures → BLOCK
 *
 * WHY READING ONLY THE REVEALED REGIONS READS THE WHOLE FRAME (ADR-0024). Outside them the frame was the
 * constant fill, exactly, before encoding, and `checkDecodedCover` proves that on every pixel of every
 * attempt. A constant holds no text. So no text DETECTOR has to be trusted to find what was missed.
 *
 * A REGION NEEDS POSITIVE EVIDENCE. It stays only if it READS AS THE WORD IT WAS REVEALED FOR. That
 * closes what the page reading cannot see, a font that draws other glyphs than the text, and it makes a
 * broken reader harmless: a recogniser that returns nothing confirms nothing, so everything is covered.
 *
 * FAIL CLOSED. A port that throws, times out or answers in the wrong shape blocks. A frame with nothing
 * left to show blocks too: the caller falls back to structure-only.
 *
 * No text leaves: an outcome carries counts, codes, words of our own list, and digests (INV-21).
 */
import { classifyText } from "./embedded.js";
import { checkDecodedCover, sha256HexOfBytes, type DecodedCoverCheck } from "./maskedArtifact.js";
import { assertRgbaFrame, fillAllExcept, wipeFrame, type PixelRect, type RgbaFrame } from "./pixelRedaction.js";
import { isPlainWebp } from "./plainWebp.js";
import { isRevealWord, type RevealWord } from "./revealWords.js";
import { editDistance } from "./survival.js";
import type { HeldLiteral } from "./vaultView.js";

/** Frozen: "dilate offending region by 12 px, repeat", and "3 failures -> BLOCK". */
export const READ_BACK = Object.freeze({ dilationPx: 12, maxAttempts: 3, timeoutMs: 5_000 } as const);

/** One revealed line: the word it was revealed for, and where. */
export interface ShownRegion {
  readonly word: RevealWord;
  readonly rect: PixelRect;
  /** A label that wraps has several rectangles, and each shows only a part of the word. */
  readonly partial?: boolean;
}

export interface ReadBackPorts {
  /** A PLAIN WebP (`plainWebp`), and what exactly those bytes decode to. */
  readonly encode: (frame: RgbaFrame) => Promise<{ readonly bytes: Uint8Array; readonly decoded: RgbaFrame }>;
  /** The recogniser: one string per region, in order. It sees the decoded frame and nothing else. */
  readonly read: (decoded: RgbaFrame, regions: readonly PixelRect[]) => Promise<readonly string[]>;
  /** `Vault.holdsSurvivor`, wherever the vault is. */
  readonly holdsSurvivor: (recovered: string) => HeldLiteral | Promise<HeldLiteral>;
}

export type SurvivorReason = "NOT_THE_LABEL" | "PII_RULE" | "VAULT_VALUE";
export type BlockReason = "FRAME_INVALID" | "ENCODE_FAILED" | "COVER_NOT_HELD" | "READ_FAILED" | "VALUE_CHECK_FAILED" | "NOTHING_LEFT" | "THREE_FAILURES";

export interface ReadBackReport {
  readonly attempts: number;
  /** Regions covered because of what was read in them, by reason. A region counts once per reason. */
  readonly covered: Readonly<Partial<Record<SurvivorReason, number>>>;
}

/** A frame `verifyByReadingBack` passed. Only membership in its registry makes it one. */
export interface ReadBackFrame {
  readonly contentType: "image/webp";
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly shown: readonly ShownRegion[];
  readonly check: DecodedCoverCheck;
}

export type ReadBackOutcome =
  | { readonly verdict: "VERIFIED"; readonly frame: ReadBackFrame; readonly report: ReadBackReport }
  | { readonly verdict: "BLOCKED"; readonly reason: BlockReason; readonly report: ReadBackReport };

const PASSED = new WeakSet<object>();
/** `true` only for an object this module passed. Not accepted by egress: connecting it is its own decision. */
export const isReadBackFrame = (candidate: unknown): candidate is ReadBackFrame => typeof candidate === "object" && candidate !== null && PASSED.has(candidate);

const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Does this reading confirm the label? Case, spacing and marks aside, one wrong character is allowed
 * from five letters and two from ten. A short word has to be exact: "No" and "PAN" have no room.
 *
 * Under ten letters the LENGTH must match too. "Sumit" is a person's name, and one lost letter away
 * from "Submit".
 */
export function confirmsLabel(reading: string, word: string, partial = false): boolean {
  const read = plain(reading);
  const want = plain(word);
  if (read === "") return false;
  const allowed = want.length >= 10 ? 2 : want.length >= 5 ? 1 : 0;
  if (!partial) return Math.abs(read.length - want.length) <= (want.length >= 10 ? allowed : 0) && editDistance(read, want) <= allowed;
  return read.length >= 2 && want.includes(read);
}

const touches = (a: PixelRect, b: PixelRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const grown = (r: PixelRect, d: number): PixelRect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });

async function inTime<T>(work: Promise<T> | T, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("timeout")), ms); })]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verify a covered frame, covering more of it whenever something is read that should not be there.
 *
 * `frame` is the buffer `coverFrame` returned. It is changed IN PLACE, only ever towards more cover, and
 * on every BLOCKED outcome it is wiped.
 */
export async function verifyByReadingBack(input: { readonly frame: RgbaFrame; readonly shown: readonly ShownRegion[]; readonly ports: ReadBackPorts; readonly today?: Date; readonly timeoutMs?: number }): Promise<ReadBackOutcome> {
  const { frame, ports } = input;
  const today = input.today ?? new Date();
  const limit = input.timeoutMs ?? READ_BACK.timeoutMs;
  const covered: Partial<Record<SurvivorReason, number>> = {};
  let attempts = 0;
  const block = (reason: BlockReason): ReadBackOutcome => {
    try {
      wipeFrame(frame);
    } catch {
      // Not a frame, so it holds nothing that could be sent as one.
    }
    return { verdict: "BLOCKED", reason, report: { attempts, covered } };
  };

  try {
    assertRgbaFrame(frame);
  } catch {
    return block("FRAME_INVALID");
  }
  if (!Array.isArray(input.shown) || !input.shown.every((s) => isRevealWord(s?.word) && s.rect !== null && typeof s.rect === "object")) return block("FRAME_INVALID");
  let shown: readonly ShownRegion[] = input.shown.map((s) => ({ word: s.word, rect: { ...s.rect }, ...(s.partial ? { partial: true } : {}) }));

  while (attempts < READ_BACK.maxAttempts) {
    if (shown.length === 0) return block("NOTHING_LEFT");
    attempts += 1;
    const rects = shown.map((s) => s.rect);

    let bytes: Uint8Array;
    let decoded: RgbaFrame;
    try {
      const encoded = await inTime(ports.encode(frame), limit);
      bytes = encoded.bytes.slice();
      decoded = encoded.decoded;
      // A profile or any other extra chunk would be refused at the door, or carry something through it.
      if (!isPlainWebp(bytes)) return block("ENCODE_FAILED");
    } catch {
      return block("ENCODE_FAILED");
    }

    let check: DecodedCoverCheck;
    try {
      check = checkDecodedCover({ covered: frame, decoded, reveals: rects });
    } catch {
      return block("COVER_NOT_HELD");
    }
    // Never repaired by a retry: a cover that is not one means something is wrong, not something is near.
    if (!check.held) return block("COVER_NOT_HELD");

    let readings: readonly string[];
    try {
      readings = await inTime(ports.read(decoded, rects), limit);
    } catch {
      return block("READ_FAILED");
    }
    if (!Array.isArray(readings) || readings.length !== rects.length || !readings.every((r) => typeof r === "string")) return block("READ_FAILED");

    const offending: PixelRect[] = [];
    try {
      for (const [i, region] of shown.entries()) {
        const reading = readings[i]!;
        const reasons: SurvivorReason[] = [];
        const confirmed = confirmsLabel(reading, region.word, region.partial);
        if (!confirmed) reasons.push("NOT_THE_LABEL");
        // The demo-safe name shape fits any two capitalised words, "Mobile Number" included.
        const rule = classifyText(reading, today);
        if (rule !== "UNKNOWN" && !(rule === "NAME" && confirmed)) reasons.push("PII_RULE");
        const held = await inTime(ports.holdsSurvivor(reading), limit);
        if (typeof held?.held !== "boolean") return block("VALUE_CHECK_FAILED");
        if (held.held) reasons.push("VAULT_VALUE");
        if (reasons.length > 0) offending.push(region.rect);
        for (const reason of reasons) covered[reason] = (covered[reason] ?? 0) + 1;
      }
    } catch {
      return block("VALUE_CHECK_FAILED");
    }

    if (offending.length === 0) {
      const passed: ReadBackFrame = Object.freeze({ contentType: "image/webp", width: frame.width, height: frame.height, bytes, sha256: await sha256HexOfBytes(bytes), shown, check });
      PASSED.add(passed);
      return { verdict: "VERIFIED", frame: passed, report: { attempts, covered } };
    }
    // A label the wider cover touches is dropped whole: half a word is not a label any more.
    const wider = offending.map((r) => grown(r, READ_BACK.dilationPx));
    shown = shown.filter((s) => !wider.some((w) => touches(s.rect, w)));
    fillAllExcept(frame, shown.map((s) => s.rect));
  }
  return block("THREE_FAILURES");
}
