/**
 * THE ORCHESTRATOR — one task, once, through every gate, and nothing after a refusal.
 *
 *   IDLE → OBSERVE → SANITIZE → VERIFY_PAYLOAD → SEND → VALIDATE_PLAN → AWAIT_GRANT
 *        → REHYDRATE → ACT → VERIFY_RESULT → DONE
 *                                     ╰──────── any refusal ────────→ REFUSED (terminal)
 *   … VALIDATE_PLAN → DONE, with nothing acted on, when the validated plan is the model's `done`.
 *
 * WHAT THIS IS NOT. Not an agent loop. It does not retry, recover, choose a target, plan a second
 * step, or decide what to do next. It runs ONE TURN of a task against one page and reports exactly
 * how far it got and why it stopped. Every capability it has was injected (`ports.ts`), so the list
 * of things it could possibly do is finite and visible. Stage 12 — "repeat, or stop and ask" — is
 * `loop.ts`, which calls this function once per turn and decides nothing this function decides.
 *
 * FOUR PROPERTIES WORTH READING THE FILE FOR.
 *
 * 1. **Each stage owns its own authority and borrows none.** SANITIZE and the vault are
 *    `@pratibimb/privacy`. Plan structure is `@pratibimb/plan`. Whether a reference may become a
 *    value is `bind`/`rehydrate`, asked through the validator. Whether the click may happen is
 *    `guardedAct`. This file sequences them; it decides nothing they decide.
 * 2. **REHYDRATE does not act.** Restoring the value and clicking the button are different stages
 *    with different gates. The value goes into the page through the trusted `insert` port; the click
 *    goes through `guardedAct` and through nothing else. This file contains no dispatch of any kind.
 * 3. **REFUSED is terminal, structurally.** Every refusal `return`s, so the code after it is
 *    unreachable — the same shape `guardedAct` uses. The transition recorder additionally refuses to
 *    record anything after REFUSED or DONE, so a future edit that tried to continue would be caught
 *    by a test rather than by a reviewer.
 * 4. **Uncertainty is never upgraded.** VERIFY RESULT's answer is reported as it comes. `UNKNOWN` is
 *    not success, `NOT_CONFIRMED` is not success, and `DONE` means the run completed — never that the
 *    action worked. `succeeded()` is the only thing that claims that, and it asks the verifier.
 */
import {
  guardedAct,
  postconditionHoldsNow,
  recordHumanConfirmation,
  type ExpectedPostcondition,
  type GuardedOutcome,
  type HumanConfirmation,
  type ProposedAction,
} from "@pratibimb/agent";
import { cssPx } from "@pratibimb/perception";
import {
  classOriginKey,
  classifyField,
  fingerprintOf,
  findUseGrant,
  groundFill,
  isVerifiedHandoff,
  rehydrate,
  sanitize,
  serializeHandoff,
  type BindView,
  type FillGrounding,
  type LedgerEntry,
  type UseGrant,
  type VerifiedHandoff,
  type ViewField,
} from "@pratibimb/privacy";
import {
  parsePlan,
  redactPlan,
  validatePlan,
  type PlanRefusal,
  type Plan,
  type PlanValidation,
  type SafePlan,
  type ValidatedInsert,
  type ValidatedLiteralInsert,
  type ValidatedReferenceInsert,
} from "@pratibimb/plan";
import {
  DEFAULT_FALLBACK_POLICY,
  decideFallback,
  outcomeOfRefusal,
  outcomeOfResponse,
  sendToReasoner,
  type FallbackDecision,
  type FallbackPolicy,
  type ModelOutcome,
  type ReasonerClient,
  type ReasonerKind,
  type ReasonerResponse,
} from "@pratibimb/reasoner";

import {
  CLARIFICATION_DETAIL,
  checkClarificationAnswer,
  prepareClarification,
  type ClarificationRefusal,
} from "./clarification.js";
import { type ClientPorts, type GrantDecision, type Observation, type StructuralStatus } from "./ports.js";
import { CONSENT_DETAIL, checkConsentAnswer, prepareConsent, type ConsentRefusal } from "./consent.js";
import { declarationProblem, isDeclarableControl, type TaskDeclaration } from "./declaration.js";
import { type ClickPostconditions } from "./postconditions.js";
import { createLocalPrivacyBoundary } from "./privacyBoundary.js";

/**
 * Every literal this plan carries, in the order the steps do.
 *
 * Exactly the strings `redactPlan` and `checkLiteral` will ask the vault about, read off the same
 * steps they walk — so establishing an answer for each of these establishes an answer for every
 * question those two will ask.
 */
const literalsOf = (plan: Plan): readonly string[] =>
  plan.steps.flatMap((step) => (step.op === "insert" && typeof step.literal === "string" ? [step.literal] : []));

export type RunState =
  | "IDLE"
  | "OBSERVE"
  | "SANITIZE"
  | "VERIFY_PAYLOAD"
  /**
   * M17 — a person is choosing which stored value goes into a field privacy could not decide.
   * Entered only when it withheld one as `CONFLICTING_REFERENCES`; a human decision, like
   * AWAIT_GRANT, not a pipeline stage. Nothing has been sent, planned, restored or clicked yet.
   */
  | "AWAIT_CLARIFICATION"
  | "SEND"
  | "VALIDATE_PLAN"
  | "AWAIT_GRANT"
  | "REHYDRATE"
  | "ACT"
  | "VERIFY_RESULT"
  | "DONE"
  | "REFUSED";

export const TERMINAL_STATES = ["DONE", "REFUSED"] as const;

/** Why the run stopped. Each names the authority that refused, never a second opinion about it. */
export type RefusalStage =
  | "OBSERVE"
  | "SANITIZE"
  | "VERIFY_PAYLOAD"
  | "AWAIT_CLARIFICATION"
  | "SEND"
  | "PARSE_PLAN"
  | "VALIDATE_PLAN"
  | "AWAIT_GRANT"
  | "REHYDRATE"
  | "ACT";

export interface RunRefusal {
  readonly stage: RefusalStage;
  /** The refusing authority's own cause, verbatim. */
  readonly cause: string;
  /** Written to never contain a value. */
  readonly detail: string;
  readonly planRefusal?: PlanRefusal;
}

export interface Transition {
  readonly from: RunState;
  readonly to: RunState;
  /** Wall-clock time (`now`), for correlating with other records. Not for durations. */
  readonly at: number;
  /** Since the run started, on the monotonic clock. */
  readonly elapsedMs: number;
}

/**
 * M20 — what happened in a run, in order, and when. Value-free by construction: an event is a fixed
 * name, a time and at most a code (a state, a cause, a class, a verifier's answer) — never a value,
 * a label, a preview, page text, a prompt or a model output.
 */
export type RunEventName =
  | "RUN_STARTED"
  | "OBSERVED"
  | "SANITIZED"
  | "HANDOFF_VERIFIED"
  | "CLARIFICATION_REQUESTED"
  | "CLARIFICATION_ANSWERED"
  | "PLAN_REQUESTED"
  | "PLAN_RECEIVED"
  | "FALLBACK_REQUESTED"
  | "PLAN_VALIDATED"
  | "CONSENT_REQUESTED"
  | "CONSENT_ANSWERED"
  | "GRANT_REQUESTED"
  | "GRANT_ANSWERED"
  | "BINDER_REVALIDATED"
  | "VALUE_RESTORED"
  | "PAGE_REFRESHED"
  /** Every execution gate passed and a permit was minted: the gate is handing the click to the page. */
  | "CLICK_AUTHORIZED"
  | "CLICK_DISPATCHED"
  | "CLICK_DISPATCH_FAILED"
  | "RESULT_OBSERVED"
  | "RESULT_VERIFIED"
  | "RUN_ENDED";

export interface RunEvent {
  readonly event: RunEventName;
  /** Milliseconds since the run started, on the monotonic clock. Non-decreasing within a run. */
  readonly atMs: number;
  /** A code, never a value. */
  readonly code?: string;
}

/**
 * Only the timings that mean something. No framework, no sampling, no telemetry.
 *
 * Durations come from the monotonic clock (`RunOptions.monotonic`). A key that is absent was not
 * measured — the stage did not run — which is different from a stage that took 0 ms. `clarifyMs`
 * and `grantMs` are a person's time, not the machine's.
 */
export interface RunTimings {
  observeMs?: number;
  /** Time spent asking the page whether its structure moved. No capture in it. */
  structureMs?: number;
  /** M17: time a person spent choosing which stored value a field takes. */
  clarifyMs?: number;
  sanitizeMs?: number;
  verifyPayloadMs?: number;
  sendMs?: number;
  validatePlanMs?: number;
  fallbackMs?: number;
  grantMs?: number;
  rehydrateMs?: number;
  refreshMs?: number;
  actMs?: number;
  verifyResultMs?: number;
  totalMs?: number;
}

/**
 * Everything the run produced, for the Planning View and for a ledger.
 *
 * Deliberately the same objects the run actually used — the handoff here **is** the one that crossed
 * the reasoner boundary, not a copy made for display. A pane rendering a separately-built summary
 * would be able to show something the system never did.
 */
export interface RunRecord {
  readonly goal: string;
  readonly sessionId: string;
  readonly requestId: string;
  readonly origin: string;
  readonly state: RunState;
  readonly transitions: readonly Transition[];
  readonly timings: RunTimings;
  /** M20 — the run's value-free event trail, in order. */
  readonly events: readonly RunEvent[];
  readonly refusal: RunRefusal | null;

  /** The reading the plan was made against. What Pane 2 shows; never overwritten by later reads. */
  readonly initialObservation: Observation | null;
  /** The most recent reading, which after a completed run is the post-action one. */
  readonly observation: Observation | null;
  readonly handoff: VerifiedHandoff | null;
  /** The exact bytes that were handed to the reasoner. */
  readonly handoffSerialized: string | null;
  readonly ledgerEntry: LedgerEntry | null;
  /**
   * The send's outcome **without** `raw`.
   *
   * A hostile reasoner's response contains whatever it chose to send, including a secret it should
   * never have had. Keeping those bytes would put the leak into the client's own record, log and UI —
   * so the raw response is used to parse and then dropped. What survives is the projection below.
   */
  readonly response: Omit<Extract<ReasonerResponse, { received: true }>, "raw"> | Extract<ReasonerResponse, { received: false }> | null;
  /** The plan, with any literal replaced by a class marker. Never the reasoner's text. */
  readonly plan: SafePlan | null;
  /** Which reasoner produced the plan that was acted on. */
  readonly reasonerKind: ReasonerKind | null;
  /** Whether the deterministic planner was allowed to answer, and why. `null` if never asked. */
  readonly fallback: FallbackDecision | null;
  readonly validation: PlanValidation | null;
  readonly grant: { readonly requested: boolean; readonly decision: GrantDecision | null; readonly useGrant: UseGrant | null };
  readonly rehydrated: readonly { readonly ref: string; readonly target: string; readonly piiClass: string; readonly inserted: boolean }[];
  /**
   * Safe literals the plan inserted: targets only, never the text.
   *
   * A literal that reaches here passed all three checks on a literal, so it is provably not a value
   * this client holds — but it is still reasoner-supplied text, and the record is written to files.
   */
  readonly literalsInserted: readonly { readonly target: string; readonly inserted: boolean }[];
  readonly confirmation: HumanConfirmation | null;
  readonly act: GuardedOutcome | null;
  /**
   * `true` when the validated plan was the model's `done`: the run ended at VALIDATE_PLAN → DONE and
   * nothing was granted, rehydrated or acted on. A claim, recorded as one — `succeeded()` is `false`.
   */
  readonly declaredDone: boolean;
  /** The client's declared postcondition for this turn's click, as VERIFY RESULT evaluated it. */
  readonly postcondition: ExpectedPostcondition | null;
  /**
   * M18 — whose declaration this run enforced: the person's, with the form it came from and the
   * controls it covers, or `null` when the table came with the task. Ids and selectors; no value.
   */
  readonly declaration: { readonly source: "PERSON"; readonly formId: string; readonly targets: readonly string[] } | null;
  /**
   * M19 — every restoration the person was asked about in their own panel, and the answer. Field,
   * class and a code; never a value or a preview. Empty when the grant came through `requestGrant`.
   */
  readonly consents: readonly {
    readonly target: string;
    readonly piiClass: string;
    readonly outcome: "ALLOWED_ONCE" | ConsentRefusal | "CONSENT_FAILED" | "CONSENT_STALE";
  }[];
  /**
   * M16 — privacy's pairing of each empty field with the one reference it may take, and the empty
   * fields nothing may fill, with why. Ids, tokens and codes; never a value. `null` before SEND.
   */
  readonly fill: {
    readonly fillable: readonly { readonly target: string; readonly ref: string }[];
    readonly withheld: FillGrounding["withheld"];
    /** Fields whose reference a person chose (M17). */
    readonly chosenByPerson: readonly string[];
  } | null;
  /**
   * M17 — every question a person was asked about which stored value a field takes, and what came
   * of it. Field ids, counts, opaque candidate ids and codes; no label, no token, no value.
   */
  readonly clarifications: readonly {
    readonly target: string;
    readonly candidates: number;
    readonly outcome: "CHOSEN" | ClarificationRefusal | "CANDIDATES_INDISTINGUISHABLE" | "CLARIFICATION_UNAVAILABLE" | "CLARIFICATION_FAILED";
    readonly candidateId?: string;
  }[];
}

export interface RunOptions {
  readonly goal: string;
  readonly sessionId: string;
  readonly requestId: string;
  readonly origin: string;
  /**
   * Permit lifetime. **No TTL is approved by this repository** (ADR-0008 §5); this is an instrument
   * value for the demo, stated by the caller and recorded as such.
   */
  readonly permitTtlMs: number;
  /** Confirmation lifetime. An instrument value on the same terms. */
  readonly confirmationTtlMs: number;
  /** Grant lifetime. An instrument value on the same terms. */
  readonly grantTtlMs: number;
  /** Wall clock, for lifetimes and `Transition.at`. */
  readonly now?: () => number;
  /**
   * M20 — the clock durations are measured on. Defaults to `performance.now()`, which a wall-clock
   * adjustment cannot move; a caller that injects `now` alone gets `now` here too, so a test that
   * fixes time still gets a deterministic record.
   */
  readonly monotonic?: () => number;
  readonly today?: Date;
  readonly reasonerTimeoutMs?: number;
  /** Governs whether the deterministic planner may answer after a model outcome. */
  readonly fallbackPolicy?: FallbackPolicy;
  /**
   * What each click this task may perform must make true (`postconditions.ts`). Declared by the
   * client with the task — never by the model, never by the page. A click whose target is not here is
   * refused before anything is granted, restored or clicked.
   */
  readonly postconditions: ClickPostconditions;
  /**
   * M18 — the person's own declaration of what each click must do (`declaration.ts`), when the
   * expectations came from them rather than from whoever stated the task. Present, the run checks
   * that it was made for this session, origin, goal and document, that `postconditions` is exactly
   * its table, and — before every click — that the control is still the one the person declared.
   * Any mismatch stops the run; nothing is clicked on a guess.
   */
  readonly declaration?: TaskDeclaration;
}

const labelOf = (observation: Observation, selector: string): string =>
  observation.graph.nodes.find((n) => n.domRef.selector === selector)?.name ?? selector;

/**
 * Run the task.
 *
 * One page, one plan, one action. Returns the record whatever happens; it does not throw for a
 * refusal, because a refusal is an outcome and the Planning View must be able to show it.
 */
export async function runTask(ports: ClientPorts, options: RunOptions): Promise<RunRecord> {
  const clock = options.now ?? (() => Date.now());
  const mono = options.monotonic ?? options.now ?? (() => performance.now());
  const startedMono = mono();
  /** A duration, kept to 0.01 ms: finer is below the clock's resolution, and a float tail is noise. */
  const since = (from: number): number => Math.round((mono() - from) * 100) / 100;

  let state: RunState = "IDLE";
  const transitions: Transition[] = [];
  const timings: RunTimings = {};
  const rehydrated: RunRecord["rehydrated"][number][] = [];
  const literalsInserted: RunRecord["literalsInserted"][number][] = [];

  let observation: Observation | null = null;
  let initialObservation: Observation | null = null;
  let handoff: VerifiedHandoff | null = null;
  let handoffSerialized: string | null = null;
  let ledgerEntry: LedgerEntry | null = null;
  let response: RunRecord["response"] = null;
  let plan: SafePlan | null = null;
  let validation: PlanValidation | null = null;
  let grantDecision: GrantDecision | null = null;
  let grantRequested = false;
  let useGrant: UseGrant | null = null;
  let confirmation: HumanConfirmation | null = null;
  let act: GuardedOutcome | null = null;
  let refusal: RunRefusal | null = null;
  let reasonerKind: ReasonerKind | null = null;
  let fallback: FallbackDecision | null = null;
  let declaredDone = false;
  let postcondition: ExpectedPostcondition | null = null;
  let fillRecord: RunRecord["fill"] = null;
  const clarifications: RunRecord["clarifications"][number][] = [];
  const consents: RunRecord["consents"][number][] = [];
  const events: RunEvent[] = [];
  const emit = (event: RunEventName, code?: string): void => {
    events.push({ event, atMs: since(startedMono), ...(code === undefined ? {} : { code }) });
  };
  emit("RUN_STARTED");

  /** The only way `state` changes. Refuses to move once the run has ended. */
  const go = (to: RunState): void => {
    if (state === "REFUSED" || state === "DONE") {
      throw new Error(`orchestrator: attempted ${state} → ${to}; a finished run does not continue.`);
    }
    transitions.push({ from: state, to, at: clock(), elapsedMs: since(startedMono) });
    state = to;
  };

  const record = (): RunRecord => {
    // `DONE` is not success: the code carries the verifier's own answer, or that the model declared done.
    const outcome = refusal !== null ? refusal.cause : act?.verification ? act.verification.verification : declaredDone ? "DECLARED_DONE" : null;
    if (events.at(-1)?.event !== "RUN_ENDED") emit("RUN_ENDED", outcome === null ? state : `${state}:${outcome}`);
    return recordNow();
  };
  const recordNow = (): RunRecord => ({
    goal: options.goal,
    sessionId: options.sessionId,
    requestId: options.requestId,
    origin: options.origin,
    state,
    transitions,
    timings: { ...timings, totalMs: since(startedMono) },
    events,
    refusal,
    initialObservation,
    observation,
    handoff,
    handoffSerialized,
    ledgerEntry,
    response,
    plan,
    validation,
    reasonerKind,
    fallback,
    grant: { requested: grantRequested, decision: grantDecision, useGrant },
    rehydrated,
    literalsInserted,
    confirmation,
    act,
    declaredDone,
    postcondition,
    declaration: options.declaration
      ? { source: "PERSON", formId: options.declaration.formId, targets: options.declaration.targets.map((t) => t.selector) }
      : null,
    fill: fillRecord,
    clarifications,
    consents,
  });

  const stop = (stage: RefusalStage, cause: string, detail: string, planRefusal?: PlanRefusal): RunRecord => {
    refusal = { stage, cause, detail, ...(planRefusal ? { planRefusal } : {}) };
    go("REFUSED");
    return record();
  };

  const timed = async <T>(key: keyof RunTimings, work: () => Promise<T>): Promise<T> => {
    const began = mono();
    try {
      return await work();
    } finally {
      timings[key] = since(began);
    }
  };

  /**
   * WHERE THE PAGE'S VALUES ARE.
   *
   * By default: here, in this realm, in a vault this run owns — which is what a client that reads
   * its own page does, and what every test below this package assumes. A client whose values live
   * somewhere else (the MV3 extension reads them in the content script's isolated world, because
   * that is the only place they can be without crossing a message the service worker receives)
   * supplies its own boundary and this file cannot tell the difference.
   *
   * Either way the orchestrator holds no value at any point. It never did; until now that was a
   * consequence of how the code happened to be arranged, and it is now a property of the types.
   */
  const boundary =
    ports.privacy ??
    createLocalPrivacyBoundary({
      fieldsFor: () => observation?.fields ?? [],
      insert: (target, value) => ports.insert(target, value),
    });

  const viewId = options.requestId;

  // ── OBSERVE ──────────────────────────────────────────────────────────────────────────────
  go("OBSERVE");
  // M18: a person's declaration is for one session, one origin, one task and exactly one table.
  const declarationRefusal = options.declaration
    ? declarationProblem(options.declaration, { sessionId: options.sessionId, origin: options.origin, goal: options.goal, postconditions: options.postconditions })
    : null;
  if (declarationRefusal !== null) {
    return stop("OBSERVE", declarationRefusal, "the declared expectations were made for a different task, session or site; nothing was read or done.");
  }
  try {
    observation = await timed("observeMs", () => ports.observe());
    initialObservation = observation;
    emit("OBSERVED");
  } catch {
    return stop("OBSERVE", "OBSERVER_THREW", "the page could not be read; nothing was planned or done.");
  }
  // ...and for the document the person was looking at. A reload or navigation is another page.
  if (options.declaration && observation.documentId !== options.declaration.documentId) {
    return stop("OBSERVE", "DECLARATION_STALE", "the page changed since the expectations were declared; declare them again for this page.");
  }

  // ── SANITIZE ─────────────────────────────────────────────────────────────────────────────
  go("SANITIZE");
  const sanitized = await timed("sanitizeMs", () =>
    boundary.sanitize({
      graph: observation!.graph,
      goal: options.goal,
      sessionId: options.sessionId,
      requestId: options.requestId,
      viewId,
      origin: options.origin,
      documentId: observation!.documentId,
      viewport: observation!.viewport,
      now: clock(),
      ...(options.today ? { today: options.today } : {}),
      destination: "(no egress client in this phase)",
    })
  );
  if (!sanitized.ok) {
    return stop("SANITIZE", sanitized.refused, "the observation could not be sanitized, so nothing was sent.");
  }
  handoff = sanitized.handoff;
  ledgerEntry = sanitized.ledgerEntry;
  const view = sanitized.view;
  const vault = boundary.reader;

  // ── VERIFY PAYLOAD ───────────────────────────────────────────────────────────────────────
  // Asked of the verifier, never of `handoff.verified`: the flag type-checks, the membership does
  // not (INV-22). This stage exists so the orchestrator cannot be the thing that declares a payload
  // fit to leave.
  emit("SANITIZED");
  go("VERIFY_PAYLOAD");
  const verified = await timed("verifyPayloadMs", async () => isVerifiedHandoff(handoff));
  if (!verified) {
    return stop("VERIFY_PAYLOAD", "HANDOFF_NOT_VERIFIED", "the payload is not one the privacy verifier produced.");
  }
  emit("HANDOFF_VERIFIED");
  handoffSerialized = serializeHandoff(handoff);

  // ── WHICH STORED VALUE MAY GO WHERE (M16) ────────────────────────────────────────────────
  // Privacy pairs each empty field with the one reference it may take, or withholds it. The model is
  // offered only those pairings, and the validator refuses any reference insert outside them: which
  // private value belongs in which field is this client's decision, not the reasoner's.
  const redactedTargets = new Set(handoff.redactions.map((r) => r.targetId));
  const emptyFields = handoff.elements.filter((e) => e.role === "textbox" && !redactedTargets.has(e.id)).map((e) => e.id);
  const recordFill = (grounded: FillGrounding): void => {
    fillRecord = {
      fillable: [...grounded.fillable].map(([target, ref]) => ({ target, ref })),
      withheld: grounded.withheld,
      chosenByPerson: grounded.chosenByPerson,
    };
  };
  let fill = groundFill(view, handoff.redactions, emptyFields);
  recordFill(fill);

  // ── AWAIT CLARIFICATION (M17) ────────────────────────────────────────────────────────────
  // A field more than one stored value fits is the person's to decide. They are asked before anything
  // is sent or planned, one field at a time; any field left undecided stops the run here, so no
  // value is restored into it and nothing that depends on it is submitted. A choice is evidence of
  // intent and nothing more: privacy re-grounds with it, and every later gate still runs.
  const conflicts = fill.withheld.filter((entry) => entry.cause === "CONFLICTING_REFERENCES");
  if (conflicts.length > 0) {
    go("AWAIT_CLARIFICATION");
    const choices = new Map<string, string>();
    for (const [index, conflict] of conflicts.entries()) {
      const candidates = conflict.candidates?.length ?? 0;
      const prepared = prepareClarification(conflict, handoff, {
        clarificationId: `${options.requestId}.clarify.${index + 1}`,
        sessionId: options.sessionId,
        requestId: options.requestId,
        origin: options.origin,
        viewId,
        documentId: observation.documentId,
        expiresAt: clock() + options.grantTtlMs,
      });
      if (!prepared.ok) {
        clarifications.push({ target: conflict.target, candidates, outcome: "CANDIDATES_INDISTINGUISHABLE" });
        return stop("AWAIT_CLARIFICATION", "CANDIDATES_INDISTINGUISHABLE", CLARIFICATION_DETAIL.CANDIDATES_INDISTINGUISHABLE);
      }
      if (!ports.clarify) {
        clarifications.push({ target: conflict.target, candidates, outcome: "CLARIFICATION_UNAVAILABLE" });
        return stop("AWAIT_CLARIFICATION", "CLARIFICATION_UNAVAILABLE", CLARIFICATION_DETAIL.CLARIFICATION_UNAVAILABLE);
      }
      let answer: unknown;
      emit("CLARIFICATION_REQUESTED");
      try {
        answer = await timed("clarifyMs", () => ports.clarify!(prepared.prepared.request));
      } catch {
        clarifications.push({ target: conflict.target, candidates, outcome: "CLARIFICATION_FAILED" });
        return stop("AWAIT_CLARIFICATION", "CLARIFICATION_FAILED", CLARIFICATION_DETAIL.CLARIFICATION_FAILED);
      }
      const checked = checkClarificationAnswer(prepared.prepared, answer, clock());
      emit("CLARIFICATION_ANSWERED", checked.ok ? "CHOSEN" : checked.cause);
      if (!checked.ok) {
        clarifications.push({ target: conflict.target, candidates, outcome: checked.cause });
        return stop("AWAIT_CLARIFICATION", checked.cause, CLARIFICATION_DETAIL[checked.cause]);
      }
      clarifications.push({ target: conflict.target, candidates, outcome: "CHOSEN", candidateId: checked.candidateId });
      choices.set(conflict.target, checked.token);
    }

    // The person may have taken a while. If the page can say whether its structure moved, ask it:
    // a choice made about one page is not applied to another. Without the signal, REFRESH and the
    // execution gate's freshness checks still stand before any click.
    if (ports.structure && observation.structure) {
      let now: StructuralStatus;
      try {
        now = await ports.structure();
      } catch {
        return stop("AWAIT_CLARIFICATION", "CLARIFICATION_STALE", CLARIFICATION_DETAIL.CLARIFICATION_STALE);
      }
      if (!now.watching || now.seq !== observation.structure.seq) {
        return stop("AWAIT_CLARIFICATION", "CLARIFICATION_STALE", CLARIFICATION_DETAIL.CLARIFICATION_STALE);
      }
    }

    // Privacy decides again, with the choice as an input it may refuse.
    fill = groundFill(view, handoff.redactions, emptyFields, choices);
    recordFill(fill);
    if (fill.withheld.some((entry) => entry.cause === "CHOICE_NOT_A_CANDIDATE" || entry.cause === "CONFLICTING_REFERENCES")) {
      return stop("AWAIT_CLARIFICATION", "CHOICE_NOT_A_CANDIDATE", CLARIFICATION_DETAIL.CHOICE_NOT_A_CANDIDATE);
    }
  }

  // ── SEND ─────────────────────────────────────────────────────────────────────────────────
  //
  // One stage, two possible reasoners, and the choice between them is a recorded decision rather
  // than a silent retry. `askReasoner` is the only thing that changed for the model: everything
  // after VALIDATE_PLAN is exactly what it was.
  go("SEND");
  const policy = options.fallbackPolicy ?? DEFAULT_FALLBACK_POLICY;

  /**
   * Ask one reasoner and try to read its answer.
   *
   * The two ways this fails are kept apart, because the cause is evidence: **nothing came back** is
   * a SEND failure, and **something came back that is not a plan** is a PARSE_PLAN failure. A run
   * that reported "could not parse" for a service that was never running would send someone
   * debugging the wrong thing.
   */
  const askReasoner = async (
    client: ReasonerClient,
    kind: ReasonerKind
  ): Promise<
    | { readonly usable: true; readonly plan: Plan }
    | { readonly usable: false; readonly outcome: ModelOutcome; readonly stage: "SEND" | "PARSE_PLAN"; readonly cause: string }
  > => {
    const sent = await sendToReasoner(
      client,
      {
        handoff: handoff!,
        // The scrubbed goal. No reasoner, present or future, is handed the person's raw text.
        goal: handoff!.goal,
        requestId: options.requestId,
        sessionId: options.sessionId,
        origin: options.origin,
        vault: boundary.oracle,
        fill,
      },
      { ...(options.reasonerTimeoutMs === undefined ? {} : { timeoutMs: options.reasonerTimeoutMs }) }
    );
    reasonerKind = kind;
    if (!sent.received) {
      response = sent;
      return { usable: false, outcome: outcomeOfResponse(sent), stage: "SEND", cause: sent.cause };
    }
    const { raw: rawBody, ...withoutRaw } = sent;
    response = withoutRaw;
    if (rawBody === undefined || rawBody === null) {
      // A reasoner that resolved with nothing did not answer; the adapter reports a failed request
      // this way rather than by throwing.
      return { usable: false, outcome: "UNAVAILABLE", stage: "SEND", cause: "NO_RESPONSE" };
    }
    const parsedAttempt = parsePlan(rawBody);
    if (!parsedAttempt.ok) {
      return { usable: false, outcome: "MALFORMED", stage: "PARSE_PLAN", cause: parsedAttempt.cause };
    }
    return { usable: true, plan: parsedAttempt.plan };
  };

  emit("PLAN_REQUESTED", ports.reasonerKind ?? "LOCAL_MODEL");
  let attempt = await timed("sendMs", () => askReasoner(ports.reasoner, ports.reasonerKind ?? "LOCAL_MODEL"));
  emit("PLAN_RECEIVED", attempt.usable ? "USABLE" : attempt.cause);

  // The model produced nothing usable. Whether the deterministic planner may answer is the
  // policy's decision, and it is recorded either way.
  if (!attempt.usable && ports.fallback) {
    const decision = decideFallback(attempt.outcome, policy);
    fallback = decision;
    if (decision.fellBack) {
      emit("FALLBACK_REQUESTED", attempt.outcome);
      attempt = await timed("fallbackMs", () => askReasoner(ports.fallback!, "DETERMINISTIC_FALLBACK"));
      emit("PLAN_RECEIVED", attempt.usable ? "USABLE" : attempt.cause);
    }
  }
  if (!attempt.usable) {
    return stop(
      attempt.stage,
      attempt.cause,
      attempt.stage === "SEND"
        ? "the reasoner produced nothing usable; no plan exists to validate."
        : "the reasoner's response is not a plan this client can read."
    );
  }

  // ── VALIDATE PLAN ────────────────────────────────────────────────────────────────────────
  go("VALIDATE_PLAN");
  // `parsedPlan` stays local and is what the validator sees; the record keeps only the projection,
  // so a literal the reasoner echoed is never retained or displayed.
  let parsedPlan = attempt.plan;
  /**
   * Establish the vault's answer for every literal this plan carries, before anything asks.
   *
   * `redactPlan` and `checkLiteral` are synchronous and the vault may be a message away, so the
   * questions are asked in one round trip and in advance. The set is exactly the literals those two
   * will ask about, because it is read off the same steps they walk — and a reader asked about a
   * literal nobody established an answer for throws rather than shrugging.
   */
  const adopt = async (candidate: Plan): Promise<void> => {
    await boundary.inspect(literalsOf(candidate));
    parsedPlan = candidate;
    plan = boundary.redact(candidate);
  };
  await adopt(parsedPlan);

  // The class×origin grants this session holds. In this phase the user's per-use decision covers
  // both levels at once; there is no blanket grant and nothing is persisted.
  const classOriginGrants = new Set<string>(
    handoff.redactions.filter((r) => r.method === "token_reference").map((r) => classOriginKey(r.class, options.origin))
  );
  const useGrants: UseGrant[] = [];

  const validateNow = (): PlanValidation =>
    validatePlan(parsedPlan, {
      vault,
      sessionId: options.sessionId,
      requestId: options.requestId,
      origin: options.origin,
      view,
      currentDocumentId: observation!.documentId,
      classOriginGrants,
      useGrants,
      now: clock(),
      redactedTargets,
      fill,
      actionableTargets: observation!.actionable,
      ...(options.today ? { today: options.today } : {}),
    });

  validation = await timed("validatePlanMs", async () => validateNow());

  // A refused plan is where the fallback policy earns its keep.
  //
  // `HOSTILE` — a leaked secret, a reference the vault never issued, a plan this client did not
  // parse — stops the run. Quietly running a different plan would turn a caught event into a
  // success and leave nothing in the record to find. Anything else is a model being bad at its job,
  // which is what a fallback is for. The decision is recorded either way.
  if (!validation.ok && ports.fallback && fallback === null) {
    const decision = decideFallback(outcomeOfRefusal(validation.refusal.cause), policy);
    fallback = decision;
    if (decision.fellBack) {
      emit("PLAN_VALIDATED", validation.refusal.cause);
      emit("FALLBACK_REQUESTED", outcomeOfRefusal(validation.refusal.cause));
      const retry = await timed("fallbackMs", () => askReasoner(ports.fallback!, "DETERMINISTIC_FALLBACK"));
      emit("PLAN_RECEIVED", retry.usable ? "USABLE" : retry.cause);
      if (retry.usable) {
        await adopt(retry.plan);
        validation = validateNow();
      }
    }
  }
  emit("PLAN_VALIDATED", validation.ok ? (validation.declaresDone ? "DONE_DECLARED" : "OK") : validation.refusal.cause);
  if (!validation.ok) {
    return stop("VALIDATE_PLAN", validation.refusal.cause, validation.refusal.detail, validation.refusal);
  }

  // ── DONE, AS DECLARED ────────────────────────────────────────────────────────────────────
  // The model says the goal is already met on the view it was shown, and the validator accepted that
  // view as current. Ending here asks no human, restores no value and touches no page: nothing
  // follows a `done` because a `done` authorises nothing. It is recorded as the model's claim.
  if (validation.declaresDone) {
    declaredDone = true;
    go("DONE");
    return record();
  }

  // Two kinds of insert, and only one of them involves a secret.
  //
  // A reference-backed insert needs a human grant and goes through `rehydrate`. A literal-backed
  // one passed all three checks on a literal — no redaction token on the target, nothing PII-shaped,
  // and not a value the vault holds — so there is no secret to release and nothing for a human to
  // authorise. Conflating them would either ask for consent that means nothing, or release a value
  // without asking.
  const inserts = validation.steps.filter((s): s is ValidatedInsert => s.op === "insert");
  const referenceInserts = inserts.filter((s): s is ValidatedReferenceInsert => s.source === "reference");
  const literalInserts = inserts.filter((s): s is ValidatedLiteralInsert => s.source === "literal");
  const click = validation.steps.find((s) => s.op === "click");
  if (!click) {
    return stop("VALIDATE_PLAN", "NO_EXECUTABLE_STEP", "the plan proposes no action.");
  }

  // ── WHAT THE CLICK MUST DO ───────────────────────────────────────────────────────────────
  // The client's own declaration for this target (`postconditions.ts`), looked up by the validated
  // target and nothing the model wrote. No declaration: the result could never be verified, so the
  // click is not performed. Already true: confirming it afterwards would prove nothing.
  const declared = Object.prototype.hasOwnProperty.call(options.postconditions, click.target)
    ? options.postconditions[click.target]
    : undefined;
  if (declared === undefined) {
    return stop("VALIDATE_PLAN", "NO_DECLARED_POSTCONDITION", "the client declared no expected result for this control, so a click on it could not be verified.");
  }
  postcondition = declared;
  // M18: the control must still be the one the person declared — same selector, role and accessible
  // name — on the reading the plan was made from, and again on the one the click is made from.
  const declaredTarget = options.declaration?.targets.find((t) => t.selector === click.target);
  const declarationStale = (reading: Observation): boolean => {
    if (!options.declaration) return false;
    if (!declaredTarget || reading.documentId !== options.declaration.documentId) return true;
    const node = reading.graph.nodes.find((n) => n.domRef.selector === click.target);
    return !node || !isDeclarableControl(node) || fingerprintOf(node.domRef.selector, node.role, node.name) !== declaredTarget.fingerprint;
  };
  if (declarationStale(observation)) {
    return stop("VALIDATE_PLAN", "DECLARATION_STALE", "the control is no longer the one whose result was declared; nothing was clicked.");
  }
  const holdsBefore = (reading: Observation): "HOLDS" | "DOES_NOT_HOLD" | "UNKNOWN" => {
    const target = reading.graph.nodes.find((n) => n.domRef.selector === click.target);
    if (!target) return "UNKNOWN";
    return postconditionHoldsNow(declared, target, reading.focusedSelector === undefined ? {} : { focusedSelector: reading.focusedSelector });
  };
  const preCause = (answer: "HOLDS" | "UNKNOWN"): string => (answer === "HOLDS" ? "POSTCONDITION_ALREADY_HOLDS" : "POSTCONDITION_UNDETERMINED");
  const before = holdsBefore(observation);
  if (before !== "DOES_NOT_HOLD") {
    return stop("VALIDATE_PLAN", preCause(before), "the expected result is already true, or cannot be read, before the click; confirming it afterwards would prove nothing.");
  }

  // ── AWAIT GRANT ──────────────────────────────────────────────────────────────────────────
  // One human decision, covering exactly what it says: this value, into this field, then this
  // action. It produces two one-shot authorisations — a privacy use-grant and an agent
  // confirmation — each bound to its own subject. Neither is blanket and neither is persisted.
  go("AWAIT_GRANT");
  const clickLabel = labelOf(observation, click.target);
  const grantResult = await timed("grantMs", async (): Promise<{ stopped: string | null; detail?: string }> => {
    for (const [index, insert] of referenceInserts.entries()) {
      const field = view.fields.get(insert.target);
      if (!field) return { stopped: "UNKNOWN_TARGET" as const };
      grantRequested = true;
      const grantRequest = {
        ref: insert.ref,
        piiClass: insert.piiClass,
        target: insert.target,
        targetLabel: labelOf(observation!, insert.target),
        fingerprint: field.fingerprint,
        origin: options.origin,
        sessionId: options.sessionId,
        purpose: `Allow PratiBimb to use your ${insert.piiClass.toLowerCase()} for "${labelOf(observation!, insert.target)}" on this page`,
        actionContext: `restore it into ${insert.target}, then click ${click.target} ("${clickLabel}")`,
        action: { target: click.target, label: clickLabel },
      };
      let decision: GrantDecision;
      if (ports.consent) {
        // M19: the person's own panel, asked about exactly this restoration. The answer is checked
        // here, against this request; an allow becomes the same one-shot grant below, and the binder
        // still decides whether it suffices.
        const request = prepareConsent(grantRequest, {
          consentId: `${options.requestId}.consent.${index + 1}`,
          requestId: options.requestId,
          documentId: observation!.documentId,
          viewId,
        });
        let raw: unknown;
        emit("CONSENT_REQUESTED", insert.piiClass);
        try {
          raw = await ports.consent(request);
        } catch {
          consents.push({ target: insert.target, piiClass: insert.piiClass, outcome: "CONSENT_FAILED" });
          return { stopped: "CONSENT_FAILED", detail: CONSENT_DETAIL.CONSENT_FAILED };
        }
        const checked = checkConsentAnswer(request, raw);
        emit("CONSENT_ANSWERED", checked.ok ? "ALLOWED_ONCE" : checked.cause);
        consents.push({ target: insert.target, piiClass: insert.piiClass, outcome: checked.ok ? "ALLOWED_ONCE" : checked.cause });
        if (!checked.ok) return { stopped: checked.cause, detail: CONSENT_DETAIL[checked.cause] };
        decision = { granted: true };
      } else {
        emit("GRANT_REQUESTED", insert.piiClass);
        decision = await ports.requestGrant(grantRequest);
        emit("GRANT_ANSWERED", decision.granted ? "GRANTED" : decision.reason);
      }
      grantDecision = decision;
      if (!decision.granted) return { stopped: decision.reason };

      const granted: UseGrant = {
        ref: insert.ref,
        piiClass: insert.piiClass,
        fingerprint: field.fingerprint,
        origin: options.origin,
        sessionId: options.sessionId,
        purpose: `Use of ${insert.piiClass} for "${labelOf(observation!, insert.target)}"`,
        actionContext: `insert into ${insert.target}, then click ${click.target}`,
        grantedAt: clock(),
        expiresAt: clock() + options.grantTtlMs,
        used: false,
      };
      useGrants.push(granted);
      useGrant = granted;
    }
    return { stopped: null };
  });
  if (grantResult.stopped !== null) {
    return stop("AWAIT_GRANT", grantResult.stopped, grantResult.detail ?? "a human did not authorise the use of a local value.");
  }
  // M19: a person deciding in the panel may take a while. If the page can say whether its structure
  // moved meanwhile, ask: an allow given for one page is not applied to another.
  if (consents.length > 0 && ports.structure && observation.structure) {
    let now: StructuralStatus | null = null;
    try {
      now = await ports.structure();
    } catch {
      now = null;
    }
    if (now === null || !now.watching || now.seq !== observation.structure.seq) {
      consents[consents.length - 1] = { ...consents[consents.length - 1]!, outcome: "CONSENT_STALE" };
      return stop("AWAIT_GRANT", "CONSENT_STALE", CONSENT_DETAIL.CONSENT_STALE);
    }
  }

  // Re-validate with the grants in hand. The binder must be the thing that says the grant suffices —
  // the orchestrator holding a grant object is not the same as privacy accepting it.
  validation = validateNow();
  emit("BINDER_REVALIDATED", validation.ok ? (validation.needsHuman.length > 0 ? "NEEDS_HUMAN_GRANT" : "OK") : validation.refusal.cause);
  if (!validation.ok) {
    return stop("VALIDATE_PLAN", validation.refusal.cause, validation.refusal.detail, validation.refusal);
  }
  const stillNeedsHuman = validation.needsHuman;
  if (stillNeedsHuman.length > 0) {
    return stop("AWAIT_GRANT", "NEEDS_HUMAN_GRANT", "the privacy layer still requires a human decision after the grant.");
  }

  // ── REHYDRATE ────────────────────────────────────────────────────────────────────────────
  // The value comes back here and nowhere else, and this stage does not act on it. The reference is
  // spent by `rehydrate` before the value is returned, so a dropped value costs the authority.
  go("REHYDRATE");
  const rehydrateOutcome = await timed("rehydrateMs", async () => {
    // Safe literals first, and they never touch the vault. The text comes from the parsed plan the
    // validator approved — not from the record, which keeps only a marker.
    for (const insert of literalInserts) {
      const step = parsedPlan.steps[insert.index];
      if (!step || step.op !== "insert" || typeof step.literal !== "string") {
        return { cause: "LITERAL_STEP_LOST" };
      }
      const inserted = await ports.insert(insert.target, step.literal);
      literalsInserted.push({ target: insert.target, inserted });
      if (!inserted) return { cause: "INSERTION_REFUSED" };
    }

    for (const insert of referenceInserts) {
      // THE VALUE IS RECOVERED WHERE IT LIVES, AND PUT BACK WHERE IT CAME FROM, WITHOUT PASSING
      // THROUGH HERE. The boundary runs privacy's own `rehydrate` — every check, in order — and
      // performs the local write. What comes back is a class and a boolean.
      const outcome = await boundary.releaseInto({
        ref: insert.ref,
        target: insert.target,
        viewId,
        sessionId: options.sessionId,
        currentDocumentId: observation!.documentId,
        classOriginGrants: [...classOriginGrants],
        useGrants,
        now: clock(),
      });
      if (!outcome.ok) return { cause: outcome.cause };
      // A PERSONAL-tier grant is not spent by privacy (it only requires one for SENSITIVE), so this
      // client spends it: one human decision authorises one restoration.
      const spent = findUseGrant(insert.ref, view.fields.get(insert.target)!, {
        vault,
        sessionId: options.sessionId,
        view,
        currentDocumentId: observation!.documentId,
        classOriginGrants,
        useGrants,
        now: clock(),
      });
      if (spent) spent.used = true;

      rehydrated.push({ ref: insert.ref, target: insert.target, piiClass: insert.piiClass, inserted: outcome.inserted });
      emit("VALUE_RESTORED", outcome.inserted ? insert.piiClass : "INSERTION_REFUSED");
      if (!outcome.inserted) return { cause: "INSERTION_REFUSED" };
    }
    return { cause: null };
  });
  if (rehydrateOutcome.cause !== null) {
    return stop("REHYDRATE", rehydrateOutcome.cause, "the value was not restored; no action follows.");
  }

  // ── REFRESH ──────────────────────────────────────────────────────────────────────────────
  // A new reading, because the page changed when the value went in. `guardedAct` re-validates
  // freshness against this graph; there is no second freshness implementation here.
  let fresh: Observation;
  try {
    fresh = await timed("refreshMs", () => ports.observe());
    emit("PAGE_REFRESHED");
  } catch {
    return stop("ACT", "OBSERVER_THREW", "the page could not be re-read before acting, so nothing was clicked.");
  }
  observation = fresh;
  const node = fresh.graph.nodes.find((n) => n.domRef.selector === click.target);
  if (!node || (node.evidence.kind !== "OBSERVED" && node.evidence.kind !== "CLIPPED")) {
    return stop("ACT", "TARGET_ABSENT_AFTER_REFRESH", "the control the plan named is no longer actionable.");
  }
  // The same question on the reading the click will be made from: the page may have moved since.
  if (declarationStale(fresh)) {
    return stop("ACT", "DECLARATION_STALE", "the control changed before it could be clicked; nothing was clicked.");
  }
  const beforeClick = holdsBefore(fresh);
  if (beforeClick !== "DOES_NOT_HOLD") {
    return stop("ACT", preCause(beforeClick), "the expected result is already true, or cannot be read, on the page about to be clicked; nothing was clicked.");
  }

  // The human's decision, recorded for this exact control now that it has been re-identified.
  const recorded = recordHumanConfirmation(
    {
      nodeId: node.id,
      selector: node.domRef.selector,
      role: node.role,
      name: node.name,
      frameId: fresh.graph.frameId,
      origin: options.origin,
    },
    { purpose: `Click "${node.name}" to submit this application`, ttlMs: options.confirmationTtlMs, now: clock }
  );
  if (!recorded.recorded) {
    return stop("ACT", recorded.cause, "the human's confirmation could not be recorded, so no permit may be minted.");
  }
  confirmation = recorded.confirmation;

  // ── ACT ──────────────────────────────────────────────────────────────────────────────────
  // Through the audited path, and only it: VALIDATE → AUTHORISE → HIT-TEST → MINT → ACT →
  // VERIFY RESULT. This file dispatches nothing itself.
  go("ACT");
  // THE POINT IS AN INTEGER, ON PURPOSE.
  //
  // Left to itself the gate derives the box centre, which for a real layout is fractional. Browsers
  // truncate `MouseEvent.clientX`/`clientY` to integers, so a fractional permit point can never be
  // dispatched exactly — and the page agent's exactness check correctly refuses to fire a sequence
  // whose coordinates the browser did not keep. Rounding here, before the permit is minted, means
  // the point the permit fixes is a point the browser can actually reproduce. Every gate still runs
  // against it: the gate checks it lies inside the validated box, and the hit test must agree that
  // this target is topmost at exactly this point.
  const box = node.evidence.viewportBox;
  const action: ProposedAction = {
    kind: "click",
    target: {
      nodeId: node.id,
      role: node.role,
      name: node.name,
      frameId: fresh.graph.frameId,
      viewportBox: box,
    },
    point: { x: cssPx(Math.round(box.x + box.w / 2)), y: cssPx(Math.round(box.y + box.h / 2)) },
  };

  /**
   * CONSTITUTION §6, AT THE LAST MOMENT IT CAN MATTER.
   *
   * The page was re-read at REFRESH; between that reading and this dispatch the document may have
   * moved again, and nothing else in this loop would notice — the hit test checks one point, not
   * whether the graph the permit was built from still describes the page.
   *
   * Asking costs no capture. A port that throws is treated as nothing watching, which refuses: an
   * unestablished staleness is not a fresh one. A port that is absent asks nothing, and the
   * decision then reports `structurallyCurrent: null` rather than implying it checked.
   */
  let structure: StructuralStatus | null = null;
  if (ports.structure && fresh.structure) {
    try {
      structure = await timed("structureMs", () => ports.structure!());
    } catch {
      structure = { watching: false, seq: fresh.structure.seq };
    }
  }
  const structuralWitness =
    structure === null || fresh.structure === undefined
      ? undefined
      : { watching: structure.watching, seq: structure.seq, observedAtSeq: fresh.structure.seq };

  /**
   * The same bridges, observed. The gate calls `clickAtCssPoint` only after every check has passed
   * and a permit was minted, so its call is the moment the click is authorised; its return is the
   * dispatch. The click is forwarded exactly once and never initiated here.
   */
  const pageAction = ports.bridges.action;
  const observedBridges = {
    hitTest: ports.bridges.hitTest,
    action: {
      frameId: pageAction.frameId,
      clickAtCssPoint: async (point: Parameters<typeof pageAction.clickAtCssPoint>[0]): Promise<void> => {
        emit("CLICK_AUTHORIZED");
        try {
          await pageAction.clickAtCssPoint(point);
        } catch (error) {
          emit("CLICK_DISPATCH_FAILED");
          throw error;
        }
        emit("CLICK_DISPATCHED");
      },
    },
  };

  go("VERIFY_RESULT");
  act = await timed("actMs", () =>
    guardedAct(fresh.graph, action, observedBridges, {
      ...(structuralWitness ? { structure: structuralWitness } : {}),
      verify: {
        // The client's declaration for this control. Nothing here hardcodes CONFIRMED — the verifier
        // reads the page back and answers CONFIRMED, NOT_CONFIRMED or UNKNOWN.
        expect: declared,
        observe: async () => {
          const after = await timed("verifyResultMs", () => ports.observe());
          emit("RESULT_OBSERVED");
          observation = after;
          return {
            graph: after.graph,
            ...(after.focusedSelector === undefined ? {} : { focusedSelector: after.focusedSelector }),
          };
        },
      },
      permitTtlMs: options.permitTtlMs,
      confirmation,
      origin: options.origin,
    })
  );

  if (act.verification) emit("RESULT_VERIFIED", act.verification.verification);
  if (act.reached !== "VERIFY_RESULT") {
    const cause =
      act.result && act.result.status !== "EXECUTED" && "cause" in act.result
        ? String(act.result.cause)
        : act.reached === "VALIDATE" && act.decision.decision === "RE_OBSERVE"
          ? act.decision.reason
          : act.hit && act.hit.agreement !== "MATCH" && "cause" in act.hit
            ? String(act.hit.cause)
            : act.reached;
    return stop("ACT", cause, `the execution gate stopped at ${act.reached}; the page was not acted on beyond that point.`);
  }

  go("DONE");
  return record();
}

/**
 * Did the task actually work?
 *
 * One expression, asking the verifier. `DONE` means the run finished every stage; it does not mean
 * the page did anything. `UNKNOWN` and `NOT_CONFIRMED` are both not-success, and neither is rescued
 * here.
 */
export const succeeded = (run: RunRecord): boolean =>
  run.state === "DONE" && run.act !== null && run.act.verification?.verification === "CONFIRMED";

/** The verifier's exact answer, or `null` when nothing was dispatched. Never normalised to a boolean. */
export const resultOf = (run: RunRecord): GuardedOutcome["verification"] => run.act?.verification ?? null;
