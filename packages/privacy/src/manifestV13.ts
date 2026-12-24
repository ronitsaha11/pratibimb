/**
 * THE REDACTION MANIFEST, v1.3 (ADR-0019 §4, ADR-0020 §2.3). The wire form for a frame covered by default.
 *
 * v1.3 is v1.2 plus exactly three things, and only ever travels WITH a frame:
 *   - `capture.mask_policy`: `"default_masked"`. Every pixel is covered except the reveals;
 *   - `reveals[]`: `{ label, bbox }`, what still shows and where, in CSS px;
 *   - `visual_targets[]`: `{ id, kind, label, bbox }`, what recognised text may be acted on.
 * A structure-only body stays v1.2.
 *
 * EVERY LABEL IS AN ENTRY OF OUR OWN LIST (`revealWords.ts`), spelled as the list spells it. It cannot
 * carry page text, whoever built the manifest. A reveal does not name an element: a heading is often not
 * in the element graph, and the word already says what is shown.
 *
 * ONE PARSER FOR WHAT THE VERSIONS SHARE. The additions are checked here and removed, and the rest goes
 * through `parseManifestV12`, so the two versions cannot drift apart.
 *
 * Pure: no browser API, no network, no model.
 */
import { isVerifiedHandoff, type VerifiedHandoff } from "./handoff.js";
import { buildManifestV12, parseManifestV12, type CaptureV12, type ManifestRefusalCode, type ManifestV12 } from "./manifestV12.js";
import { isReadBackFrame, type ReadBackFrame } from "./readBack.js";
import { isActionWord, isRevealWord, type ActionWord, type RevealWord } from "./revealWords.js";

export const MANIFEST_VERSION_V13 = "1.3" as const;
/** More than this on one screen is not a page a person is reading. */
export const MAX_SHOWN_LABELS = 500;
export const MAX_VISUAL_TARGETS = 50;

type Box = readonly [number, number, number, number];
export interface RevealV13 {
  readonly label: RevealWord;
  readonly bbox: Box;
}
export interface VisualTargetV13 {
  readonly id: string;
  readonly kind: "visual_text";
  readonly label: ActionWord;
  readonly bbox: Box;
}
export interface ManifestV13 extends Omit<ManifestV12, "manifest_version" | "capture" | "verified"> {
  readonly manifest_version: "1.3";
  readonly capture: Extract<CaptureV12, { format: "webp" }> & { readonly mask_policy: "default_masked" };
  readonly reveals: readonly RevealV13[];
  readonly visual_targets: readonly VisualTargetV13[];
  /** Always true: a frame that did not pass the read-back verifier has no v1.3 manifest. */
  readonly verified: true;
}

export type ManifestParseV13 = { readonly ok: true; readonly manifest: ManifestV13 } | { readonly ok: false; readonly code: ManifestRefusalCode; readonly path: string; readonly detail: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const exactly = (o: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

/** Parse and validate a v1.3 manifest. Strict; a refusal names the path and never quotes a value. */
export function parseManifestV13(input: unknown): ManifestParseV13 {
  const no = (path: string, detail: string): ManifestParseV13 => ({ ok: false, code: "MALFORMED_MANIFEST", path, detail });
  try {
    if (!isObj(input)) return no("$", "not an object");
    const { reveals, visual_targets, ...shared } = input;
    if (input["manifest_version"] !== MANIFEST_VERSION_V13) return no("$.manifest_version", "not 1.3");
    if (!isObj(input["capture"])) return no("$.capture", "not an object");
    const { mask_policy, ...capture } = input["capture"];
    if (mask_policy !== "default_masked") return no("$.capture.mask_policy", "not default_masked");
    if (capture["format"] !== "webp") return no("$.capture.format", "v1.3 describes a frame; structure-only stays v1.2");
    const base = parseManifestV12({ ...shared, capture, manifest_version: "1.2" });
    if (!base.ok) return base;
    if (base.manifest.verified !== true) return no("$.verified", "a covered frame is sent only when verified");
    const c = base.manifest.capture as Extract<CaptureV12, { format: "webp" }>;
    if (!(c.scale_to_css > 0)) return no("$.capture.scale_to_css", "not positive");
    const right = c.w * c.scale_to_css + 1e-6;
    const bottom = c.h * c.scale_to_css + 1e-6;
    const box = (v: unknown): Box | null => {
      if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
      const [x, y, w, h] = v as [number, number, number, number];
      return x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= right && y + h <= bottom ? [x, y, w, h] : null;
    };

    if (!Array.isArray(reveals) || reveals.length === 0 || reveals.length > MAX_SHOWN_LABELS) return no("$.reveals", "not a list of a permitted length");
    const shown: RevealV13[] = [];
    for (const [i, r] of reveals.entries()) {
      if (!isObj(r) || !exactly(r, ["label", "bbox"])) return no(`$.reveals[${i}]`, "not exactly a label and a box");
      if (!isRevealWord(r["label"])) return no(`$.reveals[${i}].label`, "not on the word list");
      const bbox = box(r["bbox"]);
      if (bbox === null) return no(`$.reveals[${i}].bbox`, "not a box inside the frame");
      shown.push({ label: r["label"], bbox });
    }

    if (!Array.isArray(visual_targets) || visual_targets.length > MAX_VISUAL_TARGETS) return no("$.visual_targets", "not a list of a permitted length");
    const targets: VisualTargetV13[] = [];
    const ids = new Set(base.manifest.elements.map((e) => e.id));
    for (const [i, t] of visual_targets.entries()) {
      const p = `$.visual_targets[${i}]`;
      if (!isObj(t) || !exactly(t, ["id", "kind", "label", "bbox"])) return no(p, "not exactly an id, a kind, a label and a box");
      const id = t["id"];
      if (typeof id !== "string" || !/^v[1-9]\d{0,2}$/.test(id)) return no(`${p}.id`, "not a visual target id");
      if (ids.has(id)) return no(`${p}.id`, "already used on this page");
      ids.add(id);
      if (t["kind"] !== "visual_text") return no(`${p}.kind`, "not visual_text");
      if (!isActionWord(t["label"])) return no(`${p}.label`, "not on the action word list");
      const bbox = box(t["bbox"]);
      if (bbox === null) return no(`${p}.bbox`, "not a box inside the frame");
      targets.push({ id, kind: "visual_text", label: t["label"], bbox });
    }
    return { ok: true, manifest: { ...base.manifest, manifest_version: "1.3", capture: { ...c, mask_policy: "default_masked" }, reveals: shown, visual_targets: targets, verified: true } };
  } catch {
    return no("$", "unparseable");
  }
}

export type Manifest = ManifestV12 | ManifestV13;
/** Either version, by what it says it is. Anything that does not say 1.3 is judged as v1.2. */
export const parseManifest = (input: unknown): ReturnType<typeof parseManifestV12> | ManifestParseV13 =>
  isObj(input) && input["manifest_version"] === MANIFEST_VERSION_V13 ? parseManifestV13(input) : parseManifestV12(input);

export type BuildManifestV13Outcome = { readonly ok: true; readonly manifest: ManifestV13 } | { readonly ok: false; readonly code: "HANDOFF_NOT_VERIFIED" | "FRAME_NOT_READ_BACK" | "FRAME_NOT_OF_THIS_CAPTURE" | ManifestRefusalCode; readonly detail: string };

/**
 * Build the manifest that describes a frame the read-back verifier passed.
 *
 * The reveals are taken FROM THE VERIFIED FRAME, never from the caller: what the manifest says is shown is
 * what was read back. `visual_targets` stays empty until ADR-0020 is built. The result goes through the
 * parser, so this cannot emit what the parser refuses.
 */
export function buildManifestV13(input: { readonly handoff: VerifiedHandoff; readonly frame: ReadBackFrame }): BuildManifestV13Outcome {
  const { handoff, frame } = input;
  if (!isVerifiedHandoff(handoff)) return { ok: false, code: "HANDOFF_NOT_VERIFIED", detail: "the handoff was not produced by the privacy verifier" };
  if (!isReadBackFrame(frame)) return { ok: false, code: "FRAME_NOT_READ_BACK", detail: "the frame was not passed by the read-back verifier" };
  if (frame.width !== handoff.capture.w || frame.height !== handoff.capture.h) return { ok: false, code: "FRAME_NOT_OF_THIS_CAPTURE", detail: "the frame and the handoff differ in size, so one scale cannot describe both" };
  const structure = buildManifestV12({ handoff, frame: null });
  if (!structure.ok) return { ok: false, code: structure.code === "FRAME_NOT_MASK_VERIFIED" ? "MALFORMED_MANIFEST" : structure.code, detail: structure.detail };
  const s = structure.manifest.capture.scale_to_css;
  const parsed = parseManifestV13({
    ...structure.manifest,
    manifest_version: "1.3",
    capture: { ...structure.manifest.capture, format: "webp", q: 62, mask_policy: "default_masked" },
    reveals: frame.shown.map(({ word, rect }) => ({ label: word, bbox: [rect.x * s, rect.y * s, rect.w * s, rect.h * s] })),
    visual_targets: [],
  });
  return parsed.ok ? { ok: true, manifest: parsed.manifest } : { ok: false, code: parsed.code, detail: `${parsed.path}: ${parsed.detail}` };
}

/** The same page without its frame: v1.2, structure-only, with nothing that described the frame. */
export function withoutFrame(manifest: Manifest): ManifestV12 {
  const { q: _q, mask_policy: _policy, ...capture } = manifest.capture as unknown as Record<string, unknown>;
  const { reveals: _reveals, visual_targets: _targets, ...shared } = manifest as ManifestV12 & { reveals?: unknown; visual_targets?: unknown };
  return { ...shared, manifest_version: "1.2", capture: { ...capture, format: "none" } as CaptureV12 };
}
