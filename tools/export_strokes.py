"""練習機能(なぞる・書き順チェック)用に、各字の線のデータを docs/strokes.json に書き出す。
   動画を作るときの線のデータ(gen.py / kanji_more.py / kana_data.py)をそのまま使う。
   実行: cd tools && python3 export_strokes.py"""
import json
import gen
import allspecs
import alpha_data
import glob, os, re
import build_kanji

out = {}
# KanjiVG の漢字(tools/kanji_info/kvg_g<学年>.json)
kvg_specs = []
for fn in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kanji_info', 'kvg_g*.json'))):
    kvg_specs += list(build_kanji.load_specs(int(re.search(r'g(\d+)', os.path.basename(fn)).group(1))).values())
for spec in list(gen.SPECS.values()) + list(allspecs.all_specs().values()) + list(alpha_data.specs().values()) + kvg_specs:
    ch = spec.get('glyph') and spec['ch'] or spec['ch']
    out[ch] = {
        'paths': [[[round(x), round(y)] for x, y in p] for p in spec['paths']],
        'rows': list(spec['rows']),
    }
with open('../docs/strokes.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print(len(out), 'chars')
