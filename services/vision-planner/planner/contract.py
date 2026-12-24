"""The typed contract: manifest v1.3 in, a plan out. Strict in both directions (INV-11).

The client's own parser is `packages/privacy/src/manifestV13.ts`. This is an independent second one, not a
copy to be trusted: a body the client should never have built is refused here as well. `words.json` is held
equal to the client's list by a test on the client's side.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

_WORDS = json.loads((Path(__file__).parent.parent / "words.json").read_text(encoding="utf-8"))
LISTED = frozenset(_WORDS["listed"])
ACTIONS = frozenset(_WORDS["actions"])
CLICKABLE_ROLES = frozenset({"button", "link", "checkbox", "radio", "tab", "menuitem", "switch"})
MAX_PIXELS = 40_000_000


class Strict(BaseModel):
    # `hide_input_in_errors`: a validation error must not carry what it refused (INV-21).
    model_config = ConfigDict(strict=True, extra="forbid", frozen=True, allow_inf_nan=False, hide_input_in_errors=True)


Box = tuple[float, float, float, float]
Text = Annotated[str, Field(max_length=400)]
Id = Annotated[str, Field(min_length=1, max_length=200)]
RunId = Annotated[str, Field(pattern=r"^[A-Za-z0-9._:-]{1,100}$")]
PiiClass = Literal["OTP", "CARD", "AADHAAR", "GSTIN", "PAN", "UPI", "PHONE", "EMAIL", "IFSC", "VEHICLE", "DOB", "NAME", "UNKNOWN"]


class Scroll(Strict):
    x: float
    y: float


class Capture(Strict):
    w: Annotated[int, Field(gt=0)]
    h: Annotated[int, Field(gt=0)]
    dpr: Annotated[float, Field(gt=0)]
    zoom: Annotated[float, Field(gt=0)]
    scale_to_css: Annotated[float, Field(gt=0)]
    scroll: Scroll
    origin: Annotated[str, Field(pattern=r"^https?://[^/?#\s@]{1,253}$")]
    format: Literal["webp"]
    q: Literal[62]
    mask_policy: Literal["default_masked"]

    @model_validator(mode="after")
    def _size(self) -> Capture:
        if self.w * self.h > MAX_PIXELS:
            raise ValueError("too large")
        return self


class Capability(Strict):
    backend: Literal["wasm", "webgpu", "none"]
    tiers_fired: list[Annotated[str, Field(min_length=1, max_length=40)]]


class Hint(Strict):
    len: Annotated[float, Field(ge=0)]
    kind: Literal["numeric", "alpha", "alphanumeric", "date"]
    field_role: Annotated[str, Field(min_length=1, max_length=40)] | None = None


class Redaction(Strict):
    token: Annotated[str, Field(pattern=r"^(<PII:[A-Z]+:\d+>)?$")]
    pii_class: Annotated[PiiClass, Field(alias="class")]
    tier: Literal["CRITICAL", "SENSITIVE", "PERSONAL", "PUBLIC"]
    bbox: Box | None = None
    method: Literal["token_reference", "masked_no_token"]
    detectors: list[Literal["D1", "D2"]]
    hint: Hint
    targetId: Id

    @model_validator(mode="after")
    def _token(self) -> Redaction:
        if (self.method == "token_reference") != (self.token != ""):
            raise ValueError("token and method disagree")
        if self.tier == "CRITICAL" and self.token != "":
            raise ValueError("a critical value has no reference")
        return self


class Element(Strict):
    id: Id
    role: Annotated[str, Field(min_length=1, max_length=40)]
    name: Text
    bbox: Box | None = None
    source: Literal["dom", "vision", "dom+vision"]
    visible: bool
    offscreen: bool
    enabled: bool


class Reveal(Strict):
    label: str
    bbox: Box


class VisualTarget(Strict):
    id: Annotated[str, Field(pattern=r"^v[1-9]\d{0,2}$")]
    kind: Literal["visual_text"]
    label: str
    bbox: Box


class RequestIdentity(Strict):
    id: RunId
    session: RunId


class Manifest(Strict):
    manifest_version: Literal["1.3"]
    capture: Capture
    capability: Capability
    redactions: Annotated[list[Redaction], Field(max_length=500)]
    elements: Annotated[list[Element], Field(max_length=2000)]
    # v1.3 is covered by default, so there is no per-region mask to describe.
    visual_masks: Annotated[list[None], Field(max_length=0)]
    reveals: Annotated[list[Reveal], Field(min_length=1, max_length=500)]
    visual_targets: Annotated[list[VisualTarget], Field(max_length=50)]
    verified: Literal[True]
    goal: Annotated[str, Field(min_length=1, max_length=2000, pattern=r"\S")]
    request: RequestIdentity

    @model_validator(mode="after")
    def _whole(self) -> Manifest:
        right = self.capture.w * self.capture.scale_to_css + 1e-6
        bottom = self.capture.h * self.capture.scale_to_css + 1e-6
        for item, words in [*((r, LISTED) for r in self.reveals), *((t, ACTIONS) for t in self.visual_targets)]:
            x, y, w, h = item.bbox
            if item.label not in words:
                raise ValueError("label not listed")
            if not (x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= right and y + h <= bottom):
                raise ValueError("box outside the frame")
        ids = [t.id for t in self.visual_targets]
        if len(set(ids)) != len(ids) or set(ids) & {e.id for e in self.elements}:
            raise ValueError("an id is used twice")
        return self


class Refused(Exception):
    """A refusal is a status and a code. It never carries what was refused."""

    def __init__(self, status: int, code: str, classes: tuple[str, ...] = ()) -> None:
        super().__init__(code)
        self.status, self.code, self.classes = status, code, classes


def _no_twins(pairs: list[tuple[str, object]]) -> dict[str, object]:
    out = dict(pairs)
    if len(out) != len(pairs):
        raise ValueError("a key appears twice")
    return out


def parse_manifest(raw: bytes) -> Manifest:
    try:
        # Two readers of one body must not disagree about it, so a repeated key is refused.
        json.loads(raw.decode("utf-8"), object_pairs_hook=_no_twins)
        return Manifest.model_validate_json(raw)
    except (ValidationError, ValueError, RecursionError):
        raise Refused(422, "MANIFEST_MALFORMED") from None


class Click(Strict):
    op: Literal["click"]
    target: Id


class Done(Strict):
    op: Literal["done"]


class ModelAnswer(Strict):
    """What the model may say: one step."""

    step: Annotated[Click | Done, Field(discriminator="op")]


class PlanReply(Strict):
    """All that is returned. The client parses and validates it again, and binds its own provenance."""

    steps: Annotated[list[Click | Done], Field(min_length=1, max_length=1)]
    request_id: RunId
    payload_sha256: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]


def parse_answer(raw: str, targets: frozenset[str]) -> Click | Done:
    try:
        step = ModelAnswer.model_validate_json(raw).step
    except (ValidationError, ValueError):
        raise Refused(502, "MODEL_ANSWER_MALFORMED") from None
    if isinstance(step, Click) and step.target not in targets:
        raise Refused(502, "MODEL_ANSWER_UNKNOWN_TARGET")
    return step
