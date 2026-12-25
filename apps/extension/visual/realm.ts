/**
 * THE VISUAL BUILD'S OFFSCREEN PART: the only realm that ever holds pixels of a page.
 *
 *   read the page → take ONE frame → read the page again → read the words drawn in its canvases and images (ADR-0020)
 *     → cover everything but the proven labels (ADR-0019)
 *     → encode, read every label back, ask the vault, cover more or block (ADR-0024) → keep the result for the panel
 *
 * NOTHING IS SENT. A person may choose one button, and then all of this runs once more to see whether that button is still
 * the same one. If the person also asked for a click, it gets exactly one, through the gate (`click.ts`).
 *
 * A CLICK ON A DRAWN BUTTON CANNOT WAIT FOR ALL THAT. A canvas can be redrawn, and no script can see it happen. So the word's
 * own pixels are kept from the picture the person chose it in. They are compared as soon as the new frame is there, and the
 * click follows at once. That frame is shown to nobody.
 *
 * READING A CARD is the one time that text off a picture is kept (ADR-0017 §2.3), and only because the person pressed for it.
 * It goes to the page's vault as a reply, and is dropped here. That frame is wiped, and shown to nobody.
 *
 * WHAT A DRAWING SAYS is compared with our word list here and dropped. A drawn word stays covered in the picture.
 * The verified picture is kept only so that the person can see what would be
 * shared, until the next look. Its bytes go to the side panel as a reply and to no one else.
 *
 * THE RAW FRAME IS ONE BUFFER, covered in place. The canvas it was drawn on is emptied at once, and the track is
 * stopped whatever happens.
 */
import { WEBP_QUALITY, plainWebp, verifyByReadingBack, type HeldLiteral, type PixelRect, type ReadBackFrame, type Rect, isActionWord, revealWordFor, wipeFrame, type RevealPlan, type RgbaFrame, type ShownRegion } from "@pratibimb/privacy";
import { coverFrame } from "../host-lib/default-mask";
import { identityOf, isFromContentScript, isFromSidePanel, isFromThisExtension } from "../host-lib/messages";
import { TEXT_READER_WORKER_SCRIPT } from "../host-lib/text-reader-pin";
import { createTr01Host, spawnTr01Worker } from "../host-lib/tr01-host";
import { createReleaseAuthority } from "../host-lib/value-release";
import { agree, readCardLines, type CardEntry, type CardReading } from "./card";
import { clickOnce } from "./click";
import { isApproval, type AfterClick, type Approval, type CardReport, type ClickReport, type FromPage, type LookReport, type ToPage, type View, type VisualBuild } from "./contract";
import { cropOf, findAgain, goneAfter, inFrame, looksTheSame, MAX_LINES, onlySurfaces, targetsOf, type VisualTarget } from "./targets";

interface Page {
  readonly tabId: number;
  readonly frameId: number;
  readonly documentId: string;
}
const ASK_TTL_MS = 5_000;
/** Up to a hundred lines, each read twice. */
const CARD_READ_MS = 15_000;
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
  const questions = createReleaseAuthority<string | readonly CardEntry[]>();
  const reader = createReader();
  const lines = createTr01Host({ spawn: spawnTr01Worker });
  let looking = false;
  let last: ReadBackFrame | null = null;
  /** The buttons of the last picture. Gone as soon as another look starts, so an approval works once. */
  let offered: { readonly look: string; readonly documentId: string; readonly targets: readonly VisualTarget[]; readonly pixels: ReadonlyMap<string, { readonly rect: PixelRect; readonly crop: RgbaFrame }> } | null = null;

  /** A click whose result only a picture can show. The next look answers it, and it is asked once. */
  let clicked: { readonly target: VisualTarget; readonly documentId: string; readonly view: View } | null = null;

  /** The words drawn in the page's canvases and images. A failure finds no button. It never uncovers or blocks anything. */
  async function readDrawings(frame: RgbaFrame, surfaces: readonly Rect[], scale: number): Promise<{ readonly drawn: readonly { text: string; rect: PixelRect; crop?: RgbaFrame }[]; readonly drawings: number | string }> {
    const places = surfaces.map((s) => inFrame(s, scale, frame)).filter((s): s is PixelRect => s !== null);
    if (places.length === 0) return { drawn: [], drawings: 0 };
    const only = onlySurfaces(frame, places);
    try {
      const found = await lines.detect(only);
      if (!found.ok) return { drawn: [], drawings: found.code };
      if (found.detections.length > MAX_LINES) return { drawn: [], drawings: "TOO_MANY_LINES" };
      const rects = found.detections.map((d) => inFrame(d, 1, frame)).filter((r): r is PixelRect => r !== null);
      const texts = rects.length === 0 ? [] : await inTime(reader.read(only, rects), ASK_TTL_MS, "READER_TIMEOUT");
      // Only the pixels of a word of our own list are kept.
      return { drawn: rects.map((rect, i) => ({ rect, text: texts[i] ?? "", ...(isActionWord(revealWordFor(texts[i] ?? "")) ? { crop: cropOf(frame, rect) } : {}) })), drawings: places.length };
    } catch {
      return { drawn: [], drawings: "DRAWINGS_NOT_READ" };
    } finally {
      only.rgba.fill(0);
    }
  }

  /** What the pictures of the page say about a card's holder. Text lives in this function, and an entry in its answer. */
  async function readCard(frame: RgbaFrame, surfaces: readonly Rect[], scale: number): Promise<{ readonly reading: CardReading; readonly pictures: number | string }> {
    const nothing = (pictures: number | string) => ({ reading: { entries: [], unsure: [], paymentCards: 0 }, pictures });
    const places = surfaces.map((s) => inFrame(s, scale, frame)).filter((s): s is PixelRect => s !== null);
    if (places.length === 0) return nothing(0);
    const only = onlySurfaces(frame, places);
    try {
      const found = await lines.detect(only);
      if (!found.ok) return nothing(found.code);
      if (found.detections.length > MAX_LINES) return nothing("TOO_MANY_LINES");
      const rects = found.detections.map((d) => inFrame(d, 1, frame)).filter((r): r is PixelRect => r !== null);
      if (rects.length === 0) return nothing(places.length);
      // A second crop, a little wider. A value that depends on where the crop was cut is not certain.
      const wider = rects.map((r) => inFrame({ x: r.x - 3, y: r.y - 2, w: r.w + 6, h: r.h + 4 }, 1, frame)!);
      const texts = await inTime(reader.read(only, [...rects, ...wider]), CARD_READ_MS, "READER_TIMEOUT");
      const at = (r: PixelRect): number => places.findIndex((p) => r.x + r.w / 2 >= p.x && r.x + r.w / 2 < p.x + p.w && r.y + r.h / 2 >= p.y && r.y + r.h / 2 < p.y + p.h);
      const [first, second] = [0, rects.length].map((from) => readCardLines(rects.map((rect, i) => ({ rect, picture: at(rect), text: texts[from + i] ?? "" }))));
      return { reading: agree(first!, second!), pictures: places.length };
    } catch {
      return nothing("DRAWINGS_NOT_READ");
    } finally {
      only.rgba.fill(0);
    }
  }

  async function look(page: Page, handle: string, approve: Approval | null, read: boolean): Promise<LookReport> {
    const id = crypto.randomUUID();
    // Spent here, whatever happens next (ADR-0018 §2.3).
    const was = approve !== null && offered?.look === approve.look && offered.documentId === page.documentId ? (offered.targets.find((t) => t.id === approve.id) ?? null) : null;
    const pixels = was === null ? undefined : offered?.pixels.get(was.id);
    offered = null;
    if (approve !== null && was === null) return { looked: false, refused: "UNKNOWN_BUTTON" };
    if (approve?.click === "UNAVAILABLE" && was?.source === "drawn") return { looked: false, refused: "BAD_REQUEST" };
    const pending = clicked;
    if (!read) clicked = null;
    const unseen: AfterClick | null = pending === null ? null : { label: pending.target.label, result: "UNKNOWN" };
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
      if (read) {
        const seen = after.ok && after.step === "AFTER" && plan.nothing === null ? await timed("drawings", () => readCard(frame, after.surfaces, viewport.dpr)) : { reading: { entries: [], unsure: [], paymentCards: 0 }, pictures: plan.nothing ?? "CHECK_FAILED" };
        wipeFrame(frame);
        const { entries, unsure, paymentCards } = seen.reading;
        const store = async (): Promise<CardReport["kept"]> => {
          const got = await ask({ step: "STORE", look: id, nonce: questions.arm(page, `${id}/store`, entries, ASK_TTL_MS) });
          if (!got.ok || got.step !== "STORE") throw new Error("VAULT_DID_NOT_ANSWER");
          return got.kept;
        };
        // Also when nothing was read: what the last card left behind is not this card's.
        return { looked: true, verdict: "READ", card: { kept: await timed("store", store), unsure, paymentCards, pictures: seen.pictures }, ms };
      }
      if (approve?.click !== undefined && was?.source === "drawn") {
        const no = (refused: string): ClickReport => ({ label: was.label, sent: false, refused });
        const same = plan.nothing === null && pixels !== undefined && looksTheSame(pixels.crop, frame, pixels.rect);
        wipeFrame(frame);
        const click = async (): Promise<ClickReport> => {
          if (plan.nothing !== null) return no(plan.nothing);
          if (!same) return no("LOOKS_DIFFERENT");
          const aimed = await timed("aim", () => ask({ step: "AIM", look: id, targets: [was], was: { look: approve.look, id: was.id, now: was.id, click: true } }));
          if (!aimed.ok || aimed.step !== "AIM" || aimed.same !== true) return no(aimed.ok && aimed.step === "AIM" ? (aimed.same as string | null) ?? "NOT_CHECKED" : "NOT_CHECKED");
          return timed("click", () => clickOnce({ ask, page, look: id, target: was, expect: "GONE" }));
        };
        const report = await click();
        if (report.sent !== false) clicked = { target: was, documentId: page.documentId, view: viewport };
        return { looked: true, verdict: "ACTED", clicked: report, after: unseen, ms };
      }
      // While the frame still has its pixels, and only when the page could be measured at all.
      const { drawn, drawings } = after.ok && after.step === "AFTER" && plan.nothing === null ? await timed("drawings", () => readDrawings(frame, after.surfaces, viewport.dpr)) : { drawn: [], drawings: 0 };
      const covered = coverFrame({ frame, plan, geometry: { dpr: viewport.dpr, zoom: 1, viewportCss: { w: viewport.w, h: viewport.h }, captureSize: { w: frame.width, h: frame.height }, scroll: { x: 0, y: 0 }, origin: "" } });
      if (covered.outcome === "REFUSED") return { looked: true, verdict: "BLOCKED", reason: covered.code, after: unseen, attempts: 0, ms };
      if (covered.nothing !== null) return { looked: true, verdict: "BLOCKED", reason: covered.nothing, after: unseen, attempts: 0, ms };
      const shown: ShownRegion[] = covered.regions.flatMap((r) => r.pixelRects.map((rect) => ({ word: r.word, rect, ...(r.pixelRects.length > 1 ? { partial: true } : {}) })));
      const holdsSurvivor = async (text: string): Promise<HeldLiteral> => {
        const nonce = questions.arm(page, id, text, ASK_TTL_MS);
        const got = await ask({ step: "ASK", look: id, nonce });
        if (!got.ok || got.step !== "ASK") throw new Error("VAULT_DID_NOT_ANSWER");
        return got.held ? { held: true, piiClass: got.piiClass as never } : { held: false };
      };
      const out = await timed("verify", () => verifyByReadingBack({ frame, shown, ports: { encode, read: (f, rects) => reader.read(f, rects), holdsSurvivor } }));
      if (out.verdict === "BLOCKED") return { looked: true, verdict: "BLOCKED", reason: out.reason, after: unseen, attempts: out.report.attempts, ms };
      const found = targetsOf({ shown: out.frame.shown, drawn, scale: viewport.dpr });
      const again = was === null ? null : findAgain(was, found);
      const aimed = await timed("aim", () => ask({ step: "AIM", look: id, targets: found, was: approve !== null && again?.ok ? { look: approve.look, id: approve.id, now: again.target.id, click: approve.click !== undefined } : null }));
      const targets = aimed.ok && aimed.step === "AIM" ? found.filter((t) => aimed.buttons.includes(t.id)) : [];
      const same = again === null ? null : !again.ok ? again.refused : aimed.ok && aimed.step === "AIM" ? (aimed.same ?? "NOT_CHECKED") : "NOT_CHECKED";
      const approved = same === null ? null : same === true && again?.ok ? ({ ok: true, id: again.target.id } as const) : ({ ok: false, refused: same === true ? "NOT_CHECKED" : same } as const);
      const gone = pending === null ? null : { label: pending.target.label, result: goneAfter(pending, { documentId: page.documentId, view: viewport, targets: found, drawings }) };
      const expect = approve?.click;
      const click = expect !== undefined && approved?.ok && again?.ok ? await timed("click", () => clickOnce({ ask, page, look: id, target: again.target, expect })) : null;
      if (click !== null && click.sent !== false && expect === "GONE") clicked = { target: again!.ok ? again!.target : was!, documentId: page.documentId, view: viewport };
      offered = { look: id, documentId: page.documentId, targets, pixels: new Map(targets.flatMap((t) => drawn.flatMap((d) => (t.source === "drawn" && d.crop && d.rect.x === Math.round(t.rect.x * viewport.dpr) && d.rect.y === Math.round(t.rect.y * viewport.dpr) ? [[t.id, { rect: d.rect, crop: d.crop }] as const] : [])))) };
      last = out.frame;
      const area = out.frame.shown.reduce((n, s) => n + s.rect.w * s.rect.h, 0);
      return { looked: true, verdict: "VERIFIED", words: out.frame.shown.map((s) => s.word), buttons: { look: id, viewport: { w: viewport.w, h: viewport.h }, targets, not: aimed.ok && aimed.step === "AIM" ? aimed.not : {}, drawings, approved, clicked: click }, after: gone, attempts: out.report.attempts, shownShare: +(area / (frame.width * frame.height)).toFixed(4), bytes: out.frame.bytes.length, ms };
    } finally {
      questions.revokeAll();
      void ask({ step: "END", look: id }).catch(() => undefined);
    }
  }

  return {
    serve(message, sender, reply) {
      const m = message as { kind?: unknown; tabId?: number; frameId?: number; documentId?: string; handle?: string; look?: string; nonce?: string; approve?: unknown; read?: unknown };
      if (m?.kind === "VISUAL_LOOK") {
        // Only the service worker: this extension, no tab, and not one of its pages.
        if (!isFromThisExtension(sender) || sender.tab || isFromSidePanel(sender)) return reply({ looked: false, refused: "SENDER_NOT_ACCEPTED" }), true;
        if (m.approve !== undefined && !isApproval(m.approve)) return reply({ looked: false, refused: "BAD_REQUEST" }), true;
        if (looking) return reply({ looked: false, refused: "ALREADY_LOOKING" }), true;
        looking = true;
        look({ tabId: m.tabId!, frameId: m.frameId!, documentId: m.documentId! }, m.handle!, isApproval(m.approve) ? m.approve : null, m.read === true)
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
        return reply(!got?.released ? { released: false } : typeof got.payload === "string" ? { released: true, text: got.payload } : { released: true, entries: got.payload }), true;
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
