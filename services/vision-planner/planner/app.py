"""The service: one route, for one caller, on this machine (ADR-0022 §2.1).

Order matters. Who is asking comes before what they sent, and what they sent is checked whole before the
model sees any of it. A refusal is a status and a code. No response, log line or error carries text from the
body, from the page or from the model.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import time
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

from .body import split_body
from .contract import PlanReply, Refused, parse_answer, parse_manifest
from .frame import as_png, open_covered
from .model import SYSTEM, Model, answer_schema, question, targets_of
from .tripwire import tripwire

PLAN_PATH = "/v1/visual-plan"
MAX_BODY_BYTES = 8 * 1024 * 1024
_EXTENSION = re.compile(r"chrome-extension://[a-p]{32}")
_HEADERS = {"cache-control": "no-store", "x-content-type-options": "nosniff"}


async def _read(request: Request) -> bytes:
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_BODY_BYTES:
            raise Refused(413, "BODY_TOO_LARGE")
        chunks.append(chunk)
    return b"".join(chunks)


def create_app(model: Model, *, host: str, port: int, on_event: Callable[[dict], None] = lambda event: None) -> FastAPI:
    # No generated pages: they would describe the service to any page that asked, and load remote scripts.
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    address = f"{host}:{port}"
    busy = asyncio.Lock()

    async def plan(request: Request, note: dict) -> dict:
        body = await _read(request)
        digest = hashlib.sha256(body).hexdigest()
        note["bytes_in"] = len(body)
        if request.headers.get("x-pratibimb-payload-sha256") != digest:
            raise Refused(422, "BODY_HASH_MISMATCH")
        raw_manifest, webp = split_body(body, request.headers.get("content-type", ""))
        manifest = parse_manifest(raw_manifest)
        if request.headers.get("x-pratibimb-request-id") != manifest.request.id:
            raise Refused(422, "REQUEST_ID_MISMATCH")
        note["request_id"] = manifest.request.id
        if classes := tripwire(manifest):
            raise Refused(422, "TRIPWIRE", classes)
        image = open_covered(webp, manifest)
        targets = targets_of(manifest)
        if not targets:
            raise Refused(422, "NOTHING_TO_CLICK")
        ids = [t["id"] for t in targets]
        if busy.locked():
            raise Refused(429, "BUSY")
        async with busy:
            raw = await model.ask(as_png(image), SYSTEM, question(manifest, targets), answer_schema(ids))
        step = parse_answer(raw, frozenset(ids))
        return PlanReply(steps=[step], request_id=manifest.request.id, payload_sha256=digest).model_dump()

    @app.middleware("http")
    async def gate(request: Request, call_next):
        began = time.perf_counter()
        note: dict = {}
        origin = request.headers.get("origin")
        known = origin is not None and _EXTENSION.fullmatch(origin) is not None
        cors = {"access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, x-pratibimb-payload-sha256, x-pratibimb-request-id", "vary": "origin"} if known else {}
        try:
            # Against DNS rebinding: a page can point its own name at 127.0.0.1, but not change this header.
            if request.headers.get("host") != address:
                raise Refused(421, "WRONG_HOST")
            if origin is not None and not known:
                raise Refused(403, "WRONG_ORIGIN")
            if request.url.path == "/health" and request.method == "GET":
                response: Response = JSONResponse({"status": "ok", "service": "pratibimb-vision-planner"})
            elif request.url.path != PLAN_PATH:
                raise Refused(404, "NOT_FOUND")
            elif request.method == "OPTIONS" and known:
                response = Response(status_code=204)
            elif request.method != "POST":
                raise Refused(405, "METHOD_NOT_ALLOWED")
            else:
                response = JSONResponse(await plan(request, note))
        except Refused as refusal:
            note["code"] = refusal.code
            if refusal.classes:
                note["classes"] = list(refusal.classes)
            response = JSONResponse({"error": refusal.code, **({"classes": list(refusal.classes)} if refusal.classes else {})}, status_code=refusal.status)
        except Exception as error:
            # The type only. A message could quote what it failed on.
            note.update(code="INTERNAL", kind=type(error).__name__)
            response = JSONResponse({"error": "INTERNAL"}, status_code=500)
        response.headers.update({**_HEADERS, **cors})
        on_event({"status": response.status_code, "ms": round((time.perf_counter() - began) * 1000), **note})
        return response

    return app
