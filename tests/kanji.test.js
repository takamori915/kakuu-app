const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const DOCS = path.join(__dirname, "..", "docs");
const files = fs.readdirSync(path.join(DOCS, "kanji")).filter((f) => /^g\d\.js$/.test(f)).sort();
const ctx = { window: {} };
vm.createContext(ctx);
files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(DOCS, "kanji", f), "utf8"), ctx));
const list = ctx.window.KANJI_MORE || [];
const strokes = JSON.parse(fs.readFileSync(path.join(DOCS, "strokes.json"), "utf8"));
const html = fs.readFileSync(path.join(DOCS, "index.html"), "utf8");

test("学年ごとの漢字ファイルが index.html から読みこまれる", () => {
  assert.ok(files.length > 0);
  files.forEach((f) => assert.ok(html.includes(`src="kanji/${f}`), f));
});

test("漢字は1字1回だけ(もとの13字とも かさならない)", () => {
  const ks = list.map((d) => d.k);
  assert.strictEqual(new Set(ks).size, ks.length);
  const head = html.slice(html.indexOf("const KANJI = ["), html.indexOf("];", html.indexOf("const KANJI = [")));
  ks.forEach((k) => assert.ok(!head.includes(`k: "${k}"`), k));
});

test("どの字にも よみ・いみ・れい・ことば・動画・線のデータがある", () => {
  list.forEach((d) => {
    assert.ok(d.on.length + d.kun.length > 0, d.k);
    assert.ok(d.mean && d.ex.length === 3 && d.ex.every(Boolean), d.k);
    assert.strictEqual(d.words.length, 3, d.k);
    assert.ok(d.grade >= 1 && d.grade <= 6, d.k);
    assert.ok(fs.existsSync(path.join(DOCS, d.video)), d.video);
    const s = strokes[d.k];
    assert.ok(s, d.k);
    assert.strictEqual(s.paths.length, d.strokes, d.k);
    assert.strictEqual(s.rows.length, d.strokes, d.k);
  });
});
