/**
 * `@pratibimb/privacy` — the privacy firewall: the client-side boundary a value must cross before
 * anything outside the machine learns that it exists.
 *
 * The product thesis is that PratiBimb is a privacy firewall that happens to power an agent. This
 * package is that firewall's enforcement half:
 *
 *     local values → classify → validate → tokenise (or mask) → verified handoff → ledger
 *                                      ↘ memory-only vault ↘ bind + human grant → rehydrate
 *
 * WHAT IT ENFORCES, in the narrow sense that "enforce" is honest here: a sensitive value does not
 * reach the handoff, and it is enforced twice — the assembler writes only references and shape
 * hints, and the verifier then scans the finished bytes against the vault's own contents and refuses
 * if anything survived, whichever code path put it there.
 *
 * WHAT IT IS NOT. A **reconstruction**, not the recovery of an earlier implementation — see the
 * package README for the provenance of that claim. It is a prototype: the vault is memory-only and
 * not production storage, the name detector is a demo-safe shape test and not name recognition,
 * there is no egress client so the ledger records intent rather than transmission, and no claim is
 * made here about general PII recall or non-inferability.
 *
 * It changes nothing in `@pratibimb/perception`: `VerifiedHandoff` is built from perception's own
 * `SanitizedHandoff` shape by widening one field, in this package.
 */
export {
  PII_CLASSES,
  TIER_OF,
  TOKENISABLE_CLASSES,
  asPiiClass,
  isCriticalField,
  isTokenisable,
  mostProtective,
  mostProtectiveOf,
  protectionRank,
  type FieldClass,
  type PiiClass,
  type Tier,
} from "./classes.js";

export {
  isAadhaarNumber,
  isDateOfBirth,
  isDemoSafeName,
  isIndianMobile,
  isOtpShaped,
  normaliseAadhaar,
  normaliseIndianMobile,
  verhoeffValid,
} from "./validators.js";

export {
  classifyField,
  classifyObserved,
  classifyValue,
  type Classification,
  type ObservedField,
  type ObservedFieldShape,
} from "./classify.js";

export { OrdinalCounter, formatToken, isToken, parseToken, type ParsedToken } from "./tokens.js";

export { classifyText, classMarker, findPii, scrubGoal, scrubText, type PiiSpan, type ScrubbedText } from "./embedded.js";

export {
  gstinCheckCharacter,
  isEmail,
  isGstin,
  isIfsc,
  isIfscShaped,
  isPan,
  isPaymentCard,
  isUpiId,
  isVehicleRegistration,
  luhnValid,
} from "./identifiers.js";

export { fieldRoleOf, hintFor, type Hint, type HintKind } from "./hints.js";

export { containsSecret, digitFold, textFold } from "./normalise.js";

export {
  Vault,
  createVault,
  type RefDescriptor,
  type StoreOutcome,
  type StoreRefusalCause,
  type StoreRequest,
  type VaultSessionContext,
} from "./vault.js";

export {
  createVaultView,
  type AsyncLiteralOracle,
  type HeldLiteral,
  type LiteralOracle,
  type VaultFacade,
  type VaultReader,
  type VaultView,
  type VaultViewContext,
} from "./vaultView.js";

export {
  isVerifiedHandoff,
  scanForVaultValues,
  scanForVaultValuesAsync,
  serializeHandoff,
  verifyHandoff,
  type HandoffBody,
  type HandoffDraft,
  type HandoffRequest,
  type Redaction,
  type VerificationContext,
  type VerificationOutcome,
  type VerificationRefusalCause,
  type VerifiedHandoff,
} from "./handoff.js";

export {
  EgressLedger,
  createLedger,
  sha256Hex,
  type LedgerEntry,
  type LedgerOutcome,
  type LedgerRefusalCause,
} from "./ledger.js";

export {
  buildHandoffDraft,
  classifyObservation,
  fingerprintOf,
  sanitize,
  type AssembleContext,
  type ClassifyContext,
  type ClassifyOutcome,
  type HandoffParts,
  type SanitizeContext,
  type SanitizeInput,
  type SanitizeOutcome,
  type SanitizeRefusalCause,
  type SanitizeReport,
} from "./sanitize.js";

export {
  bind,
  classOriginKey,
  findUseGrant,
  rehydrate,
  type BindCause,
  type BindContext,
  type RehydrateContext,
  type BindDecision,
  type BindStep,
  type BindView,
  type RehydrateOutcome,
  type UseGrant,
  type ViewField,
} from "./bind.js";

export { GENERIC_PREVIEW, PHONE_PREVIEW_SUFFIX, consentPreview, type ConsentPreview, type PreviewRefusal } from "./preview.js";

export { fieldFit, groundFill, type FieldFit, type FillCause, type FillGrounding, type FillReference, type FillWithheld } from "./fill.js";

export {
  checkLiteral,
  type LiteralCause,
  type LiteralContext,
  type LiteralFinding,
  type LiteralSeverity,
  type LiteralVerdict,
} from "./literalCheck.js";

/**
 * The canonical visual redaction geometry — the frozen union (dilate 4 px, merge at IoU > 0.3), clipped
 * to the visual-only region. The one implementation; the RE-1 scorer imports it rather than copying it.
 */
export {
  REDACTION_UNION,
  clipTo,
  dilate,
  failClosedMask,
  maskCoverage,
  mergeOverlapping,
  overlapRatio,
  rectArea,
  redactionMask,
  toAxisAligned,
  type Quad,
  type Rect,
  type RedactionBox,
} from "./redactionGeometry.js";

/**
 * The fail-closed text finding (ADR-0011 §3) and the visual redaction plan it drives. A detector can
 * only produce UNREAD_REGION, which has no class to declare safe and is always redacted; any tier
 * failure or malformed report masks every visual-only region whole (INV-23).
 */
export {
  READ_TEXT_KEYS,
  REDACT_UNREAD,
  TEXT_FINDING_KIND,
  UNREAD_REGION_KEYS,
  findingRequiresRedaction,
  mustRedact,
  parseTextFinding,
  planVisualRedaction,
  unreadRegion,
  type ReadText,
  type RegionMask,
  type TextFinding,
  type TextFindingParse,
  type TextRegionFailureStatus,
  type TextRegionReport,
  type UnreadRegion,
  type UnreadRegionInput,
  type VisualRedactionPlan,
  type VisualRegion,
} from "./textFinding.js";

/**
 * The pixel mask: a constant-colour opaque fill over integer capture-pixel rectangles, in place.
 * Never blur, never pixelation, never partial alpha.
 */
export {
  MASK_FILL,
  PixelMaskError,
  assertRgbaFrame,
  fillAllExcept,
  fillOpaque,
  wipeFrame,
  type PixelRect,
  type RgbaFrame,
} from "./pixelRedaction.js";

/**
 * ADR-0019 — mask by default: the fixed word list, and the plan that says which words' own rectangles
 * may be revealed. Everything else in the frame stays covered.
 */
export { ACTION_WORDS, LISTED_WORDS, isActionWord, isRevealWord, revealWordFor, type ActionWord, type RevealWord } from "./revealWords.js";
export {
  planReveals,
  type FrameReading,
  type NothingRevealedReason,
  type Reveal,
  type RevealCandidate,
  type RevealPlan,
  type WithheldReason,
} from "./defaultMask.js";

/**
 * M10.7 — the masked-frame artifact: the decoded-mask check (steps 1–2 of the frozen verifier) and
 * the MASK-VERIFIED attestation egress asks for. Pixels, geometry and digests; no browser codec.
 */
export {
  MASK_INTERIOR_INSET_PX,
  LABEL_BLEED_PX,
  WEBP_MASK_TOLERANCE,
  WEBP_QUALITY,
  attestMaskedFrame,
  checkDecodedCover,
  checkDecodedMask,
  hasWebpSignature,
  isMaskVerifiedFrame,
  sha256HexOfBytes,
  type AttestInput,
  type AttestOutcome,
  type AttestRefusalCode,
  type DecodedCoverCheck,
  type DecodedMaskCheck,
  type DecodedMaskRect,
  type MaskedFrameManifest,
  type MaskVerifiedFrame,
} from "./maskedArtifact.js";

/**
 * ADR-0024 — the read-back verifier for a frame covered by default. What it passes is registered here and
 * is NOT accepted by egress.
 */
export { survives } from "./survival.js";
export {
  READ_BACK,
  confirmsLabel,
  isReadBackFrame,
  verifyByReadingBack,
  type BlockReason,
  type ReadBackFrame,
  type ReadBackOutcome,
  type ReadBackPorts,
  type ReadBackReport,
  type ShownRegion,
  type SurvivorReason,
} from "./readBack.js";

/**
 * M12 — the redaction manifest v1.2 (owner-approved): strict parser, canonical serializer, and the
 * builder from a verified handoff (+ an attested frame). Pure.
 */
export {
  MANIFEST_VERSION_V12,
  VISUAL_MASK_REASONS,
  buildManifestV12,
  canonicalManifestJson,
  parseManifestV12,
  type BuildManifestOutcome,
  type CaptureV12,
  type ElementV12,
  type ManifestParse,
  type ManifestRefusalCode,
  type ManifestV12,
  type RedactionV12,
  type VisualMaskReason,
  type VisualMaskV12,
} from "./manifestV12.js";

/** ADR-0019 §4 — the manifest v1.3: v1.2 plus what describes a frame covered by default. */
export {
  MANIFEST_VERSION_V13,
  MAX_SHOWN_LABELS,
  MAX_VISUAL_TARGETS,
  buildManifestV13,
  parseManifest,
  parseManifestV13,
  withoutFrame,
  type BuildManifestV13Outcome,
  type Manifest,
  type ManifestParseV13,
  type ManifestV13,
  type RevealV13,
  type VisualTargetV13,
} from "./manifestV13.js";

/** ADR-0021 §4 — which options of a dropdown a planner may be offered. */
export { MAX_OPTIONS, offerOptions, type OfferedOption, type OptionOffer } from "./options.js";

/** One still picture and no metadata: what the read-back verifier accepts and egress admits. */
export { isPlainWebp, plainWebp } from "./plainWebp.js";

/** Names by exception: every word that is not an ordinary interface word is hidden (P2-MS08a). Not wired. */
export { HIDDEN_WORDS, screenWords, type ScreenedText } from "./ordinaryWords.js";
