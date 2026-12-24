# The vision planner service

Runs Qwen3-VL-4B on this PC and answers one question: which target on this covered page serves the goal? (ADR-0022 §2.1.)

**Nothing calls it yet.** The client refuses to send a frame until its own blockers are closed (B-02, ADR-0024).

| It accepts | from the extension, on `127.0.0.1:8997`, the exact body of ADR-0012 §4 with a v1.3 manifest |
|---|---|
| It refuses | another host or origin, a changed byte, a broken manifest, value-shaped text, and **a frame that is not covered** |
| It answers | one validated step, `click` or `done` |
| It keeps | nothing. It logs status, codes, sizes and classes, never text |

```
cd services/vision-planner
python -m venv .venv          # Python 3.12
.venv/Scripts/python -m pip install --no-deps --require-hashes --only-binary=:all: -r requirements.txt -r requirements-test.txt
.venv/Scripts/python -m pytest -q -p no:cacheprovider
.venv/Scripts/python serve.py --check     # verify the pinned model and programs, start nothing
.venv/Scripts/python serve.py             # Ctrl+C stops both processes
```

The model files are described in `pin.json` and are never committed. `words.json` and the shapes in `tripwire.py` are
held equal to the client's by `packages/egress/test/plannerService.test.ts`.
