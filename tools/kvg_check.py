"""確認用: 字ごとに「画のわりあて(色)+ KanjiVG の線」を並べた画像を作る。
   実行: python3 kvg_check.py 出力.png 字字字..."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import gen, kvg

COLS = np.array([(230, 60, 60), (60, 160, 60), (60, 60, 230), (200, 150, 0), (160, 60, 200), (0, 170, 170),
                 (120, 120, 0), (200, 80, 160), (90, 90, 90), (255, 120, 0), (0, 120, 255), (120, 0, 0)], np.uint8)


def tile(ch, sz=240):
    sp = kvg.brush_spec(ch)
    a, A, T, A2, T2 = gen.build_maps(sp)
    img = np.full((gen.P, gen.P, 3), 255, np.uint8)
    m = A >= 0
    img[m] = COLS[A[m] % len(COLS)]
    m2 = A2 >= 0
    img[m2] = (img[m2] * 0.4 + COLS[A2[m2] % len(COLS)] * 0.6).astype(np.uint8)
    im = Image.fromarray(img)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(gen.UIB, 26)
    for i, p in enumerate(sp['paths']):
        q = [(x * gen.K, y * gen.K) for x, y in p]
        d.line(q, fill=(0, 0, 0), width=2)
        d.text(q[0], str(i + 1), font=f, fill=(0, 0, 0))
    return im.resize((sz, sz))


chars = sys.argv[2]
n = len(chars)
cols = 6
sheet = Image.new('RGB', (cols * 240, ((n + cols - 1) // cols) * 240), 'white')
for i, ch in enumerate(chars):
    sheet.paste(tile(ch), ((i % cols) * 240, (i // cols) * 240))
sheet.save(sys.argv[1])
