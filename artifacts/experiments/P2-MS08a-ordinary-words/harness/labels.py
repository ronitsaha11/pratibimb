#!/usr/bin/env python3
"""Real interface labels, from the Firefox installed on this machine. Written OUTSIDE the repository.

    python -I labels.py <Firefox folder> <output.json>

They are Mozilla's text (MPL-2.0), so only counts are recorded here. Split in two by hash: the development
half may be read while the word list is written, and the held-out half may not.
"""
import hashlib, json, re, struct, sys, zlib
from pathlib import Path



def entries(data):
    """A jar whose index stands at the front, which `zipfile` refuses. Its own offsets are right."""
    end = data.rindex(b"PK\x05\x06")
    count, at = struct.unpack("<H", data[end + 10 : end + 12])[0], struct.unpack("<I", data[end + 16 : end + 20])[0]
    for _ in range(count):
        assert data[at : at + 4] == b"PK\x01\x02"
        method, packed = struct.unpack("<H", data[at + 10 : at + 12])[0], struct.unpack("<I", data[at + 20 : at + 24])[0]
        n, extra, comment = struct.unpack("<HHH", data[at + 28 : at + 34])
        local = struct.unpack("<I", data[at + 42 : at + 46])[0]
        name = data[at + 46 : at + 46 + n].decode("utf-8")
        start = local + 30 + sum(struct.unpack("<HH", data[local + 26 : local + 30]))
        yield name, lambda a=start, b=packed, m=method: data[a : a + b] if m == 0 else zlib.decompress(data[a : a + b], -15)
        at += 46 + n + extra + comment


labels = set()
for jar in ("omni.ja", "browser/omni.ja"):
    for name, read in entries((Path(sys.argv[1]) / jar).read_bytes()):
            if name.endswith(".ftl") and "/en-US/" in f"/{name}":
                for line in read().decode("utf-8").splitlines():
                    m = re.match(r"^(?:[a-zA-Z][\w-]*|\s+\.(?:label|title|placeholder|aria-label|tooltiptext|value))\s*=\s*(\S.*)$", line)
                    if m and not re.search(r"[{}<>&]|https?:", m[1]) and 2 <= len(m[1]) <= 60 and re.search(r"[A-Za-z]", m[1]):
                        labels.add(m[1].strip())
half = lambda s: "dev" if int(hashlib.sha256(s.encode()).hexdigest(), 16) % 2 == 0 else "test"
out = {"dev": sorted(s for s in labels if half(s) == "dev"), "test": sorted(s for s in labels if half(s) == "test")}
Path(sys.argv[2]).write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
print({k: len(v) for k, v in out.items()}, "sha256", hashlib.sha256(json.dumps(out, ensure_ascii=False).encode()).hexdigest()[:16])
