"""Paints a figure's tile: the Rocketbox head and body textures repainted into 1824 dress by rules
on rest-pose 3D position and bone regions, plus procedural swatches for the added garments."""
import math
import numpy as np
from mathutils import Vector
import paint as PT
import figure as FG

C = lambda *c: np.array(c, np.float32)


def _tri_arrays(fig, srcids):
    me = fig.mesh.data
    me.calc_loop_triangles()
    src = me.attributes['src'].data
    uv0 = me.uv_layers['UVChannel_1'].data
    co = np.array([v.co[:] for v in me.vertices], np.float32)
    nr = np.array([v.normal[:] for v in me.vertices], np.float32)
    W = FG.vertex_cats(fig.mesh)
    L = fig.L
    armt = np.zeros(len(co), np.float32)
    ia = [FG.CAT_NAMES.index(c) for c in ('upper', 'fore', 'hand', 'clav')]
    for i in np.nonzero(W[:, ia].sum(1) > 0.05)[0]:
        armt[i] = FG.arm_param(co[i], L, 1 if co[i][0] > 0 else -1)
    tris = [t for t in me.loop_triangles if src[t.polygon_index].value in srcids]
    T = len(tris)
    tuv = np.zeros((T, 3, 2), np.float32)
    vidx = np.zeros((T, 3), np.int32)
    for k, t in enumerate(tris):
        for c in range(3):
            tuv[k, c] = uv0[t.loops[c]].uv
            vidx[k, c] = t.vertices[c]
    attrs = np.concatenate([co, nr, W, armt[:, None]], 1)  # V, 3+3+len(CAT)+1
    return np.clip(tuv, 0, 1), attrs[vidx]


def _texel_attrs(fig, srcid, rect_px):
    tuv, va = _tri_arrays(fig, (srcid,))
    tid, bar = PT.raster(tuv, None, rect_px)
    A = PT.interp(tid, bar, va)
    m = tid >= 0
    nC = len(FG.CAT_NAMES)
    out = {'mask': m, 'pos': A[..., 0:3], 'nrm': A[..., 3:6], 'armt': A[..., 6 + nC]}
    for k, c in enumerate(FG.CAT_NAMES):
        out[c] = A[..., 6 + k]
    return out


def _resize(tex, w, h):
    yy = (np.arange(h) + 0.5) / h; xx = (np.arange(w) + 0.5) / w
    X, Y = np.meshgrid(xx, yy)
    return PT.sample(tex, np.stack([X, Y], -1))


def shade_of(base, size_px):
    """Low-frequency shading (folds) and fine detail of the source texture, as multipliers."""
    l = PT.lum(base[..., :3]) + 0.02
    fine = PT.box_blur(l, 1)
    low = PT.box_blur(l, max(2, size_px // 48))
    broad = PT.box_blur(l, max(4, size_px // 10))
    detail = np.clip(fine / low, 0.65, 1.45)
    fold = np.clip(low / broad, 0.6, 1.35)
    return detail, fold


def fabric(color, detail, fold, nz, s_detail=0.6, s_fold=0.9, sheen=0.0):
    c = np.asarray(color, np.float32)
    f = (detail ** s_detail) * (fold ** s_fold) * (1 + 0.05 * (nz - 0.5))
    out = c[None, None, :] * f[..., None]
    if sheen:
        out = out + sheen * np.clip(fold - 1.0, 0, 1)[..., None]
    return np.clip(out, 0, 1)


def _rect_px(r, S):
    return (int(round(r[0] * S)), int(round(r[1] * S)), int(round(r[2] * S)), int(round(r[3] * S)))


# ----------------------------------------------------------------------------- body rules
def paint_body_rect(fig, S):
    spec = fig.spec; L = fig.L; k = fig.k
    rp = _rect_px(FG.BODY_RECT, S)
    w = rp[2] - rp[0]; h = rp[3] - rp[1]
    base = _resize(fig.bodytex, w, h)[..., :3]
    A = _texel_attrs(fig, 0, rp)
    m = A['mask']
    x, y, z = A['pos'][..., 0], A['pos'][..., 1], A['pos'][..., 2]
    th = np.arctan2(x, -(y - L['yc']))
    detail, fold = shade_of(base, w)
    nz = PT.noise2(h, w, max(2, w / 128), seed=spec.get('seed', 0))
    out = base.copy()
    hand = A['hand'] > 0.5
    foot = A['foot'] > 0.5
    leg = ((A['thigh'] + A['calf']) > 0.5) & ~foot
    armr = ((A['upper'] + A['fore']) > 0.45) & ~hand
    torso = m & ~hand & ~foot & ~leg & ~armr
    fig._body_rp = rp
    if spec['sex'] == 'm':
        out = _paint_man(fig, A, base, detail, fold, nz, x, y, z, th, hand, foot, leg, armr, torso, out)
    else:
        out = _paint_woman(fig, A, base, detail, fold, nz, x, y, z, th, hand, foot, leg, armr, torso, out)
    return rp, out, m


def _dot(mask, x, z, cx, cz, r):
    return mask & ((x - cx) ** 2 + (z - cz) ** 2 < r * r)


def _paint_man(fig, A, base, detail, fold, nz, x, y, z, th, hand, foot, leg, armr, torso, out):
    spec = fig.spec; L = fig.L; k = fig.k
    coat = spec['coat']
    ccol = C(*coat['color'])
    officer = coat.get('kind') == 'officer'
    wcol = C(*spec.get('waistcoat', (0.88, 0.86, 0.8)))
    legs = spec.get('legs', {'kind': 'pantaloons', 'color': (0.15, 0.15, 0.17)})
    lcol = C(*legs['color'])
    shoe = C(*spec.get('shoes', (0.03, 0.03, 0.03)))
    white = C(0.93, 0.92, 0.88)
    waist = L['waist_z']; neck = L['neck_z']
    chest = waist + 0.55 * (neck - waist)
    front = np.abs(th) < 1.25
    coat_c = fabric(ccol, detail, fold, nz, 0.5, 0.9, sheen=0.02)
    out[torso | armr] = coat_c[torso | armr]
    # sleeves: cuff seam and facing-colour cuffs for officers
    sl = L['upper'] + L['fore']
    if coat.get('cuff_color'):
        cuff = armr & (A['armt'] > sl - 0.085 * k)
        out[cuff] = fabric(C(*coat['cuff_color']), detail, fold, nz)[cuff]
    seam = armr & (np.abs(A['armt'] - (sl - 0.085 * k)) < 0.004)
    out[seam] *= 0.7
    if officer:
        # closed single-breasted white coat: buttons down the front, sash at the waist
        btn = np.zeros_like(torso)
        for i in range(7):
            btn |= _dot(torso & front, x, z, 0.0, waist + 0.03 + i * (chest + 0.12 - waist) / 6, 0.0065 * k)
        out[btn] = C(0.85, 0.68, 0.3) * (0.8 + 0.4 * detail[btn][:, None] - 0.4)
        edge = torso & front & (np.abs(x) < 0.0025) & (z > waist) & (z < neck)
        out[edge] *= 0.82
        below = torso & (z < waist - 0.03) & (np.abs(th) < 1.15)
        out[below] = fabric(lcol, detail, fold, nz)[below]
        sash = torso & (np.abs(z - (waist - 0.005)) < 0.03 * k)
        stripe = (np.floor((z - waist) / (0.0075 * k)).astype(int) % 3 == 0)
        sc = np.where(stripe[..., None], C(0.05, 0.04, 0.03)[None, None], C(0.86, 0.66, 0.24)[None, None])
        out[sash] = (sc * (detail ** 0.5 * fold ** 0.6)[..., None])[sash]
    else:
        wv = (0.036 + 0.036 * PT.smoothstep(waist, chest + 0.08, z)) * k
        if coat.get('closed'):
            wv = wv * np.where(z < chest + 0.04, 0.0, 1.0) + (z >= chest + 0.04) * 0.035 * k
        lw = (0.03 + 0.03 * PT.smoothstep(chest - 0.05, neck - 0.03, z)) * k
        vest = torso & front & (np.abs(x) < wv) & (z > waist - 0.035 * k) & (z < neck + 0.03)
        vc = fabric(wcol, detail, fold, nz, 0.35, 0.6)
        piq = 1.0
        shade = 1 - 0.38 * PT.smoothstep(0.0, 0.014, np.abs(x) - (wv - 0.014))
        vc = vc * (piq * shade)[..., None]
        out[vest] = vc[vest]
        shirt = vest & (z > neck - 0.045 * k) & (np.abs(x) < 0.035 * k)
        out[shirt] = fabric(white, detail, fold, nz, 0.3, 0.4)[shirt]
        lap = torso & front & (np.abs(x) >= wv) & (np.abs(x) < wv + lw) & (z > chest - 0.06) & (z < neck + 0.03)
        out[lap] *= 0.9
        ledge = torso & front & (np.abs(np.abs(x) - wv) < 0.0035) & (z > waist - 0.035) & (z < neck + 0.03)
        out[ledge] *= 0.55
        lcrease = lap & (np.abs(np.abs(x) - (wv + lw)) < 0.004)
        out[lcrease] *= 0.7
        notch = torso & front & (np.abs(z - (neck - 0.035 * k)) < 0.009 * k) & (np.abs(np.abs(x) - (wv + lw * 0.8)) < 0.012 * k)
        out[notch] *= 0.45
        # square-cut front: below the waist the front shows the pantaloons
        below = torso & (z < waist - 0.035 * k) & (np.abs(th) < 1.05)
        out[below] = fabric(lcol, detail, fold, nz, 0.5, 0.8)[below]
        fig._coat_mask = (torso | armr) & ~vest & ~below
        cutline = torso & (np.abs(z - (waist - 0.035 * k)) < 0.004) & (np.abs(th) < 1.05)
        out[cutline] *= 0.6
        bcol = C(*coat.get('buttons', (0.8, 0.63, 0.3)))
        btn = np.zeros_like(torso)
        for i in range(3):
            for s in (1, -1):
                btn |= _dot(torso & front, x, z, s * (0.0 + 0.05 * k + 0.012 * i * 0), waist + 0.015 + i * 0.075 * k, 0.0075 * k) & (np.abs(x) > wv)
        bpos = []
        for i in range(3):
            for s in (1, -1):
                bpos.append((s * (wv_at(fig, waist + 0.02 + i * 0.07 * k) + 0.016 * k), waist + 0.02 + i * 0.07 * k))
        btn = np.zeros_like(torso)
        for bx, bz in bpos:
            btn |= _dot(torso & front, x, z, bx, bz, 0.0075 * k)
        out[btn] = bcol * (0.75 + 0.35 * detail[btn][:, None] - 0.1)
        vb = np.zeros_like(torso)
        for i in range(6):
            vb |= _dot(vest, x, z, 0.0, waist - 0.01 + i * 0.032 * k, 0.0035 * k)
        out[vb] = wcol * 0.6
        # back waist buttons where the tails start
        back = np.abs(th) > 2.6
        bb = _dot(torso & back, x, z, 0.045 * k, waist, 0.007 * k) | _dot(torso & back, x, z, -0.045 * k, waist, 0.007 * k)
        out[bb] = bcol * 0.9
    # legs
    if legs['kind'] == 'breeches':
        brz = L['knee_z'] - 0.05 * k
        br = leg & (z > brz)
        out[br] = fabric(lcol, detail, fold, nz, 0.4, 0.7, sheen=0.03)[br]
        st = leg & (z <= brz)
        out[st] = fabric(C(*legs.get('stockings', (0.9, 0.9, 0.88))), detail, fold, nz, 0.25, 0.4, sheen=0.03)[st]
        band = leg & (np.abs(z - brz) < 0.006)
        out[band] *= 0.7
    else:
        out[leg] = fabric(lcol, detail, fold, nz, 0.5, 0.9)[leg]
    out[foot] = np.clip(shoe[None, None] * (detail ** 1.0 * fold ** 1.3)[..., None] + 0.04 * np.clip(fold - 1, 0, 1)[..., None], 0, 1)[foot]
    if legs['kind'] == 'breeches' and not spec.get('buckles'):   # painted buckles where none are modelled
        bk = foot & (np.abs(x) > 0.0) & (np.abs(z - (L['ankle_z'] - 0.02)) < 0.012) & (y < L['ankleL'].y - 0.06 * k)
        out[bk] = C(0.75, 0.72, 0.62)
    if spec.get('gloves'):
        out[hand] = fabric(C(*spec['gloves']), detail, fold, nz, 0.3, 0.6)[hand]
    return out


def wv_at(fig, z):
    L = fig.L; k = fig.k
    waist = L['waist_z']; neck = L['neck_z']; chest = waist + 0.55 * (neck - waist)
    t = min(max((z - waist) / (chest + 0.08 - waist), 0), 1); t = t * t * (3 - 2 * t)
    return (0.036 + 0.036 * t) * k


def skin_tone(fig):
    if getattr(fig, '_skin', None) is not None:
        return fig._skin
    fig._skin = FG.head_skin_ref(fig.headtex) * np.array([0.97, 0.95, 0.95], np.float32)
    return fig._skin
    ht = fig.headtex
    h, w = ht.shape[:2]
    # neck front, under the chin
    pts = [(0.5, 0.45), (0.45, 0.47), (0.55, 0.47), (0.42, 0.6), (0.58, 0.6)]
    cs = np.array([ht[int(v * h) - 5:int(v * h) + 5, int(u * w) - 5:int(u * w) + 5, :3].reshape(-1, 3).mean(0) for u, v in pts])
    return np.median(cs, 0)


def _paint_woman(fig, A, base, detail, fold, nz, x, y, z, th, hand, foot, leg, armr, torso, out):
    spec = fig.spec; L = fig.L; k = fig.k
    d = spec['dress']
    dcol = C(*d['color'])
    skin = skin_tone(fig)
    waist = L['waist_z']; sh = L['sh_z']; neck = L['neck_z']
    sk = np.clip(skin[None, None] * (0.95 + 0.08 * (np.clip(fold, 0.9, 1.08) - 1) + 0.03 * (nz - 0.5))[..., None], 0, 1)
    dress_c = fabric(dcol, detail, fold, nz, 0.35, 0.8, sheen=d.get('sheen', 0.04))
    body = torso | leg
    out[body | armr | foot] = dress_c[body | armr | foot]
    # neckline
    low = d.get('neckline', 'low') == 'low'
    if low:
        ax = np.abs(x) / k
        dfront = 0.092 - 0.085 * PT.smoothstep(0.085, 0.165, ax)
        dback = 0.07 - 0.062 * PT.smoothstep(0.08, 0.16, ax)
        zn = sh - np.where(np.abs(th) < math.pi / 2, dfront, dback) * k
    else:
        zn = neck + 0.02 - 0.015 * k * np.cos(th) ** 2
    bare = (torso | armr) & (z > zn)
    if d.get('sleeves', 'puff') == 'puff':
        sleeve_end = 0.11 * k
        upper_skin = armr & (A['armt'] > sleeve_end)
        out[upper_skin] = sk[upper_skin]
        bare_arm_top = armr & (A['armt'] <= sleeve_end) & (z > zn + 0.015)
        out[bare & ~armr] = sk[bare & ~armr]
        out[bare_arm_top] = sk[bare_arm_top]
    else:
        out[bare & ~armr] = sk[bare & ~armr]
        cuffz = armr & (A['armt'] > L['upper'] + L['fore'] - 0.03 * k)
        out[cuffz] = fabric(C(*d.get('trim', d['color'])), detail, fold, nz)[cuffz]
    gl = spec.get('gloves')
    if gl:
        g_on = (armr & (A['armt'] > L['upper'] - 0.07 * k)) | hand
        gcol = fabric(C(*gl), detail, fold, nz, 0.3, 0.7, sheen=0.02)
        out[g_on] = gcol[g_on]
        gedge = armr & (np.abs(A['armt'] - (L['upper'] - 0.07 * k)) < 0.004)
        out[gedge] *= 0.82
    else:
        pass  # hands keep the source skin
    # waist band / sash
    band = (torso | armr) & (np.abs(z - waist) < 0.017 * k) & ~armr
    out[band] = fabric(C(*d.get('band', d['color'])), detail, fold, nz, 0.3, 0.8, sheen=0.05)[band]
    # neckline edging (piping or lace)
    edge = (torso | armr) & (np.abs(z - zn) < 0.006 * k) & ~((armr) & (A['armt'] > 0.11 * k))
    out[edge] = C(*d.get('trim', (0.95, 0.94, 0.9)))
    # necklace
    if spec.get('necklace'):
        zl = neck - (0.035 + 0.05 * np.cos(th) ** 2 * (np.abs(th) < math.pi / 2)) * k
        nl = torso & (np.abs(z - zl) < 0.003 * k) & (z > zn) & (np.abs(th) < 1.7)
        pearl = 0.75 + 0.25 * np.cos(th * 90) ** 2
        out[nl] = (C(*spec['necklace'])[None, None] * pearl[..., None])[nl]
    shoe = C(*spec.get('shoes', d.get('shoes', (0.92, 0.9, 0.85))))
    out[foot] = fabric(shoe, detail, fold, nz, 0.3, 0.6, sheen=0.05)[foot]
    return out


# ----------------------------------------------------------------------------- head rules
def paint_head_rect(fig, S):
    spec = fig.spec; L = fig.L; k = fig.k
    rp = _rect_px(FG.HEAD_RECT, S)
    w = rp[2] - rp[0]; h = rp[3] - rp[1]
    base = _resize(fig.headtex, w, h)[..., :3]
    A = _texel_attrs(fig, 1, rp)
    m = A['mask']
    x, y, z = A['pos'][..., 0], A['pos'][..., 1], A['pos'][..., 2]
    out = base.copy()
    skin = FG.head_skin_ref(fig.headtex)
    hm = FG.hairness_map(base, skin)
    # skin for bare shoulders and arms: the neck just below the jaw, front and sides
    nk = m & (z > L['neck_z'] - 0.01) & (z < L['neck_z'] + 0.03) & (y < L['neck'].y + 0.02) & (hm < 0.4)
    if nk.sum() > 20:
        s0 = np.median(base[nk], 0)
        s0 = s0 * 0.8 + s0.mean() * 0.2          # a little less saturated: shoulders were kept from the sun
        fig._skin = np.clip(s0 * np.array([1.08, 1.06, 1.06], np.float32), 0, 1)
    hc = L['head']
    scalp = m & ((z > L['eye_z'] + 0.02) | ((y > hc.y + 0.01) & (z > L['eye_z'] - 0.07)))
    hs = spec.get('hair', {})
    if spec['sex'] == 'f' or hs.get('force_scalp'):
        hm = np.maximum(hm, PT.smoothstep(L['eye_z'] + 0.045, L['eye_z'] + 0.075, z) * (y < hc.y + 0.2))
        hm = np.maximum(hm, ((y > hc.y + 0.025) & (z > L['eye_z'] - 0.03)).astype(np.float32))
    hair = scalp & (hm > 0.5)
    if hs.get('color') is not None:
        hcol = C(*hs['color'])
        lb = PT.lum(base)
        mean = np.median(lb[hair]) if hair.any() else 0.2
        rel = np.clip(lb / (mean + 1e-3), 0.3, 2.2) ** 0.9
        new = np.clip(hcol[None, None] * rel[..., None], 0, 1)
        a = PT.smoothstep(0.35, 0.75, hm) * scalp
        out = out * (1 - a[..., None]) + new * a[..., None]
    if hs.get('grey'):
        g = hs['grey']
        lb = PT.lum(out)
        grey = np.stack([lb, lb, lb], -1) * 1.0 + 0.45 * g
        a = (PT.smoothstep(0.35, 0.75, hm) * scalp * g)[..., None]
        out = out * (1 - a) + np.clip(grey, 0, 1) * a
    sp_sk = spec.get('skin', {})
    tint = C(*sp_sk.get('tint', (1.0, 1.0, 1.0))); sat = sp_sk.get('sat', 0.88)
    skinm = m & ~hair
    lb = PT.lum(out)[..., None]
    adj = np.clip((lb + (out - lb) * sat) * tint[None, None], 0, 1)
    out[skinm] = adj[skinm]
    if getattr(fig, '_skin', None) is not None:
        s1 = fig._skin
        l1 = float(PT.lum(s1[None, None])[0, 0])
        fig._skin = np.clip((l1 + (s1 - l1) * sat) * tint, 0, 1)
    if sp_sk.get('pits'):
        pn = PT.noise2(h, w, 1.6, seed=spec.get('seed', 0) + 3, octaves=1)
        pits = PT.smoothstep(0.7, 0.78, pn) * skinm
        out = out * (1 - sp_sk['pits'] * pits)[..., None]
    if spec['sex'] == 'f':
        # the shoulders and chest on the head mesh take the body's bare-skin paint, so the seam does not show
        dh, fh = shade_of(base, w)
        skc = skin_tone(fig)
        v = np.clip(skc[None, None] * (0.95 + 0.08 * (np.clip(fh, 0.9, 1.08) - 1))[..., None], 0, 1)
        t = (1 - PT.smoothstep(L['neck_z'] - 0.035, L['neck_z'] - 0.01, z)) * m
        out = out * (1 - t[..., None]) + v * t[..., None]
    if spec['sex'] == 'f':
        # 1824 hair is dressed up: bare nape below the knot
        nape = m & (y > hc.y + 0.0) & (z < L['eye_z'] - 0.04) & (hm > 0.4)
        ss = skin_tone(fig)
        out[nape] = ss * (0.9 + 0.1 * PT.lum(base)[nape][:, None] / (PT.lum(base)[nape].mean() + 1e-3))
        # centre parting
        part = scalp & (np.abs(x) < 0.0028) & (y < hc.y + 0.02) & (z > L['eye_z'] + 0.05)
        out[part] = out[part] * 0.5 + ss * 0.5
    if hs.get('whiskers'):
        wcol = C(*(hs.get('color') or (0.2, 0.15, 0.1)))
        if hs.get('grey'):
            wcol = wcol * (1 - hs['grey']) + C(0.7, 0.7, 0.68) * hs['grey']
        wh = m & (np.abs(x) > 0.052 * k) & (z < L['eye_z'] - 0.02) & (z > L['eye_z'] - 0.085 * k) & (y > L['eyeL'].y + 0.02)
        nz = PT.noise2(h, w, 2, seed=5)
        a = (hs['whiskers'] * (0.6 + 0.4 * nz))[..., None]
        out[wh] = (out * (1 - a) + wcol[None, None] * PT.lum(base)[..., None] / 0.35 * a)[wh]
    for fn in spec.get('head_rules', []):
        out = fn(fig, A, base, out, x, y, z)
    return rp, out, m


# ----------------------------------------------------------------------------- swatches
def paint_swatch(kind, w, h, spec, seed=0):
    rng = np.random.default_rng(seed)
    nz = PT.noise2(h, w, max(2, w / 24), seed=seed)
    fine = PT.noise2(h, w, 1.5, seed=seed + 1, octaves=1)
    u = (np.arange(w) + 0.5) / w; v = (np.arange(h) + 0.5) / h
    U, V = np.meshgrid(u, v)
    col = spec.get('_sw_colors', {}).get(kind)
    if kind in ('coat', 'collar', 'tails'):
        c = C(*spec['coat'].get('collar_color' if kind == 'collar' else 'color', spec['coat']['color']))
        if kind == 'collar' and spec['coat'].get('collar_color'):
            c = C(*spec['coat']['collar_color'])
        f = 0.92 + 0.12 * nz + 0.04 * (fine - 0.5)
        if kind == 'tails':
            f *= 0.9 + 0.12 * np.sin(U * math.pi * 6) ** 2
        out = c[None, None] * f[..., None]
        if kind == 'collar' or kind == 'coat':
            out[V > 0.92] *= 0.75   # collar edge
        return out
    if kind in ('linen', 'hankie'):
        c = C(0.95, 0.94, 0.9)
        f = 0.9 + 0.1 * nz + 0.05 * np.sin(V * 40 + nz * 6)
        return c[None, None] * f[..., None]
    if kind in ('dress', 'skirt'):
        d = spec['dress']; c = C(*d['color'])
        if kind == 'skirt':
            # gathered at the back, gored and flat at the front: fold shading by angle u
            back = np.cos((U - 0.5) * 2 * math.pi) * -1  # u=0.5 is the front
            freq = 26 + 10 * (back > 0)
            folds = 0.86 + 0.14 * np.sin(U * math.pi * 2 * freq + nz * 3) ** 2
            folds = folds * (1 - 0.25 * (V < 0.3) * 0) * (0.95 + 0.1 * V)
            out = c[None, None] * (folds * (0.94 + 0.08 * nz))[..., None]
            hem = d.get('hem', 'rouleaux')
            tc = C(*d.get('trim', d['color']))
            if hem == 'rouleaux':
                for vc in (0.05, 0.11, 0.17):
                    b = np.abs(V - vc) < 0.022
                    sh = 0.75 + 0.35 * np.cos((V - vc) / 0.022 * math.pi / 2)
                    out[b] = (tc[None, None] * sh[..., None])[b]
            elif hem == 'flounce':
                for vc in (0.0, 0.1, 0.2):
                    b = (V > vc) & (V < vc + 0.085)
                    sh = 0.7 + 0.3 * ((V - vc) / 0.085) + 0.1 * np.sin(U * math.pi * 2 * 60) ** 2
                    out[b] = (tc[None, None] * sh[..., None])[b]
            elif hem == 'vandyke':
                tooth = ((U * 40) % 1.0)
                vd = np.abs(tooth - 0.5) * 0.16 + 0.08
                b = V < vd
                out[b] = (tc[None, None] * (0.9 + 0.1 * nz[..., None]))[b]
                out[np.abs(V - vd) < 0.006] *= 0.6
            elif hem == 'band':
                b = (V > 0.05) & (V < 0.16)
                out[b] = tc
            if d.get('band_hem'):
                out[(V > 0.0) & (V < 0.025)] *= 0.8
            # a petticoat cap uses v < 0 region? no: skirt cap is drawn in 'petticoat'
            return out
        f = 0.9 + 0.12 * nz
        return c[None, None] * f[..., None]
    if kind == 'shawl':
        sh = spec['shawl']; c = C(*sh['color'])
        out = c[None, None] * (0.88 + 0.15 * nz + 0.06 * np.sin(U * 70) ** 2)[..., None]
        bc = C(*sh.get('border', (0.7, 0.3, 0.15)))
        b = (U < 0.08) | (U > 0.92) | (V < 0.1)
        patt = 0.75 + 0.35 * (np.sin(U * 220) * np.sin(V * 90) > 0.2)
        out[b] = (bc[None, None] * patt[..., None])[b]
        return out
    if kind == 'shako':
        out = C(0.03, 0.03, 0.03)[None, None] * (0.9 + 0.2 * nz)[..., None]
        out[(V > 0.85) & (V < 0.93)] = C(0.82, 0.64, 0.28)
        return out
    if kind == 'petticoat':
        return C(0.85, 0.84, 0.8)[None, None] * (0.6 + 0.1 * nz)[..., None]
    if kind == 'trim':
        c = C(*spec.get('trim_color', spec.get('dress', {}).get('trim', (0.95, 0.93, 0.88))))
        return c[None, None] * (0.85 + 0.2 * np.sin(U * 60 + V * 20) ** 2 * (0.8 + 0.2 * nz))[..., None]
    if kind == 'headwear':
        hw = spec['headwear']; c = C(*hw['color'])
        f = 0.85 + 0.15 * nz + 0.1 * np.sin(U * math.pi * 2 * 9 + V * 6 + nz * 4) ** 2 * (hw['kind'] == 'turban')
        out = c[None, None] * f[..., None]
        if hw.get('stripe'):
            out[np.sin(U * math.pi * 2 * 9 + V * 6) > 0.85] = C(*hw['stripe'])
        return out
    if kind == 'feather':
        c = C(*spec['headwear'].get('feather', (0.95, 0.95, 0.93)))
        barbs = 0.8 + 0.2 * np.sin(V * 90 + U * 8) ** 2
        return c[None, None] * (barbs * (0.92 + 0.1 * nz))[..., None]
    if kind == 'hair':
        hs = spec.get('hair', {})
        hc = C(*hs.get('color', (0.2, 0.14, 0.09)))
        def stretched(sd, sc):
            n = PT.noise2(max(h // 8, 4), w, sc, seed=sd, octaves=2)
            n = np.concatenate([n, n[:, ::-1]], 1)[:, ::2]          # mirrored: no seam round the head
            yy = np.linspace(0, n.shape[0] - 1.001, h); y0 = np.floor(yy).astype(int); fy = (yy - y0)[:, None]
            return n[y0] * (1 - fy) + n[np.minimum(y0 + 1, n.shape[0] - 1)] * fy
        s1 = stretched(seed + 7, 1.0); s2 = stretched(seed + 8, 2.5)
        clump = 0.82 + 0.18 * np.sin(np.minimum(U, 1 - U) * math.pi * 2 * 9 + nz * 4) ** 2
        strands = (0.62 + 0.5 * s1 + 0.15 * (s2 - 0.5)) * clump * (0.9 + 0.12 * V)
        if hs.get('style', 'crop') in ('crop', 'boy', 'bushy', 'long'):
            # curl clumps: soft discs lit from above with dark gaps between them
            rr = np.random.default_rng(seed + 11)
            cur = np.zeros((h, w), np.float32) + 0.55
            cw = max(3.0, w / 34.0)
            for _ in range(int(w * h / (cw * cw) * 1.6)):
                cx, cy = rr.uniform(0, w), rr.uniform(0, h); rad = cw * rr.uniform(0.7, 1.2)
                x0, x1 = int(max(cx - rad, 0)), int(min(cx + rad + 1, w)); y0, y1 = int(max(cy - rad, 0)), int(min(cy + rad + 1, h))
                if x1 <= x0 or y1 <= y0:
                    continue
                X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
                d = np.hypot(X - cx, Y - cy) / rad
                val = np.clip(1.05 - d, 0, 1) ** 0.6 * (1 + 0.35 * (Y - cy) / rad)
                sub = cur[y0:y1, x0:x1]
                np.maximum(sub, val, out=sub)
            strands = strands * (0.45 + 0.75 * cur)
        out = hc[None, None] * strands[..., None]
        g = hs.get('grey', 0.0)
        if hs.get('powder'):
            pc = C(0.86, 0.85, 0.82)
            out = pc[None, None] * (0.85 + 0.15 * s1 * clump)[..., None]
        elif g:
            wh = (stretched(seed + 9, 0.8) > 1 - g * 0.85).astype(np.float32)
            grey = C(0.78, 0.77, 0.74)[None, None] * (0.75 + 0.35 * s1)[..., None]
            mix = np.clip(0.35 * g + 0.65 * wh, 0, 1)[..., None]
            out = out * (1 - mix) + grey * mix
        return np.clip(out, 0, 1)
    if kind in ('ribbon', 'stock'):
        c = C(0.02, 0.02, 0.022)
        return c[None, None] * (0.9 + 0.3 * np.sin(V * 30 + nz * 3) ** 2)[..., None]
    if kind == 'lapel':
        c = C(*spec['coat'].get('lapel_color', spec['coat']['color']))
        f = 0.95 + 0.1 * nz + 0.03 * (fine - 0.5)
        out = c[None, None] * f[..., None]
        out[(U < 0.06) | (U > 0.94)] *= 0.7      # edges
        out[np.abs(U - 0.9) < 0.012] *= 0.8      # stitching
        return out
    if kind == 'cuffc':
        c = C(*spec['coat']['cuff_color'])
        return c[None, None] * (0.9 + 0.12 * nz)[..., None]
    if kind == 'sash':
        stripe = (np.floor(V * 9).astype(int) % 3 == 0)
        out = np.where(stripe[..., None], C(0.05, 0.04, 0.03)[None, None], C(0.86, 0.66, 0.24)[None, None])
        return out * (0.85 + 0.25 * nz)[..., None]
    if kind == 'band':
        d = spec['dress']; c = C(*d.get('band', d['color']))
        return c[None, None] * (0.85 + 0.2 * np.sin(V * math.pi) + 0.05 * nz)[..., None]
    if kind == 'hat':
        c = C(*spec.get('hat_color', (0.03, 0.028, 0.026)))
        sheen = 0.03 * np.sin(U * math.pi * 2) ** 2
        out = c[None, None] * (0.85 + 0.2 * nz)[..., None] + sheen[..., None]
        band = (V > 0.30) & (V < 0.40)
        out[band] = C(0.015, 0.015, 0.015)
        return out
    if kind in ('wood', 'wood_dark', 'brass', 'paper', 'metal', 'leather', 'drumhead', 'ivory', 'ebony', 'gold', 'skin', 'veneer', 'chair',
                'vtop', 'boxwood', 'maple', 'copper'):
        return paint_material(kind, U, V, nz, fine, seed)
    if col is not None:
        return C(*col)[None, None] * (0.9 + 0.1 * nz)[..., None]
    return C(0.5, 0.5, 0.5)[None, None] * np.ones((h, w, 1), np.float32)


def _streak(U, c=0.3, w=0.07):
    """A baked highlight running along a turned or swept part (u goes round it)."""
    d = np.abs(((U - c + 0.5) % 1.0) - 0.5)
    return np.exp(-(d / w) ** 2)


def _fhole(Un, V, side):
    """Distance-ish mask of one f-hole in the normalised top plate (u 0..1 across the local width, v along)."""
    s = (Un - 0.5) * 2 * side          # -1..1 across, positive on this side
    m = np.zeros_like(Un, bool)
    # stem: an S from the upper eye (s 0.36, v 0.535) to the lower eye (s 0.56, v 0.38)
    t = np.clip((0.535 - V) / 0.155, 0, 1)
    sc = 0.36 + 0.2 * t + 0.035 * np.sin(t * 2 * math.pi)
    stem = (V > 0.375) & (V < 0.54) & (np.abs(s - sc) < 0.022 + 0.01 * np.sin(t * math.pi))
    eye1 = (s - 0.355) ** 2 / 0.035 ** 2 + (V - 0.535) ** 2 / 0.011 ** 2 < 1
    eye2 = (s - 0.57) ** 2 / 0.045 ** 2 + (V - 0.378) ** 2 / 0.014 ** 2 < 1
    notch = (np.abs(V - 0.455) < 0.003) & (np.abs(s - sc) < 0.06)
    return stem | eye1 | eye2 | notch


def paint_material(kind, U, V, nz, fine, seed):
    if kind == 'chair':
        g = 0.85 + 0.15 * np.sin(V * 160 + nz * 8) * 0.5 + 0.1 * nz
        return C(0.4, 0.22, 0.1)[None, None] * g[..., None]
    if kind == 'wood':
        # flamed maple under an orange-brown varnish: flames run across the back, the varnish pools darker at the edge
        flame = 0.5 + 0.5 * np.sin(V * 90 + np.sin(U * 9) * 2.2 + nz * 4)
        g = 0.78 + 0.22 * flame ** 3 + 0.08 * (nz - 0.5)
        edge = 1 - 0.25 * (np.abs(U - 0.5) * 2) ** 6
        return np.clip(C(0.5, 0.22, 0.07)[None, None] * (g * edge)[..., None], 0, 1)
    if kind == 'vtop':
        # spruce top: straight fine grain, varnish golden brown, darker toward the edges, black purfling, f-holes
        grain = 0.9 + 0.1 * np.sin(U * 260 + nz * 3) ** 8 * -1 + 0.04 * fine
        edge = 1 - 0.35 * PT.smoothstep(0.55, 1.0, np.abs(U - 0.5) * 2)
        wear = 1 + 0.12 * np.exp(-(((U - 0.62) / 0.12) ** 2 + ((V - 0.3) / 0.12) ** 2))
        out = C(0.6, 0.3, 0.09)[None, None] * (grain * edge * wear)[..., None]
        purf = (np.abs(np.abs(U - 0.5) * 2 - 0.93) < 0.012) & (V > 0.02) & (V < 0.985)
        out[purf] = C(0.04, 0.025, 0.02)
        fh = _fhole(U, V, 1) | _fhole(U, V, -1)
        out[fh] = C(0.02, 0.012, 0.008)
        return np.clip(out, 0, 1)
    if kind == 'wood_dark':
        g = 0.85 + 0.15 * np.sin(V * 120 + nz * 6) * 0.5 + 0.1 * nz
        return C(0.2, 0.1, 0.05)[None, None] * (g * (0.85 + 0.35 * _streak(U, 0.25, 0.1)))[..., None]
    if kind == 'boxwood':
        # pale yellow boxwood, often stained; a soft highlight along the bore
        g = 0.88 + 0.12 * np.sin(V * 70 + nz * 5) * 0.5 + 0.08 * nz
        return np.clip(C(0.72, 0.5, 0.24)[None, None] * (g * (0.78 + 0.4 * _streak(U, 0.3, 0.12)))[..., None], 0, 1)
    if kind == 'maple':
        g = 0.88 + 0.1 * np.sin(V * 60 + nz * 4) + 0.06 * nz
        return np.clip(C(0.7, 0.52, 0.3)[None, None] * g[..., None], 0, 1)
    if kind == 'copper':
        g = 0.75 + 0.2 * nz + 0.55 * _streak(U, 0.3, 0.05) - 0.2 * _streak(U, 0.8, 0.15)
        return np.clip(C(0.62, 0.32, 0.16)[None, None] * g[..., None] + 0.08 * _streak(U, 0.3, 0.025)[..., None], 0, 1)
    if kind == 'veneer':
        # flame mahogany veneer of a Viennese case
        g = 0.8 + 0.2 * np.sin(V * 40 + np.sin(U * 12) * 3 + nz * 5) ** 2
        return C(0.42, 0.17, 0.08)[None, None] * g[..., None]
    if kind == 'brass':
        # polished brass under candles: dark body, a bright streak and a softer second one round each tube
        g = 0.55 + 0.15 * nz + 0.75 * _streak(U, 0.28, 0.05) + 0.25 * _streak(U, 0.62, 0.08) - 0.15 * _streak(U, 0.85, 0.1)
        out = C(0.76, 0.55, 0.22)[None, None] * g[..., None] + 0.12 * _streak(U, 0.28, 0.02)[..., None]
        return np.clip(out, 0, 1)
    if kind == 'gold':
        return np.clip(C(0.85, 0.68, 0.3)[None, None] * (0.75 + 0.25 * nz + 0.4 * _streak(U, 0.3, 0.06))[..., None], 0, 1)
    if kind == 'metal':
        return C(0.5, 0.49, 0.46)[None, None] * (0.75 + 0.15 * nz + 0.5 * _streak(U, 0.3, 0.06))[..., None]
    if kind == 'paper':
        out = C(0.86, 0.82, 0.7)[None, None] * (0.95 + 0.06 * nz)[..., None]
        staff = ((V * 24) % 1.0) < 0.05
        notes = (PT.noise2(*V.shape, 2, seed=seed + 3, octaves=1) > 0.72) & (((V * 24) % 1.0) < 0.35)
        out[staff] *= 0.55
        out[notes] *= 0.35
        return out
    if kind == 'leather':
        return C(0.18, 0.1, 0.06)[None, None] * (0.85 + 0.2 * nz)[..., None]
    if kind == 'drumhead':
        return C(0.84, 0.77, 0.62)[None, None] * (0.88 + 0.12 * nz + 0.05 * fine)[..., None]
    if kind == 'ivory':
        out = C(0.88, 0.83, 0.68)[None, None] * (0.92 + 0.05 * nz + 0.12 * _streak(U, 0.3, 0.1))[..., None]
        return np.clip(out, 0, 1)
    if kind == 'ebony':
        return C(0.045, 0.035, 0.03)[None, None] * (0.9 + 0.2 * nz + 1.2 * _streak(U, 0.3, 0.06))[..., None]
    if kind == 'skin':
        return C(0.85, 0.66, 0.55)[None, None] * (0.95 + 0.05 * nz)[..., None]
    return C(0.5, 0.5, 0.5)[None, None] * np.ones(U.shape + (1,), np.float32)


def paint_tile(fig, S=512):
    """Returns an (S,S,3) sRGB tile."""
    tile = np.zeros((S, S, 3), np.float32) + 0.2
    for fn in (paint_head_rect, paint_body_rect):
        rp, img, m = fn(fig, S)
        img, _ = PT.dilate(img, m, 3)
        tile[rp[1]:rp[3], rp[0]:rp[2]] = img
    for i, name in enumerate(fig.swatch_names):
        r = fig.swatches[name]
        x0, y0, x1, y1 = _rect_px(r, S)
        tile[y0:y1, x0:x1] = paint_swatch(name, x1 - x0, y1 - y0, fig.spec, seed=fig.spec.get('seed', 0) * 31 + i)
    return tile
