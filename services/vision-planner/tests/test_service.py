"""The service, over its real routes, with a model that says what each test tells it to. All values are synthetic."""

import base64
import hashlib
import json
from io import BytesIO
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from planner.app import MAX_BODY_BYTES, PLAN_PATH, create_app
from planner.contract import Refused
from planner.model import LlamaServer, answer_schema, targets_of
from planner.contract import parse_manifest

GOLDEN = json.loads((Path(__file__).parent / "golden/body.json").read_text(encoding="utf-8"))
BODY = base64.b64decode(GOLDEN["bodyBase64"])
EXTENSION = "chrome-extension://" + "a" * 32
CLICK = '{"step":{"op":"click","target":"#submit"}}'


class Says:
    def __init__(self, answer=CLICK):
        self.answer, self.calls = answer, []

    async def ask(self, png, system, user, schema):
        self.calls.append((png, system, user, schema))
        if isinstance(self.answer, Exception):
            raise self.answer
        return self.answer


def parts(body=BODY):
    head, rest = body.split(b"\r\n\r\n", 1)
    manifest, rest = rest.split(b"\r\n--pratibimb-", 1)
    return json.loads(manifest), rest.split(b"\r\n\r\n", 1)[1].rsplit(b"\r\n--pratibimb-", 1)[0]


def build(manifest, frame):
    raw = manifest if isinstance(manifest, bytes) else json.dumps(manifest, separators=(",", ":"), sort_keys=True, ensure_ascii=False).encode()
    mark = "pratibimb-" + hashlib.sha256(raw).hexdigest()[:32]
    body = f'--{mark}\r\ncontent-disposition: form-data; name="manifest"\r\ncontent-type: application/json; charset=utf-8\r\n\r\n'.encode() + raw
    body += f'\r\n--{mark}\r\ncontent-disposition: form-data; name="frame"; filename="frame.webp"\r\ncontent-type: image/webp\r\n\r\n'.encode() + frame + f"\r\n--{mark}--\r\n".encode()
    return body, f"multipart/form-data; boundary={mark}"


class Service:
    def __init__(self, model=None):
        self.model, self.events = model or Says(), []
        self.http = TestClient(create_app(self.model, host="127.0.0.1", port=8997, on_event=self.events.append), base_url="http://127.0.0.1:8997")

    def post(self, body=BODY, content_type=GOLDEN["contentType"], **headers):
        sent = {"content-type": content_type, "x-pratibimb-payload-sha256": hashlib.sha256(body).hexdigest(), "x-pratibimb-request-id": "req-1", "origin": EXTENSION, **{k.replace("_", "-"): v for k, v in headers.items()}}
        return self.http.post(PLAN_PATH, content=body, headers={k: v for k, v in sent.items() if v is not None})

    def post_manifest(self, change, frame=None):
        manifest, webp = parts()
        change(manifest)
        return self.post(*build(manifest, frame or webp))


def refused(service, response, status, code):
    assert (response.status_code, response.json()["error"]) == (status, code)
    assert service.model.calls == []
    assert service.events[-1]["code"] == code


# ── the good path ─────────────────────────────────────────────────────────────────────────────


def test_the_clients_own_body_gives_one_validated_step():
    s = Service()
    r = s.post()
    assert r.status_code == 200
    assert r.json() == {"steps": [{"op": "click", "target": "#submit"}], "request_id": "req-1", "payload_sha256": GOLDEN["sha256"]}
    assert r.headers["access-control-allow-origin"] == EXTENSION and r.headers["cache-control"] == "no-store"


def test_the_model_gets_a_png_the_goal_and_only_targets_it_may_click():
    s = Service()
    s.post()
    png, system, user, schema = s.model.calls[0]
    assert Image.open(BytesIO(png)).format == "PNG" and Image.open(BytesIO(png)).size == (640, 360)
    asked = json.loads(user)
    assert asked["goal"] == "Send in my application." and [t["id"] for t in asked["targets"]] == ["#submit", "#next"]
    # Not a disabled button, not a text field, not a stored value's reference, and not the page's address.
    for absent in ("#old", "#mobile", "PII", "form.test", "session"):
        assert absent not in user
    assert "Ramesh" not in user and schema["properties"]["step"]["oneOf"][0]["properties"]["target"]["enum"] == ["#submit", "#next"]


def test_done_is_the_other_thing_it_may_say():
    assert Service(Says('{"step":{"op":"done"}}')).post().json()["steps"] == [{"op": "done"}]


# ── who is asking ─────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("host", ["evil.test", "localhost:8997", "127.0.0.1", "127.0.0.1:8995", "192.168.1.5:8997"])
def test_another_host_header_is_refused(host):
    s = Service()
    refused(s, s.post(host=host), 421, "WRONG_HOST")


@pytest.mark.parametrize("origin", ["https://evil.test", "null", "http://127.0.0.1:8997", "chrome-extension://short", EXTENSION + ".evil.test", "moz-extension://" + "a" * 32])
def test_a_web_page_is_refused_and_gets_no_cors_header(origin):
    s = Service()
    r = s.post(origin=origin)
    refused(s, r, 403, "WRONG_ORIGIN")
    assert "access-control-allow-origin" not in r.headers


def test_other_paths_methods_and_generated_pages_do_not_exist():
    s = Service()
    for path in ("/", "/docs", "/redoc", "/openapi.json", "/v1/chat/completions", PLAN_PATH + "/"):
        assert s.http.get(path).status_code == 404
    assert s.http.get(PLAN_PATH).status_code == 405
    assert s.http.options(PLAN_PATH).status_code == 405
    assert s.http.options(PLAN_PATH, headers={"origin": EXTENSION}).status_code == 204
    assert s.http.get("/health").json() == {"status": "ok", "service": "pratibimb-vision-planner"}


# ── what was sent ─────────────────────────────────────────────────────────────────────────────


def test_one_changed_byte_is_refused():
    s = Service()
    for at in (0, 200, len(BODY) // 2, len(BODY) - 1):
        changed = bytearray(BODY)
        changed[at] ^= 1
        refused(s, s.post(bytes(changed), x_pratibimb_payload_sha256=GOLDEN["sha256"]), 422, "BODY_HASH_MISMATCH")
    refused(s, s.post(x_pratibimb_payload_sha256=None), 422, "BODY_HASH_MISMATCH")
    refused(s, s.post(x_pratibimb_request_id="req-2"), 422, "REQUEST_ID_MISMATCH")


def test_an_oversized_body_is_refused():
    s = Service()
    refused(s, s.post(b"x" * (MAX_BODY_BYTES + 1)), 413, "BODY_TOO_LARGE")


def test_only_the_contracts_layout_is_a_body():
    s = Service()
    manifest, webp = parts()
    good, kind = build(manifest, webp)
    mark = kind.split("=")[1]
    third = good[: -len(f"--{mark}--\r\n")] + f'--{mark}\r\ncontent-disposition: form-data; name="raw"\r\n\r\nx\r\n--{mark}--\r\n'.encode()
    for body in (b"", b"{}", good[:-2], good + b"x", third, good.replace(b"frame.webp", b"frame.png"), good.replace(b'name="manifest"', b'name="other"'), good.replace(mark.encode(), b"pratibimb-" + b"0" * 32)):
        refused(s, s.post(body, kind if body.find(b"pratibimb-000") < 0 else "multipart/form-data; boundary=pratibimb-" + "0" * 32), 422, "BODY_MALFORMED")
    refused(s, s.post(good, "multipart/form-data; boundary=other"), 415, "NOT_THE_CONTRACTS_BODY")


BROKEN = {
    "another version": lambda m: m.update(manifest_version="1.2"),
    "not verified": lambda m: m.update(verified=False),
    "an unknown field": lambda m: m.update(notes="Ramesh Kumar"),
    "an unknown field inside": lambda m: m["elements"][0].update(text="Ramesh Kumar"),
    "another mask policy": lambda m: m["capture"].update(mask_policy="none"),
    "page text as a label": lambda m: m["reveals"][0].update(label="Ramesh Kumar"),
    "a box outside the frame": lambda m: m["reveals"][0].update(bbox=[600, 60, 130, 20]),
    "nothing shown": lambda m: m.update(reveals=[]),
    "an empty goal": lambda m: m.update(goal="  "),
    "a number as text": lambda m: m["capture"].update(w="640"),
    "a huge frame": lambda m: m["capture"].update(w=100_000, h=100_000),
    "a critical value with a reference": lambda m: m["redactions"][0].update(tier="CRITICAL"),
    "a reference that is not one": lambda m: m["redactions"][0].update(token="Ramesh"),
    "a target that is not an action": lambda m: m.update(visual_targets=[{"id": "v1", "kind": "visual_text", "label": "Full name", "bbox": [1, 1, 9, 9]}]),
    "an id used twice": lambda m: (m["elements"][1].update(id="v1"), m.update(visual_targets=[{"id": "v1", "kind": "visual_text", "label": "Next", "bbox": [1, 1, 9, 9]}])),
    "an address with a path": lambda m: m["capture"].update(origin="https://form.test/ramesh"),
    "a run id with text": lambda m: m["request"].update(session="Ramesh Kumar"),
}


@pytest.mark.parametrize("name", BROKEN)
def test_a_broken_manifest_is_refused_without_quoting_it(name):
    s = Service()
    r = s.post_manifest(BROKEN[name])
    refused(s, r, 422, "MANIFEST_MALFORMED")
    assert "Ramesh" not in r.text + json.dumps(s.events)


def test_a_key_that_appears_twice_and_a_number_that_is_none_are_refused():
    s = Service()
    manifest, webp = parts()
    raw = json.dumps(manifest).encode()
    for bad in (raw[:-1] + b',"goal":"x"}', raw.replace(b'"zoom": 1', b'"zoom": NaN'), raw.replace(b'"zoom": 1', b'"zoom": 1e999'), b"\xff" + raw, b"[" * 5000):
        assert bad != raw
        refused(s, s.post(*build(bad, webp)), 422, "MANIFEST_MALFORMED")


@pytest.mark.parametrize("text, name", [("Call 90000 00002", "PHONE"), ("2345 6789 0124", "AADHAAR"), ("ABCPE1284F", "PAN"), ("ramesh.k@example.com", "EMAIL"), ("code 482913", "OTP"), ("1998-04-12", "DOB")])
def test_the_tripwire_names_a_class_and_never_the_text(text, name):
    for change in (lambda m: m.update(goal=text), lambda m: m["elements"][1].update(name=text), lambda m: m["elements"][1].update(id="#" + text)):
        s = Service()
        r = s.post_manifest(change)
        refused(s, r, 422, "TRIPWIRE")
        assert name in r.json()["classes"] and name in s.events[-1]["classes"]
        assert text not in r.text + json.dumps(s.events)


# ── the frame ─────────────────────────────────────────────────────────────────────────────────


def picture(change=lambda image: None, size=(640, 360), kind="WEBP", **options):
    image = Image.open(BytesIO(parts()[1])).convert("RGB").resize(size)
    change(image)
    out = BytesIO()
    image.save(out, kind, **{"quality": 62, **options})
    return out.getvalue()


def test_a_frame_that_is_not_covered_is_refused_whatever_the_manifest_says():
    raw = Image.new("RGB", (640, 360), "white")
    for change in (lambda i: i.paste(raw), lambda i: i.paste("white", (300, 100, 420, 120)), lambda i: i.paste((40, 40, 40), (0, 300, 200, 360))):
        s = Service()
        refused(s, s.post_manifest(lambda m: None, picture(change)), 422, "FRAME_NOT_COVERED")


def test_a_frame_of_another_size_format_or_count_is_refused():
    s = Service()
    refused(s, s.post_manifest(lambda m: None, picture(size=(320, 180))), 422, "FRAME_NOT_AS_DECLARED")
    refused(s, s.post_manifest(lambda m: None, picture(kind="PNG")), 422, "FRAME_UNREADABLE")
    refused(s, s.post_manifest(lambda m: None, parts()[1][:200]), 422, "FRAME_UNREADABLE")
    second = Image.new("RGB", (640, 360), "white")
    refused(s, s.post_manifest(lambda m: None, picture(save_all=True, append_images=[second])), 422, "FRAME_NOT_AS_DECLARED")
    for extra in ({"icc_profile": b"x" * 200}, {"exif": b"Exif\x00\x00Ramesh"}, {"xmp": b"<x>Ramesh</x>"}):
        refused(s, s.post_manifest(lambda m: None, picture(**extra)), 422, "FRAME_NOT_AS_DECLARED")
    clear = BytesIO()
    Image.new("RGBA", (640, 360), (0, 0, 0, 0)).save(clear, "WEBP")
    refused(s, s.post_manifest(lambda m: None, clear.getvalue()), 422, "FRAME_NOT_AS_DECLARED")


# ── the model ─────────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("answer, code", [("", "MALFORMED"), ("not json", "MALFORMED"), ("{}", "MALFORMED"), ('{"step":{"op":"click"}}', "MALFORMED"), ('{"step":{"op":"confirm"}}', "MALFORMED"), ('{"step":{"op":"click","target":"#submit","url":"https://evil.test"}}', "MALFORMED"), ('{"step":{"op":"done","target":"#submit"}}', "MALFORMED"), ('{"step":{"op":"click","target":"#old"}}', "UNKNOWN_TARGET"), ('{"step":{"op":"click","target":"#mobile"}}', "UNKNOWN_TARGET")])
def test_an_answer_outside_the_contract_is_refused_and_not_repeated(answer, code):
    s = Service(Says(answer))
    r = s.post()
    assert (r.status_code, r.json()) == (502, {"error": f"MODEL_ANSWER_{code}"})
    assert "evil" not in json.dumps(s.events)


def test_an_unexpected_failure_says_its_kind_and_nothing_else():
    s = Service(Says(RuntimeError("90000 00002")))
    r = s.post()
    assert (r.status_code, r.json()) == (500, {"error": "INTERNAL"})
    assert s.events[-1]["kind"] == "RuntimeError" and "90000" not in json.dumps(s.events)


def test_nothing_clickable_is_not_asked_about():
    s = Service()
    refused(s, s.post_manifest(lambda m: [e.update(enabled=False) for e in m["elements"]]), 422, "NOTHING_TO_CLICK")


def test_an_event_holds_only_these_fields():
    s = Service()
    s.post()
    assert set(s.events[-1]) == {"status", "ms", "bytes_in", "request_id"}


def llama(reply):
    return LlamaServer("http://127.0.0.1:1", "k", transport=httpx.MockTransport(reply))


async def _ask(model):
    return await model.ask(b"png", "s", "u", answer_schema(["a"]))


@pytest.mark.parametrize("reply, code", [
    (lambda r: httpx.Response(200, json={"choices": [{"finish_reason": "length", "message": {"content": CLICK}}]}), "MODEL_ANSWER_MALFORMED"),
    (lambda r: httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": None}}]}), "MODEL_ANSWER_MALFORMED"),
    (lambda r: httpx.Response(200, json={"model": "C:/Users/x/model.gguf"}), "MODEL_UNAVAILABLE"),
    (lambda r: httpx.Response(200, text="<html>"), "MODEL_UNAVAILABLE"),
    (lambda r: httpx.Response(500, text="secret"), "MODEL_ANSWER_MALFORMED"),
    (lambda r: (_ for _ in ()).throw(httpx.ReadTimeout("t")), "MODEL_TIMEOUT"),
    (lambda r: (_ for _ in ()).throw(httpx.ConnectError("c")), "MODEL_UNAVAILABLE"),
])
def test_the_connection_to_the_model_fails_closed(reply, code):
    import anyio

    with pytest.raises(Refused) as caught:
        anyio.run(_ask, llama(reply))
    assert caught.value.code == code


def test_visual_targets_are_offered_beside_the_pages_own():
    manifest, _ = parts()
    manifest["visual_targets"] = [{"id": "v1", "kind": "visual_text", "label": "Continue", "bbox": [10, 10, 40, 20]}]
    assert [t["id"] for t in targets_of(parse_manifest(json.dumps(manifest).encode()))] == ["#submit", "#next", "v1"]
