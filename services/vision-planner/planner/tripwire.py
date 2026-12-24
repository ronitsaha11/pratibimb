"""The independent tripwire: does anything we were sent look like a value we should never see?

The same shapes as `scripts/reasoner/tripwire.mjs`, held equal by a test. Classes only: the text it matched
is never kept, returned or logged.
"""

from __future__ import annotations

import re

from .contract import Manifest

SHAPES = {
    "PHONE": r"(?<!\d)(?:(?:\+|00)?91[\s-]{0,2}|0)?[6-9](?:[\s-]?\d){9}(?!\d)",
    "AADHAAR": r"(?<!\d)[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}(?!\d)",
    "DOB": r"\b(?:19|20)\d{2}-\d{2}-\d{2}\b",
    "PAN": r"\b[A-Z]{5}\d{4}[A-Z]\b",
    "EMAIL": r"(?i)[\w.+-]{1,64}@[\w-]{1,63}\.[a-z]{2,}",
    "CARD": r"(?<!\d)[3-6]\d{3}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,4}(?!\d)",
    "OTP": r"\b\d{6}\b",
}
_COMPILED = {name: re.compile(shape, re.ASCII) for name, shape in SHAPES.items()}


def tripwire(manifest: Manifest) -> tuple[str, ...]:
    """Every free text in the manifest. Numbers, enums and tokens cannot hold one and are not searched."""
    texts = [manifest.goal]
    for e in manifest.elements:
        texts += [e.id, e.role, e.name]
    texts += [r.targetId for r in manifest.redactions] + [r.hint.field_role or "" for r in manifest.redactions]
    return tuple(name for name, shape in _COMPILED.items() if any(shape.search(t) for t in texts))
