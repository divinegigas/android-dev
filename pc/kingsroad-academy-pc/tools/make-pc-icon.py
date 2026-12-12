# Builds the PC launcher icon (512 x 512) from the Android adaptive icon's foreground, on the same warm
# rounded-square background the Android square icon uses (tools/make-icon.js).
import sys, math
from PIL import Image, ImageDraw, ImageFilter
fg_path, out = sys.argv[1], sys.argv[2]
N = 512
# radial background: #6a3a1c at the centre-top, #3a1a0c, #160a04 at the edges
bg = Image.new('RGBA', (N, N))
px = bg.load()
stops = [(0, (0x6a, 0x3a, 0x1c)), (0.6, (0x3a, 0x1a, 0x0c)), (1, (0x16, 0x0a, 0x04))]
def col(t):
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if t <= b:
            k = (t - a) / (b - a)
            return tuple(round(ca[i] + (cb[i] - ca[i]) * k) for i in range(3))
    return stops[-1][1]
cx, cy, R = N / 2, N * 0.4, N * 0.75
for y in range(N):
    for x in range(N):
        t = min(1, math.hypot(x - cx, y - cy) / R)
        px[x, y] = col(t) + (255,)
mask = Image.new('L', (N * 4, N * 4), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, N * 4 - 1, N * 4 - 1], radius=int(N * 4 * 0.18), fill=255)
mask = mask.resize((N, N), Image.LANCZOS)
icon = Image.new('RGBA', (N, N), (0, 0, 0, 0))
icon.paste(bg, (0, 0), mask)
# the foreground was drawn with its art at 0.56 of the size; the square icon shows it at 0.8
fg = Image.open(fg_path).convert('RGBA')
scale = N * 0.8 / (fg.width * 0.56)
size = round(fg.width * scale)
fg = fg.resize((size, size), Image.LANCZOS)
off = (N - size) // 2
fg = fg.crop((-off, -off, -off + N, -off + N))
icon.alpha_composite(fg)
icon.save(out, optimize=True)
print(out, icon.size)
