/**
 * THE VISUAL BUILD'S OFFSCREEN PART: the only realm that ever holds pixels of a page.
 *
 *   read the page → take ONE frame → read the page again → cover everything but the proven labels (ADR-0019)
 *     → encode, read every label back, ask the vault, cover more or block (ADR-0024) → keep the result for the panel
 *
 * AND THEN IT STOPS. Nothing is sent. The verified picture is kept only so that the person can see what would be
 * shared, until the next look. Its bytes go to the side panel as a reply and to no one else.
 *
 * THE RAW FRAME IS ONE BUFFER, covered in place. The canvas it was drawn on is emptied at once, and the track is
 * stopped whatever happens.
 */
import { WEBP_QUALITY, plainWebp, verifyByReadingBack, type HeldLiteral, type PixelRect, type ReadBackFrame, type RevealPlan, type RgbaFrame, type ShownRegion } from "@pratibimb/privacy";
import { coverFrame } from "../host-lib/default-mask";
import { identityOf, isFromContentScript, isFromSidePanel, isFromThisExtension } from "../host-lib/messages";
import { TEXT_READER_WORKER_SCRIPT } from "../host-lib/text-reader-pin";
import { createReleaseAuthority } from "../host-lib/value-release";
import type { FromPage, LookReport, ToPage, VisualBuild } from "./contract";

interface Page {
  readonly tabId: number;
  readonly frameId: number;
  readonly documentId: string;
}
const ASK_TTL_MS = 5_000;
const READER_START_MS = 20_000;

const inTime = <T>(work: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(what)), ms); })]).finally(() => clearTimeout(timer));
};

/** The recogniser, in its own worker. One failure ends that worker: the next look starts a clean one. */
function createReader() {
  let worker: Worker | null = null;
  let ready: Promise<void> | null = null;
  let next = 0;
  const waiting = new Map<number, { ok: (texts: readonly string[]) => void; no: (e: Error) => void }>();
  const stop = (why: string): void => {
    worker?.terminate();
    worker = null;
    ready = null;
    for (const w of waiting.values()) w.no(new Error(why));
    waiting.clear();
  };
  const start = (): Promise<void> =>
    (ready ??= inTime(
      new Promise<void>((ok, no) => {
        const w = (worker = new Worker(chrome.runtime.getURL(TEXT_READER_WORKER_SCRIPT)));
        w.onerror = () => no(new Error("READER_CRASHED"));
        w.onmessage = ({ data }: MessageEvent<{ type?: string; id?: number; texts?: readonly string[] }>) => {
          if (data.type === "READY") return ok();
          const asked = typeof data.id === "number" ? waiting.get(data.id) : undefined;
          if (asked === undefined) return no(new Error("READER_REFUSED"));
          waiting.delete(data.id!);
          if (data.type === "LINES" && Array.isArray(data.texts)) asked.ok(data.texts);
          else asked.no(new Error("READER_REFUSED"));
        };
      }),
      READER_START_MS,
      "READER_DID_NOT_START"
    ).catch((e: Error) => {
      stop(e.message);
      throw e;
    }));
  return {
    start,
    stop,
    async read(frame: RgbaFrame, rects: readonly PixelRect[]): Promise<readonly string[]> {
      await start();
      const id = (next += 1);
      return new Promise((ok, no) => {
        waiting.set(id, { ok, no });
        worker!.postMessage({ type: "READ", id, width: frame.width, height: frame.height, rgba: frame.rgba, rects });
      });
    },
  };
}

/** One frame of the tab, as pixels. The track is stopped in every case, and the canvas keeps nothing. */
async function takeFrame(handle: string, viewport: { readonly w: number; readonly h: number; readonly dpr: number }): Promise<RgbaFrame> {
  const max = (n: number): number => Math.round(n * viewport.dpr);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: handle, minWidth: max(viewport.w), maxWidth: max(viewport.w), minHeight: max(viewport.h), maxHeight: max(viewport.h) } } } as unknown as MediaStreamConstraints);
  try {
    const track = stream.getVideoTracks()[0];
    if (!track) throw new Error("NO_TRACK");
    const bitmap = await new (globalThis as unknown as { ImageCapture: new (t: MediaStreamTrack) => { grabFrame(): Promise<ImageBitmap> } }).ImageCapture(track).grabFrame();
    return pixelsOf(bitmap);
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
function pixelsOf(bitmap: ImageBitmap): RgbaFrame {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { width, height, data } = g.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  return { width, height, rgba: data };
}
async function encode(frame: RgbaFrame): Promise<{ bytes: Uint8Array; decoded: RgbaFrame }> {
  const canvas = new OffscreenCanvas(frame.width, frame.height);
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(frame.rgba), frame.width, frame.height), 0, 0);
  const bytes = plainWebp(new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality: WEBP_QUALITY })).arrayBuffer()));
  canvas.width = 0;
  if (bytes === null) throw new Error("NOT_A_WEBP");
  return { bytes, decoded: pixelsOf(await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }))) };
}

export const visualRealm: VisualBuild["realm"] = () => {
  const questions = createReleaseAuthority<string>();
  const reader = createReader();
  let looking = false;
  let last: ReadBackFrame | null = null;

  async function look(page: Page, handle: string): Promise<LookReport> {
    const id = crypto.randomUUID();
    const ms: Record<string, number> = {};
    const timed = async <T>(name: string, work: () => Promise<T> | T): Promise<T> => {
      const t = performance.now();
      try {
        return await work();
      } finally {
        ms[name] = Math.round(performance.now() - t);
      }
    };
    const ask = async (body: ToPage): Promise<FromPage> => ((await chrome.runtime.sendMessage({ kind: "VISUAL_TO_PAGE", ...page, body })) as FromPage | undefined) ?? { ok: false, refused: "NO_ANSWER" };
    last = null;
    // Before anything is captured: a frame nobody can check is not worth taking.
    await timed("reader", () => reader.start());
    try {
      const before = await timed("before", () => ask({ step: "BEFORE", look: id }));
      if (!before.ok || before.step !== "BEFORE") return { looked: false, refused: before.ok ? "BAD_ANSWER" : before.refused };
      const { viewport } = before;
      const frame = await timed("capture", () => takeFrame(handle, viewport));
      const after = await timed("after", () => ask({ step: "AFTER", look: id }));
      const plan: RevealPlan = after.ok && after.step === "AFTER" ? after.plan : { reveals: [], viewport, nothing: "CHECK_FAILED", withheld: {} };
      const covered = coverFrame({ frame, plan, geometry: { dpr: viewport.dpr, zoom: 1, viewportCss: { w: viewport.w, h: viewport.h }, captureSize: { w: frame.width, h: frame.height }, scroll: { x: 0, y: 0 }, origin: "" } });
      if (covered.outcome === "REFUSED") return { looked: true, verdict: "BLOCKED", reason: covered.code, attempts: 0, ms };
      if (covered.nothing !== null) return { looked: true, verdict: "BLOCKED", reason: covered.nothing, attempts: 0, ms };
      const shown: ShownRegion[] = covered.regions.flatMap((r) => r.pixelRects.map((rect) => ({ word: r.word, rect, ...(r.pixelRects.length > 1 ? { partial: true } : {}) })));
      const holdsSurvivor = async (text: string): Promise<HeldLiteral> => {
        const nonce = questions.arm(page, id, text, ASK_TTL_MS);
        const got = await ask({ step: "ASK", look: id, nonce });
        if (!got.ok || got.step !== "ASK") throw new Error("VAULT_DID_NOT_ANSWER");
        return got.held ? { held: true, piiClass: got.piiClass as never } : { held: false };
      };
      const out = await timed("verify", () => verifyByReadingBack({ frame, shown, ports: { encode, read: (f, rects) => reader.read(f, rects), holdsSurvivor } }));
      if (out.verdict === "BLOCKED") return { looked: true, verdict: "BLOCKED", reason: out.reason, attempts: out.report.attempts, ms };
      last = out.frame;
      const area = out.frame.shown.reduce((n, s) => n + s.rect.w * s.rect.h, 0);
      return { looked: true, verdict: "VERIFIED", words: out.frame.shown.map((s) => s.word), attempts: out.report.attempts, shownShare: +(area / (frame.width * frame.height)).toFixed(4), bytes: out.frame.bytes.length, ms };
    } finally {
      questions.revokeAll();
      void ask({ step: "END", look: id }).catch(() => undefined);
    }
  }

  return {
    serve(message, sender, reply) {
      const m = message as { kind?: unknown; tabId?: number; frameId?: number; documentId?: string; handle?: string; look?: string; nonce?: string };
      if (m?.kind === "VISUAL_LOOK") {
        // Only the service worker: this extension, no tab, and not one of its pages.
        if (!isFromThisExtension(sender) || sender.tab || isFromSidePanel(sender)) return reply({ looked: false, refused: "SENDER_NOT_ACCEPTED" }), true;
        if (looking) return reply({ looked: false, refused: "ALREADY_LOOKING" }), true;
        looking = true;
        look({ tabId: m.tabId!, frameId: m.frameId!, documentId: m.documentId! }, m.handle!)
          .catch((e: unknown): LookReport => ({ looked: false, refused: e instanceof Error && /^[A-Z_]{3,40}$/.test(e.message) ? e.message : "CAPTURE_FAILED" }))
          .then((report) => {
            looking = false;
            reply(report);
          });
        return true;
      }
      if (m?.kind === "VISUAL_COLLECT") {
        const { tabId, frameId, documentId } = identityOf(sender);
        const got = isFromContentScript(sender) ? questions.redeem(m.nonce ?? "", m.look ?? "", { tabId, frameId, documentId }) : null;
        return reply(got?.released ? { released: true, text: got.payload } : { released: false }), true;
      }
      if (m?.kind === "VISUAL_PICTURE") {
        if (!isFromSidePanel(sender) || last === null) return reply(null), true;
        let binary = "";
        for (let i = 0; i < last.bytes.length; i += 0x8000) binary += String.fromCharCode(...last.bytes.subarray(i, i + 0x8000));
        return reply({ webp: btoa(binary), width: last.width, height: last.height }), true;
      }
      return false;
    },
  };
};
