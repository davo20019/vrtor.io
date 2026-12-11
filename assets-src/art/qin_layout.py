"""Where everyone stands in Pit 1, for the room's shadows (rooms3.py) and for the app (apps/qin/public/models/army.json).

After plans and photographs of the pit: three ranks of 68 across the front, facing east, then nine corridors four men
wide with a file down either side facing out. Which man is missing or headless is made up.

    python qin_layout.py        -> army.json: [[x, y, turn (deg), kind, head, scale, tone], ...]
kind: 0 in armour, 1 in a robe, 2 a horse; head: 1 to 4, or 0 for none; x to the right, y into the pit (west), metres.
"""
import json
import math
import os
import random

PITCH, WALL, HALF = 5.7, 2.5, 29.0                          # the corridors' spacing, the walls' thickness, half the pit
FRONT = 7.5                                               # where the walls begin
ENDS = [34, 47, 42, 52, 49, 45, 53, 40, 36]                # how far back the men stand, by corridor
TEAMS = {1: 13, 3: 19, 5: 13, 7: 19}                       # corridors with chariots, and where their horses begin


def army():
    r = random.Random(221)
    out = []

    def man(x, y, turn=0, kind=0, gone=.02, bare=.015):
        if r.random() < gone:
            return
        head = 0 if r.random() < bare else r.choice((1, 1, 2, 3, 4, 4))
        out.append([round(x + r.gauss(0, .025), 3), round(y + r.gauss(0, .035), 3), round(turn + r.gauss(0, 3), 1), kind, head, round(r.uniform(.965, 1.035), 3), round(r.uniform(.80, 1.12), 3)])

    for k, y in enumerate((2.6, 3.95, 5.3)):
        for i in range(68):
            man(-27.5 + i * 55 / 67, y, 0, 1 if r.random() < .85 else 0, .015)
    for c in range(9):
        cx, y, end = (c - 4) * PITCH, 9.0, ENDS[c]
        team = TEAMS.get(c)
        while y < end:
            if team and team <= y + .6 and y < team + 8:
                if y < team + 1.3 and not any(abs(o[0] - cx) < 1.4 and o[3] == 2 for o in out):
                    for dx in (-1.14, -.40, .40, 1.14):
                        out.append([round(cx + dx, 3), round(team + 1.6 + r.gauss(0, .04), 3), round(r.gauss(0, 2), 1), 2, 0, round(r.uniform(.98, 1.03), 3), round(r.uniform(.9, 1.1), 3)])
                y += 1.25
                if y > team + 6.2:
                    for dx in (-.55, .55):
                        man(cx + dx, team + 6.3, 0, 0, 0, 0)
                continue
            t = max(0, (y - (end - 9)) / 9)                # fewer, and more of them broken, at the back
            for dx in (-1.2, -.4, .4, 1.2):
                man(cx + dx, y, 0, 0 if r.random() < .9 else 1, .03 + .75 * t * t, .02 + .4 * t)
            y += r.uniform(1.2, 1.3)
    for s in (-1, 1):                                     # the flanks: one file facing out, one facing the front
        y = 9.0
        while y < 44:
            man(s * 28.35, y, s * 90, 0, .06); man(s * 27.5, y + .5, 0, 0, .06)
            y += 1.3
    return out


if __name__ == '__main__':
    a = army()
    here = os.path.dirname(os.path.abspath(__file__))
    p = os.path.join(here, '..', '..', 'apps', 'qin', 'public', 'models'); os.makedirs(p, exist_ok=True)
    json.dump(a, open(os.path.join(p, 'army.json'), 'w'), separators=(',', ':'))
    print(len(a), 'figures', sum(x[3] == 2 for x in a), 'horses')
