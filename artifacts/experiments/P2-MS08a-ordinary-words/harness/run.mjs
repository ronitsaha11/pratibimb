#!/usr/bin/env node
/** P2-MS08a. See ../README.md. node run.mjs <labels.json> <windows.json>. Writes counts only, never a label. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { corpus } from "../../P2-MS02b-name-detection-models/harness/corpus.mjs";
import { FAMILY, GIVEN, HINDI, ORDINARY } from "./names.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, "../../../..");
const b = await build({ entryPoints: [join(ROOT, "packages/privacy/src/ordinaryWords.ts")], bundle: true, write: false, format: "esm" }); const { HIDDEN_WORDS, screenWords } = await import(`data:text/javascript;base64,${Buffer.from(b.outputFiles[0].text).toString("base64")}`);
const WORD = /[\p{L}\p{M}\u200c\u200d]+(?:['’][\p{L}\p{M}]+)*/gu; const words = (s) => s.match(WORD) ?? []; const share = (n, of) => ({ n, of, rate: +(n / of).toFixed(4) });
/** A name is found when none of its words is left. */
const gone = (text, name) => { const left = new Set(words(screenWords(text).text).map((w) => w.toLowerCase())); return words(name).every((w) => !left.has(w.toLowerCase())); };
let state = 20261229; const next = (n) => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff), Math.floor((state / 0x80000000) * n)); const pick = (a) => a[next(a.length)];
const FRAMES = ["{}", "Signed in as {}", "Message {} about the form", "{} has approved the request", "Loan application of {}", "Remove {} from this account", "Account: {}", "{}, view your statement"]; const FORMS = { title: (s) => s, lower: (s) => s.toLowerCase(), capitals: (s) => s.toUpperCase() };
const fresh = {}; const missed = new Set(); for (const [form, change] of Object.entries(FORMS)) { let n = 0; for (let i = 0; i < 300; i += 1) { const name = i % 5 === 0 ? change(pick(GIVEN)) : change(`${pick(GIVEN)} ${pick(FAMILY)}`); if (gone(pick(FRAMES).replace("{}", name), name)) n += 1; else missed.add(name); } fresh[form] = share(n, 300); }
const each = [...GIVEN, ...FAMILY, ...HINDI]; const alone = each.filter((w) => gone(w, w)); const hindi = share(HINDI.filter((w) => gone(`मेरा नाम ${w} है`, w)).length, HINDI.length);
const old = corpus().test; const before = {}; for (const c of old.names) { (before[c.form] ??= [0, 0])[1] += 1; if (gone(c.text, c.secret)) before[c.form][0] += 1; }
const cost = (labels) => { let whole = 0, kept = 0, all = 0; for (const s of labels) { if (!screenWords(s).hidden) whole += 1; for (const w of words(s)) { all += 1; if (!screenWords(w).hidden) kept += 1; } } return { labelsWhole: share(whole, labels.length), wordsKept: share(kept, all) }; };
const labels = JSON.parse(readFileSync(process.argv[2], "utf8")); const windows = JSON.parse(readFileSync(process.argv[3], "utf8")); const sha = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const t = performance.now(); for (const s of labels.test) screenWords(s); const usPerLabel = +(((performance.now() - t) * 1000) / labels.test.length).toFixed(1);
const total = Object.values(fresh).reduce((a, f) => [a[0] + f.n, a[1] + f.of], [0, 0]); const result = { freshNames: { ...share(...total), byForm: fresh }, everyNameAlone: share(alone.length, each.length), hindi, sameNamesAsP2MS02b: { ...share(...Object.values(before).reduce((a, [n, of]) => [a[0] + n, a[1] + of], [0, 0])), byForm: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, share(...v)])) }, ordinaryWordNames: { alone: share(ORDINARY.filter((w) => gone(`Message ${w} about the form`, w)).length, ORDINARY.length), withSurname: share(ORDINARY.filter((w) => gone(`Message ${w} Fernandes about the form`, `${w} Fernandes`)).length, ORDINARY.length) }, cost: { firefoxHeldOut: cost(labels.test), windows: cost(windows), governmentAndHinglish: cost(old.clean.map((c) => c.text)) }, usPerLabel };
const marks = { W1: result.freshNames.rate >= 0.98, W2: result.sameNamesAsP2MS02b.rate >= 0.98, W3: result.cost.firefoxHeldOut.wordsKept.rate >= 0.9, W4: result.cost.windows.wordsKept.rate >= 0.8, W5: result.cost.governmentAndHinglish.labelsWhole.rate >= 0.9 }; const verdict = !marks.W1 || !marks.W2 ? "REJECT" : Object.values(marks).every(Boolean) ? "ACCEPT" : "CONDITIONAL";
writeFileSync(join(HERE, "../logs/run.json"), JSON.stringify({ spike: "P2-MS08a", at: new Date().toISOString(), environment: { node: process.version }, inputs: { firefox: sha(labels), windows: sha(windows), windowsLabels: windows.length, mark: HIDDEN_WORDS }, result, marks, verdict, namesLeft: { inSentences: [...missed].slice(0, 30), alone: each.filter((w) => !gone(w, w)) } }, null, 1) + "\n"); console.log(JSON.stringify({ result, marks, verdict, missed: [...missed].slice(0, 15), alone: each.filter((w) => !gone(w, w)) }, null, 1));
