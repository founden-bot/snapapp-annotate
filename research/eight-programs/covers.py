"""What each program does to the pixels under a cover, written down as two matrices: covered = rows @ picture @ columns.T
A mosaic and a blur are both sums, and all of these work along the rows and along the columns separately. Each function gets the length of
the picture and the start and length of the covered area along one side, and returns the matrix for that side."""
import numpy as np
def crop(n, a, m): e = np.zeros((m, n)); e[np.arange(m), np.arange(a, a + m)] = 1; return e
def clamp_pad(n, p):
    e = np.zeros((n + 2 * p, n)); e[np.arange(n + 2 * p), np.clip(np.arange(-p, n + p), 0, n - 1)] = 1; return e
def kernel(n, k):                                            # an ordinary filter over a side that was made longer first
    half = len(k) // 2; e = np.zeros((n - 2 * half, n))
    for i in range(n - 2 * half): e[i, i:i + len(k)] = k
    return e
def box(n, r, wrap=None):                                    # average of the pixels at most r away that exist
    e = np.zeros((n, n))
    for i in range(n): a, b = max(0, i - r), min(n, i + r + 1); e[i, a:b] = 1 / (b - a)
    return e
def nearest_up(small, big): e = np.zeros((big, small)); e[np.arange(big), np.minimum(small - 1, ((np.arange(big) + .5) * small / big).astype(int))] = 1; return e
def nearest_up_low(small, big): e = np.zeros((big, small)); e[np.arange(big), np.maximum(0, np.ceil((np.arange(big) + .5) * small / big - 1e-9).astype(int) - 1)] = 1; return e      # Qt and Skia: a pixel exactly between two squares is the lower one's
def area_down(big, small):                                   # every small pixel is the average of the stretch it stands for
    e = np.zeros((small, big)); s = big / small
    for i in range(small):
        a, b = i * s, (i + 1) * s
        for j in range(int(a), min(big, int(np.ceil(b - 1e-9)))): e[i, j] = (min(b, j + 1) - max(a, j)) / s
    return e
def linear_down(big, small):                                 # every small pixel is read from the two nearest pixels alone
    e = np.zeros((small, big)); s = big / small
    for i in range(small):
        c = (i + .5) * s - .5; j = int(np.floor(c)); f = c - j
        e[i, np.clip(j, 0, big - 1)] += 1 - f; e[i, np.clip(j + 1, 0, big - 1)] += f
    return e
def place(i, frm, to, low): x = (i + .5) * frm / to; return (np.ceil(x - 1e-9) - 1 if low else np.floor(x + 1e-9)).astype(int)
def pick_down(big, small, low): e = np.zeros((small, big)); e[np.arange(small), place(np.arange(small), big, small, low)] = 1; return e      # one pixel of every stretch
def nearest_up_tie(small, big, low): e = np.zeros((big, small)); e[np.arange(big), np.clip(place(np.arange(big), small, big, low), 0, small - 1)] = 1; return e
def quick_down(big, small):                                  # macOS' quick scaling: two pixels, with a weight that is rounded to a half, 1/4, 1/8 or 1/16
    e = np.zeros((small, big)); s = big / small
    for i in range(small):
        c = (i + .5) * s - .5; j = int(np.floor(c)); f = c - j; m = min(f, 1 - f); m = 0 if m < .035 else 1 / 16 if m < .2 else 1 / 8 if m < .3 else 1 / 4 if m < .45 else 1 / 2
        f = m if f < .5 else 1 - m; e[i, np.clip(j, 0, big - 1)] += 1 - f; e[i, np.clip(j + 1, 0, big - 1)] += f
    return e
def gauss(sigma, half=None):
    half = half or int(np.ceil(sigma * 5)); x = np.arange(-half, half + 1); k = np.exp(-x * x / (2 * sigma * sigma)); return k / k.sum()

def sharex_pixelate(n, a, m, k): s = max(1, m // 20); return nearest_up_low(s, m) @ linear_down(m, s) @ crop(n, a, m)
def sharex_blur(n, a, m, k):                                 # Skia draws a wide blur as three plain averages, one after the other
    w = int(30 * 3 * np.sqrt(2 * np.pi) / 4 + .5); b, c = np.ones(w) / w, np.ones(w + 1 - w % 2) / (w + 1 - w % 2); t = np.convolve(np.convolve(b, b), c); p = len(t) // 2
    return crop(n, a, m) @ kernel(n + 2 * p, t) @ clamp_pad(n, p)
def greenshot_pixelate(n, a, m, k):
    e = np.zeros((m, m)); size = 5; half = size // 2
    for s in range(-half, m + half + 1, size):
        src = [i for i in range(s, s + size) if 0 <= i < m]
        for i in range(s, s + size + 1):                     # one pixel further than the square: the next square paints over it
            if 0 <= i < m and src: e[i] = 0; e[i, src] = 1 / len(src)
    return e @ crop(n, a, m)
def greenshot_blur(n, a, m, k): b = box(m, 1); return b @ b @ crop(n, a, m)
def ksnip_pixelate(n, a, m, k): s = max(1, int(m * .05)); return nearest_up_low(s, m) @ area_down(m, s) @ crop(n, a, m)
def flameshot_old(n, a, m, k): s = max(1, int(m * .125)); return nearest_up_low(s, m) @ area_down(m, s) @ crop(n, a, m)
def ksnip_blur(n, a, m, k, alpha=11):
    f, back = np.zeros((m, m)), np.zeros((m, m)); q = alpha / 64
    f[0, 0] = 1
    for i in range(1, m): f[i] = f[i - 1] * (1 - q); f[i, i] += q
    return f[::-1, ::-1] @ f @ crop(n, a, m)
def spectacle_pixelate(n, a, m, k):
    f = {1: 6, 2: 11}[k]; s = max(1, round(n / f)); up = np.zeros((n, s)); up[np.arange(n), np.minimum(s - 1, np.arange(n) // f)] = 1
    return crop(n, a, m) @ up @ area_down(n, s)
def spectacle_blur(n, a, m, k):
    r = {1: 17, 2: 34}[k]; t = r + 1 - np.abs(np.arange(-r, r + 1)); return crop(n, a, m) @ kernel(n + 2 * r, t / t.sum()) @ clamp_pad(n, r)
def swappy_blur(n, a, m, k):                                 # Swappy makes a table of 4 by 4 weights and then uses it as one line of 17
    x = np.exp(-np.arange(-4, 0) ** 2 / (2 * 3.1 ** 2)); g = np.append(255 / (2 * np.pi * 3.1) * np.outer(x, x).ravel(), 0)
    g = kernel(n + 16, g / int(g.sum()))[:, 8:-8]; one = np.eye(n); one[a:a + m] = g[a:a + m]; e = one
    for _ in range(k): e = one @ e                           # one pass more on a sharp screen
    return crop(n, a, m) @ e
def macshot_pixelate(n, a, m, k, low=(0, 0)):
    t = max(1, m // 8); u = max(1, t // 2); return nearest_up_tie(u, m, low[0]) @ quick_down(t, u) @ pick_down(m, t, low[1]) @ crop(n, a, m)
def macshot_blur(n, a, m, k): g = gauss(10); p = len(g) // 2; return kernel(m + 2 * p, g) @ clamp_pad(m, p) @ crop(n, a, m)
def snapapp_blur(n, a, m, k): g = gauss(16); p = len(g) // 2; return crop(n, a, m) @ kernel(n + 2 * p, g) @ clamp_pad(n, p)
def snapapp_pixelate(n, a, m, k):                            # squares of 16 pixels, counted from the corner of the picture, read from the four in the middle
    e = np.zeros((n, n))
    for i in range(n):
        for j in (7, 8): e[i, min(n - 1, i // 16 * 16 + j)] += .5
    return crop(n, a, m) @ e
ALL = {f.__name__: f for f in (sharex_pixelate, sharex_blur, greenshot_pixelate, greenshot_blur, ksnip_pixelate, ksnip_blur, spectacle_pixelate, spectacle_blur, swappy_blur, macshot_pixelate, macshot_blur, snapapp_pixelate, snapapp_blur, flameshot_old)}
# Apple's blur works on the light a value stands for, all others on the value itself
def to_light(v): v = np.asarray(v, float) / 255; return 255 * np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def from_light(v): v = np.asarray(v, float) / 255; return 255 * np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
LIGHT = {"macshot_blur", "snapapp_blur"}
def seen(cover, v): return to_light(v) if cover in LIGHT else np.asarray(v, float)
# How much darker the program's own drawing is than the exact sum, because it rounds down on the way (check.py measures it)
DARKER = dict(greenshot_blur=(.68, .47), greenshot_pixelate=(.33, .22), ksnip_blur=(1.67, 1.67), ksnip_pixelate=(.52, .52), spectacle_blur=(.71, .71), spectacle_pixelate=(.35, .35), swappy_blur=(2.29, 3.44), flameshot_old=(.5, .5), macshot_blur=(.17, .17), snapapp_blur=(.17, .17), snapapp_pixelate=(.05, .05))
def darker(name, k): return DARKER.get(name, (0, 0))[k - 1]
def sides(name, area, W, H, k):
    """The matrices for the rows and for the columns. A pixel exactly between two others can go to either, which macOS decides in its own
    way: there may then be more than one pair, and the reader tries them all."""
    (l, t, w, h), f = area, ALL[name]
    if name != "macshot_pixelate": return [(f(H, t, h, k), f(W, l, w, k))]
    def each(n, a, m):
        found = []
        for low in ((0, 0), (0, 1), (1, 0), (1, 1)):
            e = f(n, a, m, k, low)
            if not any(np.array_equal(e, o) for o in found): found.append(e)
        return found
    return [(r, c) for r in each(H, t, h) for c in each(W, l, w)]
def covered(name, picture, area, k):
    H, W = picture.shape; v = seen(name, picture)
    return [(from_light(r @ v @ c.T) if name in LIGHT else r @ v @ c.T) - darker(name, k) for r, c in sides(name, area, W, H, k)]
