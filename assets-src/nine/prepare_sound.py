# Builds apps/nine/public/sound/ for /nine, the premiere of Beethoven's Ninth (Vienna, 7 May 1824).
# Inputs are fetched into assets-src/nine/raw/sound/ if missing. Needs ffmpeg with libmp3lame, numpy and scipy.
#   python3 -I prepare_sound.py            everything
#   python3 -I prepare_sound.py ninth      only the symphony (ninth-1..4.mp3, ninth-envelope.json)
#   python3 -I prepare_sound.py house      only the audience sounds
#
# THE SYMPHONY
#   Beethoven, Symphony No. 9 in D minor, op. 125. Neues Symphonie-Orchester, Berlin, conducted by Bruno
#   Seidler-Winkler; Ethel Hansa (soprano), Eleanor Schlosshauer (contralto), Eugen Transky (tenor), Albert
#   Fischer (bass); chorus of the Berlin Staatskapelle. Deutsche Grammophon, recorded about 1922-23 in Berlin,
#   issued December 1923 as Grammophon 69607-69613 (14 sides). Public domain in the US (published 1923; US PD
#   since 1 January 2024) and in the EU (50-year phonogram term expired in 1974).
#   Transfer: Internet Archive item 69607-13-beethoven-9-s-w-iv, "The Shellackophile's Vintage Recordings"
#   https://archive.org/details/69607-13-beethoven-9-s-w-iv
#   files "69607-13 Beethoven 9 S-W (i).flac" .. "(iv).flac"; (ii) is the transferrer's version with the
#   Scherzo da capo restored (a copy of side 4 pasted in; the 1923 set cut it to twelve notes).
#   Processing here: left channel (the two channels are bit-identical), 40 Hz high-pass, the few remaining
#   ticks softened, mild spectral hiss reduction (at most 10 dB, noise measured side by side), a gentle
#   roll-off above 8 kHz where the record holds only surface noise, -18 LUFS per movement, peaks held under
#   -1 dBFS. No reverb, no bandwidth extension.
#
# THE HOUSE: field recordings from freesound.org (HQ previews, https://freesound.org/s/<id>/), author, licence:
#   487434 joedeshon, audience of about 1500 waiting for a concert ("patient_audience_01")     CC BY 4.0
#   203434 driet, about 200 people murmuring before a performance (Germany)                     CC BY 3.0
#   41193  andrew1280, classical concert audience before the performance                        CC BY 4.0
#   211097 unfa, big concert hall waiting for the start (coughs, whispers)                      CC0
#   665973 kevp888, theatre hall in Nanterre falling silent (only the silent end is used)       CC BY 4.0
#   452840 inkamon, applause in a big theatre, recorded from the balcony                        CC0
#   752052, 752053 qubodup, standing ovation after NACHTLAND, Schaubuehne Berlin (two channels)  CC0
#   641433 Garuda1982, long applause in the Gewandhaus, Leipzig                                 CC BY 4.0
#   641497 Garuda1982, short applause in the Gewandhaus, Leipzig                                CC BY 4.0
#   681093 iainmccurdy, applause of about 200 in a large hall (St Patrick's College, Maynooth)   CC BY 4.0
#   99446  reinsamba, applause rising at the end of a play, small theatre in Berlin             CC BY 4.0
#   324595 Jormarp, oboe A and orchestra tuning in a concert hall                               CC BY 4.0
#   272029 aldenroth2, single male cough                                                        CC0
#   125403 jasonLON, man clearing his throat and coughing                                       CC0
#   368803 InspectorJ (www.jshaw.co.uk), sneeze, single                                         CC BY 4.0
#   159645 rightpurdy, creaky old wooden chair                                                  CC0
import os, re, sys, json, subprocess, tempfile, urllib.request, urllib.parse, html
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, stft, istft
from scipy.ndimage import uniform_filter, percentile_filter, median_filter, maximum_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'sound')
OUT = os.path.join(HERE, '..', '..', 'apps', 'nine', 'public', 'sound')
SR = 44100
TMP = tempfile.mkdtemp()
UA = {'User-Agent': 'Mozilla/5.0'}

IA = 'https://archive.org/download/69607-13-beethoven-9-s-w-iv/'
MOVES = ['i', 'ii', 'iii', 'iv']
# Where the 78 rpm sides meet in each file (seconds, centre of the transferrer's crossfade), found from the step
# in surface hiss above 12 kHz, where the record holds no music. All are already crossfaded over 0.5 to 1.5 s,
# without a gap or a jump in the music's level. In (ii) 360.0 and 553.5 bound the pasted da capo. The join of
# sides 11 and 12 in (iv) shows no step in the hiss; 577.0 is the general pause after "vor Gott", where the
# alla Marcia side begins.
JOINS = {'i': [287.7, 538.0], 'ii': [198.5, 360.0, 553.5], 'iii': [283.6, 549.3],
         'iv': [179.1, 361.2, 577.0, 848.3, 1119.4]}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()


def save_raw(path, data):
    open(path + '.part', 'wb').write(data); os.replace(path + '.part', path)


def fetch_ia(m):
    path = os.path.join(RAW, f'sw1923_{m}.flac')
    if not os.path.exists(path):
        os.makedirs(RAW, exist_ok=True)
        save_raw(path, get(IA + urllib.parse.quote(f'69607-13 Beethoven 9 S-W ({m}).flac')))
    return path


def fetch(sid):
    """A freesound HQ preview (the page's own preview URL, -lq swapped for -hq)."""
    path = os.path.join(RAW, f'fs_{sid}.mp3')
    if not os.path.exists(path):
        os.makedirs(RAW, exist_ok=True)
        page = get(f'https://freesound.org/s/{sid}/').decode('utf8', 'replace')
        url = html.unescape(re.search(r'data-mp3="([^"]+)"', page)[1]).replace('-lq.mp3', '-hq.mp3')
        save_raw(path, get(url))
    return path


def decode(path, ch=1, af=None, start=None, dur=None):
    cmd = ['ffmpeg', '-v', 'error']
    if start is not None: cmd += ['-ss', str(start)]
    if dur is not None: cmd += ['-t', str(dur)]
    cmd += ['-i', path]
    if af: cmd += ['-af', af]
    cmd += ['-ar', str(SR), '-ac', str(ch), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32)
    return x.reshape(-1, ch).T.copy() if ch > 1 else x.copy()


def db(g): return 10 ** (g / 20)


def write_wav(path, x):
    x = np.atleast_2d(x)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-',
                    '-c:a', 'pcm_f32le', path], input=np.ascontiguousarray(x.T, np.float32).tobytes(), check=True)


def lufs(x):
    x = np.atleast_2d(x); p = os.path.join(TMP, 'm.wav')
    write_wav(p, np.concatenate([x, np.zeros((x.shape[0], SR), np.float32)], 1))
    r = subprocess.run(['ffmpeg', '-nostats', '-i', p, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1])


def limit(x, ceiling_db=-1.0):
    """A look-ahead peak limiter (ffmpeg alimiter) that only acts on the rare peaks over the ceiling."""
    x = np.atleast_2d(x)
    if np.abs(x).max() <= db(ceiling_db): return x
    p, q = os.path.join(TMP, 'l_in.wav'), os.path.join(TMP, 'l_out.wav'); write_wav(p, x)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-af',
                    f'alimiter=limit={db(ceiling_db - 0.3):.4f}:attack=3:release=80:level=false:latency=true',
                    '-c:a', 'pcm_f32le', q], check=True)
    return np.atleast_2d(decode(q, x.shape[0]))


def encode(name, x, q):
    """MP3, LAME VBR quality q (lower is better)."""
    x = np.atleast_2d(x); p = os.path.join(TMP, name + '.wav'); write_wav(p, x)
    os.makedirs(OUT, exist_ok=True); out = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-ar', str(SR), '-c:a', 'libmp3lame', '-q:a', str(q), out],
                   check=True)
    kb = os.path.getsize(out) * 8 / 1000 / (x.shape[1] / SR)
    print(f'{name}.mp3 {x.shape[1] / SR:7.2f}s {lufs(x):6.1f} LUFS peak {20 * np.log10(np.abs(x).max() + 1e-9):5.1f} dBFS '
          f'{os.path.getsize(out) / 2 ** 20:5.2f} MiB {kb:4.0f} kb/s', flush=True)


# ---- the symphony ------------------------------------------------------------------------------------------------

def soften_ticks(x, thresh=12.0):
    """The transfer is already de-clicked; a few dozen ticks remain. Where the >4 kHz band (surface noise only,
    the music stops near 4 kHz) jumps 12x over its local level within 10 ms, that band is faded out for 6 ms."""
    hf = sosfiltfilt(butter(4, 4000, 'hp', fs=SR, output='sos'), x)
    h = 441; n = len(x) // h
    blk = np.abs(hf[:n * h]).reshape(n, h)
    pk, rms = blk.max(1), np.sqrt((blk ** 2).mean(1))
    hits = np.where(pk / (median_filter(rms, size=101) + 1e-12) > thresh)[0]
    y = x.copy(); w = int(0.006 * SR); win = np.hanning(2 * w)
    for b in hits:
        c = b * h + int(np.argmax(blk[b])); a = max(0, c - w); e = min(len(x), c + w)
        y[a:e] -= hf[a:e] * win[w - (c - a):w + (e - c)]
    return y, len(hits)


def denoise(x, joins, floor_db=-10.0, nfft=2048, hop=512):
    """Mild spectral hiss reduction. Noise spectrum: per 78 side (between the joins), the 10th percentile of the
    smoothed power in each bin, scaled by the hiss level above 12 kHz to follow its slow drift across a side.
    Gain: power subtraction with over-subtraction, never below floor_db, released over about 80 ms, and left alone
    below 250 Hz (hum and rumble are handled by the high-pass; the music's bass must not be thinned)."""
    sos_win = 'hann'
    f = np.fft.rfftfreq(nfft, 1 / SR); nb = len(f)
    CH, PAD = 30 * SR, 2 * SR
    starts = list(range(0, len(x), CH))

    def spec(a, b):
        seg = x[max(0, a - PAD):min(len(x), b + PAD)]
        _, _, Z = stft(seg, SR, window=sos_win, nperseg=nfft, noverlap=nfft - hop, boundary='even', padded=True)
        return Z.astype(np.complex64), max(0, a - PAD)

    def smooth(P): return uniform_filter(P, size=(5, 5), mode='nearest')

    # pass 1: smoothed power, every 4th frame, with frame times
    Ps, T = [], []
    for a in starts:
        Z, o = spec(a, a + CH); P = smooth(np.abs(Z) ** 2)
        t = o / SR + np.arange(Z.shape[1]) * hop / SR
        k = (t >= a / SR) & (t < (a + CH) / SR)
        Ps.append(P[:, k][:, ::4]); T.append(t[k][::4])
    Ps = np.concatenate(Ps, 1); T = np.concatenate(T)
    hb = (f >= 12000) & (f < 16000)
    lev = Ps[hb].mean(0)
    # the files fade in from and out to digital silence: the hiss level there is taken from the nearest full level
    live = lev > 0.4 * np.median(lev)
    iv = np.where(live)[0]
    lev_f = np.interp(np.arange(len(lev)), iv, lev[iv])
    drift = percentile_filter(lev_f, 20, size=max(3, int(10 / (4 * hop / SR))), mode='nearest')
    edges = [0.0] + list(joins) + [len(x) / SR + 1]
    prof = []
    for s0, s1 in zip(edges[:-1], edges[1:]):
        k = (T >= s0 + 1.0) & (T < s1 - 1.0) & live
        dr = drift[k] / np.median(drift[k])
        R = Ps[:, k] / dr
        p10 = np.percentile(R, 10, axis=1)
        bias = np.median(R[hb].mean(1) / p10[hb])      # mean / 10th percentile where only noise lives
        prof.append((p10 * bias, np.median(drift[k])))
    seg_of = lambda t: np.searchsorted(np.array(joins), t)

    alpha = np.where(f < 4000, 2.0, 2.5)
    lowkeep = np.clip((500 - f) / 250, 0, 1)            # no reduction below 250 Hz, full from 500 Hz
    fl = db(floor_db); rel = np.exp(-hop / SR / 0.08)
    y = np.zeros_like(x)
    for a in starts:
        b = min(len(x), a + CH)
        Z, o = spec(a, b); P = smooth(np.abs(Z) ** 2)
        t = o / SR + np.arange(Z.shape[1]) * hop / SR
        d = np.interp(t, T, drift)
        N = np.empty_like(P)
        for j, tj in enumerate(t):
            # cross between the two sides' profiles over 1.5 s at a join
            s = seg_of(tj); pj, mj = prof[s]
            Nj = pj * d[j] / mj
            for jt in joins:
                if abs(tj - jt) < 0.75:
                    w = 0.5 + (tj - jt) / 1.5; s0 = seg_of(jt - 1); s1 = seg_of(jt + 1)
                    Nj = (1 - w) * prof[s0][0] * d[j] / prof[s0][1] + w * prof[s1][0] * d[j] / prof[s1][1]
            N[:, j] = Nj
        G = np.sqrt(np.clip(1 - alpha[:, None] * N / (P + 1e-20), 0, 1))
        G = np.maximum(G, fl)
        for j in range(1, G.shape[1]):                  # instant attack, ~80 ms release
            G[:, j] = np.maximum(G[:, j], rel * G[:, j - 1] + (1 - rel) * G[:, j])
        G = uniform_filter(G, size=(3, 3), mode='nearest')
        G = lowkeep[:, None] + (1 - lowkeep[:, None]) * G
        _, z = istft(Z * G, SR, window=sos_win, nperseg=nfft, noverlap=nfft - hop, boundary=True)
        z = z[a - o:a - o + (b - a)]
        y[a:a + len(z)] = z
    return y.astype(np.float32)


def restore(m):
    x = decode(fetch_ia(m), 1, af='pan=mono|c0=c0')
    x = sosfiltfilt(butter(2, 40, 'hp', fs=SR, output='sos'), x.astype(np.float64))   # 4th order, zero phase
    x -= x.mean()
    x, nt = soften_ticks(x)
    x = denoise(x, JOINS[m])
    x = sosfilt(butter(2, 8000, 'lp', fs=SR, output='sos'), x).astype(np.float32)
    return x, nt


# ---- the house ---------------------------------------------------------------------------------------------------

def load2(sid, start, dur, af=None):
    """Stereo float32 (2, n) at SR from a freesound preview."""
    return decode(fetch(sid), 2, af, start, dur)


def load1(sid, start, dur, af=None):
    return decode(fetch(sid), 1, af, start, dur)


def hp(f, x, order=2):
    return sosfiltfilt(butter(order, f, 'hp', fs=SR, output='sos'), x, axis=-1).astype(np.float32)


def lp(f, x, order=2):
    return sosfiltfilt(butter(order, f, 'lp', fs=SR, output='sos'), x, axis=-1).astype(np.float32)


def rms(x): return float(np.sqrt(np.mean(np.square(x))) + 1e-12)


def norm(x, to=0.1): return (x * (to / rms(x))).astype(np.float32)


def fades(x, fi, fo):
    """Equal-power fade in and out, `fi` and `fo` in seconds, on the last axis."""
    x = x.copy(); a, b = int(fi * SR), int(fo * SR)
    if a: x[..., :a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b: x[..., -b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def loop2(x, secs, xf=3.0):
    """A seamless loop of `secs`: the tail after `secs` is cross-faded (equal power) into the head."""
    n, k = int(secs * SR), int(xf * SR)
    assert x.shape[-1] >= n + k, (x.shape[-1] / SR, secs + xf)
    y = x[..., :n].copy(); t = np.linspace(0, np.pi / 2, k)
    y[..., :k] = x[..., :k] * np.sin(t) + x[..., n:n + k] * np.cos(t)
    return y


def lay(bed, clip, t, gain_db=0.0, pan=None):
    """Add a clip into a stereo bed at t seconds; a mono clip is panned equal-power (-1 left .. 1 right)."""
    i = int(t * SR)
    if clip.ndim == 1:
        a = ((pan or 0.0) + 1) * np.pi / 4; clip = np.stack([clip * np.cos(a), clip * np.sin(a)])
    c = clip[:, :bed.shape[1] - i] * db(gain_db)
    bed[:, i:i + c.shape[1]] += c


def concat(parts, xf):
    """Join stereo clips with equal-power crossfades of `xf` seconds."""
    k = int(xf * SR); t = np.linspace(0, np.pi / 2, k); y = parts[0]
    for p in parts[1:]:
        y = np.concatenate([y[:, :-k], y[:, -k:] * np.cos(t) + p[:, :k] * np.sin(t), p[:, k:]], 1)
    return y


def dewhistle(x, f0=1800, f1=6000, t0=None, t1=None, over_db=10.0):
    """Take out narrow tonal ridges (whistles, high sustained cries) between f0 and f1 Hz: where a bin rises more
    than over_db over the median of its +-320 Hz neighbourhood it is brought down to that median. Claps are
    broadband and pass untouched."""
    x = np.atleast_2d(x); out = np.empty_like(x)
    for c in range(x.shape[0]):
        f, t, Z = stft(x[c], SR, nperseg=2048, noverlap=1536)
        P = np.abs(Z) ** 2; band = (f >= f0) & (f <= f1)
        if t0 is not None: tm = (t >= t0) & (t <= t1)
        else: tm = np.ones(len(t), bool)
        med = median_filter(P, size=(31, 1), mode='nearest')
        hit = (P > med * db(over_db) ** 2) & band[:, None] & tm[None, :]
        hit = uniform_filter(hit.astype(np.float32), size=(3, 3)) > 0     # include the ridge's skirts
        g = np.where(hit, np.sqrt(np.minimum(med / (P + 1e-20), 1.0)), 1.0)
        _, z = istft(Z * g, SR, nperseg=2048, noverlap=1536)
        out[c] = z[:x.shape[1]]
    return out.astype(np.float32)


def master(name, x, target, kbps_q, peak=None, ceiling=-1.0):
    """Loudness-normalise (or peak-normalise), limit the rare peaks, encode."""
    x = np.atleast_2d(x).astype(np.float32)
    x = x * (db(peak) / np.abs(x).max() if peak is not None else db(target - lufs(x)))
    x = limit(x, ceiling)
    encode(name, x, kbps_q)


Q_STEREO, Q_CLAPS, Q_MONO = 6, 8, 6        # LAME VBR: about 90 kb/s for murmur, 105 for applause


def house():
    # -- the full house before the concert: three audiences laid over each other, so no single voice can be followed
    L, LOOP, XF = 53.0, 50.0, 3.0
    murmur = (norm(hp(90, load2(487434, 124.2, L))) +                    # about 1500 people
              db(-2) * norm(hp(90, load2(203434, 58.5, L))) +            # about 200, in Germany
              db(-5) * norm(hp(90, load2(41193, 26.8, L))))              # a classical concert audience
    murmur = lp(5000, murmur)
    creak = hp(120, load1(159645, 3.80, 1.35)); creak = fades(creak, 0.01, 0.3)
    lay(murmur, norm(creak, 0.05), 17.0, -6, pan=-0.6)
    lay(murmur, norm(hp(120, fades(load1(159645, 0.65, 1.25), 0.01, 0.3)), 0.05), 38.5, -8, pan=0.5)
    master('house', loop2(murmur, LOOP, XF), -24, Q_STEREO)

    # -- the house listening in silence: a big hall before the downbeat, then a theatre that has just gone quiet
    # only the stretches of the big hall with no cough or whisper in them, joined with 0.4 s crossfades
    hall = hp(150, load2(211097, 0.0, 27.0), 4)          # 4th-order: a 1.9 s low thump and the hall's rumble out
    cut = lambda x, a, b: x[:, int(a * SR):int(b * SR)]
    b = hp(150, load2(665973, 166.0, 7.7), 4)           # a theatre just gone silent, up to a click at 173.85 s
    b = b * (rms(hall[:, :int(26 * SR)]) / rms(b))
    # the longest stretch of the hall comes back once more, played backwards (no voice in it to give that away)
    quiet = concat([cut(hall, 0.9, 5.2), cut(hall, 6.4, 9.7), cut(hall, 18.4, 25.8)[:, ::-1].copy(), b,
                    cut(hall, 12.1, 16.7), cut(hall, 18.4, 25.8)], 0.4)
    master('quiet', loop2(quiet, quiet.shape[1] / SR - 2.0, 2.0), -40, Q_STEREO)

    # -- the ovation: five recorded audiences laid in, staggered: it breaks out, swells for half a minute with
    #    cheers, then thins out over the last 15 s
    T = 56.0; ov = np.zeros((2, int(T * SR)), np.float32)
    ap = lambda sid, s, d, f=120: dewhistle(hp(f, load2(sid, s, d)))
    lay(ov, fades(norm(ap(99446, 1.6, 9.0)), 0.05, 4.0), 0.0, 0)           # a theatre breaking into applause
    lay(ov, fades(norm(ap(452840, 0.0, 41.0)), 5.0, 8.0), 1.5, -1)         # a big theatre, from the balcony
    roar = np.stack([ap(752052, 20.0, 44.0)[0], ap(752053, 20.0, 44.0)[0]])
    lay(ov, fades(norm(roar), 7.0, 9.0), 4.0, -3)                          # a Berlin standing ovation
    lay(ov, fades(norm(ap(641433, 10.0, 34.0)), 4.0, 7.0), 6.0, -1)        # the Gewandhaus, with cheers
    lay(ov, fades(norm(ap(681093, 0.5, 26.5)), 3.0, 5.0), 10.0, -5)        # a large hall
    lay(ov, fades(norm(ap(641433, 100.0, 23.0)), 6.0, 6.0), 33.0, 0)       # the Gewandhaus thinning out
    master('ovation', ov, -16, Q_CLAPS)

    # -- a burst that breaks into the music and dies away: the Gewandhaus, thickened with a big theatre that
    #    follows the same rise and fall
    g = ap(641497, 0.25, 11.9)
    g = dewhistle(g, 500, 1300, 0.7, 1.7, 8.0)                             # one high cry near the start, softened
    h = SR // 20; n = g.shape[1] // h
    e = np.sqrt((np.square(g[:, :n * h]).mean(0)).reshape(n, h).mean(1)); e = uniform_filter(e, 5) / e.max()
    env = np.interp(np.arange(g.shape[1]), np.arange(n) * h + h // 2, e).astype(np.float32)
    thick = ap(452840, 12.0, 11.9)[:, :g.shape[1]] * env
    burst = fades(norm(g) + db(-4) * norm(thick), 0.01, 0.8)
    master('burst', burst, -18, Q_CLAPS)

    # -- the orchestra tunes: the oboe's A, then strings and winds
    tune = hp(50, load2(324595, 3.0, 33.5))
    master('tuning', fades(tune, 0.5, 1.5), -24, Q_STEREO)

    # -- single coughs, a sneeze and a chair creak, mono, for scattering in the hall
    one = [hp(80, load1(272029, 0.02, 0.80)),
           hp(80, load1(125403, 1.68, 1.60)),
           hp(80, load1(368803, 0.04, 0.95)),
           hp(120, load1(159645, 0.62, 1.30))]
    for i, c in enumerate(one, 1): master(f'cough-{i}', fades(c, 0.005, 0.15), None, Q_MONO, peak=-6.0)


# Cue times (seconds into each file; the restoration does not move anything in time). Found without listening, from
# energy, pitch and self-similarity analysis of the raw transfer, checked against the score's structure.
CUES = {
    'ii': {
        'ritmo_di_tre_battute': (92.3, 'low', 'a 3-bar periodicity in the onset envelope dominates 4-bar from about 88 to '
                                 '116 s, after a general pause at 90.9-92.2 s; bar = 0.47 s'),
        'timpani_ritmo': (98.9, 'medium', 'low-band (70-200 Hz) bursts 6 to 10 dB over the rest of the band every 3 bars '
                          '(1.43 s) from 98.9 to about 108 s: the timpani F octaves Holz says were lost to applause'),
        'dacapo_start': (353.75, 'high', 'the pasted copy of side 4: 2.0, 40, 100 and 150 s recur at +353.75 s '
                         '(self-similarity 0.87 to 0.95)'),
        'timpani_ritmo_dacapo': (452.6, 'medium', 'timpani_ritmo + 353.75'),
        'coda_start': (553.6, 'medium', 'where the pasted da capo ends (hiss step 553.2-553.7, the transferrer cut back '
                       'to side 5 where the 1923 set itself cut to the coda), after a 0.3 s rest'),
        'coda_last_bars': (568.5, 'high', 'a 0.5 s silence at 568.0, then the two loud closing bars 568.5-570.2'),
        'end': (570.3, 'high', 'level falls from -20 to the noise floor (-46 dB) within 0.3 s'),
    },
    'iv': {
        'presto_fanfare': (359.5, 'high', 'loud tutti breaks in at 359.5 after a quiet passage; the vocal sides begin '
                           'here (hiss step 360.7-361.8)'),
        'bass_o_freunde': (372.0, 'high', 'after the fanfare, a full rest 371.2-371.9 s, then a single voice: pitch '
                           'aperiodicity drops from 0.3-0.6 (orchestra) to 0.02-0.1 (one voice), pitch 165-335 Hz, '
                           'phrase gaps of a recitative'),
        'vor_gott_end': (577.0, 'medium', 'the chorus cut-off and general pause before the alla Marcia'),
        'end': (1406.2, 'high', 'last chord stops: level falls 15 dB within 0.2 s; only surface noise after'),
    },
}


def music_edges(x):
    """First and last moment the 100-3000 Hz band rises 12 dB over the file's noise floor (0.1 s grid)."""
    y = sosfilt(butter(2, [100, 3000], 'bp', fs=SR, output='sos'), x)
    h = SR // 10; n = len(y) // h
    e = 10 * np.log10((y[:n * h].reshape(n, h) ** 2).mean(1) + 1e-15)
    fl = np.percentile(e[e > -120], 3); on = np.where(e > fl + 12)[0]
    return round(on[0] / 10, 1), round((on[-1] + 1) / 10, 1)


def envelope(x):
    """RMS in dBFS at 10 values a second, rounded to 0.5 dB, floor -90."""
    h = SR // 10; n = int(np.ceil(len(x) / h)); z = np.zeros(n * h); z[:len(x)] = x
    e = 10 * np.log10((z.reshape(n, h) ** 2).mean(1) + 1e-12)
    return [float(v) for v in np.round(np.maximum(e, -90) * 2) / 2]


def ninth():
    meta = {'source': 'https://archive.org/details/69607-13-beethoven-9-s-w-iv', 'rate': 10,
            'envelope': 'RMS of the published audio in dBFS, 10 values per second from 0 s, rounded to 0.5 dB, floor -90',
            'low': 'the same below 200 Hz (4th-order low-pass)', 'movements': []}
    for k, m in enumerate(MOVES, 1):
        x, nt = restore(m)
        nz = np.nonzero(np.abs(x) > 1e-5)[0]
        x = x[:min(len(x), nz[-1] + SR // 2)]           # drop the digital silence at the end of the file
        g = -18.0 - lufs(x); x = (x * db(g)).astype(np.float32)
        over = np.abs(x) > db(-1.0)
        print(f'ninth-{k}: gain {g:+.1f} dB, {nt} ticks softened, {over.mean() * 100:.3f}% of samples over -1 dBFS '
              f'before limiting, highest {20 * np.log10(np.abs(x).max()):+.1f} dBFS', flush=True)
        x = limit(x, -1.0)[0]
        encode(f'ninth-{k}', x, 4)
        s0, s1 = music_edges(x)
        cues = {'music_start': (s0, 'high', 'first 0.1 s where 100-3000 Hz rises 12 dB over the noise floor'),
                'music_end_auto': (s1, 'high', 'last 0.1 s 12 dB over the noise floor (may include the decay)')}
        cues.update(CUES.get(m, {}))
        meta['movements'].append({
            'file': f'ninth-{k}.mp3', 'duration': round(len(x) / SR, 2), 'joins': JOINS[m],
            'cues': {c: {'t': t, 'confidence': conf, 'how': how} for c, (t, conf, how) in cues.items()},
            'envelope': envelope(x),
            'low': envelope(sosfiltfilt(butter(2, 200, 'lp', fs=SR, output='sos'), x))})
    json.dump(meta, open(os.path.join(OUT, 'ninth-envelope.json'), 'w'), separators=(',', ':'))
    print('ninth-envelope.json', os.path.getsize(os.path.join(OUT, 'ninth-envelope.json')) // 1024, 'KiB')


if __name__ == '__main__':
    what = sys.argv[1:] or ['ninth', 'house']
    if 'ninth' in what: ninth()
    if 'house' in what: house()
