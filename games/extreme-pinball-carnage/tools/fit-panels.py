#!/usr/bin/env python3
"""Turns the owner's three painted panels into the zone backgrounds (www/art/graveyard/bg-*.png).

   python3 tools/fit-panels.py <bottom.jpg> <middle.jpg> <top.jpg>

Each panel is scaled to 1080 x 1920 (2 pixels per table unit). Where two panels meet, the upper panel's
drain sits about 27 units left of the lower panel's top channel, so the last 65 units of the Chapel's and
the Tower's drain walls are bent over to meet the channel below (tools/build-table.py bends the real walls
the same way). Needs Pillow.
"""
import sys, os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www', 'art', 'graveyard')
S = 2  # pixels per unit


def bend_drain(im, left, right):
    """Lean the drain walls from x=left/right (at y 895) to x=240/303 (at y 960)."""
    src = im.copy()
    px, sp = im.load(), src.load()
    for yp in range(895 * S, 960 * S):
        t = (yp / S - 895) / 65
        keys = [(160, 0), (240, (240 - left) * t), (303, (303 - right) * t), (390, 0)]
        for xp in range(160 * S, 390 * S):
            x = xp / S
            for (x0, d0), (x1, d1) in zip(keys, keys[1:]):
                if x0 <= x <= x1:
                    d = d0 + (d1 - d0) * (x - x0) / (x1 - x0)
                    break
            sx = (x - d) * S
            i = int(sx); f = sx - i
            a, b = sp[i, yp], sp[min(i + 1, im.width - 1), yp]
            px[xp, yp] = tuple(round(a[k] * (1 - f) + b[k] * f) for k in range(3))
    return im


def fit(path, name, drain=None):
    im = Image.open(path).convert('RGB').resize((540 * S, 960 * S), Image.LANCZOS)
    if drain:
        im = bend_drain(im, *drain)
    out = os.path.join(OUT, 'bg-%s.png' % name)
    im.save(out, optimize=True)
    print('wrote', os.path.relpath(out))


if __name__ == '__main__':
    bottom, middle, top = sys.argv[1:4]
    fit(bottom, 'crypt')
    fit(middle, 'chapel', drain=(217, 270))
    fit(top, 'tower', drain=(219, 272))
