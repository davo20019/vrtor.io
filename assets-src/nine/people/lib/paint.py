"""Numpy texture painter. Rasterises triangles in UV space and gives, per texel, the barycentric
interpolation of any per-vertex attributes (rest position, normal, bone-region weights, the
source texture UV). Garment colours are then painted by rules on those attributes, keeping the
low-frequency shading (folds) of the source texture."""
import numpy as np, math


def load_image_np(path, size=None):
    import bpy
    img = bpy.data.images.load(path, check_existing=True)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)
    if size and size < w:
        f = w // size
        a = a[:h // f * f, :w // f * f].reshape(h // f, f, w // f, f, 4).mean(axis=(1, 3))
    return a  # row 0 = bottom (v=0)


def save_image_np(arr, path, name='tmp'):
    import bpy
    h, w = arr.shape[:2]
    img = bpy.data.images.get(name) or bpy.data.images.new(name, w, h, alpha=True)
    if img.size[0] != w or img.size[1] != h:
        img.scale(w, h)
    a = np.ones((h, w, 4), np.float32)
    a[..., :arr.shape[2]] = arr[..., :4] if arr.shape[2] >= 4 else arr
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img


def sample(tex, uv):
    """Bilinear sample tex (h,w,c) at uv (...,2) in [0,1]."""
    h, w = tex.shape[:2]
    x = np.clip(uv[..., 0] * w - 0.5, 0, w - 1.001)
    y = np.clip(uv[..., 1] * h - 0.5, 0, h - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    a = tex[y0, x0]; b = tex[y0, x0 + 1]; c = tex[y0 + 1, x0]; d = tex[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def box_blur(a, r):
    if r < 1:
        return a
    out = a
    for axis in (0, 1):
        c = np.cumsum(np.pad(out, [(r + 1, r) if i == axis else (0, 0) for i in range(out.ndim)], mode='edge'), axis=axis)
        n = out.shape[axis]
        sl1 = [slice(None)] * out.ndim; sl2 = [slice(None)] * out.ndim
        sl1[axis] = slice(2 * r + 1, 2 * r + 1 + n); sl2[axis] = slice(0, n)
        out = (c[tuple(sl1)] - c[tuple(sl2)]) / (2 * r + 1)
    return out


def raster(tri_uv, size, rect):
    """tri_uv: (T,3,2) in [0,1] local to rect=(x0,y0,x1,y1) in pixels of a size x size canvas.
    Returns tri id map (-1 empty) and barycentrics (H,W,3) for the rect."""
    x0, y0, x1, y1 = rect
    W = x1 - x0; H = y1 - y0
    tid = -np.ones((H, W), np.int32)
    bar = np.zeros((H, W, 3), np.float32)
    P = tri_uv * np.array([W, H], np.float32)
    for t in range(len(P)):
        a, b, c = P[t]
        mnx = int(max(math.floor(min(a[0], b[0], c[0]) - 1), 0)); mxx = int(min(math.ceil(max(a[0], b[0], c[0]) + 1), W - 1))
        mny = int(max(math.floor(min(a[1], b[1], c[1]) - 1), 0)); mxy = int(min(math.ceil(max(a[1], b[1], c[1]) + 1), H - 1))
        if mxx < mnx or mxy < mny:
            continue
        xs = np.arange(mnx, mxx + 1) + 0.5; ys = np.arange(mny, mxy + 1) + 0.5
        X, Y = np.meshgrid(xs, ys)
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12:
            continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        l2 = 1 - l0 - l1
        e = -0.6 / max(abs(d) ** 0.5, 1e-3)  # small conservative margin (about half a pixel)
        ins = (l0 >= e) & (l1 >= e) & (l2 >= e)
        if not ins.any():
            continue
        sub = tid[mny:mxy + 1, mnx:mxx + 1]
        write = ins & ((sub < 0) | ((l0 >= 0) & (l1 >= 0) & (l2 >= 0)))
        sub[write] = t
        bsub = bar[mny:mxy + 1, mnx:mxx + 1]
        bsub[write] = np.stack([l0, l1, l2], -1)[write]
    return tid, bar


def interp(tid, bar, vattr):
    """vattr: (T,3,C) per triangle-corner attributes -> (H,W,C)."""
    t = np.maximum(tid, 0)
    v = vattr[t]  # H,W,3,C
    return (v * bar[..., :, None]).sum(axis=2)


def dilate(img, mask, n=4):
    """Push painted colours n pixels into empty texels so mip-mapping does not bleed black."""
    img = img.copy(); m = mask.copy()
    for _ in range(n):
        acc = np.zeros_like(img); cnt = np.zeros(m.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            sm = np.roll(np.roll(m, dy, 0), dx, 1); si = np.roll(np.roll(img, dy, 0), dx, 1)
            acc += si * sm[..., None]; cnt += sm
        new = (~m) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        m = m | new
    return img, m


def noise2(h, w, scale, seed=0, octaves=3):
    """Smooth value noise in [0,1] on an (h,w) grid; scale in pixels."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0
    s = scale
    for _ in range(octaves):
        gh = int(h / s) + 3; gw = int(w / s) + 3
        g = rng.random((gh, gw)).astype(np.float32)
        y = np.arange(h) / s; x = np.arange(w) / s
        y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
        fy = (y - y0)[:, None]; fx = (x - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp; amp *= 0.5; s = max(s / 2, 1)
    return out / tot


def lum(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def srgb_to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)
