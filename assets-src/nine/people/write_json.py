"""Writes apps/nine/public/people/people.json from the build metadata in work/.
Run after the Blender builds: python3 write_json.py"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')
OUT = os.path.join(HERE, '..', '..', '..', 'apps', 'nine', 'public', 'people', 'people.json')


def load(n):
    return json.load(open(os.path.join(WORK, n)))


def to_gltf(v):
    """Blender (x, y, z), z up, figure facing -y  ->  glTF (x, y, z), y up, figure facing +z."""
    x, y, z = v
    return [round(x, 3), round(z, 3), round(-y, 3)]


ROCKETBOX = dict(input='Microsoft Rocketbox avatars and animations', url='https://github.com/microsoft/Microsoft-Rocketbox',
                 author='Microsoft', licence='MIT', notice='Copyright (c) 2020 Microsoft')
REFERENCES = [
    dict(input='Viennese fashion plates 1823 to 1825 (Wiener Zeitschrift fuer Kunst, Literatur, Theater und Mode)', url='https://sammlung.wienmuseum.at/',
         author='Wien Museum', licence='CC0', use='reference only: cut, colours, hats, shawls, hems'),
    dict(input='The Met Costume Institute, 1820s dresses, coats and accessories; contrabassoon J. T. Uhlmann, Vienna (500880)', url='https://www.metmuseum.org/art/collection',
         author='The Metropolitan Museum of Art', licence='CC0', use='reference only: garments and instrument sizes'),
    dict(input='V&A top hat O1140163 (crown height 165 mm)', url='https://collections.vam.ac.uk/item/O1140163/',
         author='Victoria and Albert Museum', licence='reference measurement only', use='top hat size'),
    dict(input='Beethoven life mask by Franz Klein (1812), cast, Wien Museum (object 136437, inv. 77283), photographs', url='https://sammlung.wienmuseum.at/en/object/136437-abguss-der-lebendmaske-ludwig-van-beethovens',
         author='Wien Museum', licence='CC BY 4.0', use='reference only: proportions of Beethoven\'s face (no image is shipped)'),
    dict(input='Stefan Decker, Beethoven, drawn from life in May 1824, lithograph, Wien Museum inv. 248298', url='https://sammlung.wienmuseum.at/en/object/248298-ludwig-van-beethoven/',
         author='Wien Museum', licence='CC0', use='reference only: Beethoven\'s face, hair and dress in 1824'),
    dict(input='Portraits of Beethoven: F. G. Waldmueller 1823, S. Decker 1824, F. Klein life mask 1812; Thalberg\'s account of his dress at the premiere',
         url='https://www.beethoven.de/', author='public domain works', licence='PD', use='reference only: face proportions, hair, dress'),
]
INSTR = {
    'violin': 'violin under the chin, bow in the right hand', 'viola': 'viola under the chin, bow in the right hand',
    'cello': 'cello held between the calves (no endpin in 1824), bow in the right hand',
    'bass': 'Viennese double bass on a short peg, standing, bow in the right hand',
    'flute': 'one-keyed style boxwood flute to the right', 'oboe': 'boxwood oboe', 'clarinet': 'boxwood clarinet',
    'bassoon': 'bassoon across the body', 'contrabassoon': 'contrabassoon, standing (Uhlmann pattern, 1.62 m)',
    'horn': 'natural horn, bell on the right thigh, right hand in the bell', 'trumpet': 'natural trumpet folded once',
    'trombone': 'tenor trombone, standing', 'timpani': 'pair of hand-screw kettledrums with sticks, standing behind them',
    'triangle': 'triangle in the left hand, beater in the right', 'cymbals': 'a pair of cymbals, one in each hand',
    'bassdrum': 'Turkish bass drum on a strap, beater in the right hand',
}


def main():
    aud = load('audience_meta.json')
    pl = load('players_meta.json')
    named = {}
    for n in ('beethoven', 'umlauf', 'unger', 'sontag', 'haizinger', 'seipelt', 'schuppanzigh'):
        p = os.path.join(WORK, f'{n}_meta.json')
        if os.path.exists(p):
            named[n] = load(f'{n}_meta.json')
    doc = dict(
        conventions=dict(units='metres', up='+Y', facing='+Z (every figure looks along +Z)',
                         figure_left='+X', origin_standing='on the floor between the feet',
                         origin_seated='on the floor below the front edge of a 0.45 m seat', seat_height=0.45,
                         materials='one material and one 2048 JPEG atlas per GLB, except beethoven.glb which adds the material "coat"',
                         compression='KHR_draco_mesh_compression'),
        audience=dict(file='audience.glb', nodes='<name>, <name>_lod1, <name>_waveA, <name>_waveA_lod1, <name>_waveB, <name>_waveB_lod1',
                      waving='swap <name>_waveA and <name>_waveB about 3 times a second; men wave the top hat (officers the shako), women a white handkerchief, right hand',
                      box_sitters='use the seated variants', chair='not included: use prop_chair from players.glb or the theatre seat',
                      variants=aud),
        players=dict(file='players.glb', nodes='<name> and <name>_lod1', chair='not included in the seated players: prop_chair shares their origin',
                     strings='player_<part>_<k>_A = bow at the frog, _B = bow near the middle; k numbers the different players of a part (variants)',
                     nodes_by_part='player_<part>_<k> for winds, brass and percussion (horn 1 to 4, trombone 1 alto, 2 tenor, 3 bass); chorus_man_<k>, chorus_woman_<k>, chorus_boy_<k>',
                     piano='prop_piano shares origin and facing with pianist_kreutzer: keyboard 0.14 m in front of the seat edge, keys 0.73 m high',
                     variants=pl['variants'],
                     items=[dict(x, holds=INSTR.get(x['name'].replace('player_', '').split('_')[0], 'open part held in both hands' if x['name'].startswith('chorus') else ('playing a Viennese grand' if 'kreutzer' in x['name'] else None)))
                            for x in pl['items']]),
        named={},
        credits=dict(shipped=[ROCKETBOX], references=REFERENCES,
                     line='People: Microsoft Rocketbox avatars and animations (https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) 2020 Microsoft, MIT License; 1824 dress, instruments and poses rebuilt for VRtor.'),
    )
    notes = {
        'beethoven': dict(role='Ludwig van Beethoven, 53', clothes='black dress coat, white neckcloth and waistcoat, black satin knee breeches, black silk stockings, buckled shoes (Thalberg)',
                          coat='material "coat" carries the coat colour in baseColorFactor = wanted linear colour / 0.5; black default as shipped, a dark bottle green is about [0.027, 0.066, 0.035, 1]',
                          anims=dict(idle='8 s loop: reads the score on a desk, turns a page at 4.6 to 6.6 s; hands rest on a desk top 1.04 m high whose front edge is 0.30 m in front of him',
                                     beat='2 s loop, moderate 4-beat', beat_loud='2 s loop, both arms flung high for ff, rising', beat_soft='2 s loop, crouched low, small beats for p',
                                     still_after='4 s loop, still beating softly after the music has stopped',
                                     turn_bow='4 s once: turns 180 degrees to his left in four small steps (0.3 to 2.3 s), bows (2.6 to 3.6 s), straightens; ends facing -Z')),
        'umlauf': dict(role='Michael Umlauf, 42, conducting', holds='a rolled paper in the right hand (no baton: inferred for Vienna 1824)',
                       anims=dict(idle='8 s loop', beat='2 s loop, right hand 4-beat at chest to head height')),
        'unger': dict(role='Caroline Unger, 20, contralto', holds='open part in the right hand (left hand on it in idle and sing)',
                      sleeve_target=to_gltf((0.6 / 2 ** 0.5, -0.6 / 2 ** 0.5, 1.02)),
                      anims=dict(idle='8 s loop', sing='8 s loop with breathing and jaw',
                                 tug_point='5 s once: two steps toward the sleeve target turning 40 degrees left (0.3 to 1.6 s), left hand reaches it at 2.0 s, two tugs to 2.7 s, then points forward (+Z, the audience when she starts facing it) at shoulder height from 3.6 s; she ends about 0.3 m along the way to the target')),
        'sontag': dict(role='Henriette Sontag, 18, soprano', holds='open part, both hands', anims=dict(idle='8 s loop', sing='8 s loop')),
        'haizinger': dict(role='Anton Haizinger, 28, tenor', holds='open part, both hands', anims=dict(idle='8 s loop', sing='8 s loop')),
        'seipelt': dict(role='Joseph Seipelt, 36, bass', holds='open part, both hands', anims=dict(idle='8 s loop', sing='8 s loop')),
        'schuppanzigh': dict(role='Ignaz Schuppanzigh, 47, leader of the violins', seated=True, seat_height=0.45,
                             holds='violin bound to the left hand, bow to the right hand', anims=dict(idle='8 s loop: violin upright on the left thigh, bow across the right', play='4.8 s loop: three down and up bows')),
    }
    for n, m in named.items():
        d = dict(file=f'{n}.glb', triangles=m['triangles'], height=m['height'], base_avatar=m['avatar'],
                 skeleton='Rocketbox biped (Bip01), 80 joints', animations=m['animations'], materials=m['materials'])
        if 'coat_factor_default' in m:
            d['coat_factor_default'] = m['coat_factor_default']
        d.update(notes.get(n, {}))
        doc['named'][n] = d
    json.dump(doc, open(OUT, 'w'), indent=1)
    print('wrote', os.path.normpath(OUT))


main()
