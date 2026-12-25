/** ADR-0020 §2.4 steps 4 to 6: one approved click through the gate, against the real page agent over a page of one button. */
import { describe, expect, it } from "vitest";
import { createPageAgent, type PageAgent, type PageRequest } from "@pratibimb/extension-transport";
import { clickOnce } from "../visual/click";
import type { Expectation, FromPage, ToPage } from "../visual/contract";
import { cropOf, goneAfter, looksTheSame, type VisualTarget } from "../visual/targets";

const BOX = { x: 20, y: 20, w: 100, h: 40 };
const target: VisualTarget = { id: "v1", label: "Submit", source: "label", rect: { x: 40, y: 30, w: 60, h: 20 } };
const page = { tabId: 7, frameId: 0, documentId: "doc" };

function world(over: { name?: string; enabled?: boolean; gone?: boolean; top?: string; onFire?: () => void } = {}) {
  const state = { name: "Submit", enabled: true, gone: false, top: "#target", clicks: [] as { x: number; y: number }[], ops: [] as string[], change: () => undefined as void, ...over };
  const agent: PageAgent = createPageAgent<string>({
    now: () => 1, viewport: () => ({ w: 800, h: 600, dpr: 1, scrollX: 0, scrollY: 0 }), elementAt: () => state.top,
    describe: (e) => ({ selector: e, role: e === "#target" ? "button" : "generic", name: e === "#target" ? state.name : "", box: BOX }),
    measure: () => ({ measurements: state.gone ? [] : [{ selector: "#target", role: "button", name: state.name, rect: BOX, enabled: state.enabled, cssHidden: false, parentIndex: -1 }], focus: { state: "UNESTABLISHED" } }),
    visualRegions: () => [],
    prepareClick: (_e, point) => ({ coordinatesExact: Number.isInteger(point.x) && Number.isInteger(point.y), fire: () => { state.clicks.push(point); state.enabled = false; over.onFire?.(); } }),
    watchStructure: (f) => { state.change = () => f({ nodes: true, attributes: false, text: false, resized: false }); return () => undefined; },
  });
  const click = (expect: Expectation = "UNAVAILABLE", before: (op: PageRequest["op"]) => FromPage | void = () => undefined, t = target) =>
    clickOnce({ page, look: "look", target: t, expect, ask: async (m: ToPage): Promise<FromPage> => {
      if (m.step !== "HAND") throw new Error("only the hand is asked");
      state.ops.push(m.body.op);
      return before(m.body.op) ?? { ok: true, step: "HAND", origin: "http://127.0.0.1:8080", reply: agent.handle(m.body) };
    } });
  return { state, click };
}

describe("one click", () => {
  it("lands once, in the middle of the word, and is confirmed only by the page's own state", async () => {
    const w = world();
    expect(await w.click()).toEqual({ label: "Submit", sent: true, result: "CONFIRMED" });
    expect(w.state.clicks).toEqual([{ x: 70, y: 40 }]);
    const deaf = world({ onFire: () => { deaf.state.enabled = true; } });
    expect(await deaf.click()).toEqual({ label: "Submit", sent: true, result: "NOT_CONFIRMED" });
  });
  it("goes to a whole pixel, and a page that refuses before it sends anything means no click", async () => {
    const w = world();
    expect(await w.click("UNAVAILABLE", () => undefined, { ...target, rect: { x: 41, y: 31, w: 59, h: 19 } })).toMatchObject({ sent: true });
    expect(w.state.clicks).toEqual([{ x: 70, y: 40 }]);
    const no = world();
    expect(await no.click("UNAVAILABLE", (op) => { if (op === "DISPATCH") no.state.top = null as never; })).toEqual({ label: "Submit", sent: false, refused: "NOTHING_AT_POINT" });
    expect(no.state.clicks).toEqual([]);
  });
  it("whose result only a picture shows is never confirmed here, and the page is not asked", async () => {
    const w = world();
    expect(await w.click("GONE")).toEqual({ label: "Submit", sent: true, result: "LOOK_AGAIN" });
    expect(w.state.ops).toEqual(["OBSERVE", "STRUCTURE", "HIT_TEST", "DISPATCH"]);
  });
  it.each([
    ["the page changed before it was read", "PAGE_CHANGED", (w: ReturnType<typeof world>, op: string) => { if (op === "OBSERVE") w.state.change(); }],
    ["the page changed after it was read", "OBSERVATION_STALE", (w: ReturnType<typeof world>, op: string) => { if (op === "STRUCTURE") w.state.change(); }],
    ["something else is on top", "DIFFERENT_ELEMENT", (w: ReturnType<typeof world>, op: string) => { if (op === "HIT_TEST") w.state.top = "#other"; }],
    ["it says something else now", "ANOTHER_ELEMENT", (w: ReturnType<typeof world>, op: string) => { if (op === "OBSERVE") w.state.name = ""; }],
    ["it is unavailable", "NOT_ENABLED", (w: ReturnType<typeof world>, op: string) => { if (op === "OBSERVE") w.state.enabled = false; }],
    ["it is not there", "ANOTHER_ELEMENT", (w: ReturnType<typeof world>, op: string) => { if (op === "OBSERVE") w.state.gone = true; }],
  ])("is not made when %s", async (_what, refused, change) => {
    const w = world();
    expect(await w.click("UNAVAILABLE", (op) => change(w, op))).toEqual({ label: "Submit", sent: false, refused });
    expect(w.state.clicks).toEqual([]);
  });
  it("is not made outside the element, or when the page has approved nothing", async () => {
    const w = world();
    expect(await w.click("UNAVAILABLE", () => undefined, { ...target, rect: { x: 300, y: 300, w: 10, h: 10 } })).toMatchObject({ sent: false, refused: "POINT_OUTSIDE_TARGET" });
    expect(await w.click("UNAVAILABLE", () => ({ ok: false, refused: "NOTHING_APPROVED" }))).toEqual({ label: "Submit", sent: false, refused: "PAGE_DID_NOT_ANSWER" });
    expect(w.state.clicks).toEqual([]);
  });
  it("without an answer is neither made nor not made, and is not repeated", async () => {
    const w = world();
    expect(await w.click("UNAVAILABLE", (op) => { if (op === "DISPATCH") throw new Error("gone"); })).toEqual({ label: "Submit", sent: "UNKNOWN", result: "UNKNOWN" });
    expect(w.state.ops.filter((o) => o === "DISPATCH")).toHaveLength(1);
  });
});

describe("the word's own pixels", () => {
  const frame = { width: 6, height: 4, rgba: new Uint8ClampedArray(96).fill(100) };
  const r = { x: 1, y: 1, w: 3, h: 2 };
  const changed = (at: number, by: number) => { const rgba = frame.rgba.slice(); rgba[at] = 100 + by; return { ...frame, rgba }; };
  const inside = (1 * 6 + 2) * 4 + 1;
  it("may be off by a little noise, and not by one pixel", () => {
    const was = cropOf(frame, r);
    expect([looksTheSame(was, frame, r), looksTheSame(was, changed(inside, 48), r), looksTheSame(was, changed(inside, 49), r)]).toEqual([true, true, false]);
    // What is beside the word is not the word.
    expect(looksTheSame(was, changed(0, 150), r)).toBe(true);
    expect([looksTheSame(was, frame, { ...r, x: 4 }), looksTheSame(was, frame, { ...r, w: 2 })]).toEqual([false, false]);
  });
});

describe("is it gone", () => {
  const view = { w: 800, h: 600, dpr: 1, scrollX: 0, scrollY: 0 };
  const was = { target: { ...target, source: "drawn" as const }, documentId: "doc", view };
  const now = { documentId: "doc", view, targets: [] as VisualTarget[], drawings: 1 as number | string };
  it("only when a picture that could show it does not", () => {
    expect(goneAfter(was, now)).toBe("CONFIRMED");
    expect(goneAfter(was, { ...now, targets: [{ ...was.target, id: "v4" }] })).toBe("NOT_CONFIRMED");
    // It is somewhere else now. That is not gone.
    expect(goneAfter(was, { ...now, targets: [{ ...was.target, rect: { x: 300, y: 30, w: 60, h: 20 } }] })).toBe("NOT_CONFIRMED");
  });
  it("is unknown for another page, another view, or a drawing that was not read", () => {
    for (const other of [{ documentId: "other" }, { view: { ...view, scrollY: 40 } }, { view: { ...view, w: 700 } }, { drawings: 0 }, { drawings: "DETECTOR_TIMEOUT" }]) expect(goneAfter(was, { ...now, ...other }), JSON.stringify(other)).toBe("UNKNOWN");
  });
});
