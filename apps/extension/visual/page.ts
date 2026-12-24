/**
 * THE VISUAL BUILD'S PAGE PART. It reads the page twice, decides what may show, and answers for the vault.
 *
 * ITS VAULT IS ITS OWN, AND LIVES FOR ONE LOOK. A task has the run's vault and this does not touch it. This one is
 * filled from the page's fields when a look starts and destroyed when it ends, when the next one starts, or when
 * the person leaves the tab (INV-06).
 *
 * WHAT GOES OUT is listed words, rectangles, a boolean and a class. The text it is asked about comes in as a reply
 * to its own question, and is never repeated.
 */
import { classifyObserved, createVault, planReveals, type FrameReading, type Vault } from "@pratibimb/privacy";
import { observedFieldsFromDom } from "../host-lib/page-privacy-boundary";
import { readFrame } from "../host-lib/reveal-reading";
import type { FromPage, ToPage, VisualBuild } from "./contract";

/** The attributes that can move or show something. As in `page-surface-dom.ts`, plus what a field shows. */
const WATCHED = ["class", "style", "hidden", "disabled", "open", "src", "value", "placeholder", "dir", "lang"];

export const visualPage: VisualBuild["page"] = () => {
  let now: { readonly look: string; readonly vault: Vault; readonly before: FrameReading; readonly changes: MutationObserver; changed: number } | null = null;
  const end = (): void => {
    now?.vault.destroy();
    now?.changes.disconnect();
    now = null;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") end();
  });
  const refuse = (refused: string): FromPage => ({ ok: false, refused });

  function begin(look: string): FromPage {
    end();
    if (document.visibilityState !== "visible") return refuse("PAGE_HIDDEN");
    const vault = createVault({ sessionId: look, origin: location.origin });
    for (const field of observedFieldsFromDom(location.origin)) if (field.value.trim() !== "") vault.store({ piiClass: classifyObserved(field).effective, value: field.value });
    const changes = new MutationObserver((records) => {
      if (now !== null) now.changed += records.length;
    });
    changes.observe(document, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: WATCHED });
    now = { look, vault, before: readFrame(0), changes, changed: 0 };
    const { w, h, dpr } = now.before.viewport;
    return { ok: true, step: "BEFORE", viewport: { w, h, dpr } };
  }

  async function answer(m: ToPage): Promise<FromPage> {
    if (m.step === "WHO") return void chrome.runtime.sendMessage({ kind: "VISUAL_HERE" }), { ok: true, step: "WHO" };
    if (m.step === "BEFORE") return begin(m.look);
    if (now === null || now.look !== m.look) return refuse("NO_SUCH_LOOK");
    if (m.step === "END") return end(), { ok: true, step: "END" };
    if (m.step === "AFTER") {
      const changed = now.changed + now.changes.takeRecords().length;
      return { ok: true, step: "AFTER", plan: planReveals({ before: now.before, after: readFrame(changed), vault: now.vault }) };
    }
    const got = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_COLLECT", look: m.look, nonce: m.nonce })) as { released?: boolean; text?: string } | undefined;
    if (got?.released !== true || typeof got.text !== "string") return refuse("NOT_RELEASED");
    // The look may have ended while the question was on its way. Then there is no vault to ask.
    if (now === null || now.look !== m.look) return refuse("NO_SUCH_LOOK");
    const held = now.vault.holdsSurvivor(got.text);
    return { ok: true, step: "ASK", held: held.held, piiClass: held.held ? held.piiClass : null };
  }

  return {
    serve(message, reply) {
      const m = message as { kind?: unknown; body?: ToPage };
      if (m?.kind !== "VISUAL" || m.body === undefined) return false;
      answer(m.body).then(reply, () => reply(refuse("FAILED")));
      return true;
    },
  };
};
