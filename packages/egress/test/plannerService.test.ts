/** The planner service is a second, independent reader of our contract. Here the two are held to one contract. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_WORDS, LABEL_BLEED_PX, LISTED_WORDS, WEBP_MASK_TOLERANCE } from "@pratibimb/privacy";
import { buildHandoffBody, parseHandoffBody } from "../src/index.js";

const file = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("services/vision-planner", () => {
  it("has the client's word lists", () => {
    expect(JSON.parse(file("services/vision-planner/words.json"))).toEqual({ listed: [...LISTED_WORDS], actions: [...ACTION_WORDS] });
  });
  it("judges a cover by the client's limits", () => {
    const source = file("services/vision-planner/planner/frame.py");
    expect(source).toContain(`\nMASK_TOLERANCE = ${WEBP_MASK_TOLERANCE}\n`);
    expect(source).toContain(`\nLABEL_BLEED_PX = ${LABEL_BLEED_PX}\n`);
  });
  it("searches for the shapes the Phase 1 tripwire searches for", () => {
    const ours = Object.fromEntries([...file("scripts/reasoner/tripwire.mjs").matchAll(/class: "(\w+)", re: \/(.+)\/(i?) \}/g)].map((m) => [m[1], `${m[3] ? "(?i)" : ""}${m[2]}`]));
    const theirs = Object.fromEntries([...file("services/vision-planner/planner/tripwire.py").matchAll(/^ {4}"(\w+)": r"(.+)",$/gm)].map((m) => [m[1], m[2]]));
    expect(Object.keys(ours)).toHaveLength(7);
    expect(theirs).toEqual(ours);
  });
  it("is tested with exactly the bytes this client builds", async () => {
    const golden = JSON.parse(file("services/vision-planner/tests/golden/body.json")) as { contentType: string; sha256: string; bodyBase64: string };
    const body = Uint8Array.from(Buffer.from(golden.bodyBase64, "base64"));
    const parsed = parseHandoffBody(body, golden.contentType);
    if (!parsed.ok) throw new Error(parsed.reason);
    const again = await buildHandoffBody(parsed.manifest, parsed.frame);
    if (!again.ok) throw new Error(again.code);
    expect(again.handoff.sha256).toBe(golden.sha256);
    expect(again.handoff.body).toEqual(body);
  });
});
