/** ADR-0017 §2.3: what counts as a value of a card, and who may ask for one. Reading the pixels is a browser run. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { agree, cardValue, isCardEntry, readCardLines, type CardLine } from "../visual/card";
import { visualRealm } from "../visual/realm";
import { visualWorker } from "../visual/worker";

/** Lines at (column, row), or one below the other. */
const at = (text: string, col: number, row: number, picture = 0): CardLine => ({ text, picture, rect: { x: 20 + col * 160, y: 20 + row * 34, w: 10 * text.length, h: 20 } });
const card = (...texts: string[]) => readCardLines(texts.map((t, i) => at(t, 0, i)));
const values = (r: ReturnType<typeof readCardLines>) => Object.fromEntries(r.entries.map((e) => [e.piiClass, e.value]));

describe("a card's lines", () => {
  it("on their own rows, beside their labels, and below them", () => {
    const want = { NAME: "Ramesh Kumar", DOB: "1998-04-12", PHONE: "9000000002" };
    expect(values(card("Name: Ramesh Kumar", "DOB: 12/04/1998", "Mobile: +91 90000 00002"))).toEqual(want);
    expect(values(readCardLines([at("Name", 0, 0), at(": Ramesh Kumar", 1, 0), at("Date of Birth", 0, 1), at(": 12-04-1998", 1, 1), at("Mobile No.", 0, 2), at("9000000002", 1, 2)]))).toEqual(want);
    expect(values(card("Name", "RAMESH KUMAR", "Date of Birth", "12/04/1998"))).toEqual({ NAME: "RAMESH KUMAR", DOB: "1998-04-12" });
  });
  it("without a label only when a number proves itself", () => {
    expect(values(card("9999 4105 7058", "ABCPE1234F"))).toEqual({ AADHAAR: "999941057058", PAN: "ABCPE1234F" });
    expect(card("9999 4105 7059", "ABCDE1234F", "9000000002", "12/04/1998", "Ramesh Kumar").entries).toEqual([]);
  });
  it.each([
    ["another person", ["Father's Name: Suresh Kumar", "Mother's Name", "Sita Devi", "S/O Suresh Kumar"]],
    ["another date", ["Issued on: 03/02/2015", "Valid till 03/02/2035"]],
    ["another number", ["Order No. 9000000002", "Enrolment No. 1234/56789", "Ref 999941057058"]],
    ["a heading", ["Name: GOVERNMENT OF INDIA", "Name: Address"]],
  ])("never take %s for the holder's", (_what, lines) => {
    expect(card(...(lines as string[])).entries).toEqual([]);
  });
  it("that are not certain are named by their class, and not kept", () => {
    // O for 0, a day that does not exist, a wrong check digit, two words read as one.
    expect(card("PAN: ABCPE12O4F", "DOB: 31/02/1998", "Aadhaar No: 9999 4105 7059", "Name: RameshKumar")).toEqual({ entries: [], unsure: ["NAME", "DOB", "AADHAAR", "PAN"], paymentCards: 0 });
    expect(card("Name: Ramesh Kumar", "Name: Suresh Kumar")).toMatchObject({ entries: [], unsure: ["NAME"] });
  });
  it("speak only for their own picture", () => {
    expect(readCardLines([at("Name", 0, 0, 0), at("Ramesh Kumar", 1, 0, 1)])).toMatchObject({ entries: [], unsure: ["NAME"] });
  });
  it("never give a payment card or a code, and count the card", () => {
    expect(card("Card 4111 1111 1111 1111", "OTP: 482913")).toEqual({ entries: [], unsure: [], paymentCards: 1 });
  });
});

describe("two readings", () => {
  it("keep only what both say in the same words", () => {
    const a = card("Name: Ramesh Kumar", "Mobile: 9000000002");
    expect(agree(a, a).entries).toEqual(a.entries);
    expect(agree(a, card("Name: Ramesh Kumar", "Mobile: 9000000003"))).toMatchObject({ entries: [{ piiClass: "NAME", value: "Ramesh Kumar" }], unsure: ["PHONE"] });
    expect(agree(a, card("Name: Ramesh Kumar"))).toMatchObject({ unsure: ["PHONE"] });
  });
});

describe("an entry", () => {
  it("is one value in its stored form, and nothing beside it", () => {
    expect(isCardEntry({ piiClass: "DOB", value: "1998-04-12" })).toBe(true);
    for (const e of [null, {}, { piiClass: "DOB", value: "12/04/1998" }, { piiClass: "OTP", value: "482913" }, { piiClass: "CARD", value: "4111111111111111" }, { piiClass: "PHONE", value: "90000 00002" }, { piiClass: "NAME", value: "Ramesh Kumar", box: 1 }]) expect(isCardEntry(e), JSON.stringify(e)).toBe(false);
    expect(cardValue("PHONE", "call 9000000002")).toBeNull();
  });
});

describe("who may ask", () => {
  const ROOT = "chrome-extension://id/";
  const from = { panel: { id: "id", url: `${ROOT}sidepanel.html` }, offscreen: { id: "id", url: `${ROOT}offscreen.html` }, worker: { id: "id", url: `${ROOT}background.js` }, page: { id: "id", url: "http://127.0.0.1:1/", origin: "http://127.0.0.1:1", frameId: 0, documentId: "doc", tab: { id: 7 } } } as unknown as Record<string, chrome.runtime.MessageSender>;
  const ask = (part: { serve: (m: unknown, s: chrome.runtime.MessageSender, r: (x: unknown) => void) => boolean }, message: unknown, sender: chrome.runtime.MessageSender): Promise<unknown> => new Promise((ok) => { if (!part.serve(message, sender, ok)) ok("NOT_MINE"); });
  afterEach(() => vi.unstubAllGlobals());
  const start = () => {
    const sent: unknown[] = [];
    vi.stubGlobal("chrome", { runtime: { id: "id", getURL: (p: string) => ROOT + p, sendMessage: async (m: unknown) => void sent.push(m) }, tabCapture: { getMediaStreamId: async () => "h" }, tabs: { query: async () => [{ id: 7 }], sendMessage: async (...a: unknown[]) => void sent.push(a), onUpdated: { addListener: () => 0 }, onRemoved: { addListener: () => 0 } } });
    return { sent, worker: visualWorker({ ensureOffscreen: async () => 1 }) };
  };
  it("only the side panel, to read, to ask what is kept, and to forget", async () => {
    const { sent, worker } = start();
    for (const s of ["page", "offscreen"]) for (const m of [{ kind: "VISUAL_LOOK_REQUEST", read: true }, { kind: "VISUAL_CARD_REQUEST" }, { kind: "VISUAL_CARD_REQUEST", forget: true }]) expect(await ask(worker, m, from[s]!), s).toMatchObject({ refused: "SENDER_NOT_ACCEPTED" });
    expect(sent).toEqual([]);
  });
  it("not for a card and a click in one press", async () => {
    const { sent, worker } = start(); const approve = { look: "12345678-1234-1234-1234-123456789abc", id: "v1" };
    for (const m of [{ read: true, approve }, { read: "yes" }, { read: false }]) expect(await ask(worker, { kind: "VISUAL_LOOK_REQUEST", ...m }, from["panel"]!)).toEqual({ looked: false, refused: "BAD_REQUEST" });
    expect(sent).toEqual([]);
  });
  it("and nobody collects values that were not armed", async () => {
    start(); const realm = visualRealm();
    for (const s of ["page", "panel", "worker"]) expect(await ask(realm, { kind: "VISUAL_COLLECT", look: "l/store", nonce: "n" }, from[s]!), s).toEqual({ released: false });
  });
});
