/** `#visual` in a Phase 2 visual build. Four realms, four installers; each bundle keeps only its own. */
import type { VisualBuild } from "./contract";
import { visualPage } from "./page";
import { visualPanel } from "./panel";
import { visualRealm } from "./realm";
import { visualWorker } from "./worker";
export const visual: VisualBuild | null = { worker: visualWorker, realm: visualRealm, page: visualPage, panel: visualPanel };
