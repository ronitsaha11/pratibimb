/**
 * D2 over text: a value inside a longer string.
 *
 * Every value here is synthetic. The corpus test generates its own from a fixed seed and states its
 * denominators, because "it caught them all" means nothing without "all of how many".
 */
import { describe, expect, it } from "vitest";
import { buildElementGraph, frameId, type DomMeasurement } from "@pratibimb/perception";
import {
  checkLiteral,
  classifyText,
  classifyValue,
  containsSecret,
  createVault,
  findPii,
  sanitize,
  scrubGoal,
  scrubText,
  serializeHandoff,
  verhoeffValid,
  type PiiClass,
} from "../src/index.js";
import { DEMO, GOAL, ORIGIN, TODAY, VIEWPORT, demoContext, demoFields, demoGraph } from "./support/demoFixture.js";

const found = (text: string): readonly (readonly [PiiClass, string])[] =>
  findPii(text, TODAY).map((span) => [span.piiClass, text.slice(span.start, span.end)] as const);

describe("numbers inside text", () => {
  it.each([
    ["Call 9000000002", "9000000002"],
    ["Mobile: +91 90000 00002", "+91 90000 00002"],
    ["ph:9000000002.", "9000000002"],
    ["Tel9000000002", "9000000002"],
    ["(+91) 90000-00002", "+91) 90000-00002"],
    ["call 90000\u00a000002 now", "90000\u00a000002"],
    ["90000\u200b00002", "90000\u200b00002"],
    ["9000.000.002", "9000.000.002"],
    ["फ़ोन ९००००००००२", "९००००००००२"],
  ])("finds a phone number in %j", (text, value) => {
    expect(found(text)).toEqual([["PHONE", value]]);
  });

  it.each([
    ["Aadhaar 2345 6789 0124", "2345 6789 0124"],
    ["UID:2345-6789-0124 (verified)", "2345-6789-0124"],
    ["No.234567890124", "234567890124"],
  ])("finds an Aadhaar number in %j", (text, value) => {
    expect(found(text)).toEqual([["AADHAAR", value]]);
  });

  it("finds two values in one string, each with its own class", () => {
    expect(found("9000000002 / 2345 6789 0124")).toEqual([["PHONE", "9000000002"], ["AADHAAR", "2345 6789 0124"]]);
  });

  it("covers both of two values that share digits, and keeps the more protective class", () => {
    // 90000 23456 is a mobile; 23456 7890124 is an Aadhaar number. Neither may be left half covered.
    expect(found("90000 23456 7890124")).toEqual([["AADHAAR", "90000 23456 7890124"]]);
    expect(scrubText("ID 90000 23456 7890124.", TODAY).text).toBe("ID ⟨redacted:AADHAAR⟩.");
  });

  it.each([
    "Order 234567890123", // Aadhaar-shaped, checksum fails
    "Ref 19000000002", // eleven digits: the phone number inside is not cut out
    "Tracking 90000000021234567", // seventeen digits
    "Helpline 1800 123 456", // toll-free
    "5000000002 items", // not a mobile range
    "Page 3 of 12, 2024-25",
    "Rs 6,50,00,000.00", // commas are not separators
    "Step 1 2 3 4 5",
    "Submit application",
    "",
  ])("finds nothing in %j", (text) => {
    expect(found(text)).toEqual([]);
  });
});

describe("dates of birth inside text", () => {
  it.each([
    ["DOB: 1998-04-12", "1998-04-12"],
    ["Date of birth 12/04/1998", "12/04/1998"],
    ["D.O.B. 12-04-1998", "12-04-1998"],
    ["born on 12 April 1998", "12 April 1998"],
  ])("finds one in %j", (text, value) => {
    expect(found(text)).toEqual([["DOB", value]]);
  });

  it.each(["Due on 2026-01-05", "Issued 12/04/1998", "DOB: 31/02/1998", "DOB: 12/04/2031", "Date of birth"])("does not in %j", (text) => {
    expect(found(text)).toEqual([]);
  });
});

describe("names inside text — a stopgap", () => {
  it.each([
    ["Signed in as Ramesh Kumar", "Ramesh Kumar"],
    ["Welcome back, Ramesh", "Ramesh"],
    ["Hello RAMESH KUMAR", "RAMESH KUMAR"],
    ["Account of Smt. Sita D. Rao", "Smt. Sita D. Rao"],
    ["Applicant name: Ramesh Kumar", "Ramesh Kumar"],
  ])("finds one in %j", (text, value) => {
    expect(found(text)).toEqual([["NAME", value]]);
  });

  it.each(["Welcome to Seva Portal", "Dear Customer", "Full name", "Name", "Hello there", "Signed in as admin", "Sign in"])("does not in %j", (text) => {
    expect(found(text)).toEqual([]);
  });

  it("STILL MISSES these, which is why the name leak stays open until D3", () => {
    for (const text of ["Transfer to Ramesh Kumar now", "signed in as ramesh kumar", "नमस्ते रमेश"]) expect(classifyText(text, TODAY)).toBe("UNKNOWN");
  });
});

describe("scrubbing", () => {
  it("removes the value and keeps the words around it", () => {
    expect(scrubText("Call 9000000002", TODAY)).toEqual({ text: "Call ⟨redacted:PHONE⟩", piiClass: "PHONE" });
    expect(scrubText("Submit application", TODAY)).toEqual({ text: "Submit application", piiClass: "UNKNOWN" });
  });

  it("still replaces a string that is nothing but a value, exactly as before", () => {
    expect(scrubText(DEMO.name, TODAY).text).toBe("⟨redacted:NAME⟩");
    expect(scrubText(DEMO.mobile, TODAY).text).toBe("⟨redacted:PHONE⟩");
  });

  it("does not read a two-word goal as a name, and still scrubs a number in one", () => {
    expect(scrubGoal("Book Ticket", TODAY).text).toBe("Book Ticket");
    expect(scrubGoal("Submit with my number +91 90000 00002", TODAY).text).toBe("Submit with my number ⟨redacted:PHONE⟩");
    expect(scrubGoal("9000000002", TODAY).text).toBe("⟨redacted:PHONE⟩");
  });
});

describe("nothing found in text reaches the handoff", () => {
  const button = (name: string): DomMeasurement => ({ selector: "#b", role: "button", name, rect: { x: 10, y: 10, w: 200, h: 30 }, enabled: true, cssHidden: false, parentIndex: -1 });
  const geometry = { dpr: 1, zoom: 1, viewportCss: { w: VIEWPORT.w, h: VIEWPORT.h }, captureSize: { w: VIEWPORT.w, h: VIEWPORT.h }, scroll: { x: 0, y: 0 }, origin: ORIGIN };
  const handoffFor = async (name: string, goal: string) => {
    const outcome = await sanitize(buildElementGraph([button(name)], geometry, frameId("t")), goal, demoContext(), { fields: [] });
    if (!outcome.ok) throw new Error(`refused: ${outcome.refused}`);
    return outcome;
  };

  it.each([
    ["Mobile: +91 90000 00002", "9000000002"],
    ["Signed in as Ramesh Kumar", "Ramesh Kumar"],
    ["Aadhaar 2345 6789 0124", "2345 6789 0124"],
  ])("a control named %j", async (name, secret) => {
    const outcome = await handoffFor(name, GOAL);
    expect(containsSecret(serializeHandoff(outcome.handoff), secret)).toBe(false);
    expect(outcome.report.scrubbedElementNames).toBe(1);
  });

  it.each([
    ["Submit with my number +91 90000 00002", "9000000002"],
    ["My Aadhaar is 2345 6789 0124, fill the form", "2345 6789 0124"],
  ])("a goal of %j", async (goal, secret) => {
    const outcome = await handoffFor("Submit", goal);
    expect(containsSecret(serializeHandoff(outcome.handoff), secret)).toBe(false);
  });
});

describe("a goal that repeats a value stored from this page", () => {
  it("stops the task; it is not scrubbed into one that carries on", async () => {
    const outcome = await sanitize(demoGraph(), `Register ${DEMO.mobile} on this form`, demoContext(), { fields: demoFields() });
    expect(outcome).toMatchObject({ ok: false, refused: "VERIFY_VAULT_VALUE_IN_HANDOFF" });
    expect(JSON.stringify(outcome)).not.toContain(DEMO.mobile);
  });
});

describe("a literal from a plan", () => {
  const vault = createVault({ sessionId: "s", origin: ORIGIN });
  it("is refused when a value sits inside it, not only when it is the value", () => {
    const verdict = checkLiteral("Contact: 9000000002", { vault, targetIsRedacted: false, today: TODAY });
    expect(verdict).toMatchObject({ allowed: false, cause: "PII_SHAPED_LITERAL", severity: "PLAN_DEFECT", piiClass: "PHONE" });
    expect(JSON.stringify(verdict)).not.toContain("9000000002");
  });
  it("is still allowed when it is ordinary text", () => {
    for (const text of ["Punjab", "Chandrayaan-3", "2026"]) expect(checkLiteral(text, { vault, targetIsRedacted: false, today: TODAY })).toEqual({ allowed: true });
  });
});

describe("a generated corpus, with its denominators", () => {
  /** A small fixed-seed generator, so every run judges the same strings. */
  let state = 20261223;
  const next = (n: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * n);
  };
  const digits = (n: number): string => Array.from({ length: n }, () => next(10)).join("");
  const pick = <T>(items: readonly T[]): T => items[next(items.length)] as T;

  const phone = (): string => {
    const n = `${6 + next(4)}${digits(9)}`;
    return pick([n, `+91 ${n.slice(0, 5)} ${n.slice(5)}`, `+91-${n}`, `0${n}`, `${n.slice(0, 5)}-${n.slice(5)}`, `91${n}`]);
  };
  const aadhaar = (): string => {
    const head = `${2 + next(8)}${digits(10)}`;
    const n = head + [...Array(10).keys()].find((d) => verhoeffValid(head + d));
    return pick([n, `${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8)}`, `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}`]);
  };
  const FRAMES = ["Call {}", "Mobile: {}", "{} (primary)", "Send OTP to {}", "ID {} verified", "[{}]", "Use {}, then continue", "saved:{}"] as const;

  it("finds 800 of 800 phone and 400 of 400 Aadhaar numbers in eight sentence shapes", () => {
    let phones = 0;
    let aadhaars = 0;
    for (let i = 0; i < 800; i += 1) if (classifyText(pick(FRAMES).replace("{}", phone()), TODAY) !== "UNKNOWN") phones += 1;
    for (let i = 0; i < 400; i += 1) if (classifyText(pick(FRAMES).replace("{}", aadhaar()), TODAY) === "AADHAAR") aadhaars += 1;
    expect({ phones, aadhaars }).toEqual({ phones: 800, aadhaars: 400 });
  });

  it("the whole-string check alone finds none of them: this is the gap that was open", () => {
    let hits = 0;
    for (let i = 0; i < 400; i += 1) if (classifyValue(pick(FRAMES).replace("{}", phone()), TODAY) !== "UNKNOWN") hits += 1;
    expect(hits).toBe(0);
  });

  it("lookalikes: a checksum lets about one random number in ten through, at the lengths that have one", () => {
    let twelve = 0;
    let others = 0;
    for (let i = 0; i < 1000; i += 1) if (classifyText(`Order ${2 + next(4)}${digits(11)}`, TODAY) !== "UNKNOWN") twelve += 1;
    for (let i = 0; i < 1000; i += 1) if (classifyText(`Order ${1 + next(5)}${digits(pick([7, 8, 16]))}`, TODAY) !== "UNKNOWN") others += 1;
    let sixteen = 0;
    for (let i = 0; i < 1000; i += 1) if (classifyText(`Order 4${digits(15)}`, TODAY) !== "UNKNOWN") sixteen += 1;
    expect(others).toBe(0);
    expect(sixteen).toBeGreaterThan(60);
    expect(sixteen).toBeLessThan(140);
    expect(twelve).toBeGreaterThan(60);
    expect(twelve).toBeLessThan(140);
  });
});
