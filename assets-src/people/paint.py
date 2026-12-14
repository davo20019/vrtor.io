"""Textures: undyed and dyed wool woven the way the finds are (tunics woven sideways, so the weft and its colour bands,
the clavi, run up and down), the mantle's gamma marks, and the small swatches (leather, cord, palm, wood).
All in numpy; sizes in metres of real cloth, so the stripes are true to size."""
import numpy as np
from scipy import ndimage
from colour import to_lab, to_rgb


def noise(shape, sigma, rng, aniso=(1, 1)):
    n = rng.standard_normal(shape)
    n = ndimage.gaussian_filter(n, (sigma * aniso[0], sigma * aniso[1]), mode='wrap')
    return n / (n.std() + 1e-9)


def wool(h, w, colour, rng, mm_per_px=3.0, streak_axis=0, dust=0.0, linen=False):
    """An (h, w, 3) float sRGB image of plain wool cloth of this colour. streak_axis: 0 = yarn streaks run along rows
    (axis 0 is the weft), 1 = along columns."""
    lab = np.ones((h, w, 3)) * to_lab(np.array(colour, float))
    # Broad unevenness of the dye or the fleece, then the yarn: thicker and thinner picks make faint streaks.
    broad = noise((h, w), 60 / mm_per_px, rng)
    a = (1, 14) if streak_axis == 1 else (14, 1)
    yarn = noise((h, w), 1.6, rng, a)
    fine = noise((h, w), 0.7, rng)
    lab[..., 0] += 2.2 * broad + (1.6 if not linen else 1.0) * yarn + 0.8 * fine
    lab[..., 1] += 0.5 * broad
    lab[..., 2] += 0.9 * broad
    # Slubs: a few thicker bits of yarn, a little lighter.
    slub = (rng.random((h, w)) > 0.9985).astype(float)
    slub = ndimage.gaussian_filter(slub, (0.8, 3) if streak_axis == 1 else (3, 0.8)) * 25
    lab[..., 0] += np.clip(slub, 0, 3)
    return lab


def dusty(lab, rows_from_bottom, strength=6.0, axis=0):
    """Road dust and wear towards the hem: lighter, browner, less clean."""
    h = lab.shape[axis]
    t = np.clip(1 - np.arange(h) / max(rows_from_bottom, 1), 0, 1) ** 1.6
    t = t[:, None] if axis == 0 else t[None, :]
    lab[..., 0] += -strength * 0.6 * t
    lab[..., 2] += strength * 0.5 * t
    lab[..., 1] += strength * 0.15 * t
    return lab


def band(lab, mask, colour, rng, soft=0.8):
    """Paints a woven-in colour band (mask 0..1) keeping the yarn texture."""
    m = ndimage.gaussian_filter(mask.astype(float), soft)[..., None]
    tgt = to_lab(np.array(colour, float))
    L0 = lab[..., 0:1].mean()
    paint = np.concatenate([tgt[0] + (lab[..., 0:1] - L0) * 0.9, np.broadcast_to(tgt[1:], lab.shape[:2] + (2,))], -1)
    paint[..., 1:] += noise(lab.shape[:2], 3, rng)[..., None] * 0.6
    return lab * (1 - m) + paint * m


def rgb(lab):
    return np.clip(to_rgb(lab), 0, 255).astype(np.uint8)


def tunic_panel(h, w, width_m, length_m, colour, clavi, rng, clavus_w=0.025, clavus_x=0.17, dust=True, seamless=False):
    """One panel (front or back) as worn: rows run from the hem (row 0) up to the shoulder; columns across.
    The clavi run the full length either side of the neck."""
    mmpx = 1000 * width_m / w
    lab = wool(h, w, colour, rng, mm_per_px=mmpx, streak_axis=1)
    if clavi is not None:
        x = (np.arange(w) + 0.5) / w * width_m - width_m / 2
        m = np.zeros((h, w))
        for c in (-clavus_x, clavus_x):
            m[:, np.abs(x - c) < clavus_w / 2] = 1
        lab = band(lab, m, clavi, rng)
    if dust:
        lab = dusty(lab, int(h * 0.22 / length_m), 5.0)
    # Hems: the woven edges are a touch denser.
    e = np.zeros((h, w))
    e[:3, :] = 1
    lab[..., 0] -= ndimage.gaussian_filter(e, 1.0) * 4
    return lab


def mantle(h, w, length_m, depth_m, colour, mark, rng, dust=True):
    """The mantle laid flat: columns along its length, rows across its depth (row 0 the upper edge).
    Gamma-shaped marks near the four corners, as on the Cave of Letters and Masada mantles."""
    mmpx = 1000 * length_m / w
    lab = wool(h, w, colour, rng, mm_per_px=mmpx, streak_axis=0)
    if mark is not None:
        m = np.zeros((h, w))
        X = (np.arange(w) + 0.5) / w * length_m
        Y = (np.arange(h) + 0.5) / h * depth_m
        bw, arm_, off = 0.03, 0.14, 0.12
        for cx in (off, length_m - off):
            for cy in (off, depth_m - off):
                sx = 1 if cx < length_m / 2 else -1
                sy = 1 if cy < depth_m / 2 else -1
                # An L: one bar along the length, one across, meeting at the corner nearest the cloth's corner.
                xa = (X - cx) * sx
                ya = (Y - cy) * sy
                bar1 = (xa[None, :] >= 0) & (xa[None, :] <= arm_) & (ya[:, None] >= 0) & (ya[:, None] <= bw)
                bar2 = (xa[None, :] >= 0) & (xa[None, :] <= bw) & (ya[:, None] >= 0) & (ya[:, None] <= arm_)
                m[bar1 | bar2] = 1
        lab = band(lab, m, mark, rng)
    if dust:
        lab = np.flip(dusty(np.flip(lab, 0), int(h * 0.18 / depth_m), 4.0), 0)
    return lab


def leather(h, w, rng, colour=(98, 70, 46)):
    lab = np.ones((h, w, 3)) * to_lab(np.array(colour, float))
    lab[..., 0] += 3 * noise((h, w), 4, rng) + 1.5 * noise((h, w), 1, rng)
    return lab


def flat(h, w, colour, rng, var=2.0):
    lab = np.ones((h, w, 3)) * to_lab(np.array(colour, float))
    lab[..., 0] += var * noise((h, w), 2, rng)
    return lab


def recolour_head(img, mk, skin=None, hair=None, beard=None, eyes=(70, 46, 30), rng=None, veil=None, flatten=False, fair=False):
    """img: (H, W, 3) uint8 head texture; mk: masks from masks.raster (same size). Returns (lab image, skin Lab).
    skin: target cheek colour (sRGB) or None to keep; hair: target hair colour; beard: paint a short beard of this
    colour; eyes: iris colour (brown); veil: recolour a head covering that is part of the head (hijab) to this."""
    rng = rng or np.random.default_rng(1)
    lab = to_lab(img.astype(float))
    cover = mk['cover'] > 0.5
    ch = (mk['cheek'] > 0.5) & cover
    s0 = np.median(lab[ch], 0) if ch.sum() > 50 else np.median(lab[cover], 0)
    # Skin-like pixels: close in colour to the cheeks.
    d = np.sqrt(((lab[..., 1:] - s0[1:]) ** 2).sum(-1) + 0.25 * (lab[..., 0] - s0[0]) ** 2)
    skinlike = np.exp(-(d / 16.0) ** 2) * cover * (1 - mk['eye'])
    if veil is not None:
        # The covering is the bright, low-chroma or saturated cloth far from the skin, off the face.
        far = (d > 22) & cover & (mk['beard'] < 0.1) & (mk['eye'] < 0.1)
        cloth = ndimage.binary_opening(far, iterations=2)
        cloth = ndimage.gaussian_filter(cloth.astype(float), 1.5)
        tgt = to_lab(np.array(veil, float))
        Lm = lab[cloth > 0.5, 0].mean() if (cloth > 0.5).any() else 60
        new = np.concatenate([tgt[0] + (lab[..., 0:1] - Lm) * 0.55, np.broadcast_to(tgt[1:], lab.shape[:2] + (2,))], -1)
        lab = lab * (1 - cloth[..., None]) + new * cloth[..., None]
    if skin is not None:
        t = to_lab(np.array(skin, float))
        lab += (t - s0) * skinlike[..., None]
        s0 = t
    if hair is not None:
        if fair:
            # Fair hair is close to skin in colour: tell it by its yellower, less red tone and the scalp mask.
            hue = (lab[..., 2] - s0[2]) - (lab[..., 1] - s0[1])
            hm = cover * np.clip((hue - 1) / 6, 0, 1) * (1 - mk['eye']) * (1 - 0.9 * mk['beard']) * (1 - 0.8 * mk['cheek'])
            hm = np.maximum(hm, mk['scalp'] * cover * np.clip((hue + 2) / 6, 0, 1))
            core = ndimage.binary_dilation(ndimage.binary_opening(hm > 0.4, iterations=2), iterations=6)
            hm = np.maximum(hm, 0.85 * mk['scalp'] * cover) * ndimage.gaussian_filter(core.astype(float), 2.0)
        else:
            hm = mk['scalp'] * cover * (d > 20) * (1 - skinlike)
        hm = ndimage.gaussian_filter(hm, 1.0)
        tgt = to_lab(np.array(hair, float))
        sel = hm > 0.5
        Lm = lab[sel, 0].mean() if sel.any() else 30
        kL = 0.22 if flatten else 0.7
        if flatten:
            # A woven cap on the avatar becomes close-cropped hair: its pattern goes, short strands come.
            capm = ndimage.gaussian_filter((mk['scalp'] * cover > 0.5).astype(float), 1.0)
            flat_L = lab[..., 0] * 0.3 + Lm * 0.7 + noise(lab.shape[:2], 0.6, rng, (2.5, 0.7)) * 9
            lab[..., 0] = lab[..., 0] * (1 - capm) + flat_L * capm
            hm = np.maximum(hm, capm)
        new = np.concatenate([tgt[0] + (lab[..., 0:1] - Lm) * kL, tgt[1] + (lab[..., 1:2] - lab[sel, 1].mean()) * 0.3,
                              tgt[2] + (lab[..., 2:3] - lab[sel, 2].mean()) * 0.3], -1) if sel.any() else lab
        lab = lab * (1 - hm[..., None]) + new * hm[..., None]
    if beard is not None:
        m = mk['beard'] * cover
        edge = noise(m.shape, 2.0, rng)
        m = np.clip((m - 0.45 + 0.22 * edge) / 0.25, 0, 1)
        m = ndimage.gaussian_filter(m, 0.8)
        tgt = to_lab(np.array(beard, float))
        strands = noise(m.shape, 0.9, rng, (3.0, 0.6)) * 6 + noise(m.shape, 0.5, rng) * 3
        new = np.stack([tgt[0] + strands, tgt[1] + 0 * strands, tgt[2] + 0 * strands], -1)
        a = (0.9 * m)[..., None]
        lab = lab * (1 - a) + new * a
    if eyes is not None:
        em = (mk['eye'] > 0.5) & cover
        iris = em & (lab[..., 0] < 62)
        iris = ndimage.gaussian_filter(iris.astype(float), 0.7)
        tgt = to_lab(np.array(eyes, float))
        new = np.concatenate([tgt[0] + (lab[..., 0:1] - 40) * 0.6, np.broadcast_to(tgt[1:], lab.shape[:2] + (2,))], -1)
        lab = lab * (1 - iris[..., None]) + new * iris[..., None]
    return lab, s0


def recolour_body(img, skin_lab, keep=None, garment_to_skin=False):
    """Body (skin donor) texture to the head's skin colour. Skin pixels are those near the texture's own skin median."""
    lab = to_lab(img.astype(float))
    used = img.max(-1) > 12
    if garment_to_skin:
        # The child donor is mostly shirt and shorts, all under the tunic: the whole body becomes skin, keeping a
        # little of the light and shade.
        L_ = ndimage.gaussian_filter(lab[..., 0], 3.0)
        out = np.empty_like(lab)
        out[..., 0] = skin_lab[0] + (L_ - np.median(L_[used])) * 0.25
        out[..., 1:] = np.asarray(skin_lab, float)[1:]
        return out
    s0 = np.median(lab[used], 0)
    d = np.sqrt(((lab[..., 1:] - s0[1:]) ** 2).sum(-1) + 0.25 * (lab[..., 0] - s0[0]) ** 2)
    w = np.exp(-(d / 22.0) ** 2) * used
    lab += (np.asarray(skin_lab) - s0) * w[..., None]
    sk = w > 0.5
    if sk.sum() > 100:
        lab += (np.asarray(skin_lab) - np.median(lab[sk], 0)) * np.clip(w * 1.5, 0, 1)[..., None]
    # The donor's swimwear: a plain linen loincloth or breast band instead.
    far = ndimage.binary_opening((d > 34) & used, iterations=2)
    far = ndimage.gaussian_filter(far.astype(float), 1.2)
    lin = np.asarray(skin_lab, float) if garment_to_skin else to_lab(np.array((206, 196, 172), float))
    new = np.concatenate([lin[0] + (lab[..., 0:1] - lab[..., 0:1].mean()) * 0.15 + 0 * lab[..., 0:1], np.broadcast_to(lin[1:], lab.shape[:2] + (2,))], -1)
    lab = lab * (1 - far[..., None]) + new * far[..., None]
    return lab


def hair(h, w, rgb, rng):
    """Short dark hair seen close: fine strands, darker roots."""
    base = to_lab(np.array(rgb, float))
    n = noise((h, w), 0.6, rng, (4.0, 0.5)) * 7 + noise((h, w), 2.0, rng) * 3
    return np.stack([base[0] + n, np.full((h, w), base[1]), np.full((h, w), base[2])], -1)
