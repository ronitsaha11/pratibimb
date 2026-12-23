#!/usr/bin/env python3
"""A second vendor's labels: strings of Windows control panels on this machine. Written OUTSIDE the repository."""
import ctypes, hashlib, json, re, sys
from ctypes import wintypes

k, u = ctypes.WinDLL("kernel32"), ctypes.WinDLL("user32")
k.LoadLibraryExW.restype = wintypes.HMODULE
k.LoadLibraryExW.argtypes = [wintypes.LPCWSTR, wintypes.HANDLE, wintypes.DWORD]
u.LoadStringW.argtypes = [wintypes.HINSTANCE, wintypes.UINT, wintypes.LPWSTR, ctypes.c_int]
labels = set()
for name in ("shell32.dll", "inetcpl.cpl", "main.cpl", "timedate.cpl", "mmsys.cpl", "powercfg.cpl", "netshell.dll", "zipfldr.dll", "explorerframe.dll", "printui.dll", "credui.dll", "intl.cpl"):
    h = k.LoadLibraryExW(name, None, 0x2 | 0x20 | 0x800)
    if not h:
        continue
    for i in range(65536):
        buffer = ctypes.create_unicode_buffer(400)
        if u.LoadStringW(h, i, buffer, 400):
            s = buffer.value.replace("&", "").strip()
            # A label: words, not a format, a path, a list or a resource name.
            if 2 <= len(s) <= 60 and re.fullmatch(r"[A-Z][A-Za-z'’ ,.()\-/?!:]*", s) and not re.search(r"[A-Za-z]\.[A-Za-z]|[a-z][A-Z]|[A-Z]{5}", s):
                labels.add(s)
out = sorted(labels)
open(sys.argv[1], "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False))
print(len(out), "sha256", hashlib.sha256(json.dumps(out, ensure_ascii=False).encode()).hexdigest()[:16])
