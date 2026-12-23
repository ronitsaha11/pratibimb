import { createVault, type PiiClass } from "@pratibimb/privacy";
import { CANARIES } from "./shared";
const vault = createVault({ sessionId: "spike", origin: location.origin });
chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  if (m?.kind === "CAPABILITY") {
    void chrome.runtime.sendMessage({ target: "offscreen", kind: "COLLECT", nonce: m.nonce, field: m.field }).then((r) => {
      if (r?.released !== true) return reply({ stored: 0, refused: r?.refused ?? "NO_REPLY" });
      const refs = (r.payload as { text: string; piiClass: PiiClass }[]).map((e) => vault.store({ piiClass: e.piiClass, value: e.text, target: "@image" })).map((s) => (s.issued ? { ref: s.ref, piiClass: s.piiClass } : { refused: s.cause }));
      reply({ stored: refs.length, refs });
    });
    return true;
  }
  if (m?.kind === "CHECK") { reply({ size: vault.size, held: CANARIES.filter((c) => vault.holdsLiteral(c.text).held).length }); return false; }
  return false;
});
