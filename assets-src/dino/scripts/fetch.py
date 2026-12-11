# Fetches what is needed into ../raw/dino (about 120 MB): two Smithsonian scans and some Poly Haven pictures, all CC0.
import json, os, urllib.request as u
H = {'User-Agent': 'asset-fetch'}
get = lambda url: u.urlopen(u.Request(url, headers=H)).read()
files = lambda n: json.loads(get('https://api.polyhaven.com/files/' + n))
def dl(url, p):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p): open(p, 'wb').write(get(url))
R = '../raw/dino/'; SI = 'https://3d-api.si.edu/content/document/3d_package:'
dl(SI + 'd8c623be-4ebc-11ea-b77f-2e728ce88125/resources/Triceratops_horridus_Marsh_1889-150k-4096.glb', R + 'Triceratops_horridus_Marsh_1889-150k-4096.glb')
dl(SI + '341c96cd-f967-4540-8ed1-d3fc56d31f12/resources/woolly-mammoth-100k-4096_std.glb', R + 'woolly-mammoth-100k-4096_std.glb')
for n in ('fern_02', 'wild_rooibos_bush'):
    f = files(n)['gltf']['1k']['gltf']; dl(f['url'], f'{R}ph/{n}/{n}.gltf')
    for k, v in f['include'].items(): dl(v['url'], f'{R}ph/{n}/{k}')
for n in 'brown_mud_leaves_01 mud_forest withered_grass snow_field_aerial metasequoia_bark'.split():
    f = files(n)
    for k in ('Diffuse', 'nor_gl'): dl(f[k]['2k']['jpg']['url'], f'{R}ph/{n}/{n}_{k}.jpg')
for n in ('wasteland_clouds_puresky', 'table_mountain_1_puresky'): dl(files(n)['hdri']['4k']['hdr']['url'], f'{R}ph/{n}.hdr')
for n, o in (('fern_02', 'fern_alpha'), ('wild_rooibos_bush', 'rooibos_alpha')): dl(f'https://dl.polyhaven.org/file/ph-assets/Models/png/1k/{n}/{n}_alpha_1k.png', f'{R}ph/{o}.png')
