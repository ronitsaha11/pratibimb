/**
 * THE VISUAL BUILD'S SERVICE WORKER PART: permission and postage.
 *
 * It has its own capture authority, the same code the evidence build uses: a grant comes from a person's toolbar
 * click, belongs to one document, and ends when that page goes away. It never holds a frame. What it hands on is
 * an opaque handle, and what it relays has no field for text.
 */
import { createCaptureAuthority } from "../host-lib/capture-authority";
import { identityOf, isFromContentScript, isFromSidePanel } from "../host-lib/messages";
import { isFromOffscreenDocument } from "../host-lib/transport-chrome";
import { isApproval, isFillAsk, type ToPage, type VisualBuild } from "./contract";

const ANSWER_MS = 1_500;

export const visualWorker: VisualBuild["worker"] = ({ ensureOffscreen }) => {
  const capture = createCaptureAuthority({ browser: { getMediaStreamId: (o) => chrome.tabCapture.getMediaStreamId(o) }, grantTtlMs: 5 * 60_000 });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === "loading") capture.revoke(tabId, "NAVIGATION");
  });
  chrome.tabs.onRemoved.addListener((tabId) => capture.revoke(tabId, "TAB_CLOSED"));

  /**
   * WHICH DOCUMENT IS IN THIS TAB NOW? Asked every time, and answered by the browser: the page's own script sends one
   * message, and Chrome attests the document it came from. Nothing is remembered, because Chrome stops an idle
   * worker after half a minute, and a remembered answer would be gone, or old.
   */
  const asked = new Map<number, (page: { frameId: number; documentId: string } | null) => void>();
  const whoIsIn = (tabId: number): Promise<{ frameId: number; documentId: string } | null> =>
    new Promise((ok) => {
      const timer = setTimeout(() => done(null), ANSWER_MS);
      const done = (page: { frameId: number; documentId: string } | null): void => {
        clearTimeout(timer);
        asked.delete(tabId);
        ok(page);
      };
      asked.set(tabId, done);
      chrome.tabs.sendMessage(tabId, { kind: "VISUAL", body: { step: "WHO" } }, { frameId: 0 }).catch(() => done(null));
    });

  /** One look, because a person pressed for it. A refusal is reported and not retried (ADR-0018 §2.1). */
  async function look(approve: unknown, read: unknown): Promise<unknown> {
    if ((approve !== undefined && !isApproval(approve)) || (read !== undefined && read !== true) || (read && approve !== undefined)) return { looked: false, refused: "BAD_REQUEST" };
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (typeof tab?.id !== "number") return { looked: false, refused: "NO_TAB" };
    const page = await whoIsIn(tab.id);
    if (page === null) return { looked: false, refused: "PAGE_NOT_SUPPORTED" };
    await ensureOffscreen();
    const ticket = await capture.ticketFor(tab.id, page.documentId);
    if (!ticket.ok) return { looked: false, refused: ticket.refused };
    if (ticket.route !== "GESTURE_STREAM") return { looked: false, refused: "NOT_THE_GESTURE_ROUTE" };
    return chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_LOOK", tabId: tab.id, ...page, handle: ticket.handle, ...(approve === undefined ? {} : { approve: { look: approve.look, id: approve.id, ...(approve.click === undefined ? {} : { click: approve.click }) } }), ...(read === true ? { read } : {}) });
  }
  /** What the page keeps of a card, or forget it, or fill one field from it. No picture, so no permission is asked. */
  async function toThePage(body: ToPage): Promise<unknown> {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const page = typeof tab?.id === "number" ? await whoIsIn(tab.id) : null;
    return page === null ? { ok: false, refused: "PAGE_NOT_SUPPORTED" } : chrome.tabs.sendMessage(tab!.id!, { kind: "VISUAL", body }, { documentId: page.documentId });
  }

  return {
    toolbar: (tab) => {
      if (typeof tab.id === "number") capture.grant(tab.id);
    },
    serve(message, sender, reply) {
      const m = message as { kind?: unknown; tabId?: number; frameId?: number; documentId?: string; body?: ToPage; approve?: unknown; read?: unknown; forget?: unknown; ask?: unknown };
      const answer = (work: Promise<unknown>): true => {
        work.then(reply, () => reply({ ok: false, looked: false, refused: "FAILED" }));
        return true;
      };
      if (m?.kind === "VISUAL_LOOK_REQUEST") return isFromSidePanel(sender) ? answer(look(m.approve, m.read)) : (reply({ looked: false, refused: "SENDER_NOT_ACCEPTED" }), true);
      if (m?.kind === "VISUAL_CARD_REQUEST") return isFromSidePanel(sender) ? answer(toThePage({ step: "CARD", forget: m.forget === true })) : (reply({ ok: false, refused: "SENDER_NOT_ACCEPTED" }), true);
      if (m?.kind === "VISUAL_FILL_REQUEST") return !isFromSidePanel(sender) ? (reply({ ok: false, refused: "SENDER_NOT_ACCEPTED" }), true) : !isFillAsk(m.ask) ? (reply({ ok: false, refused: "BAD_REQUEST" }), true) : answer(toThePage({ step: "FILL", ask: m.ask }));
      if (m?.kind === "VISUAL_HERE") {
        const { tabId, frameId, documentId } = identityOf(sender);
        if (isFromContentScript(sender) && tabId !== null && frameId === 0 && documentId !== null) asked.get(tabId)?.({ frameId, documentId });
        return reply(null), true;
      }
      if (m?.kind === "VISUAL_TO_PAGE") {
        if (!isFromOffscreenDocument(sender) || typeof m.tabId !== "number" || typeof m.documentId !== "string") return reply({ ok: false, refused: "SENDER_NOT_ACCEPTED" }), true;
        // Addressed to the DOCUMENT: a page that has navigated since is not there to answer.
        return answer(chrome.tabs.sendMessage(m.tabId, { kind: "VISUAL", body: m.body }, { documentId: m.documentId }));
      }
      return false;
    },
  };
};
