/**
 * The plan contract, and the parser that is the only way an untrusted response becomes one.
 *
 * `parsePlan` takes `unknown` — whatever the reasoner returned — and either produces a `Plan` or
 * refuses. There is no cast, no `as Plan`, and no field read before it has been proved present. A
 * plan that this function did not produce cannot be validated: `validatePlan` checks membership in a
 * module-private `WeakSet`, the same mechanism `DispatchPermit`, `VerifiedHandoff` and
 * `HumanConfirmation` use, so a hand-built object shaped like a plan is refused rather than trusted.
 *
 * TWO OPERATIONS, AND ONLY ONE OF THEM IS AN AGENT ACTION.
 *
 * - **`click`** is an action. It goes to `guardedAct` and to nothing else. `EXECUTABLE_ACTIONS`
 *   remains `["click"]` and this package does not widen it.
 * - **`insert`** is **not** an agent action and must not be confused for one. It is a request that
 *   the *trusted client* restore a locally held value into an approved target, after the privacy
 *   layer and a human have both agreed. The agent never types; there is no TYPE action; the value
 *   never passes through the reasoner, the plan, or the execution gate. An `insert` step carries a
 *   reference or a literal, never a secret the plan itself supplies — and a literal is exactly what
 *   the literal-echo check exists to refuse.
 *
 * **`done`** is neither. It is the reasoner's claim that the goal is already met on the page it was
 *   shown — the frozen action schema's `done`, and constitution §1 stage 12's "repeat, or stop". It
 *   names no target and authorises nothing: no grant, no rehydration, no click. It must be the plan's
 *   only step, because "do this, and also we are finished" is two claims the client cannot tell apart.
 *   Accepting it can only ever END a task — stopping is the one decision that is always safe — and the
 *   client records it as the model's claim, never as a verified success.
 *
 * WHY A LITERAL IS EXPRESSIBLE AT ALL. `docs/architecture/action-schema.md` is explicit that a schema
 * unable to express a non-sensitive literal cannot drive a browser, and that literals are therefore
 * allowed and then checked. Making them unrepresentable here would move the refusal from a place that
 * reports it to a place that cannot see it.
 */

/** Restore a locally held value into a target. Performed by the client, never by the agent. */
export interface InsertStep {
  readonly op: "insert";
  readonly target: string;
  /** An opaque reference the privacy layer issued. Exactly one of `ref` or `literal`. */
  readonly ref?: string;
  /** A plain string the reasoner supplied. Subject to all three checks on a literal. */
  readonly literal?: string;
}

/** The one agent action. Goes to `guardedAct`; nothing here dispatches anything. */
export interface ClickStep {
  readonly op: "click";
  readonly target: string;
}

/** The reasoner's claim that the goal is met. Names no target; executes nothing. */
export interface DoneStep {
  readonly op: "done";
}

/**
 * Choose one option of a dropdown (ADR-0021). The option is named by its INDEX among those the client
 * offered. There is no field for its text, so a plan cannot carry a value here.
 */
export interface SelectStep {
  readonly op: "select";
  readonly target: string;
  readonly option: number;
}

/** Move the page by at most one viewport (ADR-0021). Names no element. */
export interface ScrollStep {
  readonly op: "scroll";
  readonly direction: "up" | "down";
  /** How far, as a part of the viewport: more than 0, at most 1. */
  readonly viewports: number;
}

export type PlanStep = InsertStep | ClickStep | DoneStep | SelectStep | ScrollStep;

/** A step that names an element: everything except `done` and `scroll`. */
export type TargetedStep = InsertStep | ClickStep | SelectStep;

/** The operations this client will consider. Anything else is refused by name. */
export const PLAN_OPERATIONS = ["insert", "click", "done"] as const;
/**
 * What the Phase 2 visual build will consider (ADR-0021). NOBODY PASSES THIS YET: `parsePlan` without it
 * refuses `select` and `scroll` by name, as before, because nothing can carry them out.
 * `confirm` and `zoom_request` are in neither list. A model may not approve anything.
 */
export const PHASE_2_OPERATIONS = [...PLAN_OPERATIONS, "select", "scroll"] as const;
export type PlanOperation = (typeof PHASE_2_OPERATIONS)[number];

/**
 * Where a plan claims to have come from.
 *
 * A plan without provenance cannot be matched to the request that produced it, the session it
 * belongs to, or the view it was planned against — so it is refused. This is identity, not security
 * on its own: it is an untrusted claim, checked against what the client already knows.
 */
export interface PlanProvenance {
  readonly requestId: string;
  readonly sessionId: string;
  /** The view the reasoner was shown. Compared against the live view before anything is bound. */
  readonly viewId: string;
  readonly origin?: string;
}

export interface Plan {
  readonly planVersion: "1";
  readonly steps: readonly PlanStep[];
  readonly provenance: PlanProvenance;
  readonly goal?: string;
}

export type ParseRefusalCause =
  | "NOT_AN_OBJECT"
  | "UNSUPPORTED_PLAN_VERSION"
  | "STEPS_NOT_AN_ARRAY"
  | "NO_STEPS"
  | "TOO_MANY_STEPS"
  | "STEP_NOT_AN_OBJECT"
  | "UNSUPPORTED_OPERATION"
  | "MALFORMED_TARGET"
  | "INSERT_NEEDS_REF_OR_LITERAL"
  | "INSERT_NOT_BOTH"
  | "DONE_NOT_ALONE"
  | "DONE_TAKES_NO_TARGET"
  | "SELECT_NEEDS_OPTION_INDEX"
  | "SCROLL_MALFORMED"
  | "SCROLL_TAKES_NO_TARGET"
  | "SCROLL_NOT_ALONE"
  | "MISSING_PROVENANCE";

export type ParseOutcome =
  | { readonly ok: true; readonly plan: Plan }
  | { readonly ok: false; readonly cause: ParseRefusalCause; readonly at?: number };

/** Plans this parser produced. A plan assembled anywhere else is not validatable. */
const PARSED = new WeakSet<object>();

/** `true` only for a plan `parsePlan` built. Asked by `validatePlan`, never assumed. */
export const isParsedPlan = (candidate: unknown): candidate is Plan =>
  typeof candidate === "object" && candidate !== null && PARSED.has(candidate);

/**
 * A step count this client will consider at all.
 *
 * The demo's plan is two steps. The cap is not a security boundary — it is a refusal to iterate over
 * an unbounded structure an untrusted party controls.
 */
export const MAX_PLAN_STEPS = 8;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/**
 * Turn an untrusted response into a plan, or refuse.
 *
 * Structure only. Whether a target exists, a reference is known, or a literal is a leak are all
 * questions for `validatePlan` — this function establishes that there is something well formed to
 * ask them about.
 */
export function parsePlan(raw: unknown, operations: readonly PlanOperation[] = PLAN_OPERATIONS): ParseOutcome {
  if (!isObject(raw)) return { ok: false, cause: "NOT_AN_OBJECT" };
  if (raw.planVersion !== "1") return { ok: false, cause: "UNSUPPORTED_PLAN_VERSION" };
  if (!Array.isArray(raw.steps)) return { ok: false, cause: "STEPS_NOT_AN_ARRAY" };
  if (raw.steps.length === 0) return { ok: false, cause: "NO_STEPS" };
  if (raw.steps.length > MAX_PLAN_STEPS) return { ok: false, cause: "TOO_MANY_STEPS" };

  const provenance = raw.provenance;
  if (
    !isObject(provenance) ||
    !isNonEmptyString(provenance.requestId) ||
    !isNonEmptyString(provenance.sessionId) ||
    !isNonEmptyString(provenance.viewId)
  ) {
    return { ok: false, cause: "MISSING_PROVENANCE" };
  }

  const steps: PlanStep[] = [];
  for (const [index, candidate] of raw.steps.entries()) {
    if (!isObject(candidate)) return { ok: false, cause: "STEP_NOT_AN_OBJECT", at: index };
    const op = candidate.op as PlanOperation;
    if (!operations.includes(op)) return { ok: false, cause: "UNSUPPORTED_OPERATION", at: index };
    if (op === "done") {
      if (raw.steps.length !== 1) return { ok: false, cause: "DONE_NOT_ALONE", at: index };
      // A `done` that names an element is a claim about that element the client cannot interpret.
      if (candidate.target !== undefined) return { ok: false, cause: "DONE_TAKES_NO_TARGET", at: index };
      steps.push({ op });
      continue;
    }
    if (op === "scroll") {
      // Whatever follows a scroll was planned against a page that is no longer where it was (ADR-0018).
      if (raw.steps.length !== 1) return { ok: false, cause: "SCROLL_NOT_ALONE", at: index };
      if (candidate.target !== undefined) return { ok: false, cause: "SCROLL_TAKES_NO_TARGET", at: index };
      const { direction, viewports } = candidate;
      if ((direction !== "up" && direction !== "down") || typeof viewports !== "number" || !(viewports > 0 && viewports <= 1)) return { ok: false, cause: "SCROLL_MALFORMED", at: index };
      steps.push({ op, direction, viewports });
      continue;
    }
    if (!isNonEmptyString(candidate.target)) return { ok: false, cause: "MALFORMED_TARGET", at: index };

    if (op === "click") {
      steps.push({ op, target: candidate.target });
      continue;
    }

    if (op === "select") {
      const { option } = candidate;
      if (typeof option !== "number" || !Number.isInteger(option) || option < 0) return { ok: false, cause: "SELECT_NEEDS_OPTION_INDEX", at: index };
      steps.push({ op, target: candidate.target, option });
      continue;
    }

    const hasRef = candidate.ref !== undefined;
    const hasLiteral = candidate.literal !== undefined;
    if (hasRef && hasLiteral) return { ok: false, cause: "INSERT_NOT_BOTH", at: index };
    if (hasRef) {
      if (!isNonEmptyString(candidate.ref)) return { ok: false, cause: "INSERT_NEEDS_REF_OR_LITERAL", at: index };
      steps.push({ op, target: candidate.target, ref: candidate.ref });
      continue;
    }
    // An empty literal is still a literal and still gets checked; only its absence is malformed.
    if (typeof candidate.literal !== "string") return { ok: false, cause: "INSERT_NEEDS_REF_OR_LITERAL", at: index };
    steps.push({ op, target: candidate.target, literal: candidate.literal });
  }

  const plan: Plan = Object.freeze({
    planVersion: "1" as const,
    steps: Object.freeze(steps),
    provenance: Object.freeze({
      requestId: provenance.requestId,
      sessionId: provenance.sessionId,
      viewId: provenance.viewId,
      ...(isNonEmptyString(provenance.origin) ? { origin: provenance.origin } : {}),
    }),
    ...(isNonEmptyString(raw.goal) ? { goal: raw.goal } : {}),
  });
  PARSED.add(plan);
  return { ok: true, plan };
}
