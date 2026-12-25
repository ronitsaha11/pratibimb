#!/usr/bin/env node
/**
 * Builds the product and the visual build, and holds them apart (ADR-0016 §6). Local only: CI has no TR-01 file.
 *
 *   node tests/browser/extension/check-visual-build.mjs [<sha256 list of the product's files>]
 */
import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPECTED_PRODUCT_FILES, inspectProductBuild } from "../support/product-build-inspection.mjs";
import { inspectVisualBuild, visualNamesIn } from "../support/visual-build-inspection.mjs";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../../apps/extension"); const PRODUCT = join(APP, ".output/chrome-mv3"); const VISUAL = join(APP, ".output/visual/chrome-mv3"); const problems = [];
const env = (over) => ({ ...process.env, PHASE2_VISUAL: "", E6_PROBE: "", STRUCTURAL_PROBE: "", TR01_PROBE: "", EGRESS_EVIDENCE_PROBE: "", M3_WORKER_FRAME: "", ...over }); const build = (over = {}) => execSync("npm run -s build", { cwd: APP, env: env(over), stdio: "pipe" });
const hashes = () => Object.fromEntries(["background.js", "content-scripts/content.js", "manifest.json", "sidepanel.html", "offscreen.html"].map((f) => [f, createHash("sha256").update(readFileSync(join(PRODUCT, f))).digest("hex")]));
build(); const product = hashes(); for (const p of inspectProductBuild(PRODUCT, EXPECTED_PRODUCT_FILES).problems) problems.push(`PRODUCT:${p}`); for (const n of visualNamesIn(PRODUCT)) problems.push(`PRODUCT_CONTAINS:${n}`);
let listed = null; if (process.argv[2]) { listed = readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map((l) => l.split(/\s+\*?/)); for (const [sha, file] of listed) if (createHash("sha256").update(readFileSync(join(PRODUCT, file))).digest("hex") !== sha) problems.push(`PRODUCT_FILE_CHANGED:${file}`); }
for (const v of ["0", "true"]) { build({ PHASE2_VISUAL: v }); if (JSON.stringify(hashes()) !== JSON.stringify(product)) problems.push(`FLAG_VALUE_CHANGED_THE_PRODUCT:${v}`); }
for (const flag of ["E6_PROBE", "STRUCTURAL_PROBE", "TR01_PROBE", "EGRESS_EVIDENCE_PROBE", "M3_WORKER_FRAME"]) if (spawnSync("npm run -s build", { cwd: APP, env: env({ PHASE2_VISUAL: "1", [flag]: "1" }), shell: true }).status === 0) problems.push(`BUILT_WITH:${flag}`);
build({ PHASE2_VISUAL: "1" }); const visual = inspectVisualBuild(VISUAL); problems.push(...visual.problems.map((p) => `VISUAL:${p}`)); if (JSON.stringify(hashes()) !== JSON.stringify(product)) problems.push("VISUAL_BUILD_TOUCHED_THE_PRODUCTS_OUTPUT");
console.log(JSON.stringify({ problems, productFilesCompared: listed?.length ?? null, visual: { name: visual.name, permissions: visual.permissions } }, null, 1)); process.exit(problems.length === 0 ? 0 : 1);
