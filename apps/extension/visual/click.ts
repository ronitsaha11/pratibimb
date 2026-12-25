/**
 * ONE CLICK, THROUGH THE GATE EVERY OTHER CLICK GOES THROUGH (ADR-0020 §2.4 steps 4 to 6, ADR-0008).
 *
 * Nothing here decides that a click may happen. `guardedAct` does: fresh, authorised, hit-tested, one permit for one
 * dispatch, and a declared result. The page's half is the same page agent as in Phase 1.
 *
 * THE ROUTE IS OUR OWN, for one reason. Phase 1's route describes every control of the page by its full name, and the
 * service worker relays it. Here the page describes ONE element, by a word of our list, so no page text can pass.
 *
 * A DRAWN BUTTON HAS NO STATE A PAGE COULD REPORT. Whether it is gone can only be seen, and a new picture needs a
 * person's press (ADR-0018 §2.1). So that click ends as LOOK_AGAIN, and never as confirmed.
 */
import { guardedAct, recordHumanConfirmation, type ExpectedPostcondition } from "@pratibimb/agent";
import { TRANSPORT_CHANNEL, createPostActionObserver, createTransportCycle, observePage, PAGE_REFUSAL_CODES, readStructure, relayRefused, type TransportRelay } from "@pratibimb/extension-transport";
import { cssPx } from "@pratibimb/perception";
import type { ClickReport, Expectation, FromPage, ToPage } from "./contract";
import type { VisualTarget } from "./targets";

/** As in a Phase 1 run (`extension-run.ts`). Neither is a measured value (ADR-0008 §5). */
const TTL = Object.freeze({ permitMs: 5_000, confirmationMs: 10_000 });

export async function clickOnce(input: {
  readonly ask: (m: ToPage) => Promise<FromPage>;
  readonly page: { readonly tabId: number; readonly frameId: number; readonly documentId: string };
  readonly look: string;
  readonly target: VisualTarget;
  readonly expect: Expectation;
}): Promise<ClickReport> {
  const { ask, page, look, target, expect } = input;
  const refused = (code: string): ClickReport => ({ label: target.label, sent: false, refused: code });
  const relay: TransportRelay = {
    async request({ body }) {
      const got = await ask({ step: "HAND", look, body });
      // Chrome delivered the question to this document and to no other, so the answer is that document's.
      return got.ok && got.step === "HAND" ? { channel: TRANSPORT_CHANNEL, kind: "RELAYED", swBootId: look, attested: { ...page, origin: got.origin }, reply: got.reply } : relayRefused("NO_DOCUMENT_CONNECTION", look);
    },
  };
  let sending = false;
  try {
    const { graph, binding, structure } = await observePage(relay, page);
    const node = graph.nodes[0];
    // The page counts from the moment the button was found to be the same. Any change since then ends it.
    if (!structure.watching || structure.seq !== 0) return refused("PAGE_CHANGED");
    if (graph.nodes.length !== 1 || node === undefined || node.name !== target.label || !("viewportBox" in node.evidence)) return refused("ANOTHER_ELEMENT");
    const { origin } = binding.document;
    const confirmed = recordHumanConfirmation({ nodeId: node.id, selector: node.domRef.selector, role: node.role, name: node.name, frameId: graph.frameId, origin }, { purpose: `Click ${target.label} once`, ttlMs: TTL.confirmationMs });
    if (!confirmed.recorded) return refused(confirmed.cause);
    const now = (await readStructure(relay, binding, structure.seq)).structure;
    const cycle = createTransportCycle(relay, binding);
    const byThePage: ExpectedPostcondition = expect === "UNAVAILABLE" ? { kind: "TARGET_ENABLED", expected: false } : { kind: "FOCUS_ON_TARGET" };
    const outcome = await guardedAct(
      graph,
      {
        kind: "click",
        target: { nodeId: node.id, role: node.role, name: node.name, frameId: graph.frameId, viewportBox: node.evidence.viewportBox },
        // The middle of the WORD, which the picture showed, and not the middle of a canvas. A whole pixel: Chrome's mouse
        // events drop a fraction, and the page refuses a point it cannot say exactly.
        point: { x: cssPx(Math.floor(target.rect.x + target.rect.w / 2)), y: cssPx(Math.floor(target.rect.y + target.rect.h / 2)) },
      },
      { hitTest: cycle.hitTest, action: { frameId: cycle.action.frameId, clickAtCssPoint: (point) => ((sending = true), cycle.action.clickAtCssPoint(point)) } },
      {
        permitTtlMs: TTL.permitMs,
        structure: { watching: now.watching, seq: now.seq, observedAtSeq: structure.seq },
        confirmation: confirmed.confirmation,
        origin,
        // GONE is not a question the page can answer, so nothing is read, and the gate can only say UNKNOWN.
        verify: { expect: byThePage, observe: expect === "UNAVAILABLE" ? createPostActionObserver(relay, binding).observe : () => Promise.reject(new Error("NEEDS_A_PICTURE")) },
      }
    );
    if (outcome.reached === "VERIFY_RESULT") {
      // The page says no before it sends anything. That is an answer.
      const no = cycle.report.refusals.find((r) => (PAGE_REFUSAL_CODES as readonly string[]).includes(r));
      if (cycle.report.dispatch === null && no !== undefined) return refused(no);
      // A dispatch without an answer may have landed. That is not "clicked", and not "not clicked".
      if (outcome.result?.status !== "EXECUTED") return { label: target.label, sent: "UNKNOWN", result: "UNKNOWN" };
      return { label: target.label, sent: true, result: expect === "GONE" ? "LOOK_AGAIN" : (outcome.verification?.verification ?? "UNKNOWN") };
    }
    const why = outcome.result !== null && "cause" in outcome.result ? outcome.result.cause : outcome.hit !== null && "cause" in outcome.hit ? outcome.hit.cause : outcome.decision.decision === "RE_OBSERVE" ? outcome.decision.reason : outcome.reached;
    return refused(String(why));
  } catch {
    return sending ? { label: target.label, sent: "UNKNOWN", result: "UNKNOWN" } : refused("PAGE_DID_NOT_ANSWER");
  }
}
