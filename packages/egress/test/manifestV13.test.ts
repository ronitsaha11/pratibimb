/** ADR-0019 §4: the manifest of a frame covered by default. Built from what was verified, parsed strictly. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildManifestV12, buildManifestV13, canonicalManifestJson, fillAllExcept, parseManifest, parseManifestV12, parseManifestV13, verifyByReadingBack, withoutFrame, type ManifestV13, type ReadBackFrame } from "@pratibimb/privacy";
import { buildHandoffBody, createSentRegistry, decideHandoff, parseHandoffBody } from "../src/index.js";
import { verifiedHandoff } from "./support/handoff.js";

const ascii = (s: string) => [...new TextEncoder().encode(s)];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const webp = (w: number, h: number) => { const vp8 = [0, 0, 0, 0x9d, 0x01, 0x2a, w & 0xff, (w >> 8) & 0x3f, h & 0xff, (h >> 8) & 0x3f]; const body = [...ascii("WEBP"), ...ascii("VP8 "), ...le32(vp8.length), ...vp8]; return Uint8Array.from([...ascii("RIFF"), ...le32(body.length), ...body]); };
const SHOWN = [{ word: "Submit", rect: { x: 20, y: 30, w: 60, h: 16 } }, { word: "Mobile number", rect: { x: 20, y: 100, w: 120, h: 16 } }] as const;

async function readBack(w: number, h: number): Promise<ReadBackFrame> {
  const frame = { width: w, height: h, rgba: new Uint8ClampedArray(w * h * 4).fill(255) };
  fillAllExcept(frame, SHOWN.map((s) => s.rect));
  const out = await verifyByReadingBack({ frame, shown: SHOWN, ports: { encode: async (f) => ({ bytes: webp(w, h), decoded: { ...f, rgba: f.rgba.slice() } }), read: async (_d, rects) => rects.map((r) => SHOWN.find((s) => s.rect.y === r.y)!.word), holdsSurvivor: () => ({ held: false }) } });
  if (out.verdict !== "VERIFIED") throw new Error(out.reason);
  return out.frame;
}
const size = async () => { const { handoff: h } = await verifiedHandoff(); return { handoff: h, w: h.capture.w, h: h.capture.h }; };
async function built(): Promise<{ manifest: ManifestV13; frame: ReadBackFrame }> {
  const s = await size();
  const frame = await readBack(s.w, s.h);
  const m = buildManifestV13({ handoff: s.handoff, frame });
  if (!m.ok) throw new Error(`${m.code} ${m.detail}`);
  return { manifest: m.manifest, frame };
}
const wire = async () => JSON.parse(canonicalManifestJson((await built()).manifest));

beforeEach(() => vi.stubGlobal("fetch", () => { throw new Error("NETWORK I/O ATTEMPTED"); }));
afterEach(() => vi.unstubAllGlobals());

describe("buildManifestV13", () => {
  it("says what the verified frame shows, in CSS px, and nothing the caller adds", async () => {
    const { manifest } = await built();
    const k = manifest.capture.scale_to_css;
    expect(manifest).toMatchObject({ manifest_version: "1.3", verified: true, visual_targets: [], capture: { format: "webp", q: 62, mask_policy: "default_masked" } });
    expect(manifest.reveals).toEqual(SHOWN.map(({ word, rect: r }) => ({ label: word, bbox: [r.x * k, r.y * k, r.w * k, r.h * k] })));
  });
  it("refuses a frame the read-back verifier did not pass, even a perfect copy of one", async () => {
    const { handoff, w, h } = await size();
    const frame = await readBack(w, h);
    expect(buildManifestV13({ handoff, frame: { ...frame } })).toMatchObject({ ok: false, code: "FRAME_NOT_READ_BACK" });
    expect(buildManifestV13({ handoff: { ...handoff }, frame })).toMatchObject({ ok: false, code: "HANDOFF_NOT_VERIFIED" });
  });
  it("refuses a frame of another size, because one scale cannot describe both", async () => {
    const { handoff, w, h } = await size();
    expect(buildManifestV13({ handoff, frame: await readBack(w + 8, h) })).toMatchObject({ ok: false, code: "FRAME_NOT_OF_THIS_CAPTURE" });
  });
});

describe("parseManifestV13", () => {
  const target = { id: "v1", kind: "visual_text", label: "Next", bbox: [10, 10, 40, 20] };
  it("accepts its own output, and a listed visual target", async () => {
    const m = await wire();
    expect(parseManifestV13(m)).toMatchObject({ ok: true });
    expect(parseManifestV13({ ...m, visual_targets: [target] })).toMatchObject({ ok: true });
  });

  it("refuses every departure, with its path and without its content", async () => {
    const m = await wire();
    const reveal = m.reveals[0];
    const secret = "Ramesh Kumar 9000000002";
    const cases: [string, unknown, string][] = [
      ["another version", { ...m, manifest_version: "1.2" }, "$.manifest_version"],
      ["no mask policy", { ...m, capture: { ...m.capture, mask_policy: undefined } }, "$.capture.mask_policy"],
      ["another mask policy", { ...m, capture: { ...m.capture, mask_policy: "none" } }, "$.capture.mask_policy"],
      ["no frame", { ...m, capture: { ...m.capture, format: "none" } }, "$.capture.format"],
      ["an unverified frame", { ...m, verified: false }, "$.verified"],
      ["an unknown field", { ...m, notes: secret }, "$.notes"],
      ["nothing shown", { ...m, reveals: [] }, "$.reveals"],
      ["no reveals at all", { ...m, reveals: undefined }, "$.reveals"],
      ["page text as a label", { ...m, reveals: [{ ...reveal, label: secret }] }, "$.reveals[0].label"],
      ["a label in another spelling", { ...m, reveals: [{ ...reveal, label: "SUBMIT" }] }, "$.reveals[0].label"],
      ["an extra field on a reveal", { ...m, reveals: [{ ...reveal, element_id: secret }] }, "$.reveals[0]"],
      ["a box outside the frame", { ...m, reveals: [{ ...reveal, bbox: [m.capture.w * m.capture.scale_to_css - 5, 0, 10, 10] }] }, "$.reveals[0].bbox"],
      ["a box with no size", { ...m, reveals: [{ ...reveal, bbox: [1, 1, 0, 10] }] }, "$.reveals[0].bbox"],
      ["a target label that is not an action", { ...m, visual_targets: [{ ...target, label: "Full name" }] }, "$.visual_targets[0].label"],
      ["page text as a target label", { ...m, visual_targets: [{ ...target, label: secret }] }, "$.visual_targets[0].label"],
      ["page text as a target id", { ...m, visual_targets: [{ ...target, id: secret }] }, "$.visual_targets[0].id"],
      ["the same target id twice", { ...m, visual_targets: [target, target] }, "$.visual_targets[1].id"],
      ["a target with a confidence", { ...m, visual_targets: [{ ...target, score: 0.9 }] }, "$.visual_targets[0]"],
      ["too many targets", { ...m, visual_targets: Array.from({ length: 51 }, (_, i) => ({ ...target, id: `v${i + 1}` })) }, "$.visual_targets"],
      ["not an object", [], "$"],
    ];
    for (const [name, input, path] of cases) {
      const out = parseManifestV13(input);
      expect(out, name).toMatchObject({ ok: false, path });
      expect(JSON.stringify(out), name).not.toContain("Ramesh");
    }
  });

  it("holds the shared part to exactly the rules of v1.2", async () => {
    const m = await wire();
    for (const broken of [{ ...m, goal: "" }, { ...m, request: { ...m.request, user: "x" } }, { ...m, elements: [{ ...m.elements[0], text: "x" }] }, { ...m, capture: { ...m.capture, q: 90 } }]) {
      const { reveals: _r, visual_targets: _t, ...shared } = broken;
      const { mask_policy: _p, ...capture } = broken.capture;
      const old = parseManifestV12({ ...shared, capture, manifest_version: "1.2" });
      expect(old.ok).toBe(false);
      expect(parseManifestV13(broken)).toEqual(old);
    }
  });
});

describe("the body", () => {
  it("carries a v1.3 manifest with its frame, and the server's half reads it back", async () => {
    const { manifest, frame } = await built();
    const body = await buildHandoffBody(manifest, frame.bytes);
    if (!body.ok) throw new Error(body.code);
    const parsed = parseHandoffBody(body.handoff.body, body.handoff.contentType);
    expect(parsed).toMatchObject({ ok: true, manifest: { manifest_version: "1.3" } });
    expect(parsed.ok && parsed.frame).toEqual(frame.bytes);
    const alone = await buildHandoffBody(manifest, null);
    expect(alone.ok && parseHandoffBody(alone.handoff.body, alone.handoff.contentType)).toMatchObject({ ok: false });
  });

  it("falls back to v1.2 without the frame, and says nothing of what the frame showed", async () => {
    const { manifest, frame } = await built();
    const d = await decideHandoff({ config: { frameEgress: "DISABLED", productionOrigin: "https://reasoner.example.test" }, destination: "https://reasoner.example.test/v1/plan", manifest, frame, verdict: { verdict: "PASS", state: "VERIFIED", frameSha256: frame.sha256, requestId: manifest.request.id }, sent: createSentRegistry() });
    // Egress still refuses a read-back frame. Admitting one is its own decision.
    expect(d).toMatchObject({ mode: "STRUCTURE_ONLY", frameRefusal: "FRAME_NOT_ATTESTED" });
    if (d.mode !== "STRUCTURE_ONLY") return;
    const sent = parseHandoffBody(d.handoff.body, d.handoff.contentType);
    expect(sent).toMatchObject({ ok: true, frame: null, manifest: { manifest_version: "1.2", capture: { format: "none" } } });
    const text = new TextDecoder().decode(d.handoff.body);
    for (const word of ["reveals", "visual_targets", "mask_policy", "Mobile number\",\"bbox"]) expect(text).not.toContain(word);
  });

  it("leaves a v1.2 manifest exactly as it was", async () => {
    const { handoff } = await size();
    const m = buildManifestV12({ handoff, frame: null });
    if (!m.ok) throw new Error(m.code);
    expect(withoutFrame(m.manifest)).toEqual(m.manifest);
    expect(parseManifest(m.manifest)).toMatchObject({ ok: true, manifest: { manifest_version: "1.2" } });
  });
});
