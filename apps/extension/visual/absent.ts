/**
 * WHAT `#visual` IS IN EVERY BUILD BUT THE VISUAL ONE: nothing.
 *
 * `wxt.config.ts` resolves the alias here unless `PHASE2_VISUAL=1` is set. The callers are behind a constant
 * that is `false` in those builds, so not even this file is left in a product bundle. A test compares the
 * product's files, byte for byte, with the ones the Phase 1 branch builds.
 */
import type { VisualBuild } from "./contract";
export const visual: VisualBuild | null = null;
