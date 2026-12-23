"""The launcher's checks. The real model is started by the experiment, not here."""

import hashlib
import json
import re
import zipfile
from pathlib import Path

import pytest

import serve


def test_it_listens_on_this_machine_only_and_beside_the_phase_1_service():
    assert serve.PIN["endpoint"]["host"] == serve.PIN["upstream"]["host"] == "127.0.0.1"
    first = json.loads((serve.ROOT / "scripts/reasoner/pin.json").read_text(encoding="utf-8"))
    assert len({serve.PIN["endpoint"]["port"], serve.PIN["upstream"]["port"], first["endpoint"]["port"], first["upstream"]["port"]}) == 4
    for file in [serve.HERE / "serve.py", *(serve.HERE / "planner").glob("*.py")]:
        assert not re.search(r"0\.0\.0\.0|['\"]::['\"]", file.read_text(encoding="utf-8")), file


def test_the_pins_are_the_recorded_ones():
    recorded = {f["sha256"] for f in json.loads((serve.ROOT / "artifacts/experiments/P2-MS02a-vision-planner-runtime/harness/pins.json").read_text(encoding="utf-8"))["files"]}
    assert {e["sha256"] for e in [*serve.PIN["model"]["files"].values(), *serve.PIN["runtime"]["archives"]]} == recorded
    assert "--no-slots" in serve.PIN["upstream"]["args"]


def test_a_changed_file_is_refused(tmp_path):
    (tmp_path / "f").write_bytes(b"right")
    entry = {"path": "f", "bytes": 5, "sha256": hashlib.sha256(b"right").hexdigest()}
    serve.check_file(entry, tmp_path)
    for content in (b"wrong", b"longer than that"):
        (tmp_path / "f").write_bytes(content)
        with pytest.raises(serve.WillNotStart):
            serve.check_file(entry, tmp_path)


def test_every_program_has_to_be_the_archives_own(tmp_path):
    archive, folder = tmp_path / "a.zip", tmp_path / "bin"
    folder.mkdir()
    with zipfile.ZipFile(archive, "w") as z:
        z.writestr("x/llama-server.exe", b"one")
        z.writestr("x/ggml.dll", b"two")
    with pytest.raises(serve.WillNotStart):
        serve.check_programs(folder, [archive])
    (folder / "llama-server.exe").write_bytes(b"one")
    (folder / "ggml.dll").write_bytes(b"two")
    assert serve.check_programs(folder, [archive]) == 2
    (folder / "extra.dll").write_bytes(b"planted")
    with pytest.raises(serve.WillNotStart):
        serve.check_programs(folder, [archive])


def test_the_model_server_gets_its_key_and_nothing_of_the_persons_shell(tmp_path):
    env = serve.child_env("k" * 43, {"SystemRoot": str(tmp_path), "PATH": "C:/ffmpeg/bin", "LLAMA_ARG_HOST": "x", "HTTP_PROXY": "http://proxy", "GH_TOKEN": "t", "TEMP": "T"})
    assert env["LLAMA_API_KEY"] == "k" * 43 and "ffmpeg" not in env["PATH"] and env["TEMP"] == "T"
    assert not {"LLAMA_ARG_HOST", "HTTP_PROXY", "GH_TOKEN"} & set(env)


def test_it_will_not_start_with_ffmpeg_in_reach(monkeypatch):
    monkeypatch.setattr(serve.shutil, "which", lambda name, path: "ffmpeg")
    with pytest.raises(serve.WillNotStart):
        serve.child_env("k", {})


@pytest.mark.parametrize("statuses", [(200, 401, 501), (401, 200, 501), (401, 401, 200)])
def test_an_unlocked_model_server_is_refused(monkeypatch, statuses):
    answers = iter(statuses)

    class Http:
        def __init__(self, **_): ...
        def __enter__(self): return self
        def __exit__(self, *_): ...
        def post(self, *_, **__): return type("R", (), {"status_code": next(answers)})
        get = post

    monkeypatch.setattr(serve.httpx, "Client", Http)
    with pytest.raises(serve.WillNotStart):
        serve.assert_locked("http://127.0.0.1:1", "k")
