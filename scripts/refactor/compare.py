"""
Compares two capture.py runs screen by screen: final URL, visible text (line diff), page errors, server errors,
and screenshot pixels. Exit code 1 when any screen differs beyond the allowed list.

  python3 -I scripts/refactor/compare.py /tmp/capture-before /tmp/capture-after [--allow "owner /clients/{id}"]
"""
import difflib, json, sys
from pathlib import Path

try:
    from PIL import Image, ImageChops
except ImportError:  # pixel diff is optional
    Image = None

a_dir, b_dir = Path(sys.argv[1]), Path(sys.argv[2])
allow = [x for i, x in enumerate(sys.argv) if i > 0 and sys.argv[i - 1] == "--allow"]
A = json.loads((a_dir / "results.json").read_text())
B = json.loads((b_dir / "results.json").read_text())

def pixel_delta(key):
    if not Image: return None
    name = key.replace(" ", "").replace("/", "__").replace("?", "_q_").replace("=", "-") + ".png"
    pa, pb = a_dir / name, b_dir / name
    if not (pa.exists() and pb.exists()): return None
    ia, ib = Image.open(pa).convert("RGB"), Image.open(pb).convert("RGB")
    if ia.size != ib.size: return f"size {ia.size} -> {ib.size}"
    bbox = ImageChops.difference(ia, ib).getbbox()
    if not bbox: return 0
    diff = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 24 else 0)
    changed = sum(1 for v in diff.getdata() if v)
    return round(100 * changed / (ia.size[0] * ia.size[1]), 3)

bad = 0
for key in sorted(set(A) | set(B)):
    a, b = A.get(key), B.get(key)
    if not a or not b:
        print(f"MISSING  {key}: only in {'before' if a else 'after'}"); bad += 1; continue
    issues = []
    if a["url"] != b["url"]: issues.append(f"url {a['url']} -> {b['url']}")
    if a["text"] != b["text"]:
        d = [l for l in difflib.unified_diff(a["text"].splitlines(), b["text"].splitlines(), lineterm="", n=0) if l[:1] in "+-" and l[:3] not in ("+++", "---")]
        issues.append("text: " + " | ".join(d[:8]) + (f" (+{len(d) - 8} more)" if len(d) > 8 else ""))
    if b["errors"] and not a["errors"]: issues.append(f"new page errors {b['errors'][:2]}")
    if b["server_errors"] and not a["server_errors"]: issues.append(f"new server errors {b['server_errors'][:2]}")
    px = pixel_delta(key)
    if px not in (None, 0): issues.append(f"pixels {px}%")
    allowed = any(key.startswith(x) for x in allow)
    status = "OK      " if not issues else ("ALLOWED " if allowed else "DIFF    ")
    if issues and not allowed: bad += 1
    print(f"{status}{key}" + ("" if not issues else "\n          " + "\n          ".join(issues)))
print(f"\n{len(set(A) | set(B))} screens, {bad} unexpected difference(s)")
sys.exit(1 if bad else 0)
