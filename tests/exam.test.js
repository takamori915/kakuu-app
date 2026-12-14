const test = require("node:test");
const assert = require("node:assert");
const X = require("../docs/exam.js");
const D = require("../docs/data.js");

const at = (i) => new Date(Date.UTC(2026, 11, 1, 0, i));
const res = (i, items, cat = "kanji") => X.makeResult({ cat, items, now: at(i) });

test("てんすうは 100てん まん(まるめる)", () => {
  assert.strictEqual(X.score([{ ok: true }, { ok: true }, { ok: false }]), 67);
  assert.strictEqual(X.score([]), 0);
  const r = res(0, [{ k: "雨", ok: true }, { k: "水", ok: false }]);
  assert.strictEqual(r.score, 50);
  assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.strictEqual(r.cat, "kanji");
});

test("もんだいは おなじ 字を 2かい ださず、たりなければ あるだけ", () => {
  let n = 0; const rnd = () => ((n = (n * 7 + 3) % 10) / 10);
  const p = X.pick(["一", "二", "三", "一"], 10, rnd);
  assert.strictEqual(p.length, 3);
  assert.deepStrictEqual([...p].sort(), ["一", "三", "二"]);
  assert.strictEqual(X.pick(["一", "二", "三"], 2, rnd).length, 2);
});

test("けっかは あたらしい 100かい だけ のこす・おなじ ものは 1つ", () => {
  let list = [];
  for (let i = 0; i < 105; i++) list = X.addResult(list, res(i, [{ k: "一", ok: true }]));
  assert.strictEqual(list.length, X.MAX_RESULTS);
  assert.strictEqual(list[0].at, at(5).toISOString());
  assert.strictEqual(X.mergeResults(list, list).length, 100);
});

test("へんな けっかは すてる・なおす", () => {
  const list = X.cleanResults({ list: [null, { at: "きのう", items: [{ k: "一", ok: true }] }, { at: at(1).toISOString(), items: [] },
    { at: at(2).toISOString(), cat: "x", score: 999, items: [{ k: "雨", ok: "yes" }, { k: "ながすぎる", ok: true }, { k: "水", ok: true }] }] });
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].cat, "mix");
  assert.strictEqual(list[0].score, 50);   /* てんすうは つけなおす */
  assert.deepStrictEqual(list[0].items, [{ k: "雨", ok: false }, { k: "水", ok: true }]);
});

test("にがてな 字: さいごが × の 字を、まちがえが おおい じゅんに。◯が とれたら はずれる", () => {
  const list = [res(1, [{ k: "雨", ok: false }, { k: "水", ok: false }, { k: "大", ok: false }]),
    res(2, [{ k: "雨", ok: false }, { k: "大", ok: true }])];
  assert.deepStrictEqual(X.weak(list).map((t) => [t.k, t.wrong]), [["雨", 2], ["水", 1]]);
  const s = X.stats(list);
  assert.deepStrictEqual([s["大"].ok, s["大"].wrong, s["大"].last], [1, 1, true]);
});

test("もんだいの みせかた: 字を □ に して、こたえを みせない", () => {
  const kanji = { k: "雨", cat: "kanji", on: ["ウ"], kun: ["あめ", "あま"], ex: ["雨が ふって きた", "あめが ふって きた", "🌧️"] };
  const p = X.prompt(kanji);
  assert.strictEqual(p.lines[0].text, "□が ふって きた");
  assert.strictEqual(p.say, "あめが ふって きた");
  assert.strictEqual(p.pic, "🌧️");
  assert.ok(p.lines.every((l) => !l.text.includes("雨")));

  const kata = X.prompt({ k: "ア", cat: "katakana", ex: ["アイス", "アイス", "🍨"] });
  assert.deepStrictEqual(kata.lines.map((l) => l.text), ["あ", "□イス"]);
  assert.strictEqual(kata.say, "ア");

  const up = X.prompt({ k: "A", cat: "upper", alpha: { name: "エイ", w: "Apple", jp: "りんご", e: "🍎" } });
  assert.deepStrictEqual(up.lines.map((l) => l.text), ["エイ", "□pple"]);
  assert.strictEqual(up.lang, "en-US");

  const num = X.prompt({ k: "4", cat: "number", sub: "よん し" });
  assert.deepStrictEqual([num.lines[0].text, num.say], ["よん", "よん"]);
});

test("テストの CSV は 1かい 1ぎょう(BOM つき)", () => {
  const csv = X.toCSV([res(1, [{ k: "雨", ok: true }, { k: "水", ok: false }])]);
  assert.ok(csv.startsWith("﻿ひにち,"));
  const row = csv.trim().split("\r\n")[1].split(",");
  assert.deepStrictEqual(row.slice(2), ["かんじ", "2", "50", "雨", "水"]);
});

test("きろくの ファイルに テストも はいる・まぜると あわさる", () => {
  const tests = [res(1, [{ k: "雨", ok: true }])];
  const out = D.makeExport({ records: {}, marks: {}, tests });
  const r = D.parse(JSON.stringify(out));
  assert.ok(r.ok);
  assert.strictEqual(r.data.tests.length, 1);
  assert.strictEqual(D.summary(r.data).tests, 1);
  /* まえの 版の ファイル(tests なし)も よめる */
  assert.deepStrictEqual(D.parse(JSON.stringify({ app: "kakuu", version: 1, records: {} })).data.tests, []);
  const m = D.merge({ records: {}, marks: {}, tests }, { records: {}, marks: {}, tests: [...tests, res(2, [{ k: "水", ok: false }])] });
  assert.strictEqual(m.tests.length, 2);
  assert.strictEqual(D.merge({ records: {}, marks: {}, tests }, { records: {}, marks: {} }).tests.length, 1);
});

test("がくねんは かんじの 1〜6ねん だけ のこす・きろくの なまえに でる", () => {
  const r = X.makeResult({ cat: "kanji", grade: 3, items: [{ k: "悪", ok: true }], now: at(5) });
  assert.strictEqual(r.grade, 3);
  assert.strictEqual(X.catLabel(r), "かんじ 3ねん");
  assert.strictEqual(X.makeResult({ cat: "hiragana", grade: 2, items: [{ k: "あ", ok: true }] }).grade, undefined);
  assert.strictEqual(X.makeResult({ cat: "kanji", grade: 9, items: [{ k: "雨", ok: true }] }).grade, undefined);
  assert.strictEqual(X.catLabel(res(1, [{ k: "雨", ok: true }])), "かんじ");
  const back = X.cleanResults([JSON.parse(JSON.stringify(r)), { ...res(2, [{ k: "雨", ok: true }]), grade: "3" }]);
  assert.strictEqual(back.find((x) => x.at === r.at).grade, 3);
  assert.strictEqual(back.find((x) => x.at !== r.at).grade, undefined);
  const row = X.toCSV([r]).trim().split("\r\n")[1].split(",");
  assert.strictEqual(row[2], "かんじ 3ねん");
});
