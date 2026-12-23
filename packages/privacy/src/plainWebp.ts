/**
 * A WEBP THAT HOLDS A PICTURE AND NOTHING ELSE. Pure.
 *
 * FACT, measured 2026-12-24: Chrome 159 puts an ICC colour profile into every WebP a canvas encodes, in a
 * `VP8X` container. Egress refuses such a file, rightly: a metadata chunk is a place text could travel. So
 * the profile is taken out here, BEFORE the bytes are decoded, read back and hashed. What is verified is
 * then what is sent.
 *
 * The picture itself is not touched: its chunk is copied byte for byte. Without a profile a decoder takes
 * the colours as sRGB, which is what the canvas held.
 */
const id = (b: Uint8Array, at: number): string => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
const u32 = (b: Uint8Array, at: number): number => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0;

/** The same picture as `RIFF · WEBP · one image chunk`, or `null` for anything that is not one still picture. */
export function plainWebp(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 20 || id(bytes, 0) !== "RIFF" || id(bytes, 8) !== "WEBP" || u32(bytes, 4) + 8 !== bytes.length) return null;
  let picture: Uint8Array | null = null;
  for (let at = 12; at < bytes.length; ) {
    if (at + 8 > bytes.length) return null;
    const kind = id(bytes, at);
    const end = at + 8 + u32(bytes, at + 4) + (u32(bytes, at + 4) & 1);
    if (end > bytes.length) return null;
    if (kind === "VP8 " || kind === "VP8L") {
      if (picture !== null) return null;
      picture = bytes.subarray(at, end);
    } else if (kind !== "VP8X" && kind !== "ICCP") return null; // animation, transparency, or something unknown
    at = end;
  }
  if (picture === null) return null;
  const out = new Uint8Array(12 + picture.length);
  out.set(bytes.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  out.set(picture, 12);
  return out;
}

/** Already plain? The read-back verifier passes nothing else. */
export const isPlainWebp = (bytes: Uint8Array): boolean => plainWebp(bytes)?.length === bytes.length;
