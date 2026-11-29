#!/usr/bin/env python3
"""Check that an APK carries the commit's launcher icon (scripts/publish-beta-local.sh).

    python3 -I scripts/apk-icons-check.py <apk> <aapt2> <res dir of the commit>

<res dir> is the commit's src-tauri/gen/android/app/src/main/res. The manifest's icon is
@mipmap/ic_launcher. Every density the commit has for it must be in the APK: a PNG with the same
pixels (aapt2 recompresses it and clears fully transparent pixels; R8 renames the file), an adaptive-icon XML whose foreground and
background are checked the same way. Prints one line per file; exits 1 on any mismatch.
"""
import io
import os
import re
import subprocess
import sys
import zipfile

from PIL import Image


def main():
    apk, aapt2, res = sys.argv[1:4]
    dump = subprocess.run([aapt2, "dump", "resources", apk], check=True, capture_output=True, text=True).stdout
    # resource 0x7f0d0000 mipmap/ic_launcher
    #       (mdpi) (file) res/9w.png type=PNG
    table, cur = {}, None
    for line in dump.splitlines():
        m = re.match(r"\s*resource 0x[0-9a-f]+ (\S+)$", line)
        if m:
            cur = m.group(1)
            continue
        m = re.match(r"\s*\(([^)]*)\) \(file\) (\S+) type=(\S+)", line)
        if m and cur:
            table.setdefault(cur, {})[m.group(1)] = (m.group(2), m.group(3))
    z = zipfile.ZipFile(apk)
    problems, seen = [], set()

    def pixels(data):
        # aapt2's crunch clears the colour of fully transparent pixels; nothing else may differ
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        return im.size, [p if p[3] else (0, 0, 0, 0) for p in im.getdata()]

    def check(name):  # name: "ic_launcher"
        if name in seen:
            return
        seen.add(name)
        dirs = sorted(d for d in os.listdir(res) if d == "mipmap" or d.startswith("mipmap-"))
        want = {}
        for d in dirs:
            for f in os.listdir(os.path.join(res, d)):
                if os.path.splitext(f)[0] == name:
                    want[d[len("mipmap-"):] if d != "mipmap" else ""] = os.path.join(res, d, f)
        if not want:
            problems.append(f"the commit has no mipmap/{name}")
            return
        have = table.get(f"mipmap/{name}", {})
        for cfg, src in sorted(want.items()):
            # aapt2 names the density alone ("mdpi"), plus any qualifier ("anydpi-v26")
            ent = have.get(cfg) or have.get(re.sub(r"-v4$", "", cfg))
            if not ent:
                problems.append(f"mipmap/{name} ({cfg}) is not in the APK (it has {sorted(have) or 'none'})")
                continue
            path, kind = ent
            data = z.read(path)
            if src.endswith(".png"):
                if kind != "PNG" or pixels(data) != pixels(open(src, "rb").read()):
                    problems.append(f"mipmap/{name} ({cfg}) {path} is not the commit's {os.path.relpath(src, res)}")
                else:
                    print(f"ok  mipmap/{name} ({cfg}) = {os.path.relpath(src, res)}")
            elif src.endswith(".xml"):
                tree = subprocess.run([aapt2, "dump", "xmltree", "--file", path, apk], check=True,
                                      capture_output=True, text=True).stdout
                refs = sorted(set(re.findall(r"@mipmap/(\w+)", open(src).read())))
                got = []
                for r in refs:
                    rid = re.search(r"0x[0-9a-f]+(?= mipmap/" + re.escape(r) + r"$)", dump, re.M)
                    if rid and (rid.group(0) in tree or f"@mipmap/{r}" in tree):
                        got.append(r)
                if "adaptive-icon" not in tree or got != refs:
                    problems.append(f"mipmap/{name} ({cfg}) {path}: not the commit's adaptive icon (refs {refs}, found {got})")
                else:
                    print(f"ok  mipmap/{name} ({cfg}) = adaptive-icon over {', '.join(refs)}")
                for r in refs:
                    check(r)

    check("ic_launcher")
    for p in problems:
        print(f"BAD {p}")
    sys.exit(1 if problems else 0)


main()
