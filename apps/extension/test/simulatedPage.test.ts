/**
 * The simulated page's fields can be named by the product's own naming rule.
 *
 * `simulatedExtension.ts` fakes the elements the privacy boundary reads. If a fake lacks something the
 * real reader walks, `classify` throws, the boundary answers with a refusal, and every task in the rig
 * stops at SANITIZE: dozens of failures that say nothing about the cause. This says it in one place.
 */
import { describe, expect, it } from "vitest";

import { nameOf } from "../host-lib/page-surface-dom";
import { fakeInput, registrationPage } from "./support/simulatedExtension";

describe("the simulated page's fields, as the product reads them", () => {
  const { inputs } = registrationPage();

  it.each(inputs)("#$id is named by its label", (spec) => {
    expect(nameOf(fakeInput(spec) as unknown as Element)).toBe(spec.label);
  });

  it.each(inputs)("#$id's label holds its text in one text node, and the two readings agree", (spec) => {
    const [label] = fakeInput(spec).labels;
    expect(label?.childNodes).toEqual([{ nodeType: 3, nodeValue: spec.label }]);
    expect(label?.textContent).toBe(spec.label);
  });

  it("a field without a label is not named by the value it holds", () => {
    const unlabelled = fakeInput({ id: "x", value: "9000000001", type: "tel", label: "" });
    expect(nameOf(unlabelled as unknown as Element)).toBe("");
  });
});
