# Builds apps/teno/public/sound/*.mp3 from recordings on freesound.org (HQ previews, fetched into
# assets-src/teno/raw/sound/fs_<id>.mp3 if missing). Needs ffmpeg with libmp3lame, numpy and scipy.
#
# What was heard on the causeway, by the record: the crowds (Díaz, ch. 88), the horses and their bells, the
# Spaniards' armour and the Tlaxcalans' march (Sahagún, Book 12, ch. 15), the canoes all over the lake, water birds,
# and from Tlatelolco's temple the market's murmur "more than a league off" (Díaz, ch. 92). No music or conch: none is
# recorded for that morning.
#
# Sources (https://freesound.org/s/<id>/), author, licence:
#   614299 TheFlyFishingFilmmaker, gentle waves on a lake                   CC0
#   67884  Benboncan, lake waves                                           CC BY 4.0
#   640254 gecop, crowd murmur                                             CC0
#   746444 imagefilm.berlin, mumbling crowd                                CC BY 4.0
#   623802 fredrummer, great-tailed grackles (Ixtapa, Mexico)              CC0
#   416038 Kinoton, ducks and geese at a lake                              CC0
#   27816  dobroide, wind                                                  CC BY 4.0
#   249707 brunoboselli, paddles on calm water                             CC0
#   437103 craigsmith, a horse walking                                     CC0
#   369538 YleArkisto, two horses passing at a walk                        CC BY 4.0
#   233345 Ornery, horses                                                  CC0
#   511503 fabian13cz, a man in armour walking                             CC0
#   480453 craigsmith, indistinct walking                                  CC0
#   54545  Heigh-hoo, distant dog                                          CC0
import os, re, subprocess, tempfile, urllib.request, html
import numpy as np
from scipy.signal import lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'sound')
OUT = os.path.join(HERE, '..', '..', 'apps', 'teno', 'public', 'sound')
SR = 44100
TMP = tempfile.mkdtemp()


def fetch(sid):
    path = os.path.join(RAW, f'fs_{sid}.mp3')
    if not os.path.exists(path):
        os.makedirs(RAW, exist_ok=True)
        get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        page = get(f'https://freesound.org/s/{sid}/').decode('utf8', 'replace')
        url = html.unescape(re.search(r'data-mp3="([^"]+)"', page)[1]).replace('-lq.mp3', '-hq.mp3')
        open(path, 'wb').write(get(url))
    return path


def load(sid, start, dur, af=None):
    """Mono float32 at SR from a raw recording, `af` an ffmpeg filter chain."""
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(dur), '-i', fetch(sid)]
    if af: cmd += ['-af', af]
    cmd += ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()
    return x


def fade(x, fi=0.005, fo=0.05):
    x = x.copy(); a, b = int(fi * SR), int(fo * SR)
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b: x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def loop(x, secs, xf=3.0):
    """Seamless loop of `secs`: the tail after `secs` is cross-faded (equal power) into the head."""
    n, k = int(secs * SR), int(xf * SR)
    assert len(x) >= n + k, (len(x) / SR, secs + xf)
    y = x[:n].copy(); t = np.linspace(0, np.pi / 2, k)
    y[:k] = x[:k] * np.sin(t) + x[n:n + k] * np.cos(t)
    return y


def db(g): return 10 ** (g / 20)


def place(bed, clip, t, gain_db=0.0, pan=0.0):
    """Add a mono clip into a stereo bed (2, n) at t seconds, equal-power pan."""
    i = int(t * SR); c = clip[:bed.shape[1] - i] * db(gain_db); a = (pan + 1) * np.pi / 4
    bed[0, i:i + len(c)] += c * np.cos(a); bed[1, i:i + len(c)] += c * np.sin(a)


def stereo(y):
    """Two decorrelated channels from one seamless loop: the right one starts half way round."""
    return np.stack([y, np.roll(y, len(y) // 2)])


def lufs(x):
    p = os.path.join(TMP, 'm.wav'); write_wav(p, np.concatenate([np.atleast_2d(x), np.zeros((np.atleast_2d(x).shape[0], SR))], 1))
    r = subprocess.run(['ffmpeg', '-nostats', '-i', p, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1])


def write_wav(path, x):
    x = np.atleast_2d(x)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'pcm_f32le', path],
                   input=np.ascontiguousarray(x.T, np.float32).tobytes(), check=True)


def load_wav(p, ch):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ar', str(SR), '-ac', str(ch), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, ch).T.copy()


def save(name, x, target, kbps, peak=None):
    """Loudness-normalised to `target` LUFS; or, for short percussive sounds, to a `peak` in dBFS."""
    x = np.atleast_2d(x)
    x = x * (db(peak) / np.abs(x).max() if peak else db(target - lufs(x)))
    p = os.path.join(TMP, name + '.wav'); write_wav(p, x)
    if np.abs(x).max() > db(-1.5):                 # peaks held under -1.5 dBFS by a fast limiter, not by turning down
        q = os.path.join(TMP, name + '_l.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-af', 'alimiter=limit=0.84:attack=2:release=60:level=false:latency=true', '-c:a', 'pcm_f32le', q], check=True)
        x = load_wav(q, x.shape[0]); p = q
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                    os.path.join(OUT, name + '.mp3')], check=True)
    print(f'{name}.mp3 {x.shape[1] / SR:5.2f}s {lufs(x):6.1f} LUFS peak {20 * np.log10(np.abs(x).max()):5.1f} dB')



HP = lambda f: f'highpass=f={f},highpass=f={f}'
BED, XF = 40.0, 3.0
L = BED + XF


def soften(x, cut=4500):
    a = np.exp(-2 * np.pi * cut / SR)
    return lfilter([1 - a], [1, -a], x).astype(np.float32)


def onsets(x, n, dur, gap=0.6):
    """The `n` loudest moments of x, at least `gap` s apart, as start times (s) for clips of `dur` s."""
    w = int(0.02 * SR)
    e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same'))
    out = []
    order = np.argsort(e)[::-1]
    for i in order:
        t = i / SR
        if t < 0.1 or t + dur > len(x) / SR: continue
        if all(abs(t - o) > max(gap, dur) for o in out): out.append(t)
        if len(out) == n: break
    return sorted(max(0, t - 0.08) for t in out)


def clips(sid, start, length, n, dur, af, gap=0.6):
    x = load(sid, start, length, af)
    return [fade(x[int(t * SR):int((t + dur) * SR)], 0.01, dur * 0.4) for t in onsets(x, n, dur, gap)]


# ---- one-shots ----------------------------------------------------------------------------------------------
for i, c in enumerate(clips(249707, 0, 38, 4, 1.6, HP(120)), 1): save(f'ev_paddle_{i}', c, -18, 96)
for i, c in enumerate(clips(233345, 0, 36, 3, 2.2, HP(150), 3.0), 1): save(f'ev_horse_{i}', c, -16, 96)
for i, c in enumerate(clips(54545, 0, 10, 2, 1.6, 'highpass=f=250,lowpass=f=3500', 2.0), 1): save(f'ev_dog_{i}', c, -18, 96)
steps = clips(480453, 0, 35, 6, 0.38, HP(120), 0.45)
for i, c in enumerate(steps, 1): save(f'step_{i}', c, None, 96, peak=-3)
grackle = clips(623802, 0, 30, 4, 2.4, HP(900), 2.5)
for i, c in enumerate(grackle, 1): save(f'ev_grackle_{i}', soften(c, 6000), -17, 96)

# ---- beds (stereo, seamless loops) ---------------------------------------------------------------------------
lake = loop(load(614299, 20.0, L, HP(80)), BED, XF)
lake2 = loop(load(67884, 5.0, L, HP(80)), BED, XF)
wind = loop(load(27816, 20.0, L, HP(200)), BED, XF)
birds = loop(load(416038, 30.0, L, HP(250)), BED, XF)
bed = stereo(lake) + 0.6 * np.stack([lake2, np.roll(lake2, len(lake2) // 3)]) + 0.35 * stereo(wind) + 0.25 * stereo(soften(birds, 5000))
save('bed_lake', bed, -20, 128)

# Crowds laid over each other and pushed back, so that no voice can be followed or understood.
FARC = 'highpass=f=180,lowpass=f=2600'
c1 = loop(load(640254, 10.0, L, FARC), BED, XF)
c2 = loop(load(746444, 20.0, L, FARC), BED, XF)
c3 = loop(load(746444, 0.0, L, FARC), BED, XF)
crowd = np.stack([c1 + 0.8 * c2, np.roll(c1, len(c1) // 2) + 0.8 * c3])
save('bed_crowd', crowd, -20, 128)
# The same, much further off: the market heard from the temple top.
save('bed_market', np.stack([soften(c1 + c2, 1200), soften(np.roll(c1, len(c1) // 3) + c3, 1200)]), -20, 96)

# The column on the march: feet, armour and horses at a walk.
feet = loop(load(480453, 0.0, 35.0, HP(100)), 32.0, XF)
armour = loop(load(511503, 2.0, 35.0, HP(120)), 32.0, XF)
hooves = loop(load(437103, 10.0, 35.0, HP(100)), 32.0, XF)
hooves2 = loop(load(369538, 30.0, 35.0, HP(100)), 32.0, XF)
march = np.stack([feet + 0.6 * armour + 0.5 * hooves, np.roll(feet, len(feet) // 2) + 0.6 * np.roll(armour, len(armour) // 3) + 0.5 * hooves2])
save('bed_march', march, -20, 128)
