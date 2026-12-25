"""Reads the numbers back. read_back.py <folder> <cover> [<how it was made>]
For every covered picture: 1. work out what each of the ten digits would add to it in each of the 16 places, 2. find the 16 digits that
together come closest to what is there. It sees out/<cover>/<size>/<nn>.png and areas.json, never the numbers."""
import json, pathlib, sys, time
import numpy as np
from PIL import Image, ImageDraw
from concurrent.futures import ProcessPoolExecutor
import covers
from pictures import font, INK, spaced
SLOTS = [i for i, c in enumerate(spaced("8" * 16)) if c == "8"]
def glyphs(size, cover):
    f = font(size); step = f.getlength("0"); assert step == int(step), step; out = []
    for d in "0123456789":
        im = Image.new("L", (int(step) + 8, size * 2), 255); ImageDraw.Draw(im).text((4, 0), d, font=f, fill=INK); out.append(255. - covers.seen(cover, im))
    space = int(f.getlength(" ")); at = []; x = 0
    for c in spaced("8" * 16):
        if c == "8": at.append(x); x += int(step)
        else: x += space
    return np.array(out), at
def fit(got, rows, cols, g, at, x0, y0, noise):
    """The digits for one position of the text, and how far they are from the picture."""
    gh, gw = g.shape[1:]; R = rows[:, y0:y0 + gh] @ g                                   # 10, m, gw
    T = np.stack([R @ cols[:, x0 + a - 4:x0 + a - 4 + gw].T for a in at])                # 16, 10, m, w
    T = T.reshape(16, 10, -1); y = (got - T[:, 0].sum(0)); D = (T[:, 1:] - T[:, :1]).reshape(144, -1)
    G = D @ D.T + noise * np.eye(144); L = np.linalg.cholesky(G); r = np.linalg.solve(L, D @ y); U = L.T
    return dict(rest=y @ y - r @ r, r=r, U=U, yy=y @ y)
def decode(s, width=400):
    r, U = s["r"], s["U"]; Z = np.zeros((1, 144)); cost = np.zeros(1); D = np.vstack([np.zeros(9), np.eye(9)])
    for k in range(15, -1, -1):                                                          # the last digit first: all others are still free
        i = slice(9 * k, 9 * k + 9); left = r[i] - Z @ U[i].T                            # beam, 9
        c = cost[:, None] + ((left[:, None] - D @ U[i, i].T) ** 2).sum(-1); best = np.argsort(c, None)[:width]
        b, d = np.unravel_index(best, c.shape); Z = Z[b]; Z[:, i] = D[d]; cost = c[b, d]
    d = Z[0].reshape(16, 9); digits = np.where(d.any(1), d.argmax(1) + 1, 0); return cost[0] + s["rest"], "".join(map(str, digits))
def read(job):
    path, a, cover = job; k = {16: 1, 32: 2}[a["size"]]; (l, t, w, h), (W, H) = a["area"], a["picture"]
    there = covers.seen(cover, np.asarray(Image.open(path).convert("L"), float) + covers.darker(cover, k)); assert there.shape == (h, w), (path, there.shape, h, w)
    g, at = glyphs(a["size"], cover); nx, ny = a["near"]; best = []
    for rows, cols in covers.sides(cover, a["area"], W, H, k):
        got = 255. * np.outer(rows.sum(1), cols.sum(1)) - there                                        # the same area with no text in it, less what is there
        best += [decode(fit(got.ravel(), rows, cols, g, at, nx + dx, ny + dy, .5)) for dx in range(-3, 4) for dy in range(-3, 4)]
    return min(best)
def main(folder, cover, made=None):
    folder = pathlib.Path(folder); areas = json.loads((folder / "areas.json").read_text()); at = time.time(); out = {}
    jobs = {n: (folder / "out" / (made or cover) / f"{n}.png", a, cover) for n, a in areas.items()}; jobs = {n: j for n, j in jobs.items() if j[0].exists()}
    with ProcessPoolExecutor() as pool: out = dict(zip(jobs, pool.map(read, jobs.values())))
    (folder / "read").mkdir(exist_ok=True); (folder / "read" / f"{made or cover}.json").write_text(json.dumps({n: v[1] for n, v in out.items()}, indent=0))
    print(f"{made or cover}: {len(out)} pictures in {time.time() - at:.0f} s")
if __name__ == "__main__": main(*sys.argv[1:])
