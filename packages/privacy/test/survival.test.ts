/** ADR-0017 §2.6: each row has matches, near misses and lookalikes. Every value is synthetic. */
import { describe, expect, it } from "vitest";
import { createVault, survives, type PiiClass } from "../src/index.js";

const LEAKS: readonly [PiiClass, string, string][] = [
  ["PHONE", "9000000002", "+91 90000 00002"],
  ["PHONE", "+91 90000 00002".replace("+91 ", ""), "90000 0O0O2"],
  ["PHONE", "9123456780", "9123456790"],
  ["PHONE", "9123456780", "call 912345 now"],
  ["AADHAAR", "234567890124", "2345 6789 0l24"],
  ["AADHAAR", "234567890124", "xxxx 6789 0124"],
  ["CARD", "4111111111111111", "4111 1111 1711 1171"],
  ["PAN", "ABCPE1284F", "ABCPE12B4F"],
  ["PAN", "ABCPE1284F", "PAN: A8CPE 1284E"],
  ["IFSC", "SBIN0001234", "SB1NOOO1234"],
  ["GSTIN", "27ABCPE1284F1Z5", "27ABCPE1284F125"],
  ["VEHICLE", "MH12AB1234", "MH 12 A8 1234"],
  ["EMAIL", "ramesh.k@example.com", "RAMESHK @ examp1e"],
  ["EMAIL", "ramesh.k@example.com", "ramezh.k"],
  ["UPI", "ramesh@okbank", "ramesh okbank"],
  ["NAME", "Ramesh Kumar", "Rarnesh"],
  ["NAME", "Ramesh Kumar", "signed in: KUMAR"],
  ["NAME", "Ramesh Kumar", "Rameshkumar"],
  ["NAME", "Uma Rao", "uma"],
  ["DOB", "12/04/1998", "12-04-1998"],
  ["DOB", "12/04/1998", "12 Apr 1998"],
  ["DOB", "12/04/1998", "l2/O4/1998"],
  ["DOB", "1998-04-12", "12041998"],
];
const CLEAN: readonly [PiiClass, string, string][] = [
  ["PHONE", "9123456780", "Order 48210077315"],
  ["PHONE", "9123456780", "Mobile number"],
  ["AADHAAR", "234567890124", "Aadhaar number"],
  ["PAN", "ABCPE1284F", "XYZPQ9876K"],
  ["PAN", "ABCPE1284F", "PAN number"],
  ["EMAIL", "ramesh.k@example.com", "Email address"],
  ["NAME", "Ramesh Kumar", "Full name"],
  ["NAME", "Uma Rao", "Umbrella"],
  ["DOB", "12/04/1998", "13/04/1998"],
  ["DOB", "12/04/1998", "Date of birth"],
  ["NAME", "Ramesh", ""],
];

describe("survives", () => {
  it.each(LEAKS)("%s: %s is readable in %s", (piiClass, secret, text) => expect(survives(text, secret, piiClass)).toBe(true));
  it.each(CLEAN)("%s: %s is not readable in %s", (piiClass, secret, text) => expect(survives(text, secret, piiClass)).toBe(false));
});

describe("Vault.holdsSurvivor", () => {
  const vault = () => { const v = createVault({ sessionId: "s", origin: "https://form.test" }); v.store({ piiClass: "NAME", value: "Ramesh Kumar" }); v.store({ piiClass: "PHONE", value: "9123456780" }); return v; };
  it("answers with a class and never the value", () => {
    expect(vault().holdsSurvivor("9123456790")).toEqual({ held: true, piiClass: "PHONE" });
    expect(vault().holdsSurvivor("Submit")).toEqual({ held: false });
  });
  it("leaves the check on model output as strict as it was", () => {
    expect(vault().holdsLiteral("9123456790")).toEqual({ held: false });
  });
  it("throws once destroyed, because no answer is not the answer no", () => {
    const v = vault(); v.destroy();
    expect(() => v.holdsSurvivor("Submit")).toThrow(/destroyed/);
  });
});
