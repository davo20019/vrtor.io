"""Re-encode the images inside the replica GLBs as KTX2 (Basis ETC1S, KHR_texture_basisu): a fifth of the bytes of
PNG on a slow line and a quarter of the GPU memory, since the textures stay compressed on the card.

  python3 assets-src/tut/glb/ktx2.py apps/tut/public/models/couches.glb [...]

Images wider than MAX are halved first. Normal maps (name contains 'normal') are encoded linear, as normal maps.
Rewrites each GLB in place; an image already in KTX2 is left alone."""
import io, json, os, struct, subprocess, sys, tempfile
from PIL import Image

MAX = {}
DEFAULT_MAX = 1024


def read(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', b[off:off + 4])[0]
    return j, b[off + 8:off + 8 + bl]


def write(path, j, views):
    out = bytearray()
    for bv, data in zip(j['bufferViews'], views):
        while len(out) % 4:
            out.append(0)
        bv['byteOffset'] = len(out)
        bv['byteLength'] = len(data)
        out += data
    while len(out) % 4:
        out.append(0)
    j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))


def encode(img, name):
    lim = MAX.get(name, DEFAULT_MAX)
    while max(img.size) > lim:
        img = img.resize((max(1, img.width // 2), max(1, img.height // 2)), Image.LANCZOS)
    # Basis wants each side a multiple of 4 for clean blocks.
    w, h = (img.width + 3) // 4 * 4, (img.height + 3) // 4 * 4
    if (w, h) != img.size:
        img = img.resize((w, h), Image.LANCZOS)
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, 'i.png'), os.path.join(d, 'i.ktx2')
        img.save(src)
        normal = 'normal' in name
        flags = ['-etc1s', '-q', '200', '-comp_level', '2'] + (['-normal_map', '-linear'] if normal else [])
        subprocess.run(['basisu', '-ktx2', '-mipmap', *flags, src, '-output_file', dst], check=True, stdout=subprocess.DEVNULL)
        return open(dst, 'rb').read()


for path in sys.argv[1:]:
    j, blob = read(path)
    views = [blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']] for bv in j['bufferViews']]
    done = 0
    for i, im in enumerate(j.get('images', [])):
        if im.get('mimeType') == 'image/ktx2':
            continue
        img = Image.open(io.BytesIO(views[im['bufferView']]))
        img = img.convert('RGBA' if img.mode in ('RGBA', 'LA', 'P') and 'A' in img.getbands() else 'RGB')
        before = len(views[im['bufferView']])
        views[im['bufferView']] = encode(img, im.get('name', ''))
        im['mimeType'] = 'image/ktx2'
        print(f"  {os.path.basename(path)} {im.get('name')}: {before // 1024} K -> {len(views[im['bufferView']]) // 1024} K")
        done += 1
    if not done:
        continue
    for t in j.get('textures', []):
        if 'source' in t:
            t.setdefault('extensions', {})['KHR_texture_basisu'] = {'source': t.pop('source')}
    for k in ('extensionsUsed', 'extensionsRequired'):
        j[k] = sorted(set(j.get(k, [])) | {'KHR_texture_basisu'})
    write(path, j, views)
    print(path, os.path.getsize(path) // 1024, 'K')
