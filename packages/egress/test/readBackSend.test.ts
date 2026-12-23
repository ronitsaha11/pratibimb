/** The sender for a verified frame. What it lets out in a real browser is `tests/browser/egress`. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fillAllExcept, verifyByReadingBack, type ReadBackFrame } from "@pratibimb/privacy";
import * as egress from "../src/index.js";
import { createSentRegistry, parseHandoffBody } from "../src/index.js";
import { VISION_PLANNER_URL, sendReadBackFrame } from "../src/readBackSend.js";
import { verifiedHandoff } from "./support/handoff.js";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const files = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((n) => { const p = `${dir}/${n}`; return statSync(join(ROOT, p)).isDirectory() ? (n === "node_modules" || n === "dist" ? [] : files(p)) : p.endsWith(".ts") ? [p] : []; });
const code = (path: string): string => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
const PRODUCT = [...files("apps/extension/host"), ...files("apps/extension/host-lib"), ...readdirSync(join(ROOT, "packages")).flatMap((p) => files(`packages/${p}/src`))];

const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const ascii = (s: string) => [...new TextEncoder().encode(s)];
const webp = (w: number, h: number) => { const vp8 = [0, 0, 0, 0x9d, 0x01, 0x2a, w & 0xff, (w >> 8) & 0x3f, h & 0xff, (h >> 8) & 0x3f]; const body = [...ascii("WEBP"), ...ascii("VP8 "), ...le32(vp8.length), ...vp8]; return Uint8Array.from([...ascii("RIFF"), ...le32(body.length), ...body]); };
async function frame(w = 1024, h = 768, inside = webp(w, h)): Promise<ReadBackFrame> {
  const shown = [{ word: "Submit" as const, rect: { x: 20, y: 20, w: 60, h: 16 } }];
  const f = { width: w, height: h, rgba: new Uint8ClampedArray(w * h * 4).fill(255) }; fillAllExcept(f, shown.map((s) => s.rect));
  const out = await verifyByReadingBack({ frame: f, shown, ports: { encode: async (x) => ({ bytes: inside, decoded: { ...x, rgba: x.rgba.slice() } }), read: async () => ["Submit"], holdsSurvivor: () => ({ held: false }) } });
  if (out.verdict !== "VERIFIED") throw new Error(out.reason);
  return out.frame;
}
const network = (reply: () => Promise<Response>) => { const calls: [string, RequestInit][] = []; vi.stubGlobal("fetch", (url: string, init: RequestInit) => { calls.push([url, init]); return reply(); }); return calls; };
const ok = async () => new Response('{"steps":[]}', { status: 200 });
afterEach(() => vi.unstubAllGlobals());

describe("sendReadBackFrame", () => {
  it("sends the verified frame and the verified handoff, once, to the one address", async () => {
    const calls = network(ok); const f = await frame(); const { handoff, vault } = await verifiedHandoff(); const sent = createSentRegistry();
    const out = await sendReadBackFrame({ handoff, frame: f, vault, sent });
    expect(out).toMatchObject({ sent: true, frameSha256: f.sha256, status: 200, reply: '{"steps":[]}' });
    expect(calls).toHaveLength(1);
    const [url, init] = calls[0]!; const headers = init.headers as Record<string, string>;
    expect(url).toBe(VISION_PLANNER_URL);
    expect(init).toMatchObject({ method: "POST", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
    const body = parseHandoffBody(init.body as unknown as Uint8Array, headers["content-type"]!);
    expect(body.ok && body.frame).toEqual(f.bytes);
    expect(out.sent && headers["x-pratibimb-payload-sha256"]).toBe(out.sent && out.bodySha256);
    expect(await sendReadBackFrame({ handoff, frame: f, vault, sent })).toEqual({ sent: false, cause: "ALREADY_SENT", mayHaveLeft: false });
    expect(calls).toHaveLength(1);
  });

  it("refuses before the network, and says what", async () => {
    const calls = network(ok); const f = await frame(); const { handoff, vault } = await verifiedHandoff(); const good = { handoff, frame: f, vault, sent: createSentRegistry() };
    const changed = await frame(); (changed.bytes as Uint8Array)[25] = 99;
    for (const [cause, over] of [["FRAME_NOT_READ_BACK", { frame: { ...f } }], ["HANDOFF_NOT_VERIFIED", { handoff: { ...handoff } }], ["FRAME_CHANGED", { frame: changed }], ["FRAME_NOT_A_PLAIN_WEBP", { frame: await frame(1024, 768, webp(10, 10)) }], ["MANIFEST_REFUSED", { frame: await frame(640, 480) }], ["VAULT_VALUE_IN_BODY", { vault: { holdsLiteral: () => ({ held: true as const, piiClass: "NAME" as const }) } }], ["VALUE_CHECK_FAILED", { vault: { holdsLiteral: () => { throw new Error("9000000001"); } } }]] as const) expect(await sendReadBackFrame({ ...good, ...over } as never), cause).toEqual({ sent: false, cause, mayHaveLeft: false });
    expect(calls).toEqual([]);
  });

  it("says that it cannot know when the request itself failed, and does not try again", async () => {
    const calls = network(async () => { throw new Error("9000000001"); }); const { handoff, vault } = await verifiedHandoff(); const sent = createSentRegistry(); const f = await frame();
    expect(await sendReadBackFrame({ handoff, frame: f, vault, sent })).toEqual({ sent: false, cause: "TRANSPORT_FAILED", mayHaveLeft: true });
    expect(await sendReadBackFrame({ handoff, frame: f, vault, sent })).toMatchObject({ cause: "ALREADY_SENT" });
    expect(calls).toHaveLength(1);
  });
});

describe("where it may be used", () => {
  it("names the planner's own address", () => {
    const { endpoint } = JSON.parse(read("services/vision-planner/pin.json")) as { endpoint: { host: string; port: number } };
    const path = /^PLAN_PATH = "([^"]+)"/m.exec(read("services/vision-planner/planner/app.py"))?.[1];
    expect(VISION_PLANNER_URL).toBe(`http://${endpoint.host}:${endpoint.port}${path}`);
  });
  it("is not exported, and no product source imports it", () => {
    expect(Object.keys(egress)).not.toContain("sendReadBackFrame");
    expect(PRODUCT.length).toBeGreaterThan(60);
    expect(PRODUCT.filter((f) => !f.endsWith("egress/src/readBackSend.ts") && /readBackSend|VISION_PLANNER_URL/.test(code(f)))).toEqual([]);
  });
  it("F-M13-1: no product source opens a page or navigates one, which no content policy can stop", () => {
    const opens = /window\.open|\btabs\.(?:create|update|duplicate)\b|\bwindows\.create\b|\blocation\.(?:assign|replace)\b|\blocation(?:\.href)?\s*=[^=]|createElement\(\s*["'](?:a|form|iframe|object|embed)["']|\.submit\(\)|openOptionsPage|launchWebAuthFlow|\bdownloads\.download\b/;
    expect(opens.test('chrome.tabs.create({ url })') && opens.test('location.href = x') && !opens.test("location.href === x")).toBe(true);
    expect(PRODUCT.filter((f) => opens.test(code(f)))).toEqual([]);
  });
});
