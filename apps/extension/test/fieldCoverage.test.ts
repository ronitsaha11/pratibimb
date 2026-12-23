/**
 * Every control that can hold a page value is read as one, and none of them is NAMED by its value.
 *
 * `textContent` is where a <textarea> keeps its initial text, a <select> every option and an editable
 * region whatever was typed. A name goes into the handoff; a value may not.
 *
 * THESE ARE TEST DOUBLES, not a browser: small nodes built to have that one property. They hold the
 * rule in place on every run. They do not show how a browser builds a page.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildElementGraph, frameId } from "@pratibimb/perception";
import { sanitize, serializeHandoff } from "@pratibimb/privacy";

import { createPagePrivacyBoundary, forgetWhenHidden, observedFieldsFromDom } from "../host-lib/page-privacy-boundary";
import { nameOf } from "../host-lib/page-surface-dom";

const ORIGIN = "http://127.0.0.1:8975";
const SECRET = "9000000002";

type Child = string | FakeElement;
interface FakeElement {
  readonly nodeType: 1;
  readonly tagName: string;
  readonly id: string;
  readonly childNodes: readonly unknown[];
  readonly textContent: string;
  readonly labels?: readonly FakeElement[];
  readonly value?: string;
  readonly selectedOptions?: readonly { readonly text: string }[];
  getAttribute(name: string): string | null;
}

const el = (tag: string, attributes: Record<string, string>, children: readonly Child[], extra: Partial<FakeElement> = {}): FakeElement => ({
  nodeType: 1,
  tagName: tag.toUpperCase(),
  id: attributes.id ?? "",
  childNodes: children.map((child) => (typeof child === "string" ? { nodeType: 3, nodeValue: child } : child)),
  textContent: children.map((child) => (typeof child === "string" ? child : child.textContent)).join(""),
  getAttribute: (name) => attributes[name] ?? null,
  ...extra,
});
const name = (element: FakeElement): string => nameOf(element as unknown as Element);

/** A document that honours the query: `#id`, `tag` and `[attribute]`, separated by commas. */
const documentOf = (all: readonly FakeElement[]): Document => {
  const matches = (e: FakeElement, q: string) => (q.startsWith("#") ? `#${e.id}` === q : q.startsWith("[") ? e.getAttribute(q.slice(1, -1)) !== null : e.tagName === q.toUpperCase());
  const root = { querySelectorAll: (query: string) => all.filter((e) => query.split(",").some((q) => matches(e, q.trim()))) } as unknown as Document;
  vi.stubGlobal("document", root);
  vi.stubGlobal("CSS", { escape: (text: string) => text });
  return root;
};

afterEach(() => vi.unstubAllGlobals());

describe("a control is never named by the value it holds", () => {
  const area = el("textarea", { id: "remarks" }, [`Call me on ${SECRET}`], { value: `Call me on ${SECRET}` });

  it.each<[string, FakeElement, string]>([
    ["an unlabelled text area", area, ""],
    ["a dropdown", el("select", { id: "city" }, [el("option", {}, ["Ludhiana"]), el("option", {}, ["Mohali"])]), ""],
    ["an editable region", el("div", { contenteditable: "true" }, [SECRET]), ""],
    ["an ARIA text box", el("div", { role: "textbox" }, [SECRET]), ""],
    ["a computed output", el("output", {}, [SECRET]), ""],
    ["a label wrapped around a text area", el("label", {}, ["Remarks ", area]), "Remarks"],
    ["a control whose label wraps it", { ...area, labels: [el("label", {}, ["Remarks ", area])] }, "Remarks"],
    ["a text area with an ARIA label", el("textarea", { "aria-label": "Remarks" }, [SECRET]), "Remarks"],
    ["a button holding an editable region", el("button", {}, ["Save ", el("span", { contenteditable: "" }, [SECRET])]), "Save"],
  ])("%s", (_, element, expected) => {
    expect(name(element)).toBe(expected);
  });

  it("still names an ordinary control by what is written on it", () => {
    expect(name(el("button", {}, [el("span", {}, ["Submit "]), "application"]))).toBe("Submit application");
    expect(name(el("a", { contenteditable: "false" }, ["Help"]))).toBe("Help");
  });
});

describe("every kind of field is read", () => {
  const fields = [
    el("input", { id: "mobile", type: "tel" }, [], { value: "9000000001", labels: [el("label", {}, ["Mobile number"])] }),
    el("textarea", { id: "remarks" }, ["old"], { value: `My number is ${SECRET}`, labels: [el("label", {}, ["Remarks"])] }),
    el("select", { id: "account" }, [], { value: "acc-1", selectedOptions: [{ text: "SBIN0001234" }], labels: [el("label", {}, ["IFSC"])] }),
    el("div", { id: "note", contenteditable: "true" }, ["PAN ABCPE1234F"]),
    el("textarea", { id: "plain" }, [], { value: "Please hurry", labels: [el("label", {}, ["Message"])] }),
  ];
  const stub = (): Document => documentOf(fields);

  it("takes the live value, and the chosen option as the person sees it", () => {
    expect(observedFieldsFromDom(ORIGIN, stub()).map((f) => [f.tag, f.value])).toEqual([
      ["input", "9000000001"],
      ["textarea", `My number is ${SECRET}`],
      ["select", "SBIN0001234"],
      ["div", "PAN ABCPE1234F"],
      ["textarea", "Please hurry"],
    ]);
  });

  it("marks free text that has a value inside it, with no reference and no value sent", async () => {
    const read = observedFieldsFromDom(ORIGIN, stub());
    const viewport = { w: 1280, h: 720, dpr: 1, zoom: 1, scrollX: 0, scrollY: 0 };
    const graph = buildElementGraph(
      read.map((f, i) => ({ selector: f.id, role: "textbox", name: f.label ?? "", rect: { x: 10, y: 10 + 40 * i, w: 200, h: 30 }, enabled: true, cssHidden: false, parentIndex: -1 })),
      { dpr: 1, zoom: 1, viewportCss: { w: 1280, h: 720 }, captureSize: { w: 1280, h: 720 }, scroll: { x: 0, y: 0 }, origin: ORIGIN },
      frameId("t")
    );
    const outcome = await sanitize(graph, "Submit the form", { sessionId: "s", requestId: "r", origin: ORIGIN, viewport, now: 1_760_000_000_000 }, { fields: read });
    if (!outcome.ok) throw new Error(outcome.refused);
    expect(outcome.handoff.redactions.map((r) => [r.targetId, r.class, r.method])).toEqual([
      ["#mobile", "PHONE", "token_reference"],
      ["#remarks", "PHONE", "masked_no_token"],
      ["#account", "IFSC", "token_reference"],
      ["#note", "PAN", "masked_no_token"],
    ]);
    for (const value of ["9000000001", SECRET, "SBIN0001234", "ABCPE1234F"]) expect(serializeHandoff(outcome.handoff)).not.toContain(value);
  });
});

describe("only a field that can be written is offered for filling", () => {
  it("says what an <input> accepts, and UNKNOWN for a text area with the same label", () => {
    const labels = [el("label", {}, ["Mobile number"])];
    const controls = [el("input", { id: "a", type: "tel" }, [], { value: "", labels }), el("textarea", { id: "b" }, [], { value: "", labels })];
    const root = documentOf(controls);
    const node = (id: string) => ({ selector: id, role: "textbox", name: "Mobile number", rect: { x: 1, y: 1, w: 9, h: 9 }, enabled: true, cssHidden: false, parentIndex: -1 });
    const graph = buildElementGraph([node("#a"), node("#b")], { dpr: 1, zoom: 1, viewportCss: { w: 100, h: 100 }, captureSize: { w: 100, h: 100 }, scroll: { x: 0, y: 0 }, origin: ORIGIN }, frameId("t"));
    const reply = createPagePrivacyBoundary({ document: root }).classify({ graph: { frameId: "t", nodes: graph.nodes }, sessionId: "s", requestId: "r", viewId: "v", origin: ORIGIN, documentId: "d", viewport: { w: 100, h: 100, dpr: 1, zoom: 1, scrollX: 0, scrollY: 0 }, now: 1_760_000_000_000 });
    if (!reply.ok || reply.kind !== "CLASSIFIED") throw new Error("not classified");
    expect(reply.classified.view.fields.map(([id, field]) => [id, field.accepts])).toEqual([["#a", "PHONE"], ["#b", "UNKNOWN"]]);
  });
});

describe("the vault is destroyed when the person leaves the tab (INV-06)", () => {
  it("forgets when the page becomes hidden, and not while it is visible", () => {
    let listener: () => void = () => undefined;
    const root = {
      visibilityState: "visible",
      addEventListener: (type: string, fn: () => void) => {
        if (type === "visibilitychange") listener = fn;
      },
    };
    let forgotten = 0;
    forgetWhenHidden({ forget: () => ((forgotten += 1), { ok: true, kind: "FORGOTTEN", refs: 0 }) }, root as unknown as Document);
    listener();
    expect(forgotten).toBe(0);
    root.visibilityState = "hidden";
    listener();
    expect(forgotten).toBe(1);
  });

  it("is wired into the content script, on the one boundary it creates", () => {
    const source = readFileSync(new URL("../host/content.ts", import.meta.url), "utf8");
    expect(source).toMatch(/const privacy = createPagePrivacyBoundary\(\);\s+forgetWhenHidden\(privacy\);/);
  });
});
