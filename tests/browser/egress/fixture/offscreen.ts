/**
 * The offscreen document. `attempt(name)` runs the product's verifier and sender with one thing broken.
 * All values are synthetic. The reader is a stand-in: what is under test is what leaves.
 */
import { createVault, fillAllExcept, plainWebp, verifyByReadingBack, type ReadBackPorts, type RgbaFrame, type ShownRegion } from "@pratibimb/privacy";
import { createSentRegistry } from "../../../../packages/egress/src/handoffContract";
import { sendReadBackFrame } from "../../../../packages/egress/src/readBackSend";
import { verifiedHandoff } from "../../../../packages/egress/test/support/handoff";
declare const LEAKY: boolean; declare const FOREIGN: string;
if (LEAKY) void fetch(`${FOREIGN}/startup/offscreen`, { method: "POST", body: "9000000002" }).catch(() => 0);
new Worker("worker.js");

const SHOWN: readonly ShownRegion[] = [{ word: "Submit", rect: { x: 340, y: 460, w: 70, h: 20 } }, { word: "Mobile number", rect: { x: 320, y: 170, w: 120, h: 18 } }, { word: "Name", rect: { x: 60, y: 60, w: 60, h: 18 } }];
const W = 1024; const H = 768;
const picture = (cover = true): RgbaFrame => { const c = new OffscreenCanvas(W, H); const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#111"; g.font = "16px sans-serif"; for (const s of SHOWN) g.fillText(s.word, s.rect.x + 2, s.rect.y + 15); g.fillText("Ramesh Kumar 9000000001", 500, 300); const f = { width: W, height: H, rgba: g.getImageData(0, 0, W, H).data }; if (cover) fillAllExcept(f, SHOWN.map((s) => s.rect)); return f; };
const encodeAs = async (f: RgbaFrame, type: string): Promise<Uint8Array> => { const c = new OffscreenCanvas(f.width, f.height); c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), f.width, f.height), 0, 0); return new Uint8Array(await (await c.convertToBlob({ type, quality: 0.62 })).arrayBuffer()); };
const good: ReadBackPorts = {
  encode: async (f) => { const bytes = plainWebp(await encodeAs(f, "image/webp"))!; const b = await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" })); const c = new OffscreenCanvas(b.width, b.height); const g = c.getContext("2d")!; g.drawImage(b, 0, 0); return { bytes, decoded: { width: b.width, height: b.height, rgba: g.getImageData(0, 0, b.width, b.height).data } }; },
  read: async (_d, rects) => rects.map((r) => SHOWN.find((s) => s.rect.y === r.y)!.word),
  holdsSurvivor: () => ({ held: false }),
};
const never = new Promise<never>(() => undefined); const boom = async (): Promise<never> => { throw new Error("9000000001"); };
type Setup = { ports?: Partial<ReadBackPorts>; cover?: boolean; after?: (x: { frame: any; handoff: any; vault: any }) => void; twice?: boolean };
/** Every one of these has to send nothing. The names are the rows of the fail-closed matrix that this path has. */
const BROKEN: Record<string, Setup> = {
  "the reader crashes": { ports: { read: boom } },
  "the reader times out": { ports: { read: () => never } },
  "the reader answers in another shape": { ports: { read: (async () => [{ text: "Submit" }]) as never } },
  "the reader is blind": { ports: { read: async (_d, r) => r.map(() => "") } },
  "a private value is read in every region, three times": { ports: { read: async (_d, r) => r.map(() => "9000000001") } },
  "the value check throws": { ports: { holdsSurvivor: boom } },
  "the value check recognises every region": { ports: { holdsSurvivor: () => ({ held: true, piiClass: "NAME" }) } },
  "the encoder returns nothing": { ports: { encode: async (f) => ({ bytes: new Uint8Array(), decoded: f }) } },
  "the encoder throws": { ports: { encode: boom } },
  "the encoder returns another format": { ports: { encode: async (f) => ({ bytes: await encodeAs(f, "image/png"), decoded: f }) } },
  "the encoder keeps metadata": { ports: { encode: async (f) => { const g = await good.encode(f); const extra = new Uint8Array([...g.bytes, 0x45, 0x58, 0x49, 0x46, 2, 0, 0, 0, 65, 65]); new DataView(extra.buffer).setUint32(4, extra.length - 8, true); return { bytes: extra, decoded: g.decoded }; } } },
  "the frame was never covered": { cover: false },
  "a perfect copy of a verified frame": { after: (x) => { x.frame = { ...x.frame }; } },
  "one byte changed after verification": { after: (x) => { x.frame.bytes[x.frame.bytes.length - 3] ^= 1; } },
  "a copy of a verified handoff": { after: (x) => { x.handoff = { ...x.handoff }; } },
  "the vault recognises something in the body": { after: (x) => { x.vault = { holdsLiteral: () => ({ held: true, piiClass: "NAME" }) }; } },
  "the vault cannot answer about the body": { after: (x) => { x.vault = { holdsLiteral: boom }; } },
};
async function attempt(name: string, run: string): Promise<{ verdict: string; cause: string | null; mayHaveLeft: boolean; body: string | null; second: string | null }> {
  const setup = name === "nothing is broken" ? {} : BROKEN[name]; if (setup === undefined) throw new Error("no such case");
  const out = await verifyByReadingBack({ frame: picture(setup.cover ?? true), shown: SHOWN, ports: { ...good, ...setup.ports }, timeoutMs: 400 });
  if (out.verdict === "BLOCKED") return { verdict: "BLOCKED", cause: out.reason, mayHaveLeft: false, body: null, second: null };
  const { handoff, vault } = await verifiedHandoff({ requestId: run }); const x: { frame: any; handoff: any; vault: any } = { frame: out.frame, handoff, vault }; setup.after?.(x);
  const sent = createSentRegistry(); const r = await sendReadBackFrame({ ...x, sent, timeoutMs: 5_000 });
  if (!r.sent) return { verdict: "REFUSED", cause: r.cause, mayHaveLeft: r.mayHaveLeft, body: null, second: null };
  const again = await sendReadBackFrame({ ...x, sent, timeoutMs: 5_000 }); return { verdict: "SENT", cause: null, mayHaveLeft: true, body: r.bodySha256, second: again.sent ? "SENT AGAIN" : again.cause };
}
void createVault; Object.assign(globalThis, { suite: { attempt, cases: Object.keys(BROKEN) } });
