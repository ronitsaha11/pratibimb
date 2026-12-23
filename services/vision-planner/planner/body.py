"""The body of ADR-0012 §4, parsed exactly. One `manifest`, then one `frame`, and nothing else.

Not a general multipart parser, on purpose: a lenient one would accept a third part, another order or
another header, and each of those is a body the client cannot have built.
"""

from __future__ import annotations

import hashlib
import re

from .contract import Refused

_TYPE = re.compile(r"multipart/form-data; boundary=(pratibimb-[0-9a-f]{32})")


def split_body(body: bytes, content_type: str) -> tuple[bytes, bytes]:
    match = _TYPE.fullmatch(content_type)
    if match is None:
        raise Refused(415, "NOT_THE_CONTRACTS_BODY")
    mark = b"--" + match[1].encode()
    manifest_head = mark + b'\r\ncontent-disposition: form-data; name="manifest"\r\ncontent-type: application/json; charset=utf-8\r\n\r\n'
    frame_head = b"\r\n" + mark + b'\r\ncontent-disposition: form-data; name="frame"; filename="frame.webp"\r\ncontent-type: image/webp\r\n\r\n'
    tail = b"\r\n" + mark + b"--\r\n"
    split = body.find(frame_head)
    if not body.startswith(manifest_head) or not body.endswith(tail) or split < len(manifest_head):
        raise Refused(422, "BODY_MALFORMED")
    manifest = body[len(manifest_head) : split]
    frame = body[split + len(frame_head) : len(body) - len(tail)]
    if mark in manifest or mark in frame or not frame:
        raise Refused(422, "BODY_MALFORMED")
    # The boundary is derived from the manifest, so another boundary means another builder.
    if match[1] != "pratibimb-" + hashlib.sha256(manifest).hexdigest()[:32]:
        raise Refused(422, "BODY_MALFORMED")
    return manifest, frame
