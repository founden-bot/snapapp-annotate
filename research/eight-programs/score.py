"""Compares what was read with the numbers: score.py <folder>"""
import json, pathlib, sys
f = pathlib.Path(sys.argv[1]); right = json.loads((f / "answers.json").read_text())
for p in sorted((f / "read").glob("*.json")):
    got = json.loads(p.read_text()); row = []
    for size in ("16", "32"):
        n = [k for k in got if k.startswith(size)]
        if n: row.append(f"{size} px: {sum(got[k] == right[k] for k in n)} of {len(n)} whole, {sum(a == b for k in n for a, b in zip(got[k], right[k])) / 16 / len(n):.0%} of digits")
    print(f"{p.stem:20}", " | ".join(row))
