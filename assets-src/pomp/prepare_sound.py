# Builds apps/pomp/public/sound/*.mp3 from field recordings on freesound.org (HQ previews, fetched into
# assets-src/pomp/raw/sound/fs_<id>.mp3 if missing). Needs ffmpeg with libmp3lame, numpy and scipy.
#
# Sources (https://freesound.org/s/<id>/), author, licence:
#   863058 bassimat, fountain spout into stone basin (Alleghe, Italy)        CC0
#   460553 nickmaysoundmusic, courtyard garden fountain (Bury St Edmunds)    CC0
#   709410 kvgarlic, autumn breeze in leaves                                 CC0
#   706661 37735i6, wind rushing in a golden canopy                          CC0
#   640254 gecop, distant crowd chatter                                      CC0
#   371222 Metzik, medieval market crowd (Visby)                             CC BY 4.0
#   697579 composingatnight, room tone of an old church                      CC0
#   403159 lefthandwinnie, 18th-century horse wagon                          CC BY 4.0
#   631829 Garuda1982, old horse-drawn carriage passing                      CC0
#   328064 GuntherDorksen, old iron wagon on rocky ground                    CC BY 3.0
#   479734 craigsmith, two horses and wagon (vintage library)                CC0
#   438194 craigsmith, horse and wagon (vintage library)                     CC0
#   321571 mondofred, two stonemasons dressing stone (Matosinhos)            CC0
#   841053 Artiom_Constantinov, chisel in a quarry                           CC0
#   350968 YleArkisto, European robin song                                   CC BY 4.0
#   628949 Kimskell, sparrows                                                CC0
#   751139 claraluzia, blackbird alarm calls                                 CC0
#   391336 dobroide, blackbird alarmed                                       CC BY 4.0
#   870777, 870778 MichiJung, jackdaw contact calls                          CC BY 4.0
#   626298 klankbeeld, great tit                                             CC BY 4.0
#   489580 leonseptavaux, rock dove cooing                                   CC BY 4.0
#   705300 felix.blume, donkey braying                                       CC0
#   539505 Garuda1982, donkey braying                                        CC BY 4.0
#   554600 Garuda1982, dog barking in the distance                           CC BY 4.0
#   820267 IENBA, distant dogs                                               CC0
#   546827 Kinoton, leather soles on gritty concrete                         CC0
#   742971 Artninja, leather-soled shoes on hard ground                      CC BY 4.0
#   118985 ragamuffin, leather soles on marble                               CC0
#   637555 kyles, shoes on a stone patio                                     CC0
#   696191 dobroide, large old door (Ermita de Santa Cecilia)                CC BY 4.0
#   652321 Garuda1982, old dungeon door (Rochlitz castle)                    CC BY 4.0
#   191814 Denis Chapon, big wooden door                                     CC0
import os, re, subprocess, tempfile, urllib.request, html
import numpy as np
from scipy.signal import lfilter

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'sound')
OUT = os.path.join(HERE, '..', '..', 'apps', 'pomp', 'public', 'sound')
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


HP = lambda f: f'highpass=f={f},highpass=f={f}'   # 4th-order: rumble, wind and mains hum out
BED, XF = 40.0, 3.0
N = int(BED * SR)

# ---- one-shots (mono) -------------------------------------------------------------------------------------
birds = {
    'robin_1': load(350968, 0.40, 2.75, HP(1500)),
    'robin_2': load(350968, 22.30, 1.85, HP(1500)),
    'sparrows_1': load(628949, 0.00, 2.65, HP(1200)),
    'sparrows_2': load(628949, 2.85, 1.95, HP(1200)),
    'blackbird_1': load(751139, 8.55, 3.60, HP(1200)),
    'blackbird_2': load(391336, 0.50, 2.10, HP(1000)),
    'jackdaw': np.concatenate([load(870777, 0.28, 0.66, HP(400)), np.zeros(int(0.45 * SR), np.float32),
                               load(870778, 0.45, 0.40, HP(400))]),
    'greattit': np.concatenate([load(626298, 0.00, 0.90, HP(1500)), np.zeros(int(0.2 * SR), np.float32)]),
    'dove': load(489580, 1.95, 4.10, HP(150) + ',lowpass=f=2500'),
}
for k, v in birds.items(): birds[k] = fade(v, 0.02, 0.15)
for i, k in enumerate(birds, 1): save(f'ev_bird_{i}', birds[k], -16, 96)

carts = [
    fade(load(403159, 1.0, 5.0, HP(60)), 0.6, 1.2),
    fade(load(403159, 9.0, 5.5, HP(60)), 0.6, 1.2),
    # hooves passing, a tonal hum at 155 Hz filtered out, with an iron-wheeled wagon grinding under them
    fade(load(631829, 8.0, 6.0, HP(240)) + 0.5 * load(328064, 7.0, 6.0, HP(60)), 0.8, 1.2),
    fade(load(479734, 4.0, 6.0, HP(80)), 0.8, 1.2),
    fade(load(438194, 12.0, 6.0, HP(80)), 0.8, 1.2),
]
for i, c in enumerate(carts, 1): save(f'ev_cart_{i}', c, -16, 96)

chisel = [load(321571, 2.30, 4.0, HP(150)), load(321571, 8.00, 4.0, HP(150)), load(321571, 14.0, 4.0, HP(150)),
          load(841053, 0.10, 4.0, HP(150))]
for i, c in enumerate(chisel, 1): save(f'ev_chisel_{i}', fade(c, 0.01, 0.3), None, 96, peak=-1.5)

FAR = 'highpass=f=150,lowpass=f=2800,aecho=0.8:0.6:60|130:0.25|0.15'
donkey = [load(705300, 0.05, 7.4, FAR), load(539505, 4.00, 6.5, FAR)]
for i, c in enumerate(donkey, 1): save(f'ev_donkey_{i}', fade(c, 0.05, 0.8), -16, 96)
dog = [load(554600, 0.10, 2.4, 'highpass=f=300,lowpass=f=4000'), load(554600, 12.70, 3.0, 'highpass=f=300,lowpass=f=4000'),
       load(820267, 0.00, 2.2, 'highpass=f=200,lowpass=f=4000')]
for i, c in enumerate(dog, 1): save(f'ev_dog_{i}', fade(c, 0.01, 0.5), -16, 96)


def step(sid, onset, dur, hp):
    return fade(load(sid, max(0, onset - 0.015), dur, HP(hp)), 0.004, dur * 0.4)


stone = [step(546827, t, 0.42, 120) for t in (0.69, 1.57, 2.62, 4.60)] + [step(742971, t, 0.42, 120) for t in (0.67, 3.22)]
for i, c in enumerate(stone, 1): save(f'step_stone_{i}', c, None, 96, peak=-3)
tile = [step(118985, t, 0.55, 120) for t in (3.95, 5.10, 5.71)] + [step(637555, t, 0.45, 160) for t in (0.41, 0.94, 2.43)]
for i, c in enumerate(tile, 1): save(f'step_tile_{i}', c, None, 96, peak=-3)

doors = [fade(load(696191, 1.5, 6.0, HP(50)), 0.05, 1.5),
         fade(load(652321, 3.5, 6.0, HP(60)), 0.05, 1.0),
         fade(load(191814, 12.8, 2.6, HP(90)), 0.05, 0.8)]
for i, c in enumerate(doors, 1): save(f'ev_door_{i}', c, -16, 96)

# ---- beds (stereo, seamless loops) ---------------------------------------------------------------------------
L = BED + XF
fountain = loop(load(863058, 0.5, L, HP(120)), BED, XF)
save('bed_fountain', stereo(fountain), -20, 128)

breeze = loop(load(709410, 90.0, L, HP(300)), BED, XF)
canopy = fade(load(706661, 0.0, 15.5, HP(300)), 3.0, 4.0)
breeze[int(12 * SR):int(12 * SR) + len(canopy)] += 0.7 * canopy


def soften(x, cut=4500):
    """A gentle distance roll-off for birds heard across the town (one-pole low-pass)."""
    a = np.exp(-2 * np.pi * cut / SR)
    return lfilter([1 - a], [1, -a], x).astype(np.float32)


garden = stereo(loop(load(460553, 1.0, L, HP(100)), BED, XF))
garden += 0.35 * stereo(breeze)
for k, t, g, p in [('robin_1', 5.0, -11, -0.5), ('sparrows_1', 13.0, -14, 0.6), ('blackbird_2', 21.0, -13, -0.2),
                   ('greattit', 28.5, -14, 0.4), ('robin_2', 33.5, -12, 0.7)]:
    place(garden, birds[k], t, g, p)
save('bed_garden', garden, -20, 128)

air = stereo(breeze)
for k, t, g, p in [('jackdaw', 4.0, -22, 0.6), ('sparrows_2', 11.0, -26, -0.6), ('dove', 18.0, -24, 0.3),
                   ('robin_2', 27.0, -26, -0.4), ('jackdaw', 33.0, -24, -0.7)]:
    place(air, soften(birds[k]), t, g, p)
save('bed_air', air, -20, 128)

# Several crowds laid over each other and pushed back across a square, so that no single voice can be followed.
SMEAR = 'equalizer=f=90:t=q:w=8:g=-24,lowpass=f=1600,lowpass=f=1600,aecho=0.8:0.7:45|90|140:0.3|0.2|0.12'
crowd = (loop(load(640254, 10.0, L, HP(200) + ',' + SMEAR), BED, XF)
         + 0.8 * loop(load(371222, 340.0, L, HP(160) + ',' + SMEAR), BED, XF)
         + 0.6 * loop(load(371222, 420.0, L, HP(160) + ',' + SMEAR), BED, XF))
save('bed_crowd', stereo(crowd), -20, 128)

room = loop(load(697579, 1.0, L, HP(70) + ',equalizer=f=58.5:t=q:w=8:g=-18'), BED, XF)
street = loop(load(640254, 60.0, L, HP(200) + ',lowpass=f=380,lowpass=f=380'), BED, XF)
room_s = stereo(room) + db(-6) * np.stack([street, np.roll(street, N // 3)]) * (np.abs(room).std() / (np.abs(street).std() + 1e-9))
save('bed_inside', room_s, -20, 128)
