"""Pictures for the rooms in rooms2.py, into work/tex: python textures2.py [pearl ...]"""
import sys


from textures_lib import *  # noqa: F403


def strip(src, box, name, size, tint=None):
    """A frame's moulding off a photograph: box (x0, y0, x1, y1) in fractions, and its normal map."""
    im = Image.open(src).convert('RGB'); w, h = im.size
    # with its mirror beside it, so that it repeats
    a = np.asarray(im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))).resize(size, Image.LANCZOS), np.float32)
    a = np.concatenate([a, a[:, ::-1]], 1)
    low = cv2.GaussianBlur(a, (0, 0), size[0] / 12)
    a = a * (low.mean((0, 1)) / np.maximum(low, 8)) ** .7
    if tint is not None:
        a = a * (rgb(tint) / a.mean((0, 1)))
    save(name + '.jpg', a, 92)
    l = cv2.GaussianBlur(a.mean(2), (0, 0), 1.2)
    dx, dy = cv2.Sobel(l, cv2.CV_32F, 1, 0) / 90, cv2.Sobel(l, cv2.CV_32F, 0, 1) / 90
    nm = np.dstack([-dx, dy, np.ones_like(l)]); nm /= np.linalg.norm(nm, axis=2, keepdims=True)
    save(name + '_n.png', (nm * .5 + .5) * 255)


def slub(n, base, amp):
    """A silk's weave: threads of uneven thickness, mostly along the warp (upright)."""
    g = cv2.GaussianBlur(cv2.copyMakeBorder(rng.standard_normal((n, n)).astype(np.float32), 60, 60, 60, 60, cv2.BORDER_WRAP), (0, 0), sigmaX=.8, sigmaY=22)[60:-60, 60:-60]
    h = cv2.GaussianBlur(cv2.copyMakeBorder(rng.standard_normal((n, n)).astype(np.float32), 60, 60, 60, 60, cv2.BORDER_WRAP), (0, 0), sigmaX=14, sigmaY=.8)[60:-60, 60:-60]
    return base + (g / g.std() * amp + h / h.std() * amp * .5)[..., None]


def pearl():
    P = os.path.join(RAW, 'pearl')
    m = np.asarray(Image.open(os.path.join(P, 'damask.png')), np.float32) / 255      # the damask's pattern, off Zairon's photograph
    m = np.concatenate([cv2.medianBlur((m[:420] * 255).astype(np.uint8), 7).astype(np.float32) / 255, m[420:]])
    m = np.clip((m - .5) * 1.5 + .5, 0, 1)
    m = np.concatenate([m, m], 1)[..., None]
    fig, gnd = slub(1536, rgb('#857f66'), 3.0), slub(1536, rgb('#454930'), 2.4)
    save('damask.jpg', fig * m + gnd * (1 - m), 92)
    save('pearl_panel.jpg', slub(1024, rgb('#586040'), 4))
    regrade(os.path.join(PH, 'american_walnut_veneer_diff.jpg'), 'pearl_wood.jpg', '#6b4126', .8)
    regrade(os.path.join(PH, 'oak_wood_planks_diff.jpg'), 'pearl_floor.jpg', '#a26c38', .6)
    plain('pearl_plaster.jpg', '#d5c9b0', 512)
    plain('pearl_leather.jpg', '#4a1418', 512, 2, 2, 2)
    strip(os.path.join(P, 'at145.jpg'), (.135, .866, .872, .985), 'gold', (1024, 166), '#8f6430')
    # The Girl's own frame, off a photograph of it taken straight on; its top, which the picture light leaves dark, is
    # its foot turned over, with its own brass plate put back.
    im = np.asarray(Image.open(os.path.join(P, 'at143.jpg')).convert('RGB'), np.float32); k = im.shape[1] / 1436
    crop = lambda x0, y0, x1, y1: im[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)]
    fr = crop(122, 105, 1320, 1478).copy(); fh, fw = fr.shape[:2]
    foot = crop(122, 1196, 1320, 1478).copy()
    sand = crop(700, 1283, 820, 1310)                              # plain gilding between the foot's two plates
    for x0, x1 in ((440, 574), (882, 1000)):
        b = cv2.resize(sand, (int((x1 - x0) * k), int(27 * k)))
        y = int((1283 - 1196) * k); foot[y:y + b.shape[0], int((x0 - 122) * k):int((x0 - 122) * k) + b.shape[1]] = b
    top = cv2.resize(foot[::-1], (fw, int(273 * k)))
    n = top.shape[0]
    plate = crop(622, 292, 832, 322) * 2.0
    y0, x0 = int((292 - 105) * k), int((622 - 122) * k); top[y0:y0 + plate.shape[0], x0:x0 + plate.shape[1]] = plate
    # within its mitres only
    yy, xx = np.mgrid[0:n, 0:fw]; a = np.clip((np.minimum(xx, fw - 1 - xx) / (261 * k) - yy / (273 * k)) * 60, 0, 1)[..., None]
    fr[:n] = top * a + fr[:n] * (1 - a)
    save('pearl_frame.jpg', cv2.resize(fr, (1500, round(1500 * fh / fw)), interpolation=cv2.INTER_AREA) * .8, 90)
    for k in ('delft', 'diana', 'lice', 'letter', 'news', 'maria', 'cunera', 'venus', 'oyster'):
        im = Image.open(os.path.join(P, k + '.jpg')).convert('RGB'); im.thumbnail((1400, 1400) if k == 'delft' else (900, 900), Image.LANCZOS); im.save(os.path.join(OUT, f'pl_{k}.jpg'), quality=90)
    W = '#e9ece6'
    text('label_pearl.jpg', 260, 700, '#26332f', [('Johannes Vermeer', 25, 'serif', W, 0), ('1632–1675', 17, 'serif', W, 34), ('Meisje met de parel, c.1665', 19, 'serif', W, 16), ('Girl with a Pearl Earring, c.1665', 19, 'serif', W, 330), ('670', 24, 'serif', W, 0)], 22)
    text('label_pl.jpg', 260, 460, '#26332f', [('Mauritshuis', 24, 'serif', W, 0), ('17e eeuw', 17, 'serif', W, 20)], 22)


def terrazzo(name, base, n=1024, chips=9000, lo=.72, hi=1.35):
    a = np.ones((n, n, 3), np.float32) * rgb(base) + noise(n, 40)[..., None] * 1.5
    for _ in range(chips):
        x, y, r, k, th = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(1.0, 5.5), rng.uniform(lo, hi), rng.uniform(0, 180)
        c = tuple(float(v) for v in rgb(base) * k + rng.normal(0, 4, 3))
        for dx in (-n, 0, n):
            for dy in (-n, 0, n):
                if -9 < x + dx < n + 9 and -9 < y + dy < n + 9:
                    cv2.ellipse(a, (int(x + dx), int(y + dy)), (max(1, int(r)), max(1, int(r * rng.uniform(.5, 1)))), th, 0, 360, c, -1, cv2.LINE_AA)
    save(name, a, 88)


def blocks(name, base, n=1024, joint='#8f8778', cols=1, rows=1, amp=2.2):
    """Dressed stone: rows x cols blocks with a fine joint."""
    a = np.ones((n, n, 3), np.float32) * rgb(base) + noise(n, 1.2)[..., None] * 2 + noise(n, 30)[..., None] * amp + noise(n, 6)[..., None] * 1.4
    for k in range(rows):
        a[int(k * n / rows):int(k * n / rows) + 3] = rgb(joint)
        for c in range(cols):
            x = int((c + (.5 if k % 2 else 0)) * n / cols)
            a[int(k * n / rows):int((k + 1) * n / rows), x:x + 3] = rgb(joint)
    save(name, a, 90)


def bosch():
    P = os.path.join(RAW, 'bosch')
    plain('bosch_wall.jpg', '#4b6f68', 1024, 1.5, 1.2, 1.5)
    terrazzo('bosch_floor.jpg', '#8b9097')
    blocks('bosch_stone.jpg', '#cfc3b0', rows=1, cols=1)
    plain('bosch_ceil.jpg', '#e9e6df', 512)
    for k, size in (('haywain', 2400), ('magi', 2048), ('sins', 1500), ('stone', 900), ('anthony', 1000)):
        im = Image.open(os.path.join(P, k + '.jpg')); im.draft('RGB', (size, size)); im = im.convert('RGB'); im.thumbnail((size, size), Image.LANCZOS); im.save(os.path.join(OUT, f'bo_{k}.jpg'), quality=88)
    # the backs of the wings, frames and all (sRGB as photographed)
    e = Image.open(os.path.join(RAW, 'bosch_ext.jpg')).convert('RGB'); k = e.size[0] / 1317
    out = os.path.join(HERE, '..', '..', 'apps', 'bosch', 'public', 'models'); os.makedirs(out, exist_ok=True)
    for n, (x0, y0, x1, y1) in (('l', (77, 79, 585, 1320)), ('r', (731, 82, 1240, 1320))):
        e.crop((int(x0 * k), int(y0 * k), int(x1 * k), int(y1 * k))).save(os.path.join(out, f'outside_{n}.jpg'), quality=93)
    text('label_bosch.jpg', 900, 640, '#4b6f68', [('El Bosco', 44, 'bold', '#e9ede6', 4), ('El jardín de las delicias', 40, 'it', '#e9ede6', 4), ('1490–1500', 30, 'sans', '#dfe6de', 20), ('The Garden of Earthly Delights', 30, 'it', '#dfe6de', 4), ('Oil and grisaille on oak panel', 26, 'sans', '#dfe6de', 0)], 44)


def vines(name, n=1024):
    """The paper downstairs: pale, with vines in outline over fine ruled shading. Drawn in the manner of what little
    of it Laurent's photographs show; its colours are a guess."""
    a = np.ones((n, n, 3), np.float32) * rgb('#b9b096') + noise(n, 1.0)[..., None] * 2 + noise(n, 50)[..., None] * 4
    ink, pale, leafc = rgb('#7d755a'), rgb('#c6bda2'), rgb('#aaa487')
    r2 = np.random.default_rng(1874)

    def wrap(draw):
        for dx in (-n, 0, n):
            for dy in (-n, 0, n):
                draw(dx, dy)

    def leaf(x, y, th, s):
        t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        r = s * (1 + .28 * np.cos(5 * t)) * (.75 + .25 * np.cos(t))
        pts = np.stack([x + r * np.cos(t + th), y + r * np.sin(t + th)], 1)
        def d(dx, dy):
            q = np.round((pts + (dx, dy)) * 8).astype(np.int32)
            cv2.fillPoly(a, [q], tuple(map(float, leafc)), cv2.LINE_AA, 3)
            for k in range(0, 40, 8):
                cv2.line(a, (int(x + dx), int(y + dy)), (int(q[k, 0] / 8), int(q[k, 1] / 8)), tuple(map(float, ink)), 1, cv2.LINE_AA)
            cv2.polylines(a, [q], True, tuple(map(float, ink)), 2, cv2.LINE_AA, 3)
        wrap(d)

    for c, ph_ in ((n * .25, 0), (n * .75, np.pi)):
        y = np.arange(0, n + 1, 4); x = c + n * .11 * np.sin(2 * np.pi * y / n * 2 + ph_)
        pts = np.stack([x, y], 1).astype(np.int32)
        cv2.polylines(a, [pts], False, tuple(map(float, ink)), 4, cv2.LINE_AA); cv2.polylines(a, [pts], False, tuple(map(float, leafc)), 2, cv2.LINE_AA)
        for k in range(8):
            yy = (k + .5) * n / 8; xx = c + n * .11 * np.sin(2 * np.pi * yy / n * 2 + ph_); s = 1 if k % 2 else -1
            leaf(xx + s * 62, yy - 18, (0 if s > 0 else np.pi) + r2.uniform(-.4, .4), r2.uniform(38, 52))
            leaf(xx + s * 120, yy + 34, (.6 if s > 0 else 2.4) + r2.uniform(-.4, .4), r2.uniform(26, 36))
            leaf(xx - s * 40, yy - 44, r2.uniform(0, 6), r2.uniform(22, 30))
            for i in range(9):                               # ruled shading behind
                yl = yy + 46 + i * 4; w_ = 46 * (1 - abs(i - 4) / 5)
                wrap(lambda dx, dy: cv2.line(a, (int(xx + s * 70 - w_ + dx), int(yl + dy)), (int(xx + s * 70 + w_ + dx), int(yl + dy)), tuple(map(float, rgb('#a19a7e'))), 1, cv2.LINE_AA))
            if k % 2 == 0:                                   # a bunch of grapes
                for i in range(5):
                    for j in range(5 - i):
                        gx, gy = xx - s * 58 + (j - (4 - i) / 2) * 17, yy + 10 + i * 15
                        wrap(lambda dx, dy: (cv2.circle(a, (int(gx + dx), int(gy + dy)), 9, tuple(map(float, pale)), -1, cv2.LINE_AA), cv2.circle(a, (int(gx + dx), int(gy + dy)), 9, tuple(map(float, ink)), 1, cv2.LINE_AA)))
            t = np.linspace(0, 1.7 * np.pi, 24); rr = 26 * (1 - t / 7)
            q = np.stack([xx - s * (30 + rr * np.cos(t)), yy + 40 - rr * np.sin(t)], 1)
            wrap(lambda dx, dy: cv2.polylines(a, [np.round((q + (dx, dy)) * 8).astype(np.int32)], False, tuple(map(float, ink)), 2, cv2.LINE_AA, 3))
    save(name, a, 88)


def tinted(im, name, dark, light, size):
    """A black-and-white strip of one of Laurent's plates, evened out and coloured (a guess)."""
    a = np.asarray(im.convert('L').resize(size, Image.LANCZOS), np.float32)
    a = np.concatenate([a, a[:, ::-1]], 1)
    low = cv2.GaussianBlur(a, (0, 0), sigmaX=size[0] / 9, sigmaY=.1)
    rows = a.mean(1, keepdims=True)
    a = a / np.maximum(low, 10) * rows
    lo, hi = np.percentile(a, (3, 97)); a = np.clip((a - lo) / (hi - lo), 0, 1)[..., None]
    save(name, rgb(dark) * (1 - a) + rgb(light) * a, 92)


def saturn():
    P = os.path.join(RAW, 'goya')
    plain('quinta_plaster.jpg', '#b3a78f', 1024, 1.5, 2.5, 4)
    plain('quinta_dark.jpg', '#3a2a22', 512, 1.5, 2, 2)
    vines('quinta_paper.jpg')
    two = Image.open(os.path.join(P, 'laurent_oldmen.jpg')); k = two.size[0] / 1000
    tinted(two.crop((int(752 * k), int(420 * k), int(822 * k), int(1225 * k))).rotate(-90, expand=True), 'quinta_mould.jpg', '#3a2612', '#c39a5e', (1024, 64))
    leo = Image.open(os.path.join(P, 'laurent_leocadia.jpg')); k = leo.size[0] / 1000
    q = np.float32([(150, 89), (560, 88), (560, 164), (150, 179)]) * k
    W = cv2.warpPerspective(np.asarray(leo.convert('L')), cv2.getPerspectiveTransform(q, np.float32([(0, 0), (512, 0), (512, 112), (0, 112)])), (512, 112))
    tinted(Image.fromarray(W), 'quinta_frieze.jpg', '#2c2018', '#b7a27c', (512, 112))
    regrade(os.path.join(PH, 'terracotta_floor_tiles_diff.jpg'), 'quinta_floor.jpg', '#7d4f38', .8)
    regrade(os.path.join(PH, 'american_walnut_veneer_diff.jpg'), 'quinta_mahogany.jpg', '#4a2214', .8)
    regrade(os.path.join(PH, 'oak_veneer_01_diff.jpg'), 'quinta_wood.jpg', '#57432f', .8)
    for n, w in (('judith', 1400), ('leocadia', 1800), ('oldmen', 1200), ('eating', 1800), ('romeria', 3051)):
        im = Image.open(os.path.join(P, n + '.jpg')).convert('RGB'); im.thumbnail((w, 3000), Image.LANCZOS); im.save(os.path.join(OUT, f'go_{n}.jpg'), quality=88)
    im = Image.open(os.path.join(P, 'sabbath_hi.png')); im = im.reduce(6) if im.size[0] > 20000 else im
    im = im.convert('RGB').resize((4096, 1284), Image.LANCZOS); im.save(os.path.join(OUT, 'go_sabbath.jpg'), quality=86)


def bayeux():
    regrade(os.path.join(PH, 'oak_veneer_01_diff.jpg'), 'bay_board.jpg', '#40332a', .8)
    regrade(os.path.join(PH, 'american_walnut_veneer_diff.jpg'), 'bay_sill.jpg', '#2a1c12', .8)
    im = Image.open(os.path.join(RAW, 'bayeux1.jpg')).convert('RGB').crop((290, 86, 4290, 1390)).resize((512, 167)); im.save(os.path.join(OUT, 'bay_linen.jpg'))


def qin():
    """The pit's earth, its brick floor; the hall's roof, its skylights and what is seen through its windows."""
    for src, name, col, sp in (('excavated_soil_wall_diff.jpg', 'qin_wall.jpg', '#a0917f', .75), ('dry_ground_01_diff.jpg', 'qin_top.jpg', '#b3a594', .35), ('brown_mud_dry_diff.jpg', 'qin_soil.jpg', '#958a7e', .45), ('dirt_floor_diff.jpg', 'qin_dust.jpg', '#a1917f', .6)):
        a = np.asarray(Image.open(os.path.join(PH, src)).convert('RGB'), np.float32)
        a = a * .35 + a.mean(2, keepdims=True) * .65
        save(name, rgb(col) + (a - a.mean((0, 1))) * sp)
    # bricks (Qin ones are dark grey, 28 x 14 cm), under dust: 1.12 m a side
    n = 1024; a = np.zeros((n, n, 3), np.float32); r = np.random.default_rng(3)
    for j in range(8):
        for i in range(-1, 5):
            x0, y0 = int((i + (j % 2) * .5) * n / 4), j * n // 8
            v = r.normal(0, 7)
            for dx in (0, n):
                cv2.rectangle(a, (x0 + 4 + dx * 0, y0 + 4), (x0 + n // 4 - 4, y0 + n // 8 - 4), tuple(float(c + v) for c in rgb('#857f79')), -1)
    m = (a.sum(2) == 0)[..., None]
    a = np.where(m, rgb('#6d655d'), a)
    dust = np.clip(.45 + .3 * noise(n, 45) + .12 * noise(n, 6), 0, .95)[..., None]
    a = cv2.GaussianBlur(a, (0, 0), 1.2); a = a * (1 - dust) + (rgb('#9a8f83') + noise(n, 1.2)[..., None] * 3) * dust
    save('qin_brick.jpg', a, 88)
    # the roof: dark red boards between purlins, 3 m a side
    n = 512; a = np.tile(rgb('#372620'), (n, n, 1)) + noise(n, 1.5)[..., None] * 2 + noise(n, 40)[..., None] * 3
    for k in range(6): a[:, k * n // 6:k * n // 6 + 3] *= .55
    for k in range(2): a[k * n // 2:k * n // 2 + 14] = rgb('#4b4644')
    save('qin_roof.jpg', a, 88)
    # glass: bright, its bars; 2 m a side
    a = np.tile(rgb('#e8f4ee'), (n, n, 1)) + noise(n, 60)[..., None] * 5
    for k in (0, n // 2): a[k:k + 10] = rgb('#5a6462'); a[:, k:k + 10] = rgb('#5a6462')
    save('qin_glass.jpg', a, 88)
    # the windows under the eaves: trees and sky outside, white bars; 2 m a side
    a = np.tile(rgb('#e4ebe6'), (n, n, 1)); g = np.clip(.35 + .5 * noise(n, 22) + .3 * noise(n, 6) + np.linspace(-.5, .9, n)[:, None], 0, 1)[..., None]
    a = a * (1 - g * .75) + rgb('#5d7656') * g * .75
    for k in (0, n // 2): a[k:k + 16] = rgb('#c9ccc8'); a[:, k:k + 16] = rgb('#c9ccc8')
    save('qin_window.jpg', a, 88)
    plain('qin_paving.jpg', '#8d8b86', 512, 2.5, 2, 2)


for job in sys.argv[1:]:
    globals()[job]()
