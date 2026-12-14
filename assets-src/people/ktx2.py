"""Swaps each GLB's JPEG texture for a KTX2 (Basis ETC1S, mipmapped) one, as KHR_texture_basisu: python3 ktx2.py out/*.glb
Needs basisu on PATH (or BASISU). Files already done are skipped."""
import io
import json
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

BASISU = os.environ.get('BASISU', 'basisu')


def read(path):
    b = Path(path).read_bytes()
    assert b[:4] == b'glTF'
    pos, js, bin_ = 12, None, b''
    while pos < len(b):
        n, t = struct.unpack('<II', b[pos:pos + 8])
        chunk = b[pos + 8:pos + 8 + n]
        if t == 0x4E4F534A:
            js = json.loads(chunk)
        elif t == 0x004E4942:
            bin_ = chunk
        pos += 8 + n
    return js, bin_


def write(path, js, views):
    """views: list of bytes, one per bufferView, in order."""
    out = bytearray()
    for i, v in enumerate(views):
        while len(out) % 4:
            out.append(0)
        js['bufferViews'][i]['byteOffset'] = len(out)
        js['bufferViews'][i]['byteLength'] = len(v)
        out += v
    while len(out) % 4:
        out.append(0)
    js['buffers'] = [{'byteLength': len(out)}]
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4)
    total = 12 + 8 + len(j) + 8 + len(out)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j)
        f.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))


def convert(path, quality=200):
    js, bin_ = read(path)
    if 'KHR_texture_basisu' in js.get('extensionsUsed', []):
        return False
    views = [bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in js['bufferViews']]
    for ii, img in enumerate(js.get('images', [])):
        data = views[img['bufferView']]
        with tempfile.TemporaryDirectory() as d:
            png = Path(d) / 'in.png'
            Image.open(io.BytesIO(data)).convert('RGB').save(png)
            k = Path(d) / 'out.ktx2'
            subprocess.run([BASISU, '-ktx2', '-etc1s', '-q', str(quality), '-mipmap', '-mip_srgb',
                            '-file', str(png), '-output_file', str(k)], check=True, capture_output=True)
            views[img['bufferView']] = k.read_bytes()
        img['mimeType'] = 'image/ktx2'
    for t in js.get('textures', []):
        src = t.pop('source')
        t.setdefault('extensions', {})['KHR_texture_basisu'] = {'source': src}
    for key in ('extensionsUsed', 'extensionsRequired'):
        s = js.setdefault(key, [])
        if 'KHR_texture_basisu' not in s:
            s.append('KHR_texture_basisu')
    write(path, js, views)
    return True


if __name__ == '__main__':
    for p in sys.argv[1:]:
        if convert(p):
            print('KTX2', Path(p).name, os.path.getsize(p))
