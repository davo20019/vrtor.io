"""python textures.py <app public folder>: tiling surfaces, drawn from noise, with soft joints so they stay still in a headset."""
import sys, os, numpy as np, cv2
O = sys.argv[1] + '/tex'; os.makedirs(O, exist_ok=True); rng = np.random.default_rng(3)
def noise(n, *oct):
    f = np.fft.fftfreq(n) * n; r = np.hypot(*np.meshgrid(f, f)); a = np.zeros((n, n))
    for c, w in oct: q = np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) * np.exp(-((r - c) / (c * .45 + 1)) ** 2))); a += w * q / q.std()
    return a
def save(name, a): cv2.imwrite(f'{O}/{name}.webp', (np.clip(a, 0, 1)[..., ::-1] * 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 88])
def bricks(name, base, joint, rows, cols, n=1024, jw=.055, spread=.075):
    """Running bond, `rows` courses by `cols` bricks to the tile."""
    v, u = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij'); r = (v * rows).astype(int); x = u * cols + .5 * (r % 2); c = np.floor(x).astype(int) % cols; fy, fx = v * rows % 1, x % 1; asp = (n / rows) / (n / cols); d = np.minimum(np.minimum(fy, 1 - fy), np.minimum(fx, 1 - fx) / asp); k = np.clip((d - jw) / .09, 0, 1)[..., None]; k = k * k * (3 - 2 * k)
    t = rng.normal(0, 1, (rows, cols, 1)); tint = np.array(base) * (1 + spread * t) + rng.normal(0, .018, (rows, cols, 3)); dark = rng.random((rows, cols, 1)) < .10; tint = np.where(dark, tint * .84, tint); a = tint[r, c] * (1 + .10 * noise(n, (12, .6), (60, .5), (160, .5)))[..., None]; j = np.array(joint) * (1 + .12 * noise(n, (40, 1)))[..., None]; save(name, j * (1 - k) + a * k)
bricks('brick', (.60, .40, .375), (.55, .45, .42), 24, 8); bricks('stepbrick', (.56, .33, .28), (.60, .54, .50), 16, 6)
def flat(name, n, amp, *oct): save(name, np.repeat((.78 * (1 + amp * noise(n, *oct)))[..., None], 3, 2))
flat('stucco', 512, .010, (6, .8), (40, .6), (120, .8)); flat('concrete', 512, .035, (4, 1), (22, .6), (110, .7)); flat('asphalt', 512, .05, (5, .6), (90, .7), (150, .8)); flat('bark', 256, .16, (10, .7), (40, .8))
n = 512; w = noise(n, (30, 1), (70, .9)); 
def leaves(n=1024, count=2600):
    a = np.full((n, n, 3), .16)
    for i in range(count):
        d = i / count; c = rng.integers(0, n, 2); t = rng.uniform(0, 2 * np.pi); L = rng.uniform(26, 44); v = (.24 + .62 * d) * rng.uniform(.8, 1.15); u = np.linspace(-1, 1, 9); e = np.r_[np.c_[u * L, (1 - u ** 2) * L * .36], np.c_[u[::-1] * L, -(1 - u ** 2) * L * .36]]; R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); q = e @ R.T
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                k = q + c + [ox, oy]
                if (k.max(0) < 0).any() or (k.min(0) > n).any(): continue
                cv2.fillPoly(a, [np.round(k * 16).astype('i4')], (v, v, v * .92), cv2.LINE_AA if False else 8, 4); cv2.fillPoly(a, [np.round((k * [1, 1])[:9] * 16).astype('i4')], (v * .86, v * .86, v * .8), 8, 4)
    return cv2.GaussianBlur(a, (0, 0), .8)
save('foliage', leaves()); s = noise(n, (14, .7), (60, .8), (130, .6)); save('soil', np.stack([.72 + .17 * s, .70 + .16 * s, .66 + .15 * s], -1))
y = (np.arange(n) + .5) / n * 8 % 1; b = 1 - .30 * np.exp(-((y - .04) / .05) ** 2); save('siding', np.repeat((.80 * b[:, None] * (1 + .03 * noise(n, (30, 1))))[..., None], 3, 2)); print({f: os.path.getsize(f'{O}/{f}') // 1000 for f in os.listdir(O)})
