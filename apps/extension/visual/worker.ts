/**
 * THE VISUAL BUILD'S SERVICE WORKER PART: permission and postage.
 *
 * It has its own capture authority, the same code the evidence build uses: a grant comes from a person's toolbar
 * click, belongs to one document, and ends when that page goes away. It never holds a frame. What it hands on is
 * an opaque handle, and what it relays has no field for text.
 */
import { createCaptureAuthority } from "../host-lib/capture-authority";
import { isFromSidePanel } from "../host-lib/messages";
import { isFromOffscreenDocument } from "../host-lib/transport-chrome";
import type { ToPage, VisualBuild } from "./contract";

export const visualWorker: VisualBuild["worker"] = ({ ensureOffscreen, documentOf }) => {
  const capture = createCaptureAuthority({ browser: { getMediaStreamId: (o) => chrome.tabCapture.getMediaStreamId(o) }, grantTtlMs: 5 * 60_000 });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === "loading") capture.revoke(tabId, "NAVIGATION");
  });
  chrome.tabs.onRemoved.addListener((tabId) => capture.revoke(tabId, "TAB_CLOSED"));

  /** One look, because a person pressed for it. A refusal is reported and not retried (ADR-0018 §2.1). */
  async function look(): Promise<unknown> {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (typeof tab?.id !== "number") return { looked: false, refused: "NO_TAB" };
    const page = documentOf(tab.id);
    if (page === null) return { looked: false, refused: "PAGE_NOT_SUPPORTED" };
    await ensureOffscreen();
    const ticket = await capture.ticketFor(tab.id, page.documentId);
    if (!ticket.ok) return { looked: false, refused: ticket.refused };
    if (ticket.route !== "GESTURE_STREAM") return { looked: false, refused: "NOT_THE_GESTURE_ROUTE" };
    return chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_LOOK", tabId: tab.id, ...page, handle: ticket.handle });
  }

  return {
    toolbar: (tab) => {
      if (typeof tab.id === "number") capture.grant(tab.id);
    },
    serve(message, sender, reply) {
      const m = message as { kind?: unknown; tabId?: number; frameId?: number; documentId?: string; body?: ToPage };
      const answer = (work: Promise<unknown>): true => {
        work.then(reply, () => reply({ ok: false, looked: false, refused: "FAILED" }));
        return true;
      };
      if (m?.kind === "VISUAL_LOOK_REQUEST") return isFromSidePanel(sender) ? answer(look()) : (reply({ looked: false, refused: "SENDER_NOT_ACCEPTED" }), true);
      if (m?.kind === "VISUAL_TO_PAGE") {
        if (!isFromOffscreenDocument(sender) || typeof m.tabId !== "number" || typeof m.documentId !== "string") return reply({ ok: false, refused: "SENDER_NOT_ACCEPTED" }), true;
        // Addressed to the DOCUMENT: a page that has navigated since is not there to answer.
        return answer(chrome.tabs.sendMessage(m.tabId, { kind: "VISUAL", body: m.body }, { documentId: m.documentId }));
      }
      return false;
    },
  };
};
