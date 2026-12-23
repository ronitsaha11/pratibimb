/** ADR-0021 §5: each new action accepted, malformed, stale, out of bounds and on the wrong element. */
import { describe, expect, it } from "vitest";
import { PHASE_2_OPERATIONS, PLAN_OPERATIONS, parsePlan, redactPlan, validatePlan, type Plan, type PlanValidationContext } from "../src/index.js";
import { REQUEST, rawPlan, scenario } from "./support/scenario.js";

const SELECT = { op: "select", target: "#mobile_confirm", option: 2 };
const SCROLL = { op: "scroll", direction: "down", viewports: 0.8 };
const CLICK = { op: "click", target: "#submit" };
const parse = (steps: unknown[], over = {}): Plan => { const p = parsePlan(rawPlan(steps, over), PHASE_2_OPERATIONS); if (!p.ok) throw new Error(p.cause); return p.plan; };
/** `#mobile_confirm` stands in for a dropdown: present, enabled, holding nothing private. */
const DROPDOWN: Partial<PlanValidationContext> = { selectable: new Map([["#mobile_confirm", new Set([0, 2])]]), scrollable: { up: false, down: true } };
const check = async (steps: unknown[], ctx: Partial<PlanValidationContext> = DROPDOWN, over = {}) => { const s = await scenario(); return validatePlan(parse(steps, over), { ...s.ctx, ...ctx }); };

describe("off by default", () => {
  it("leaves the first grammar as it was, and refuses both by name", () => {
    expect(PLAN_OPERATIONS).toEqual(["insert", "click", "done"]);
    for (const step of [SELECT, SCROLL]) expect(parsePlan(rawPlan([step]))).toEqual({ ok: false, cause: "UNSUPPORTED_OPERATION", at: 0 });
  });
  it("refuses confirm, zoom_request and wait in either grammar: a model may not approve anything", () => {
    for (const op of ["confirm", "zoom_request", "wait", "type", "execute_javascript", undefined]) for (const grammar of [PLAN_OPERATIONS, PHASE_2_OPERATIONS]) expect(parsePlan(rawPlan([{ op, target: "#submit" }]), grammar)).toMatchObject({ ok: false, cause: "UNSUPPORTED_OPERATION" });
  });
});

describe("select", () => {
  it.each([undefined, -1, 1.5, "2", "Punjab", NaN, null])("refuses the option %s: it is an index, never a text", (option) => {
    expect(parsePlan(rawPlan([{ ...SELECT, option }]), PHASE_2_OPERATIONS)).toEqual({ ok: false, cause: "SELECT_NEEDS_OPTION_INDEX", at: 0 });
  });
  it("needs a target, and drops any text sent beside the index", () => {
    expect(parsePlan(rawPlan([{ op: "select", option: 1 }]), PHASE_2_OPERATIONS)).toMatchObject({ ok: false, cause: "MALFORMED_TARGET" });
    expect(parse([{ ...SELECT, label: "Ramesh", value: "x" }]).steps).toEqual([SELECT]);
  });
  it("accepts an offered option of an offered dropdown", async () => {
    expect(await check([SELECT])).toEqual({ ok: true, steps: [{ op: "select", index: 0, target: "#mobile_confirm", option: 2 }], needsHuman: [], declaresDone: false });
  });
  it("refuses everything that was not offered", async () => {
    expect(await check([{ ...SELECT, option: 1 }])).toMatchObject({ ok: false, refusal: { cause: "OPTION_NOT_OFFERED", at: 0 } });
    expect(await check([{ ...SELECT, target: "#submit" }])).toMatchObject({ ok: false, refusal: { cause: "TARGET_NOT_SELECTABLE" } });
    expect(await check([{ ...SELECT, target: "#gone" }])).toMatchObject({ ok: false, refusal: { cause: "UNKNOWN_TARGET" } });
    expect(await check([SELECT], {})).toMatchObject({ ok: false, refusal: { cause: "TARGET_NOT_SELECTABLE" } });
    expect(await check([SELECT], { ...DROPDOWN, actionableTargets: new Set(["#submit"]) })).toMatchObject({ ok: false, refusal: { cause: "TARGET_NOT_ACTIONABLE" } });
  });
  it("does not overwrite a private choice", async () => {
    expect(await check([SELECT], { ...DROPDOWN, redactedTargets: new Set(["#mobile_confirm"]) })).toMatchObject({ ok: false, refusal: { cause: "TARGET_HOLDS_PRIVATE_VALUE" } });
  });
  it("is the turn's one action, because choosing a state can replace the districts", async () => {
    for (const steps of [[SELECT, CLICK], [CLICK, SELECT], [SELECT, { ...SELECT, target: "#mobile" }]]) expect(await check(steps)).toMatchObject({ ok: false, refusal: { cause: "MORE_THAN_ONE_ACTION", at: 1 } });
  });
  it("is refused against a page the client has replaced", async () => {
    expect(await check([SELECT], DROPDOWN, { provenance: { requestId: REQUEST, sessionId: "plan-session-1", viewId: "another-view" } })).toMatchObject({ ok: false, refusal: { cause: "STALE_VIEW" } });
  });
});

describe("scroll", () => {
  it.each([{ direction: "left" }, { direction: undefined }, { viewports: 0 }, { viewports: 1.01 }, { viewports: -0.5 }, { viewports: "1" }, { viewports: NaN }, { viewports: Infinity }, { viewports: undefined }])("refuses %j", (over) => {
    expect(parsePlan(rawPlan([{ ...SCROLL, ...over }]), PHASE_2_OPERATIONS)).toEqual({ ok: false, cause: "SCROLL_MALFORMED", at: 0 });
  });
  it("names no element and stands alone: what follows was planned on a page that has moved", () => {
    expect(parsePlan(rawPlan([{ ...SCROLL, target: "#submit" }]), PHASE_2_OPERATIONS)).toMatchObject({ cause: "SCROLL_TAKES_NO_TARGET" });
    expect(parsePlan(rawPlan([SCROLL, CLICK]), PHASE_2_OPERATIONS)).toMatchObject({ cause: "SCROLL_NOT_ALONE", at: 0 });
    expect(parsePlan(rawPlan([CLICK, SCROLL]), PHASE_2_OPERATIONS)).toMatchObject({ cause: "SCROLL_NOT_ALONE", at: 1 });
  });
  it("is accepted only the way the page can move", async () => {
    expect(await check([SCROLL])).toMatchObject({ ok: true, steps: [{ op: "scroll", direction: "down", viewports: 0.8 }] });
    expect(await check([{ ...SCROLL, direction: "up" }])).toMatchObject({ ok: false, refusal: { cause: "NOTHING_TO_SCROLL" } });
    expect(await check([SCROLL], {})).toMatchObject({ ok: false, refusal: { cause: "NOTHING_TO_SCROLL" } });
  });
});

it("shows both as they are: an index, a direction and a distance hold no text", async () => {
  const s = await scenario();
  expect(redactPlan(parse([SELECT]), s.ctx.vault).steps).toEqual([SELECT]);
  expect(redactPlan(parse([SCROLL]), s.ctx.vault).steps).toEqual([SCROLL]);
});
