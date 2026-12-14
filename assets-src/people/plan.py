"""Which figure is made in which poses and clips. Prints one line per Blender run for build.sh:
    python3 plan.py [--anim] [figure ...]"""
import sys

POSES = {
    # Galilee: the twelve in the boat are drawn from these.
    'man1': ['stand', 'sit_thwart', 'haul_sail', 'grip_gunwale', 'cower'],
    'man2': ['stand', 'helmsman', 'kneel', 'asleep_tree', 'sit_thwart'],
    'man3': ['stand', 'money_changer', 'recline', 'carry_front', 'watch'],
    'man4': ['stand', 'bail', 'palm_raised', 'cower', 'recline'],
    'man5': ['stand', 'grip_gunwale', 'spread_mantle', 'asleep_lying', 'sit_thwart'],
    'man6': ['stand', 'cower', 'asleep_lying', 'money_changer', 'kneel'],
    'man7': ['stand', 'haul_sail', 'palm_raised', 'recline', 'asleep_tree'],
    'man8': ['stand', 'carry_back', 'recline', 'watch', 'kneel'],
    'woman1': ['stand', 'watch', 'kneel'],
    'woman2': ['stand', 'watch', 'palm_raised'],
    'woman3': ['stand', 'watch', 'kneel'],
    'woman4': ['stand', 'palm_raised', 'watch'],
    'boy': ['stand', 'palm_raised'],
    'girl': ['stand', 'palm_raised'],
    'jesus': ['stand', 'asleep_stern', 'calm_storm', 'on_donkey', 'pray', 'recline'],
}

ANIMS = {
    'man1': ['row', 'walk'],
    'man4': ['bail_loop', 'idle'],
    'man5': ['row', 'wave_branch'],
    'man7': ['walk', 'wave_branch'],
    'man2': ['idle'],
    'woman2': ['walk', 'idle'],
    'woman4': ['wave_branch'],
    'boy': ['wave_branch'],
    'jesus': ['walk'],
}

if __name__ == '__main__':
    a = sys.argv[1:]
    anim = '--anim' in a
    figs = [x for x in a if not x.startswith('--')] or list(POSES)
    table = ANIMS if anim else POSES
    for f in figs:
        for p in table.get(f, []):
            print(f, p)
