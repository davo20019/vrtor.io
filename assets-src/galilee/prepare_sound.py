# Builds apps/galilee/public/sound/*.mp3 from field recordings on freesound.org (HQ previews, fetched into
# assets-src/galilee/raw/sound/fs_<id>.mp3 if missing; not committed). Needs ffmpeg with libmp3lame, numpy, scipy.
# Run: uv run --with numpy --with scipy assets-src/galilee/prepare_sound.py
#
# Sources (https://freesound.org/s/<id>/), author, licence; credited in apps/galilee/public/CREDITS.md:
#   361112 YleArkisto, a wooden rowing boat lying still on a lake (Finland, 1987)      CC BY 4.0
#   743820 iainmccurdy, lake frogs and insects on an evening in Crete                  CC BY 4.0
#   835313 George_Papargyris, gentle waves moving small pebbles                         CC BY 4.0
#   253162 YleArkisto, rowing a wooden boat on a lake                                   CC BY 4.0
#   415052 urbanson4, a wooden dhow working at sea off Lamu                             CC0
#   645974 iainmccurdy, a sail flopping in a light wind                                 CC BY 4.0
#   169883 kvgarlic, gusts of about 40 mph at a small lake's edge                       CC0
#   136287 juskiddink, storm wind                                                       CC BY 4.0
#   509322 AugustSandberg, a kayak in rough water, waves on the hull                    CC0
#   450248 kyles, below deck on a wooden ship in rough seas                             CC0
#   426075 chris_dagorne, big waves thumping a timber groyne                            CC0
#   669386 billcutbill, bailing a boat (Bill's Amazonas Sound Library, by Bill Cutbill) CC BY 4.0
# No thunder or rain: the Gospels name only wind and waves (storm.md).
import os, re, subprocess, tempfile, urllib.request, html
import numpy as np
from scipy.signal import lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'sound')
OUT = os.path.join(HERE, '..', '..', 'apps', 'galilee', 'public', 'sound')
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


def duration(sid):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', fetch(sid)], capture_output=True, text=True)
    return float(r.stdout.strip())


def steady(sid, length, af=None, skip=2.0):
    """The stretch of `length` s whose loudness varies least (no one-off knocks or voices standing out)."""
    d = duration(sid)
    x = load(sid, 0, d, af)
    w = int(SR * 1.0); n = len(x) // w
    r = np.array([np.sqrt(np.mean(x[i * w:(i + 1) * w] ** 2)) + 1e-9 for i in range(n)])
    k = int(np.ceil(length))
    best, at = 1e9, skip
    for s in range(int(skip), max(int(skip) + 1, n - k - 1)):
        seg = 20 * np.log10(r[s:s + k])
        score = seg.std() + 0.15 * (seg.max() - seg.min())
        if score < best: best, at = score, s
    return x[int(at * SR):int(at * SR) + int(length * SR)]


def peaks(sid, count, dur, af=None, pre=0.15, gap=2.0):
    """The `count` loudest moments, `dur` s each: single hits, splashes, throws."""
    d = duration(sid)
    x = load(sid, 0, d, af)
    w = int(SR * 0.05); env = np.array([np.sqrt(np.mean(x[i:i + w] ** 2)) for i in range(0, len(x) - w, w)])
    out, used = [], []
    for i in np.argsort(env)[::-1]:
        t = i * 0.05
        if any(abs(t - u) < gap for u in used) or t < pre or t + dur > d: continue
        used.append(t); out.append(fade(x[int((t - pre) * SR):int((t - pre + dur) * SR)], 0.01, dur * 0.4))
        if len(out) == count: break
    return out


beds = {
    'calm': (361112, HP(80), -20),
    'oars': (253162, HP(90), -20),
    'creak': (415052, HP(120), -20),
    'sail': (645974, HP(90), -20),
    'rough': (509322, HP(60), -20),
    'slosh': (450248, HP(70), -20),
}
for name, (sid, af, target) in beds.items():
    y = loop(steady(sid, L, af), BED, XF)
    save(f'bed_{name}', stereo(y), target, 112)

wind = loop(steady(169883, L, HP(40)), BED, XF) + 0.7 * loop(steady(136287, L, HP(40)), BED, XF)
save('bed_wind', stereo(wind), -20, 112)

shore = loop(steady(743820, L, HP(150)), BED, XF) + 0.8 * loop(load(835313, 2.0, min(L, duration(835313) - 2.5), HP(100)) if duration(835313) - 2.5 >= L else np.concatenate([load(835313, 2.0, duration(835313) - 2.5, HP(100))] * 2)[:int(L * SR)], BED, XF)
save('bed_shore', stereo(shore), -20, 112)

for i, c in enumerate(peaks(426075, 5, 2.4, HP(60)), 1): save(f'ev_hit_{i}', c, -14, 96)
for i, c in enumerate(peaks(669386, 4, 1.3, HP(120), gap=1.5), 1): save(f'ev_bail_{i}', c, -16, 96)
