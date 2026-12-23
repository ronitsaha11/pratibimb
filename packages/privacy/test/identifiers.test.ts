/**
 * The identifiers beyond the first scope. Every value is synthetic, and none is a real account,
 * vehicle, taxpayer or card. Lookalikes sit beside each type, because precision is half the claim.
 */
import { describe, expect, it } from "vitest";
import {
  classifyField,
  classifyText,
  classifyValue,
  createVault,
  fieldFit,
  findPii,
  gstinCheckCharacter,
  isPaymentCard,
  luhnValid,
  PII_CLASSES,
  protectionRank,
  scrubText,
  TIER_OF,
  type PiiClass,
} from "../src/index.js";
import { ORIGIN, TODAY } from "./support/demoFixture.js";

const gstin = (state: string, pan: string, entity = "1"): string => {
  const head = `${state}${pan}${entity}Z`;
  return head + gstinCheckCharacter(head);
};
const card = (head: string, length: number): string => {
  const body = head.padEnd(length - 1, "0");
  return body + [...Array(10).keys()].find((d) => luhnValid(body + d));
};
const GSTIN = gstin("27", "ABCPE1234F");
const VISA = card("4000001234", 16);

describe("a whole value", () => {
  it.each<[string, PiiClass]>([
    ["ABCPE1234F", "PAN"],
    ["abcpe1234f", "PAN"],
    [GSTIN, "GSTIN"],
    ["SBIN0001234", "IFSC"],
    ["ramesh.k@okaxis", "UPI"],
    ["9000000002@ybl", "UPI"],
    ["ramesh@example.in", "EMAIL"],
    [VISA, "CARD"],
    [`${VISA.slice(0, 4)} ${VISA.slice(4, 8)} ${VISA.slice(8, 12)} ${VISA.slice(12)}`, "CARD"],
    [card("60", 16), "CARD"],
    [card("37", 15), "CARD"],
    ["DL 01 AB 1234", "VEHICLE"],
    ["MH12DE1433", "VEHICLE"],
    ["22 BH 1234 AA", "VEHICLE"],
  ])("%s is %s", (value, expected) => {
    expect(classifyValue(value, TODAY)).toBe(expected);
  });

  it.each([
    ["ABCDE1234F", "a PAN-shaped SKU: D is not a holder type"],
    ["ABCPE12345", "no check letter"],
    [GSTIN.slice(0, 14) + (GSTIN[14] === "A" ? "B" : "A"), "a GSTIN-shaped invoice reference: wrong check character"],
    [gstin("45", "ABCPE1234F"), "no such GST state"],
    ["ABCD0123456", "an IFSC-shaped code with no such bank"],
    ["SBIN1001234", "the fifth character is not zero"],
    ["ramesh@unknownhandle", "not a UPI handle"],
    ["@okaxis", "no name"],
    ["ramesh@example", "no domain"],
    [VISA.slice(0, 15) + ((Number(VISA[15]) + 1) % 10), "fails Luhn"],
    [card("9999", 16), "passes Luhn, no such issuer"],
    ["XX01AB1234", "no such state"],
    ["AWB1234567890", "a tracking id"],
    ["INV-2024-00123", "an invoice number"],
    ["Route 1234 B", "PAN letters in lower case with spaces"],
    ["Up 10 of 2024", "vehicle letters in lower case with spaces"],
  ])("%s is nothing: %s", (value) => {
    expect(classifyValue(value, TODAY)).toBe("UNKNOWN");
  });
});

describe("inside longer text", () => {
  it.each<[string, PiiClass, string]>([
    ["PAN: ABCPE1234F (verified)", "PAN", "ABCPE1234F"],
    ["PAN ABCPE 1234 F", "PAN", "ABCPE 1234 F"],
    [`GSTIN ${GSTIN}.`, "GSTIN", GSTIN],
    ["Branch SBIN0001234, Ludhiana", "IFSC", "SBIN0001234"],
    ["IFSC: ZZZZ0001234", "IFSC", "ZZZZ0001234"],
    ["Pay ramesh.k@okaxis.", "UPI", "ramesh.k@okaxis"],
    ["Mail ramesh@example.in, please", "EMAIL", "ramesh@example.in"],
    [`Card ${VISA} saved`, "CARD", VISA],
    ["Vehicle DL 01 AB 1234", "VEHICLE", "DL 01 AB 1234"],
  ])("%s", (text, piiClass, value) => {
    const spans = findPii(text, TODAY);
    expect(spans.map((s) => [s.piiClass, text.slice(s.start, s.end)])).toEqual([[piiClass, value]]);
    expect(scrubText(text, TODAY).text).toBe(text.replace(value, `⟨redacted:${piiClass}⟩`));
  });

  it.each([
    "Route 1234 B",
    "Order ABCDE1234F",
    "Ref ZZZZ0001234", // IFSC-shaped, unknown bank, and no "IFSC" beside it
    "Follow @paytm",
    "user@localhost",
    "Section 80C, FY 2024-25",
    "Model XB12CD3456",
    "Flight 6E 2134 to DEL",
  ])("finds nothing in %j", (text) => {
    expect(classifyText(text, TODAY)).toBe("UNKNOWN");
  });

  it("covers a card number in full, although three of its groups could pass as an Aadhaar number", () => {
    for (let i = 0; i < 200; i += 1) {
      const n = card(`4${String(1000000 + i * 7919)}`, 16);
      const spaced = `${n.slice(0, 4)} ${n.slice(4, 8)} ${n.slice(8, 12)} ${n.slice(12)}`;
      expect(scrubText(`Card ${spaced} saved`, TODAY).text).toBe("Card ⟨redacted:CARD⟩ saved");
    }
  });
});

describe("the field", () => {
  it.each<[Parameters<typeof classifyField>[0], string]>([
    [{ label: "PAN card number" }, "PAN"],
    [{ label: "Aadhaar card number" }, "AADHAAR"],
    [{ label: "Permanent Account Number" }, "PAN"],
    [{ label: "GST number" }, "GSTIN"],
    [{ name: "ifsc_code" }, "IFSC"],
    [{ label: "UPI ID" }, "UPI"],
    [{ label: "Vehicle registration number" }, "VEHICLE"],
    [{ type: "email" }, "EMAIL"],
    [{ label: "E-mail address" }, "EMAIL"],
    [{ autocomplete: "cc-number" }, "CARD"],
    [{ label: "Debit card" }, "CARD"],
    [{ label: "CVV" }, "CARD"],
    // Two answers are no answer.
    [{ label: "Email or mobile number" }, "UNKNOWN"],
    [{ label: "Name as per PAN" }, "UNKNOWN"],
    [{ label: "UPI PIN" }, "UNKNOWN"],
    [{ type: "password", label: "Card number" }, "UNKNOWN"],
  ])("%j accepts %s", (field, expected) => {
    expect(classifyField(field)).toBe(expected);
  });
});

describe("a payment card is CRITICAL, like an OTP", () => {
  it("gets no reference, and its field is never filled", () => {
    expect(TIER_OF.CARD).toBe("CRITICAL");
    expect(isPaymentCard(VISA)).toBe(true);
    const vault = createVault({ sessionId: "s", origin: ORIGIN });
    expect(vault.store({ piiClass: "CARD", value: VISA, target: "#card" })).toEqual({ issued: false, cause: "CRITICAL_NOT_TOKENISED" });
    expect(vault.size).toBe(0);
    for (const cls of PII_CLASSES) expect(fieldFit("CARD", cls)).not.toBe("FITS");
    // Refused as CRITICAL, not merely as a mismatch: the person is told why, and OTP behaves the same.
    expect([fieldFit("CARD", "PHONE"), fieldFit("OTP", "PHONE")]).toEqual(["CRITICAL_FIELD", "CRITICAL_FIELD"]);
  });
});

describe("the class table is complete", () => {
  it("gives every class a distinct rank, a tier, and a token only below CRITICAL", () => {
    expect(new Set(PII_CLASSES.map(protectionRank)).size).toBe(PII_CLASSES.length);
    const vault = createVault({ sessionId: "s", origin: ORIGIN });
    for (const cls of PII_CLASSES) {
      const issued = vault.store({ piiClass: cls, value: "synthetic", target: "#x" }).issued;
      expect([cls, issued]).toEqual([cls, TIER_OF[cls] !== "CRITICAL" && cls !== "UNKNOWN"]);
    }
  });
});
