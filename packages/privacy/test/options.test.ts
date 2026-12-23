/** ADR-0021 §4: an option's text is page text, and is checked before a planner is offered it. */
import { describe, expect, it } from "vitest";
import { MAX_OPTIONS, createVault, offerOptions } from "../src/index.js";

const vault = () => { const v = createVault({ sessionId: "s", origin: "https://form.test" }); v.store({ piiClass: "NAME", value: "Gurpreet" }); return v; };
const list = (...texts: string[]) => texts.map((text) => ({ text, disabled: false }));

describe("offerOptions", () => {
  it("offers ordinary options by their own index", () => {
    expect(offerOptions(list("Punjab", "  Kerala\n ", "Assam"), vault())).toEqual({ offered: [{ index: 0, label: "Punjab" }, { index: 1, label: "Kerala" }, { index: 2, label: "Assam" }], withheld: 0 });
  });
  it("withholds what looks private or is held, keeps the others' indexes, and says only how many", () => {
    const out = offerOptions(list("Punjab", "Account of Ramesh Kumar", "90000 00002", "Gurpreet", "ramesh@example.com", "Kerala"), vault());
    expect(out).toEqual({ offered: [{ index: 0, label: "Punjab" }, { index: 5, label: "Kerala" }], withheld: 4 });
  });
  it("does not offer a disabled or an empty option, and does not count it as withheld", () => {
    expect(offerOptions([{ text: "Choose a state", disabled: true }, { text: " ", disabled: false }, { text: "Goa", disabled: false }], vault())).toEqual({ offered: [{ index: 2, label: "Goa" }], withheld: 0 });
  });
  it("offers nothing from a list too long to be a choice, and no text too long to be a label", () => {
    expect(offerOptions(list(...Array.from({ length: MAX_OPTIONS + 1 }, () => "Goa")), vault())).toEqual({ offered: [], withheld: MAX_OPTIONS + 1 });
    expect(offerOptions(list("x".repeat(81)), vault())).toEqual({ offered: [], withheld: 1 });
  });
  it("offers a two-word state and withholds a lone name", () => {
    expect(offerOptions(list("Tamil Nadu", "Ramesh", "Lakshmi Iyer", "West Bengal"), vault())).toEqual({ offered: [{ index: 0, label: "Tamil Nadu" }, { index: 3, label: "West Bengal" }], withheld: 2 });
  });
  it("KNOWN LIMIT, held here so it cannot change unseen: a name that is an ordinary word is offered", () => {
    expect(offerOptions(list("Bill"), vault()).offered).toHaveLength(1);
  });
});
