import { FIELD } from "./shared";
/** Everything this worker is ever given, in either direction. */
const seen: unknown[] = [];
const note = <T>(x: T): T => { seen.push(JSON.parse(JSON.stringify(x ?? null))); return x; };
chrome.runtime.onMessage.addListener((m) => { note({ received: m }); return false; });
const toOffscreen = async (m: object) => note(await chrome.runtime.sendMessage({ target: "offscreen", ...m }));
const toFrame = async (tabId: number, frameId: number, m: object) => note(await chrome.tabs.sendMessage(tabId, m, { frameId }).catch((e: Error) => ({ error: e.message })));
Object.assign(globalThis, {
  spike: {
    ready: async () => { if (!(await chrome.offscreen.hasDocument())) await chrome.offscreen.createDocument({ url: "offscreen.html", reasons: [chrome.offscreen.Reason.WORKERS], justification: "spike" }); return true; },
    documentOf: async (tabId: number, frameId = 0) => (await chrome.webNavigation.getFrame({ tabId, frameId }))?.documentId,
    frames: async (tabId: number) => (await chrome.webNavigation.getAllFrames({ tabId }))?.map((f) => f.frameId),
    arm: (binding: object, ttlMs: number) => toOffscreen({ kind: "ARM", binding, ttlMs }),
    cancel: () => toOffscreen({ kind: "CANCEL" }),
    deliver: (tabId: number, frameId: number, nonce: string, field = FIELD) => toFrame(tabId, frameId, { kind: "CAPABILITY", nonce, field }),
    check: (tabId: number, frameId = 0) => toFrame(tabId, frameId, { kind: "CHECK" }),
    leak: () => toOffscreen({ kind: "LEAK_ON_PURPOSE" }),
    storage: async () => JSON.stringify([await chrome.storage.local.get(null), await chrome.storage.session.get(null)]),
    seen: () => JSON.stringify(seen),
    tabs: async () => (await chrome.tabs.query({})).map((t) => ({ id: t.id, url: t.url })),
  },
});
