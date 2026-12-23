/** A second extension page. It listens to everything, as a side panel would. */
const seen: unknown[] = [];
chrome.runtime.onMessage.addListener((m) => { seen.push(m); return false; });
Object.assign(globalThis, { seen: () => JSON.stringify(seen) });
