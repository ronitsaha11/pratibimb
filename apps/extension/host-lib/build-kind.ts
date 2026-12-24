/**
 * WHICH OF THE THREE BUILDS IS THIS? (ADR-0016 §2.2) Pure, and self-contained: `wxt.config.ts` reads it before
 * any bundler alias exists.
 *
 *   product    no flag. The Phase 1 product: DOM only, no capture, nothing of Phase 2 in the bundle.
 *   visual     PHASE2_VISUAL=1, exactly. The Phase 2 build a person uses.
 *   evidence   any probe flag, as before.
 *
 * The visual flag is NOT one of the evidence flags: those also bring diagnostic hooks and a wider network policy.
 * Asking for both is a mistake, and stops the build.
 */
export const PROBE_FLAGS = ["E6_PROBE", "STRUCTURAL_PROBE", "TR01_PROBE", "EGRESS_EVIDENCE_PROBE", "M3_WORKER_FRAME"] as const;
export type BuildKind = "product" | "visual" | "evidence";

export function buildKindOf(env: Readonly<Record<string, string | undefined>>): BuildKind {
  const probes = PROBE_FLAGS.filter((flag) => env[flag] === "1");
  const visual = env["PHASE2_VISUAL"] === "1";
  if (visual && probes.length > 0) throw new Error(`PHASE2_VISUAL=1 cannot be combined with ${probes.join(", ")} (ADR-0016 §2.2): a visual build carries no diagnostic hook.`);
  return visual ? "visual" : probes.length > 0 ? "evidence" : "product";
}

export const VISUAL_BUILD_NAME = "PratiBimb — Page Assistant (Phase 2 visual, development build)";
/** Beside the product's own output, never in its place. Inside `.output/`, which git ignores. */
export const VISUAL_OUT_DIR = ".output/visual";
/** The visual build's one extra entry point. Every other build is told to leave it out. */
export const PRODUCT_ENTRYPOINTS = ["background", "content", "offscreen", "sidepanel", "tr01-worker"] as const;
