/**
 * SEND ONE VERIFIED FRAME TO THE PLANNER ON THIS MACHINE (ADR-0022, ADR-0024).
 *
 * NOT EXPORTED FROM THE PACKAGE, AND CALLED BY NOTHING IN THE PRODUCT. Only the interception suite of
 * ADR-0023 reaches it, by path. Connecting it needs B-02 closed and an owner's approval of ADR-0024.
 *
 * NO CALLER CAN NAME A DESTINATION. The address is a constant here, and a redirect is an error. There is no
 * argument through which a frame could be sent somewhere else.
 *
 * EVERYTHING THAT DESCRIBES THE FRAME COMES FROM THE FRAME. The manifest is built here from the verified
 * handoff and the verified frame. A caller supplies neither a manifest nor a body.
 *
 * The order is fixed, and every step returns before the one after it: who verified this, are these still
 * the verified bytes, what does the body say, does it hold a value, was it sent before, and only then the
 * request. A refusal is a code. It quotes nothing (INV-21).
 */
import { buildManifestV13, canonicalManifestJson, isReadBackFrame, isVerifiedHandoff, scanForVaultValuesAsync, sha256HexOfBytes, type AsyncLiteralOracle, type ReadBackFrame, type VerifiedHandoff } from "@pratibimb/privacy";

import { buildHandoffBody, type SentRegistry } from "./handoffContract.js";
import { inspectWebp } from "./webpContainer.js";

/** `services/vision-planner/pin.json` and `planner/app.py` name the same place. A test holds them equal. */
export const VISION_PLANNER_URL = "http://127.0.0.1:8997/v1/visual-plan";
const MAX_REPLY_CHARS = 20_000;

export type ReadBackSendRefusal =
  | "HANDOFF_NOT_VERIFIED"
  | "FRAME_NOT_READ_BACK"
  | "FRAME_CHANGED"
  | "FRAME_NOT_A_PLAIN_WEBP"
  | "MANIFEST_REFUSED"
  | "BODY_NOT_BUILT"
  | "VAULT_VALUE_IN_BODY"
  | "VALUE_CHECK_FAILED"
  | "ALREADY_SENT"
  | "TRANSPORT_FAILED"
  | "REPLY_TOO_LARGE";

export type ReadBackSendOutcome =
  /** `reply` is untrusted text. It is parsed and validated like any plan. */
  | { readonly sent: true; readonly bodySha256: string; readonly frameSha256: string; readonly status: number; readonly reply: string }
  /** `mayHaveLeft` is true only when the request itself failed: then nobody can say whether it arrived. */
  | { readonly sent: false; readonly cause: ReadBackSendRefusal; readonly mayHaveLeft: boolean };

export async function sendReadBackFrame(input: { readonly handoff: VerifiedHandoff; readonly frame: ReadBackFrame; readonly vault: AsyncLiteralOracle; readonly sent: SentRegistry; readonly timeoutMs?: number }): Promise<ReadBackSendOutcome> {
  const no = (cause: ReadBackSendRefusal, mayHaveLeft = false): ReadBackSendOutcome => ({ sent: false, cause, mayHaveLeft });
  if (!isVerifiedHandoff(input.handoff)) return no("HANDOFF_NOT_VERIFIED");
  if (!isReadBackFrame(input.frame)) return no("FRAME_NOT_READ_BACK");
  const { frame, handoff } = input;

  // One private copy: what is hashed is what is packed.
  const bytes = frame.bytes.slice();
  if ((await sha256HexOfBytes(bytes)) !== frame.sha256) return no("FRAME_CHANGED");
  const container = inspectWebp(bytes);
  if (!container.ok || container.width !== frame.width || container.height !== frame.height) return no("FRAME_NOT_A_PLAIN_WEBP");

  const manifest = buildManifestV13({ handoff, frame });
  if (!manifest.ok) return no("MANIFEST_REFUSED");
  const built = await buildHandoffBody(manifest.manifest, bytes);
  if (!built.ok || built.handoff.frameSha256 !== frame.sha256) return no("BODY_NOT_BUILT");
  try {
    if ((await scanForVaultValuesAsync(canonicalManifestJson(manifest.manifest), input.vault)) !== null) return no("VAULT_VALUE_IN_BODY");
  } catch {
    return no("VALUE_CHECK_FAILED");
  }
  if (input.sent.has(built.handoff.sha256)) return no("ALREADY_SENT");
  // Marked before the request, so a failure can never become a second copy.
  input.sent.mark(built.handoff.sha256);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 30_000);
  try {
    const response = await fetch(VISION_PLANNER_URL, {
      method: "POST",
      headers: { "content-type": built.handoff.contentType, "x-pratibimb-payload-sha256": built.handoff.sha256, "x-pratibimb-request-id": handoff.request.requestId },
      body: built.handoff.body as unknown as BodyInit,
      signal: controller.signal,
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    const reply = await response.text();
    if (reply.length > MAX_REPLY_CHARS) return no("REPLY_TOO_LARGE", true);
    return { sent: true, bodySha256: built.handoff.sha256, frameSha256: frame.sha256, status: response.status, reply };
  } catch {
    return no("TRANSPORT_FAILED", true);
  } finally {
    clearTimeout(timer);
  }
}
