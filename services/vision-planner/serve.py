"""Start the vision planner: verify, lock, serve (ADR-0022 §2.1).

    services/vision-planner/.venv/Scripts/python services/vision-planner/serve.py [--check]

1. Every pinned file is hashed, and every program and library is compared with the pinned archive's own copy.
2. The model server starts on loopback with a key made for this launch, given through its environment only.
   Its output is discarded, because it can contain what it was asked. It runs in a new, empty folder, with no
   ffmpeg in reach, so it has no way to turn a frame into a file (P2-MS02a).
3. It has to refuse a request without the key before the service opens.
4. The service listens on 127.0.0.1 and prints one line a request: status, code, sizes, never text.

When it stops, it looks in that folder. A file left there is reported and the exit code says so.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import uvicorn

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

from planner.app import create_app  # noqa: E402
from planner.model import LlamaServer  # noqa: E402

PIN = json.loads((HERE / "pin.json").read_text(encoding="utf-8"))


class WillNotStart(Exception):
    pass


def sha256_of(stream) -> str:
    digest = hashlib.sha256()
    while chunk := stream.read(4 * 1024 * 1024):
        digest.update(chunk)
    return digest.hexdigest()


def check_file(entry: dict, root: Path = ROOT) -> None:
    path = root / entry["path"]
    if not path.is_file() or path.stat().st_size != entry["bytes"]:
        raise WillNotStart(f"{entry['path']} is missing or has another size")
    with path.open("rb") as f:
        if sha256_of(f) != entry["sha256"]:
            raise WillNotStart(f"{entry['path']} is not the pinned file")


def check_programs(folder: Path, archives: list[Path]) -> int:
    """Every .exe and .dll in `folder` has to be the archive's own. An extra one is refused as well."""
    inside: dict[str, str] = {}
    for archive in archives:
        with zipfile.ZipFile(archive) as z:
            for name in z.namelist():
                if name.lower().endswith((".exe", ".dll")):
                    with z.open(name) as f:
                        inside[Path(name).name.lower()] = sha256_of(f)
    found = [p for p in folder.iterdir() if p.suffix.lower() in (".exe", ".dll")]

    def same(path: Path) -> bool:
        with path.open("rb") as f:
            return inside.get(path.name.lower()) == sha256_of(f)

    if not found or not all(ThreadPoolExecutor(6).map(same, found)):
        raise WillNotStart("a program or library is not the pinned release's")
    return len(found)


def verify(pin: dict = PIN, root: Path = ROOT) -> int:
    entries = [*pin["model"]["files"].values(), *pin["runtime"]["archives"]]
    list(ThreadPoolExecutor(4).map(lambda e: check_file(e, root), entries))
    return check_programs(root / pin["runtime"]["folder"], [root / a["path"] for a in pin["runtime"]["archives"]])


def child_env(key: str, base: dict[str, str]) -> dict[str, str]:
    """What the model server needs, and the key. Nothing of the person's shell, so no ffmpeg and no LLAMA_*."""
    keep = {"SYSTEMROOT", "WINDIR", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"}
    env = {k: v for k, v in base.items() if k.upper() in keep}
    windows = next((v for k, v in base.items() if k.upper() == "SYSTEMROOT"), None)
    path = os.pathsep.join([str(Path(windows) / "System32"), windows]) if windows else "/usr/bin:/bin"
    if shutil.which("ffmpeg", path=path) is not None:
        raise WillNotStart("ffmpeg is reachable, so the model server could write frames to disk")
    return {**env, "PATH": path, "LLAMA_API_KEY": key}


def port_is_free(host: str, port: int) -> bool:
    with socket.socket() as s:
        try:
            s.bind((host, port))
            return True
        except OSError:
            return False


def assert_locked(base: str, key: str) -> None:
    probe = {"messages": [{"role": "user", "content": "probe"}], "max_tokens": 1}
    with httpx.Client(base_url=base, trust_env=False, timeout=20) as http:
        seen = (
            http.post("/v1/chat/completions", json=probe).status_code,
            http.post("/v1/chat/completions", json=probe, headers={"authorization": f"Bearer {secrets.token_urlsafe(32)}"}).status_code,
            http.get("/slots", headers={"authorization": f"Bearer {key}"}).status_code,
        )
    if seen != (401, 401, 501):
        raise WillNotStart(f"the model server is not locked: {seen}, expected (401, 401, 501)")


def wait_healthy(base: str, child: subprocess.Popen, seconds: float = 120) -> None:
    until = time.monotonic() + seconds
    with httpx.Client(base_url=base, trust_env=False, timeout=5) as http:
        while time.monotonic() < until:
            if child.poll() is not None:
                raise WillNotStart(f"the model server stopped while starting (code {child.returncode})")
            try:
                if http.get("/health").status_code == 200:
                    return
            except httpx.HTTPError:
                pass
            time.sleep(0.25)
    raise WillNotStart("the model server did not become ready")


def say(event: dict) -> None:
    print(json.dumps(event), flush=True)


def main() -> int:
    endpoint, upstream = PIN["endpoint"], PIN["upstream"]
    began = time.monotonic()
    programs = verify()
    say({"verified": True, "programs": programs, "ms": round((time.monotonic() - began) * 1000)})
    if "--check" in sys.argv:
        return 0
    for port in (endpoint["port"], upstream["port"]):
        if not port_is_free("127.0.0.1", port):
            raise WillNotStart(f"port {port} is in use. Nothing was stopped")

    key = secrets.token_urlsafe(32)
    folder = Path(tempfile.mkdtemp(prefix="pratibimb-planner-"))
    files = PIN["model"]["files"]
    base = f"http://{upstream['host']}:{upstream['port']}"
    child = subprocess.Popen(
        [str(ROOT / PIN["runtime"]["folder"] / PIN["runtime"]["binary"]), "-m", str(ROOT / files["weights"]["path"]), "--mmproj", str(ROOT / files["projector"]["path"]), "--host", upstream["host"], "--port", str(upstream["port"]), *upstream["args"]],
        cwd=folder, env=child_env(key, dict(os.environ)), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    left: list[str] = []
    try:
        wait_healthy(base, child)
        assert_locked(base, key)
        app = create_app(LlamaServer(base, key), host=endpoint["host"], port=endpoint["port"], on_event=say)
        server = uvicorn.Server(uvicorn.Config(app, host=endpoint["host"], port=endpoint["port"], access_log=False, log_level="critical", server_header=False, date_header=False))
        if "--until-stdin-closes" in sys.argv:
            # For a harness: Windows has no signal a parent can send politely.
            def watch() -> None:
                sys.stdin.read()
                server.should_exit = True

            threading.Thread(target=watch, daemon=True).start()
        say({"ready": f"http://{endpoint['host']}:{endpoint['port']}", "pid": os.getpid(), "model_pid": child.pid, "ms": round((time.monotonic() - began) * 1000)})
        server.run()
    finally:
        child.terminate()
        child.wait(20)
        left = [p.name for p in folder.rglob("*")]
        shutil.rmtree(folder, ignore_errors=True)
        say({"stopped": True, "files_left_by_the_model_server": len(left)})
    return 3 if left else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except WillNotStart as reason:
        print(f"[vision-planner] will not start: {reason}", file=sys.stderr)
        sys.exit(2)
