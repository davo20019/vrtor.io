# Builds apps/jerusalem/public/sound/*.mp3 from field recordings on freesound.org (HQ previews, fetched into
# <raw>/fs_<id>.mp3 if missing). Needs ffmpeg with libmp3lame and numpy.
#   python prepare_sound.py <raw dir>
#
# Sources (https://freesound.org/s/<id>/), author, licence:
#   406381 kyles, crowd murmur outdoors                                CC0
#   253069 JonnyThePonny, crowd walla                                  CC0
#   773571 yiorgis, sheep flock with bells (Greece)                    CC0
#   779917 felix.blume, sheep                                          CC0
#   543501 naturenotesuk, turtle dove                                  CC0
#   489580 leonseptavaux, rock dove cooing                             CC BY 4.0
#   37873 philippe b, night wind                                       CC0
#   853993 fran_marenco, wind in trees at night                        CC0
#   467127 dobroide, crickets at night                                 CC BY 4.0
#   162215 surrey_film, crickets                                       CC0
#   185505 dobroide, dawn chorus                                       CC BY 4.0
#   811375 Sadiquecat, footsteps on stone                              CC0
#   60612 dobroide, footsteps on gravel                                CC BY 4.0
#   246406 felix.blume, donkeys braying                                CC0
#   223368 Sauron974, shofar                                           CC0
import os, re, subprocess, sys, tempfile, urllib.request, html
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw', 'sound')
OUT = os.path.join(HERE, '..', '..', 'apps', 'jerusalem', 'public', 'sound')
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


def dur(sid):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', fetch(sid)], capture_output=True, text=True)
    return float(r.stdout.strip())


def load(sid, start=0, length=None, af=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start)] + (['-t', str(length)] if length else []) + ['-i', fetch(sid)]
    if af: cmd += ['-af', af]
    cmd += ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()


def loop(x, secs, xf=3.0):
    """A seamless loop: the tail after `secs` cross-faded (equal power) into the head."""
    n, k = int(secs * SR), int(xf * SR)
    if len(x) < n + k:
        secs = (len(x) - k) / SR; n = int(secs * SR)
    y = x[:n].copy(); t = np.linspace(0, np.pi / 2, k)
    y[:k] = x[:k] * np.sin(t) + x[n:n + k] * np.cos(t)
    return y


def fade(x, fi=0.01, fo=0.08):
    x = x.copy(); a, b = int(fi * SR), int(fo * SR)
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b: x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def save(name, x, lufs=-20, stereo=False, kbps=96):
    x = np.atleast_2d(x)
    if stereo and x.shape[0] == 1: x = np.stack([x[0], np.roll(x[0], x.shape[1] // 2)])
    raw = os.path.join(TMP, name + '.f32')
    open(raw, 'wb').write(np.ascontiguousarray(x.T, np.float32).tobytes())
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', raw,
                    '-af', f'loudnorm=I={lufs}:TP=-2:LRA=11', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', os.path.join(OUT, name + '.mp3')], check=True)


def mix(*parts):
    n = max(len(p) for p, _ in parts)
    y = np.zeros(n, np.float32)
    for p, g in parts: y += np.tile(p, int(np.ceil(n / len(p))))[:n] * 10 ** (g / 20)
    return y


def clips(sid, n, length, gap=0.5, start=0.0, af=None):
    """`n` clips of about `length` s from a recording, picked at its loudest moments, apart from each other."""
    x = load(sid, 0, 240, af=af)
    win = int(0.05 * SR); e = np.convolve(x ** 2, np.ones(win) / win, 'same')
    out, used = [], np.zeros(len(x), bool)
    order = np.argsort(e)[::-1]
    L = int(length * SR)
    for i in order:
        a = max(int(start * SR), i - L // 4)
        if a + L > len(x) or used[a:a + L].any(): continue
        out.append(fade(x[a:a + L])); used[max(0, a - int(gap * SR)):a + L + int(gap * SR)] = True
        if len(out) == n: break
    return out


def main():
    # Beds, each a 40 s loop.
    L = lambda sid, af=None: load(sid, 0, 46, af)
    crowd = loop(mix((L(406381), 0), (L(253069, af='highpass=f=180'), -6)), 40)
    save('bed_crowd', crowd, stereo=True)
    save('bed_flock', loop(mix((L(773571), 0), (L(779917), -3)), 40), stereo=True)
    save('bed_wind', loop(mix((L(853993), 0), (L(37873, af='lowpass=f=2500'), -5)), 40), stereo=True)
    save('bed_night', loop(mix((L(467127), 0), (L(162215), -4)), 40), stereo=True)
    save('bed_dawn', loop(L(185505), 40), stereo=True)
    # Single sounds.
    for k, c in enumerate(clips(543501, 3, 4.0), 1): save(f'ev_turtledove_{k}', c, lufs=-22)
    for k, c in enumerate(clips(489580, 3, 3.5), 1): save(f'ev_dove_{k}', c, lufs=-22)
    for k, c in enumerate(clips(246406, 2, 3.5), 1): save(f'ev_donkey_{k}', c, lufs=-20)
    for k, c in enumerate(clips(223368, 1, min(6.0, dur(223368) - 0.2)), 1): save(f'ev_shofar_{k}', c, lufs=-20)
    for k, c in enumerate(clips(811375, 6, 0.45, gap=0.1), 1): save(f'step_stone_{k}', c, lufs=-24, kbps=64)
    for k, c in enumerate(clips(60612, 6, 0.45, gap=0.1), 1): save(f'step_earth_{k}', c, lufs=-24, kbps=64)


if __name__ == '__main__':
    main()
