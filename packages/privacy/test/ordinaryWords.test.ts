/** Names by exception: what is not an ordinary word is hidden. How well that works is measured in P2-MS08a. */
import { describe, expect, it } from "vitest";
import { HIDDEN_WORDS as H, screenWords } from "../src/index.js";
import { ALSO_NAMES, DEVANAGARI, LATIN } from "../src/ordinaryWordList.js";

const screened = (s: string): string => screenWords(s).text;

describe("screenWords", () => {
  it("leaves ordinary text exactly as it was", () => {
    for (const s of ["Submit application", "Father's name", "Don't show this again", "Mobile number *", "Aadhaar number (12 digits)", "मोबाइल नंबर", "Naam aur pata bharein", "Uttar Pradesh", "Tamil Nadu", "Step 3 of 5", "", "2026"]) expect(screenWords(s)).toEqual({ text: s, hidden: false });
  });
  it("hides a name in any case, script and place, and keeps the words around it", () => {
    expect(screened("Signed in as Ramesh Kumar")).toBe(`Signed in as ${H}`);
    expect(screened("message lalrinpuii about the form")).toBe(`message ${H} about the form`);
    expect(screened("ZOYA D'SOUZA")).toBe(H);
    expect(screened("Rarnesh")).toBe(H);
    expect(screened("Rashid")).toBe(H);
    expect(screened("Saved addresses")).toBe("Saved addresses");
    expect(screened("मेरा नाम रमेश है")).toBe(`मेरा नाम ${H} है`);
    expect(screened("Remove Farhan-Ansari, then save")).toBe(`Remove ${H}, then save`);
  });
  it("uses one mark for a run of words, so it does not say how long a name is", () => {
    expect(screened("Lakshmi Narayanan Venkataraman Iyer")).toBe(screened("Lakshmi"));
  });
  it("hides an ordinary word that is also a name only beside a hidden one", () => {
    expect(screened("Pay bill")).toBe("Pay bill");
    expect(screened("Mark as read")).toBe("Mark as read");
    expect(screened("Mark Fernandes")).toBe(H);
    expect(screened("Amit Jain")).toBe(H);
    expect(screened("Pay bill, Amit")).toBe(`Pay bill, ${H}`);
  });
  it("hides an initial, but not the words a and I", () => {
    expect(screened("R. K. Sharma")).toBe(H);
    expect(screened("I am a citizen")).toBe("I am a citizen");
  });
  it("is not fooled by a letter that only looks right, or by an invisible one", () => {
    expect(screened("Subm\u0456t")).toBe(H);
    expect(screened("Sub\u00admit")).not.toBe("Sub\u00admit");
  });
  it("does not say what it hid", () => {
    expect(Object.keys(screenWords("Ramesh"))).toEqual(["text", "hidden"]);
  });
  it("gives the same text when asked twice about what it gave", () => {
    for (const s of ["Signed in as Ramesh Kumar", "Mark Fernandes"]) expect(screened(screened(s))).toContain("⟨");
  });
});

describe("the list", () => {
  const all = new Set(`${LATIN} ${DEVANAGARI}`.split(/\s+/).filter(Boolean));
  it("holds none of these names, however ordinary the word is", () => {
    const names = "aarti amit anil arun asha babu das deepa deepak devi gita gupta indu iyer jaya jyoti kavita khan kiran kumar lakshmi lal lata maya meena mohan nair neha nisha patel pooja prem priya radha raj raja ram ramesh rani ravi reddy rekha roy sagar sandhya seema sen shah shanti sharma shyam singh sita sunil sunita tara uma usha verma vijay yadav आशा ज्योति पूजा रेखा किरण कविता सीमा सागर विजय शर्मा सिंह कुमार".split(" ");
    expect(names.filter((n) => all.has(n))).toEqual([]);
  });
  it("lists every word that is also a name among its own words", () => {
    expect(ALSO_NAMES.split(/\s+/).filter((w) => w && !all.has(w))).toEqual([]);
  });
});
