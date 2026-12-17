# Turns the white background of the V-Pet GIFs (and Yggdrasil's image) transparent with an edge flood fill,
# so white INSIDE the sprite (eyes, highlights) stays white. Needs Pillow.
#   python3 src/make-transparent.py
from PIL import Image
from collections import deque
import glob, os

def flood(im, tol):
    im = im.convert('RGBA'); w, h = im.size; px = im.load()
    seen = bytearray(w * h); q = deque()
    for x in range(w): q.append((x, 0)); q.append((x, h - 1))
    for y in range(h): q.append((0, y)); q.append((w - 1, y))
    white = lambda p: p[0] >= 255 - tol and p[1] >= 255 - tol and p[2] >= 255 - tol
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or seen[y * w + x]: continue
        seen[y * w + x] = 1
        if not white(px[x, y]): continue
        px[x, y] = (255, 255, 255, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return im

os.makedirs('sprites-png', exist_ok=True)
for f in sorted(glob.glob('sprites/*.gif')):
    flood(Image.open(f), 8).save('sprites-png/' + os.path.basename(f)[:-4] + '.png', optimize=True)

# Yggdrasil (JPEG, so a looser tolerance plus a 2-pixel halo clean-up)
src = 'world-src/assets/yggdrasil-original.jpg'
if os.path.exists(src):
    im = flood(Image.open(src), 40); w, h = im.size; px = im.load()
    for _ in range(2):
        rm = [(x, y) for y in range(h) for x in range(w) if px[x, y][3] and min(px[x, y][:3]) > 205 and any(
            0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        for x, y in rm: px[x, y] = (255, 255, 255, 0)
    im.save('world-src/assets/yggdrasil.png', optimize=True)
print('done')
