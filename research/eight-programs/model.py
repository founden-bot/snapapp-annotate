"""Covers the pictures with the matrices of covers.py instead of the programs, to try the reader: model.py <folder> <cover>..."""
import json, pathlib, sys
import numpy as np
from PIL import Image
import covers
f = pathlib.Path(sys.argv[1]); areas = json.loads((f / "areas.json").read_text())
for c in sys.argv[2:] or covers.ALL:
    for n, a in areas.items():
        k = {16: 1, 32: 2}[a["size"]]; im = np.asarray(Image.open(f / "in" / f"{n}.png").convert("L"), float)
        y = covers.covered(c, im, a["area"], k)[0]; p = f / "out" / f"model-{c}" / f"{n}.png"; p.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(np.clip(np.round(y), 0, 255).astype("uint8")).save(p)
