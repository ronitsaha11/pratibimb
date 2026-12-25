/**
 * The text recogniser's packaged files (ADR-0017 §4), hashed at build time and again before a session exists.
 * Self-contained, like `tr01-pin.ts`: the build reads it before any alias does.
 *
 * NOT ADOPTED. QG-03 is not claimed: Firefox on Linux is unmeasured (P2-MS07a). It is packaged in the Phase 2
 * visual development build only, which nobody ships.
 */
export const TEXT_READER_PACKAGE = Object.freeze({
  model: Object.freeze({ name: "text-reader.onnx", bytes: 7_848_423, sha256: "b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f", from: "models/phase2/en-ppocrv5-mobile-rec/inference.onnx" }),
  dictionary: Object.freeze({ name: "text-reader.yml", bytes: 3_964, sha256: "27e91d0582f40168aa218303c76e184bc78fa7a5d105aad0cfbad8458b441067", from: "models/phase2/en-ppocrv5-mobile-rec/inference.yml" }),
});
export const TEXT_READER_WORKER_SCRIPT = "visual-reader.js";
