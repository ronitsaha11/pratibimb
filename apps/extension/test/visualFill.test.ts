/** ADR-0017 §4: who may ask for a value to be filled, in which words, and in which form a date is written. The fields are a browser run. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isFillAsk } from "../visual/contract";
import { writtenAs } from "../visual/fill";
import { visualWorker } from "../visual/worker";

const ROOT = "chrome-extension://id/";
const from = { panel: { id: "id", url: `${ROOT}sidepanel.html` }, offscreen: { id: "id", url: `${ROOT}offscreen.html` }, page: { id: "id", url: "http://127.0.0.1:1/", origin: "http://127.0.0.1:1", frameId: 0, documentId: "doc", tab: { id: 7 } }, stranger: { id: "other", url: `${ROOT}sidepanel.html` } } as unknown as Record<string, chrome.runtime.MessageSender>;
const offer = "12345678-1234-1234-1234-123456789abc";
afterEach(() => vi.unstubAllGlobals());

describe("a request to fill", () => {
  it("names an offer and one of its fields, and has no room for a value or a place", () => {
    for (const ask of [{ op: "OFFER" }, { op: "FILL", offer, id: "f1" }, { op: "COMPARED", id: "w12", matches: false }]) expect(isFillAsk(ask), JSON.stringify(ask)).toBe(true);
    for (const ask of [null, {}, { op: "OFFER", value: "x" }, { op: "FILL", offer, id: "#m" }, { op: "FILL", offer, id: "f1", value: "9000000002" }, { op: "FILL", offer: "x", id: "f1" }, { op: "FILL", id: "f1" }, { op: "COMPARED", id: "f1", matches: true }, { op: "COMPARED", id: "w1" }, { op: "SUBMIT" }]) expect(isFillAsk(ask), JSON.stringify(ask)).toBe(false);
  });
  it("comes from the side panel, and reaches the document that is in front now", async () => {
    const sent: unknown[][] = [];
    vi.stubGlobal("chrome", { runtime: { id: "id", getURL: (p: string) => ROOT + p }, tabCapture: {}, tabs: { query: async () => [{ id: 7 }], sendMessage: async (...a: unknown[]) => { sent.push(a); if ((a[1] as { body: { step: string } }).body.step === "WHO") worker.serve({ kind: "VISUAL_HERE" }, from["page"]!, () => undefined); return { ok: true }; }, onUpdated: { addListener: () => 0 }, onRemoved: { addListener: () => 0 } } });
    const worker = visualWorker({ ensureOffscreen: async () => 1 });
    const say = (ask: unknown, sender: chrome.runtime.MessageSender): Promise<unknown> => new Promise((ok) => void worker.serve({ kind: "VISUAL_FILL_REQUEST", ask }, sender, ok));
    for (const s of ["page", "offscreen", "stranger"]) expect(await say({ op: "FILL", offer, id: "f1" }, from[s]!), s).toEqual({ ok: false, refused: "SENDER_NOT_ACCEPTED" });
    expect(await say({ op: "FILL", offer, id: "nonsense" }, from["panel"]!)).toEqual({ ok: false, refused: "BAD_REQUEST" });
    expect(sent).toEqual([]);
    await say({ op: "FILL", offer, id: "f1" }, from["panel"]!);
    expect(sent.at(-1)).toEqual([7, { kind: "VISUAL", body: { step: "FILL", ask: { op: "FILL", offer, id: "f1" } } }, { documentId: "doc" }]);
  });
});

describe("a date", () => {
  it("is written the way its field wants it, and every other value as it is", () => {
    expect(writtenAs("DOB", "1998-04-12", { type: "text", placeholder: "" })).toBe("12/04/1998");
    expect(writtenAs("DOB", "1998-04-12", { type: "text", placeholder: "DD/MM/YYYY" })).toBe("12/04/1998");
    for (const field of [{ type: "date", placeholder: "" }, { type: "text", placeholder: "YYYY-MM-DD" }]) expect(writtenAs("DOB", "1998-04-12", field)).toBe("1998-04-12");
    expect(writtenAs("PHONE", "9000000002", { type: "text", placeholder: "" })).toBe("9000000002");
  });
});
