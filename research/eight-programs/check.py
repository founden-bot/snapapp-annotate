"""How close covers.py is to what the real program drew: check.py <folder> <cover>..."""
import json, pathlib, sys
import numpy as np
from PIL import Image
import covers
f = pathlib.Path(sys.argv[1]); areas = json.loads((f / "areas.json").read_text())
for c in sys.argv[2:] or [p.name for p in sorted((f / "out").iterdir()) if p.name in covers.ALL]:
    row = []
    for size, k in (("16", 1), ("32", 2)):
        e = []
        for n, a in areas.items():
            p = f / "out" / c / f"{n}.png"
            if not n.startswith(size) or not p.exists(): continue
            im = np.asarray(Image.open(f / "in" / f"{n}.png").convert("L"), float)
            o = np.asarray(Image.open(p).convert("L"), float); e.append(min((o - x for x in covers.covered(c, im, a["area"], k)), key=lambda d: abs(d).mean()))
        if e: row.append(f"{size} px: off by {np.mean([abs(x).mean() for x in e]):.2f} on average, {max(abs(x).max() for x in e):.1f} at most")
    print(f"{c:20}", " | ".join(row))
