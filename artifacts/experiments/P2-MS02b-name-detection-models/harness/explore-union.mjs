#!/usr/bin/env node
/** EXPLORATORY, run after the registered result was seen. Two follow-ups; neither is a claim. */
import { corpus } from "./corpus.mjs";
import { gliner, meridian } from "./models.mjs";
const { dev, test } = corpus();
const m = await meridian("meridianpii-hi-v2"); const e = await gliner("gliner-pii-edge");
const weakest = (s, x) => { const f = x.text.indexOf(x.secret); const t = f + x.secret.length; return Math.min(...s.words.map((w, i) => [w, s.name[i]]).filter(([w]) => w.end > f && w.start < t && /[\p{L}\p{N}]/u.test(w.text)).map(([, p]) => p)); };
const top = (s) => Math.max(0, ...s.name);
const maxTrue = []; for (const c of test.names) maxTrue.push(weakest(await m.scores(c.text), c));
console.log("MeridianPII, highest score any true name reaches:", Math.max(...maxTrue).toFixed(2));
// Union: flagged by either model, each at its own registered threshold (0.35 and 0.58).
const hit = {}; for (const c of test.names) (hit[c.form] ??= []).push(weakest(await m.scores(c.text), c) >= 0.35 || weakest(await e.scores(c.text), c) >= 0.58);
let alarms = 0; for (const c of test.clean) alarms += top(await m.scores(c.text)) >= 0.35 || top(await e.scores(c.text)) >= 0.58 ? 1 : 0;
const all = Object.values(hit).flat();
console.log("union recall", `${all.filter(Boolean).length}/${all.length}`, Object.fromEntries(Object.entries(hit).map(([k, v]) => [k, `${v.filter(Boolean).length}/${v.length}`])), "false alarms", `${alarms}/${test.clean.length}`);
