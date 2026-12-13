"""KanjiVG(https://kanjivg.tagaini.net / CC BY-SA 3.0)の書き順データを、gen.py の spec にする。
   KanjiVG のフォルダは環境変数 KANJIVG で指定(既定: /tmp/ext/kvg/kanjivg)。
   座標は 109×109 → 600×600。線は折れ線(数ピクセルごとの点)にする。"""
import os
import re
import xml.etree.ElementTree as ET
import numpy as np

KVG = os.environ.get('KANJIVG', '/tmp/ext/kvg/kanjivg')
NS = '{http://kanjivg.tagaini.net}'
TOK = re.compile(r'[MmCcSsLlHhVvZz]|-?\d*\.?\d+(?:e-?\d+)?')


def _bez(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n)[1:, None]
    return ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3


def parse_d(d):
    toks = TOK.findall(d)
    i, cmd = 0, None
    cur = np.zeros(2)
    start = cur
    last_c2 = None
    pts = []

    def num():
        nonlocal i
        v = float(toks[i]); i += 1
        return v
    while i < len(toks):
        if re.match(r'[A-Za-z]', toks[i]):
            cmd = toks[i]; i += 1
        rel = cmd.islower()
        c = cmd.upper()
        base = cur if rel else np.zeros(2)
        if c == 'M':
            cur = base + np.array([num(), num()]); start = cur; pts.append(cur); last_c2 = None
            cmd = 'l' if rel else 'L'
        elif c == 'L':
            cur = base + np.array([num(), num()]); pts.append(cur); last_c2 = None
        elif c == 'H':
            cur = np.array([(cur[0] if rel else 0) + num(), cur[1]]); pts.append(cur); last_c2 = None
        elif c == 'V':
            cur = np.array([cur[0], (cur[1] if rel else 0) + num()]); pts.append(cur); last_c2 = None
        elif c in 'CS':
            if c == 'C':
                p1 = base + np.array([num(), num()])
            else:
                p1 = 2 * cur - last_c2 if last_c2 is not None else cur
            p2 = base + np.array([num(), num()])
            p3 = base + np.array([num(), num()])
            n = max(4, int(np.hypot(*(p3 - cur)) / 2) + 2)
            pts.extend(_bez(cur, p1, p2, p3, n))
            last_c2 = p2; cur = p3
        elif c == 'Z':
            cur = start; pts.append(cur)
    return np.array(pts)


def simplify(pts, step=12.0):
    """600空間で、だいたい step ごとの点にする(はじめと終わりは残す)"""
    out = [pts[0]]
    acc = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        acc += float(np.hypot(*(b - a)))
        if acc >= step:
            out.append(b); acc = 0.0
    if np.hypot(*(out[-1] - pts[-1])) > 1e-6:
        if len(out) > 1 and np.hypot(*(out[-1] - pts[-1])) < step / 3:
            out[-1] = pts[-1]
        else:
            out.append(pts[-1])
    return [(round(float(x), 1), round(float(y), 1)) for x, y in out]


def strokes(ch):
    """[(kvg:type, [(x, y), ...]), ...] 600空間、書き順どおり"""
    fn = os.path.join(KVG, 'kanji', f'{ord(ch):05x}.svg')
    root = ET.parse(fn).getroot()
    out = []
    for p in root.iter('{http://www.w3.org/2000/svg}path'):
        if not p.get('id', '').startswith('kvg:'):
            continue
        pts = parse_d(p.get('d')) * (600 / 109)
        out.append((p.get(NS + 'type', ''), simplify(pts)))
    return out


# 画の形(kvg:type の1文字目)→ 子ども向けの言い方
TYPE = {
    '㇐': 'よこ', '㇑': 'たて', '㇒': 'ひだりへ はらう', '㇏': 'みぎへ はらう', '㇔': 'てん', '㇀': 'みぎうえへ はねあげる',
    '㇕': 'よこ → おれて たて', '㇆': 'よこ → おれて はねる', '㇚': 'たて → はねる', '㇙': 'たて → みぎうえへ はねる',
    '㇄': 'たて → おれて よこ', '㇗': 'たて → おれて よこ', '㇟': 'たて → まがって はねる', '㇂': 'そって はねる',
    '㇇': 'よこ → ひだりへ はらう', '㇖': 'よこ → はねる', '㇉': 'たて → おれて まがって はねる', '㇋': 'よこ → おれて はらう',
    '㇌': 'よこ → おれて ひだりへ はらう', '㇅': 'よこ → おれて よこ', '㇊': 'よこ → おれて たて → はねる',
    '㇈': 'よこ → おれて まがって はねる', '㇃': 'まがって はねる', '㇁': 'まがって はねる', '㇓': 'たて → ひだりへ はらう',
    '㇛': 'ひだりへ おれて みぎへ', '㇜': 'ひだりへ おれて はらう', '㇞': 'たて → おれて たて', '㇎': 'よこ → おれて たて',
    '㇍': 'よこ → おれて まがる', '㇘': 'みぎへ そって はねる',
}


def describe(t):
    t = t.split('/')[0]
    key = t[:1]
    s = TYPE.get(key, 'せん')
    return s


def brush_spec(ch, lw=34):
    st = strokes(ch)
    return spec_from(ch, [t for t, _ in st], [p for _, p in st], lw)


def spec_from(ch, types, paths, lw=34):
    """KanjiVG の線をそのまま太らせて使う(フォントなし)。字を 600 の枠の 9割ほどに広げる。
       paths は書き順どおりの線(600空間)"""
    c, s = 300, 1.08
    paths = [[(round(c + (x - c) * s, 1), round(c + (y - c) * s, 1)) for x, y in p] for p in paths]
    write = [round(float(np.clip(0.6 + _plen(p) / 500, 0.7, 1.8)), 1) for p in paths]
    return dict(ch=ch, paths=paths, rows=[describe(t) for t in types], types=list(types),
                write=write, cross=[], badge={}, brush=True, lw=lw, quick=len(paths) > 8)


def _plen(p):
    a = np.array(p, float)
    return float(np.hypot(*np.diff(a, axis=0).T).sum()) if len(a) > 1 else 0.0
