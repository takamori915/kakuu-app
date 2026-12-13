"""小学校の漢字(KanjiVG の線)をまとめて作る。
   1) KanjiVG から線のデータを tools/kanji_info/kvg_g<学年>.json に書き出す(KanjiVG があるときだけ)
   2) docs/kanji/g<学年>.js(よみ・いみ・れい・ことば)を作る
   3) 動画 docs/videos/kj_<コード>.mp4 を作る(ないものだけ)
   実行: cd tools && python3 build_kanji.py <学年> [data|video] [パート番号 パート数]
   KanjiVG: https://kanjivg.tagaini.net(CC BY-SA 3.0)。git clone して、場所を環境変数 KANJIVG で指定"""
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, '..', 'docs')


def info(grade):
    m = importlib.import_module(f'kanji_info.g{grade}')
    return getattr(m, f'G{grade}')


def key(ch):
    return f'kj_{ord(ch):x}'


def kvg_file(grade):
    return os.path.join(HERE, 'kanji_info', f'kvg_g{grade}.json')


def load_specs(grade):
    """{字: spec}(gen.py の形)。線のデータは kvg_g<学年>.json から"""
    import kvg
    with open(kvg_file(grade), encoding='utf-8') as f:
        raw = json.load(f)
    return {ch: kvg.spec_from(ch, d['types'], d['paths']) for ch, d in raw.items()}


def build_data(grade):
    import kvg
    rows = info(grade)
    if os.path.isdir(os.path.join(kvg.KVG, 'kanji')):
        raw = {}
        for r in rows:
            st = kvg.strokes(r[0])
            raw[r[0]] = {'types': [t for t, _ in st], 'paths': [[[x, y] for x, y in p] for _, p in st]}
        with open(kvg_file(grade), 'w', encoding='utf-8') as f:
            json.dump(raw, f, ensure_ascii=False, separators=(',', ':'))
    specs = load_specs(grade)
    out = []
    for ch, on, kun, mean, ex_k, ex_r, emo, words in rows:
        out.append(dict(k=ch, on=on, kun=kun, mean=mean, ex=[ex_k, ex_r, emo], words=[list(w) for w in words],
                        grade=grade, strokes=len(specs[ch]['paths']), video=f'videos/{key(ch)}.mp4', note=''))
    os.makedirs(os.path.join(DOCS, 'kanji'), exist_ok=True)
    js = (f'/* {grade}年生の漢字。tools/build_kanji.py で作る(手で直さない)。\n'
          '   書き順の線: KanjiVG (https://kanjivg.tagaini.net) CC BY-SA 3.0 */\n'
          '(window.KANJI_MORE = window.KANJI_MORE || []).push(\n'
          + ',\n'.join('  ' + json.dumps(d, ensure_ascii=False) for d in out) + '\n);\n')
    with open(os.path.join(DOCS, 'kanji', f'g{grade}.js'), 'w', encoding='utf-8') as f:
        f.write(js)
    print(len(out), 'kanji ->', f'docs/kanji/g{grade}.js')


def build_video(grade, part=0, parts=1):
    import gen
    specs = load_specs(grade)
    for i, (ch, sp) in enumerate(specs.items()):
        if i % parts != part:
            continue
        out = os.path.join(DOCS, 'videos', f'{key(ch)}.mp4')
        if os.path.exists(out):
            continue
        gen.SPECS[key(ch)] = sp
        gen.Maker(key(ch)).render(out)


if __name__ == '__main__':
    g = int(sys.argv[1])
    mode = sys.argv[2] if len(sys.argv) > 2 else 'data'
    if mode == 'data':
        build_data(g)
    else:
        part, parts = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
        build_video(g, part, parts)
