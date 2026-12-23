import { createReleaseAuthority } from "../../../../../apps/extension/host-lib/value-release";
import { FIELD } from "./shared";
type Entry = { text: string; piiClass: string };
const authority = createReleaseAuthority<readonly Entry[]>();
const recognise = () => new Promise<readonly Entry[]>((done) => { const w = new Worker("worker.js"); w.onmessage = (e) => { w.terminate(); done(e.data as readonly Entry[]); }; w.postMessage(0); });
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m?.target !== "offscreen") return false;
  if (m.kind === "ARM") {
    void recognise().then((entries) => reply({ nonce: authority.arm(m.binding, FIELD, entries, m.ttlMs) }));
    return true;
  }
  if (m.kind === "CANCEL") { reply({ revoked: authority.revokeAll() }); return false; }
  if (m.kind === "COLLECT") {
    // The reply is the private hop: Chrome delivers it to the sender alone.
    reply(sender.tab ? authority.redeem(m.nonce, m.field, { tabId: sender.tab.id ?? null, frameId: sender.frameId ?? null, documentId: sender.documentId ?? null }) : { released: false, refused: "NOT_A_CONTENT_SCRIPT" });
    return false;
  }
  if (m.kind === "LEAK_ON_PURPOSE") { void recognise().then((entries) => chrome.runtime.sendMessage({ kind: "CONTROL", entries })); reply({ ok: true }); return false; }
  return false;
});
