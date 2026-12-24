/**
 * The text recogniser's dedicated worker, IN THE PHASE 2 VISUAL BUILD ONLY. `wxt.config.ts` leaves this entry point
 * out of every other build. Created only by `visual/realm.ts`.
 *
 * Browser glue, as in `tr01-worker.ts`: the pinned runtime, two pinned files from this package, and the reading in
 * `host-lib/text-reader.ts`. Text goes back to the document that asked and to nobody else. A failure is a REFUSED
 * without a reason, because a reason could quote what was read.
 */
import { loadVerifiedModel, ORT_PIN } from "@pratibimb/security";
import { bootstrapOrtRealm, createPinnedInferenceSession, resolvePackagedAsset } from "../entrypoints/ortRuntime";
import { readDictionary, readLines, type InferLine } from "../host-lib/text-reader";
import { TEXT_READER_PACKAGE } from "../host-lib/text-reader-pin";

interface Scope {
  importScripts(...urls: string[]): void;
  postMessage(message: unknown): void;
  onmessage: ((event: { data: { type?: string; id: number; width: number; height: number; rgba: Uint8ClampedArray; rects: { x: number; y: number; w: number; h: number }[] } }) => void) | null;
  ort?: { Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown };
}

export default defineUnlistedScript(() => {
  const scope = globalThis as unknown as Scope;
  scope.importScripts(resolvePackagedAsset(ORT_PIN.bundle.name));
  const ready = (async () => {
    const ort = scope.ort!;
    await bootstrapOrtRealm("visual-reader", ort as never);
    const [model, yml] = await Promise.all([TEXT_READER_PACKAGE.model, TEXT_READER_PACKAGE.dictionary].map((pin) => loadVerifiedModel({ pin, resolveAssetUrl: resolvePackagedAsset })));
    const dictionary = readDictionary(new TextDecoder().decode(yml!.bytes));
    const session = (await createPinnedInferenceSession(ort as never, model!.bytes, { executionProviders: ["wasm"] })) as { inputNames: string[]; outputNames: string[]; run(f: Record<string, unknown>): Promise<Record<string, { data: Float32Array; dims: readonly number[] }>> };
    const infer: InferLine = async (t) => (await session.run({ [session.inputNames[0]!]: new ort.Tensor("float32", t.data, [...t.dims]) }))[session.outputNames[0]!]!;
    return { infer, dictionary };
  })();
  ready.then(() => scope.postMessage({ type: "READY" }), () => scope.postMessage({ type: "REFUSED" }));

  scope.onmessage = ({ data }) => {
    if (data?.type !== "READ") return;
    ready
      .then(({ infer, dictionary }) => readLines({ width: data.width, height: data.height, rgba: data.rgba }, data.rects, infer, dictionary))
      .then((texts) => scope.postMessage({ type: "LINES", id: data.id, texts }), () => scope.postMessage({ type: "REFUSED", id: data.id }))
      .finally(() => data.rgba.fill(0));
  };
});
