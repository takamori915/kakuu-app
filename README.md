# かきじゅんずかん

ひらがな・カタカナ・数字・漢字の書き順動画を一覧・検索できるページ。

- `docs/index.html` … 一覧ページ(動画は `docs/videos/`)
- `tools/` … 動画の作成スクリプト(Python + PIL + numpy + ffmpeg)
  - `kana_data.py` … 各字の線のデータ
  - `gen.py` / `allspecs.py` / `renderall.py` … 動画の生成
  - `sheet.py` … 線を確認するための方眼シート

書き順は自作です。学校の見本と異なる場合があります。

## れんしゅう機能(なぞる・みないで かく)

漢字・ひらがな・カタカナ・数字の「どうが」のとなりに「れんしゅう」を追加しました。

- ① なぞる: うすい見本をなぞる。画ごとに書き順をチェック(まちがえたら赤く消えて、正しい画を光らせる)
- ② みないで かく: 見本を消した枠に書く。「みかえす」(押すと設定した秒数だけ見本を出す)、「ヒント」(次の1画だけ表示)
- 書き終えたら、見本の線を重ねて見くらべる
- よみあげ(ブラウザの読み上げ機能)・「こえに だして よんでみよう」
- 「せってい・きろくの ほぞん」: みかえす秒数・チェックの厳しさ・よみあげの切りかえ、きろくの書き出し/読み込み(JSON)

### ファイル
- `docs/check.js` … 書き順チェック(見本の線と、書いた線をくらべる)
- `docs/data.js` … きろくの書き出し・読み込み(形式のチェック、まぜる/おきかえる)
- `docs/practice.js` / `docs/practice.css` … れんしゅうの画面
- `docs/strokes.json` … 各字の線のデータ。`tools/export_strokes.py` で作る(動画と同じデータ)
- `tools/kanji_more.py` … 1年生の漢字の線のデータ(一二三十八力人入小)
- `tools/alpha_data.py` … 英語(A〜Z・a〜z)の線のデータと、ことば(絵文字つき)。動画は `tools/render_alpha.py` で `docs/videos/u_A.mp4` `l_a.mp4` を作る

### テスト
```
node --test tests/*.test.js
```

### 小学校の漢字(KanjiVG の線から作る)
書き順の線は [KanjiVG](https://kanjivg.tagaini.net)(Ulrich Apel, CC BY-SA 3.0)を使っています。動画はフォントではなく、この線を手書き風に太らせて描きます(なぞる練習の線と同じ形)。

1. KanjiVG を取ってくる: `git clone --depth 1 https://github.com/KanjiVG/kanjivg.git /tmp/ext/kvg/kanjivg`(別の場所なら環境変数 `KANJIVG`)
2. `tools/kanji_info/g<学年>.py` に よみ・いみ・れい・ことば を書く
3. `cd tools && python3 build_kanji.py <学年> data` … 線のデータ `kanji_info/kvg_g<学年>.json` と `docs/kanji/g<学年>.js` を作る
4. `python3 build_kanji.py <学年> video 0 4` 〜 `3 4` を同時に動かす … 動画 `docs/videos/kj_<コード>.mp4`
5. `python3 export_strokes.py` … `docs/strokes.json` を作りなおす
6. `docs/index.html` に `<script src="kanji/g<学年>.js">` を足す
7. 書き順の確認用の画像: `python3 kvg_check.py 出力.png 字字字…`

### 新しい字を足すとき(手作りの線)
1. `tools/kanji_more.py`(またはkana_data.py)に線のデータを足す
2. `python3 tools/gen.py render <キー> docs/videos/<名前>.mp4` で動画を作る
3. `cd tools && python3 export_strokes.py` で `docs/strokes.json` を作りなおす
4. `docs/index.html` の `KANJI` に1行足す

### ブランチ
`feature/*` → `develop` → `main`(GitHub Pagesは `main` の `docs/` を公開)
