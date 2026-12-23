/** ADR-0024: a frame is VERIFIED only when every shown region was read back as its own label. */
import { describe, expect, it } from "vitest";
import { READ_BACK, confirmsLabel, fillAllExcept, isMaskVerifiedFrame, isPlainWebp, isReadBackFrame, plainWebp, verifyByReadingBack, type ReadBackPorts, type RgbaFrame, type ShownRegion } from "../src/index.js";

const W = 200;
const H = 120;
const at = (word: string, y: number, x = 20): ShownRegion => ({ word: word as never, rect: { x, y, w: 60, h: 14 } });
const SHOWN = [at("Submit", 10), at("Email", 60), at("PAN", 100)];
const chunk = (id: string, ...data: number[]): number[] => [...[...id].map((c) => c.charCodeAt(0)), data.length, 0, 0, 0, ...data, ...(data.length % 2 ? [0] : [])];
const riff = (...chunks: number[][]): Uint8Array => { const body = chunks.flat(); return new Uint8Array([...[..."RIFF"].map((c) => c.charCodeAt(0)), body.length + 4, 0, 0, 0, ...[..."WEBP"].map((c) => c.charCodeAt(0)), ...body]); };
const WEBP = riff(chunk("VP8 ", 1, 2, 3, 4));
const copy = (f: RgbaFrame): RgbaFrame => ({ width: f.width, height: f.height, rgba: new Uint8ClampedArray(f.rgba) });
const covered = (shown: readonly ShownRegion[] = SHOWN): RgbaFrame => { const f = { width: W, height: H, rgba: new Uint8ClampedArray(W * H * 4).fill(255) }; fillAllExcept(f, shown.map((s) => s.rect)); return f; };
const lit = (f: RgbaFrame): number => { let n = 0; for (let i = 0; i < f.rgba.length; i += 4) if (f.rgba[i] !== 0) n += 1; return n; };

/** A reader that reads what the page "drew": the label, unless `drawn` says otherwise for that row. */
const ports = (drawn: Record<number, string> = {}, over: Partial<ReadBackPorts> = {}): ReadBackPorts => ({
  encode: async (f) => ({ bytes: WEBP, decoded: copy(f) }),
  read: async (_f, regions) => regions.map((r) => drawn[r.y] ?? SHOWN.find((s) => s.rect.y === r.y)?.word ?? ""),
  holdsSurvivor: () => ({ held: false }),
  ...over,
});
const verify = (p: ReadBackPorts, shown: readonly ShownRegion[] = SHOWN, frame = covered(shown)) => verifyByReadingBack({ frame, shown, ports: p, timeoutMs: 60 }).then((out) => ({ out, frame }));

describe("plainWebp", () => {
  const VP8X = chunk("VP8X", 0x20, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  it("takes a colour profile out and leaves the picture's own bytes", () => {
    expect(plainWebp(riff(VP8X, chunk("ICCP", 9, 9, 9), chunk("VP8 ", 1, 2, 3, 4)))).toEqual(WEBP);
    expect(plainWebp(WEBP)).toEqual(WEBP);
    expect(isPlainWebp(WEBP)).toBe(true);
    expect(isPlainWebp(riff(VP8X, chunk("VP8 ", 1, 2, 3, 4)))).toBe(false);
  });
  it("gives nothing for text, animation, transparency, two pictures, none, or a broken file", () => {
    const picture = chunk("VP8 ", 1, 2);
    for (const file of [riff(picture, chunk("EXIF", 1, 2)), riff(picture, chunk("XMP ", 1, 2)), riff(chunk("ANIM", 1, 2), picture), riff(chunk("ALPH", 1, 2), picture), riff(picture, picture), riff(VP8X), riff(picture, chunk("ZZZZ", 1)), WEBP.slice(0, -1), new Uint8Array([...WEBP, 0]), new Uint8Array(20), new Uint8Array()]) expect(plainWebp(file)).toBeNull();
  });
});

describe("confirmsLabel", () => {
  it("allows the errors a recogniser makes, in proportion to the word", () => {
    for (const [read, word] of [["submit", "Submit"], ["Subnit", "Submit"], ["Mobi1e nunber:", "Mobile number"], ["Date of birth *", "Date of birth"], ["No", "No"]] as const) expect(confirmsLabel(read, word)).toBe(true);
  });
  it("gives a short word no room, and never accepts something added", () => {
    for (const [read, word] of [["PAM", "PAN"], ["Na", "No"], ["", "Submit"], ["Submit Ramesh", "Submit"], ["Ramesh", "Submit"], ["Name Uma", "Name"], ["Email 90", "Email"], ["Sumit", "Submit"]] as const) expect(confirmsLabel(read, word)).toBe(false);
  });
  it("reads a wrapped label by its parts", () => {
    expect(confirmsLabel("Date of", "Date of birth", true)).toBe(true);
    expect(confirmsLabel("Ramesh", "Date of birth", true)).toBe(false);
  });
});

describe("verifyByReadingBack", () => {
  it("passes a frame whose every region reads as its label, on the first attempt", async () => {
    const { out, frame } = await verify(ports());
    expect(out).toMatchObject({ verdict: "VERIFIED", report: { attempts: 1, covered: {} } });
    if (out.verdict !== "VERIFIED") return;
    expect(out.frame.shown).toHaveLength(3);
    expect(isReadBackFrame(out.frame)).toBe(true);
    expect(isReadBackFrame({ ...out.frame })).toBe(false);
    expect(isMaskVerifiedFrame(out.frame)).toBe(false);
    expect(lit(frame)).toBe(3 * 60 * 14);
  });

  it.each([["another word", "Ramesh"], ["the word and more", "Submit Ramesh"], ["nothing", ""]])("covers a region that reads as %s, and checks again", async (_n, text) => {
    const { out, frame } = await verify(ports({ 10: text }));
    expect(out).toMatchObject({ verdict: "VERIFIED", report: { attempts: 2, covered: { NOT_THE_LABEL: 1 } } });
    if (out.verdict === "VERIFIED") expect(out.frame.shown.map((s) => s.word)).toEqual(["Email", "PAN"]);
    expect(lit(frame)).toBe(2 * 60 * 14);
    expect(JSON.stringify(out.report)).not.toContain("Ramesh");
  });

  it("covers a region the vault recognises, although it reads as its label", async () => {
    const { out } = await verify(ports({}, { holdsSurvivor: (s) => (s === "Email" ? { held: true, piiClass: "NAME" } : { held: false }) }));
    expect(out).toMatchObject({ verdict: "VERIFIED", report: { attempts: 2, covered: { VAULT_VALUE: 1 } } });
  });

  it("applies the PII rules to what was read", async () => {
    const { out } = await verify(ports({ 10: "90000 00002" }));
    expect(out.report.covered).toEqual({ NOT_THE_LABEL: 1, PII_RULE: 1 });
  });

  it("covers 12 px more, and drops a neighbour the wider cover touches", async () => {
    const near = [at("Submit", 10), at("Email", 10 + 14 + READ_BACK.dilationPx - 1), at("PAN", 100)];
    const read: ReadBackPorts["read"] = async (_f, rs) => rs.map((r) => (r.y === 10 ? "Ramesh" : near.find((s) => s.rect.y === r.y)!.word));
    const { out } = await verify(ports({}, { read }), near);
    expect(out.verdict === "VERIFIED" && out.frame.shown.map((s) => s.word)).toEqual(["PAN"]);
  });

  it("blocks after three failures", async () => {
    let n = 0;
    const read: ReadBackPorts["read"] = async (_f, rs) => { n += 1; return rs.map((r, i) => (i === 0 ? "Ramesh" : SHOWN.concat(at("Next", 30, 120)).find((s) => s.rect.y === r.y)!.word)); };
    const { out, frame } = await verify(ports({}, { read }), [...SHOWN, at("Next", 30, 120)]);
    expect(out).toMatchObject({ verdict: "BLOCKED", reason: "THREE_FAILURES", report: { attempts: 3 } });
    expect(n).toBe(3);
    expect(lit(frame)).toBe(0);
  });

  const never = new Promise<never>(() => undefined);
  const boom = async (): Promise<never> => { throw new Error("90000 00002"); };
  const broken: readonly [string, Partial<ReadBackPorts>, string][] = [
    ["the reader returns nothing for any region", { read: async (_f, r) => r.map(() => "") }, "NOTHING_LEFT"],
    ["the reader throws", { read: boom }, "READ_FAILED"],
    ["the reader hangs", { read: () => never }, "READ_FAILED"],
    ["the reader skips a region", { read: async (_f, r) => r.slice(1).map(() => "Submit") }, "READ_FAILED"],
    ["the reader answers in another shape", { read: (async () => [1, 2, 3]) as never }, "READ_FAILED"],
    ["the encoder throws", { encode: boom }, "ENCODE_FAILED"],
    ["the encoder hangs", { encode: () => never }, "ENCODE_FAILED"],
    ["the encoder returns no bytes", { encode: async (f) => ({ bytes: new Uint8Array(), decoded: f }) }, "ENCODE_FAILED"],
    ["the encoder returns another format", { encode: async (f) => ({ bytes: new Uint8Array(20), decoded: f }) }, "ENCODE_FAILED"],
    ["the encoder adds a colour profile", { encode: async (f) => ({ bytes: riff(chunk("VP8X", 0x20, 0, 0, 0, 0, 0, 0, 0, 0, 0), chunk("ICCP", 7, 7), chunk("VP8 ", 1, 2, 3, 4)), decoded: f }) }, "ENCODE_FAILED"],
    ["the bytes decode to another size", { encode: async () => ({ bytes: WEBP, decoded: { width: 1, height: 1, rgba: new Uint8Array(4) } }) }, "COVER_NOT_HELD"],
    ["the bytes hold something outside the regions", { encode: async (f) => { const d = copy(f); d.rgba[(H - 1) * W * 4 + 1] = 200; return { bytes: WEBP, decoded: d }; } }, "COVER_NOT_HELD"],
    ["the vault cannot answer", { holdsSurvivor: boom }, "VALUE_CHECK_FAILED"],
    ["the vault never answers", { holdsSurvivor: () => never }, "VALUE_CHECK_FAILED"],
    ["the vault answers in another shape", { holdsSurvivor: (() => ({})) as never }, "VALUE_CHECK_FAILED"],
  ];
  it.each(broken)("blocks and wipes the frame when %s", async (_n, over, reason) => {
    const { out, frame } = await verify(ports({}, over));
    expect(out).toMatchObject({ verdict: "BLOCKED", reason });
    expect(lit(frame)).toBe(0);
    expect(JSON.stringify(out)).not.toContain("90000");
  });

  it("blocks a frame that was not covered before it arrived", async () => {
    const raw: RgbaFrame = { width: W, height: H, rgba: new Uint8ClampedArray(W * H * 4).fill(255) };
    expect((await verify(ports(), SHOWN, raw)).out).toMatchObject({ verdict: "BLOCKED", reason: "COVER_NOT_HELD" });
  });
  it("blocks when nothing is shown, and when a region names no listed word", async () => {
    expect((await verify(ports(), [])).out).toMatchObject({ reason: "NOTHING_LEFT" });
    expect((await verify(ports(), [at("Ramesh", 10)])).out).toMatchObject({ reason: "FRAME_INVALID" });
  });
  it("keeps its own copy of the bytes", async () => {
    const mine = WEBP.slice();
    const { out } = await verify(ports({}, { encode: async (f) => ({ bytes: mine, decoded: copy(f) }) }));
    mine[21] = 99;
    expect(out.verdict === "VERIFIED" && out.frame.bytes[21]).toBe(2);
  });
});
