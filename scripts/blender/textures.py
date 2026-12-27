# Procedural images (numpy) for the sets: floor tiles, wet cardboard, the parcel label, night city, rain streaks.
import math
import numpy as np
import lib


def _blur(a, r):
    """Separable box blur (3 passes ~ gaussian) on a 2D array, wrap-around."""
    for _ in range(3):
        for ax in (0, 1):
            k = 2 * r + 1
            c = np.cumsum(np.concatenate([a.take(range(-r - 1, 0), axis=ax), a, a.take(range(0, r), axis=ax)], axis=ax), axis=ax)
            if ax == 0:
                a = (c[k:] - c[:-k]) / k
            else:
                a = (c[:, k:] - c[:, :-k]) / k
    return a


def noise(h, w, scale, seed):
    rng = np.random.default_rng(seed)
    a = rng.random((h, w)).astype(np.float32)
    a = _blur(a, max(1, int(scale)))
    a = (a - a.min()) / (a.max() - a.min() + 1e-6)
    return a


def rgba(arr3, alpha=None):
    h, w = arr3.shape[:2]
    out = np.ones((h, w, 4), dtype=np.float32)
    out[..., :3] = arr3
    if alpha is not None:
        out[..., 3] = alpha
    return out


def to_lin(c):
    c = np.asarray(c, dtype=np.float32)
    return np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)


def tiles(name, base=(0.78, 0.74, 0.68), grout=(0.45, 0.42, 0.38), n=2, px=512, seed=1):
    """n x n tiles per image (image maps to 1 m if UV scale 1/n...)."""
    rng = np.random.default_rng(seed)
    img = np.zeros((px, px, 3), np.float32)
    s = px // n
    nz = noise(px, px, 6, seed) * 0.06 + noise(px, px, 40, seed + 1) * 0.05
    for i in range(n):
        for j in range(n):
            v = 1 + (rng.random() - 0.5) * 0.06
            img[i * s:(i + 1) * s, j * s:(j + 1) * s] = np.array(base) * v
    img += nz[..., None] - 0.05
    g = 3
    for k in range(n + 1):
        img[max(0, k * s - g):k * s + g, :] = grout
        img[:, max(0, k * s - g):k * s + g] = grout
    return lib.image_from_array(name, rgba(to_lin(np.clip(img, 0, 1))))


def wood(name, base=(0.55, 0.36, 0.22), px=512, planks=6, seed=3):
    rng = np.random.default_rng(seed)
    h = w = px
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    grain = np.sin((x * 40 + noise(h, w, 30, seed) * 8) * math.pi) * 0.5 + 0.5
    img = np.array(base)[None, None, :] * (0.85 + 0.15 * grain[..., None])
    ph = h // planks
    for p in range(planks):
        img[p * ph:(p + 1) * ph] *= 1 + (rng.random() - 0.5) * 0.14
        img[p * ph:p * ph + 2] *= 0.6
    return lib.image_from_array(name, rgba(to_lin(np.clip(img, 0, 1))))


def cardboard(name, wet=True, px=512, seed=5):
    base = np.array([0.69, 0.52, 0.33])
    n1 = noise(px, px, 3, seed) * 0.05
    img = base[None, None, :] * (1 + n1[..., None] - 0.025)
    # corrugation hint
    yy = np.arange(px)[:, None]
    img *= (1 + 0.015 * np.sin(yy * 0.9))[..., None] * np.ones((1, px, 1))
    if wet:
        blot = noise(px, px, 40, seed + 2)
        blot2 = noise(px, px, 9, seed + 3)
        m = np.clip((blot * 0.8 + blot2 * 0.2 - 0.5) * 2.5, 0, 1)
        # top band darker (rain hit the top)
        grad = np.clip(1 - np.linspace(0, 1, px)[:, None] * 1.4, 0, 1)
        m = np.clip(m + grad * 0.35, 0, 1)
        dark = base * 0.74
        img = img * (1 - m[..., None]) + dark[None, None, :] * m[..., None]
        # tide lines at blotch edges
        edge = np.clip(1 - np.abs(m - 0.5) * 8, 0, 1)
        img *= (1 - 0.18 * edge)[..., None]
    return lib.image_from_array(name, rgba(to_lin(np.clip(img, 0, 1))))


def paper_stains(name, px=512, seed=9):
    """White label paper with grey-blue water stains. Alpha 1."""
    base = np.array([0.96, 0.95, 0.92])
    m = np.clip((noise(px, px, 22, seed) * 0.7 + noise(px, px, 6, seed + 1) * 0.3 - 0.42) * 3.5, 0, 1)
    stain = np.array([0.78, 0.8, 0.82])
    img = base * (1 - m[..., None]) + stain * m[..., None]
    edge = np.clip(1 - np.abs(m - 0.5) * 7, 0, 1)
    img *= (1 - 0.12 * edge)[..., None]
    return lib.image_from_array(name, rgba(to_lin(np.clip(img, 0, 1))))


def city(name, w=2048, h=768, seed=11, dusk=False):
    """Night city skyline seen through rain: gradient sky, layered buildings with lit windows (linear, for emission)."""
    rng = np.random.default_rng(seed)
    y = np.linspace(1, 0, h)[:, None]
    top = np.array([0.012, 0.016, 0.04])
    hor = np.array([0.09, 0.07, 0.11]) if not dusk else np.array([0.18, 0.1, 0.12])
    img = top + (hor - top) * (1 - y[..., None]) ** 1.8 * np.ones((1, w, 1))
    for layer, (shade, density, hmin, hmax, wscale) in enumerate([
        (0.035, 0.25, 0.35, 0.7, 1.0), (0.025, 0.35, 0.2, 0.55, 1.4), (0.015, 0.5, 0.08, 0.4, 2.0)]):
        x = 0
        while x < w:
            bw = int(rng.integers(60, 180) * wscale)
            bh = int(h * rng.uniform(hmin, hmax))
            col = np.array([shade, shade * 1.05, shade * 1.35])
            img[h - bh:h, x:x + bw] = col
            # windows
            ww, wh, gx, gy = 7, 9, 13, 16
            for yy in range(h - bh + 10, h - 6, gy):
                for xx in range(x + 6, x + bw - 8, gx):
                    if rng.random() < density:
                        warm = rng.random() < 0.7
                        c = np.array([1.0, 0.72, 0.38]) if warm else np.array([0.75, 0.85, 1.0])
                        c = c * rng.uniform(0.35, 1.0) * (0.55 + 0.25 * layer)
                        img[yy:yy + wh, xx:xx + ww] = c
            x += bw + int(rng.integers(0, 25))
    # soft glow (rain haze)
    glow = np.stack([_blur(img[..., c], 6) for c in range(3)], -1)
    img = img * 0.7 + glow * 0.9
    return lib.image_from_array(name, rgba(np.clip(img, 0, 4)))


def rain(name, w=512, h=1024, seed=13):
    """Alpha streaks for falling rain (tileable vertically)."""
    rng = np.random.default_rng(seed)
    a = np.zeros((h, w), np.float32)
    for _ in range(170):
        x = rng.integers(0, w)
        y = rng.integers(0, h)
        L = rng.integers(40, 140)
        b = rng.uniform(0.25, 0.9)
        ys = (np.arange(L) + y) % h
        fade = np.sin(np.linspace(0, math.pi, L)) * b
        a[ys, x] = np.maximum(a[ys, x], fade)
        if x + 1 < w:
            a[ys, x + 1] = np.maximum(a[ys, x + 1], fade * 0.4)
    img = np.ones((h, w, 3), np.float32) * np.array([0.75, 0.82, 1.0])
    return lib.image_from_array(name, rgba(img, a))


def droplets(name, px=512, seed=17):
    """Raindrops on glass: alpha mask of small round drops + a few running trails."""
    rng = np.random.default_rng(seed)
    a = np.zeros((px, px), np.float32)
    yy, xx = np.mgrid[0:px, 0:px]
    for _ in range(260):
        cx, cy, r = rng.integers(0, px), rng.integers(0, px), rng.uniform(1.5, 5)
        x0, x1, y0, y1 = int(max(0, cx - r - 1)), int(min(px, cx + r + 2)), int(max(0, cy - r - 1)), int(min(px, cy + r + 2))
        d = np.sqrt((xx[y0:y1, x0:x1] - cx) ** 2 + (yy[y0:y1, x0:x1] - cy) ** 2)
        a[y0:y1, x0:x1] = np.maximum(a[y0:y1, x0:x1], np.clip(1 - d / r, 0, 1) ** 0.6 * rng.uniform(0.3, 0.8))
    for _ in range(14):
        cx = rng.integers(0, px)
        y0 = rng.integers(0, px // 2)
        L = rng.integers(px // 4, px // 2)
        for k in range(L):
            x = int(cx + 3 * math.sin(k * 0.05 + cx))
            if 0 <= x < px and y0 + k < px:
                a[y0 + k, max(0, x - 1):x + 2] = np.maximum(a[y0 + k, max(0, x - 1):x + 2], 0.45)
    img = np.ones((px, px, 3), np.float32) * np.array([0.85, 0.9, 1.0])
    return lib.image_from_array(name, rgba(img, a))
