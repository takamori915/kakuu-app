const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../docs/check.js");
const S = JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/strokes.json"), "utf8"));

/* 点に じこくを つける。speed(f) は 線の すすみぐあい f(0〜1)での はやさ(1=ふつう) */
function timed(p, speed = () => 1, n = 60) {
  const pts = C.resample(p, n);
  const ts = [0];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    ts.push(ts[i - 1] + d / (speed(i / (n - 1)) * 1.0));   /* 1 単位/ms */
  }
  return { pts, ts };
}
const slowEnd = (f) => (f > 0.88 ? 0.2 : 1);

test("endKind: せつめいの ことばから きめる", () => {
  assert.strictEqual(C.endKind("たて → ひだりへ はねる"), "hane");
  assert.strictEqual(C.endKind("うえから ひだりへ はらう"), "harai");
  assert.strictEqual(C.endKind("よこに ながく ひく"), "tome");
  assert.strictEqual(C.endKind("ひだりへ ちょん"), null);
  assert.strictEqual(C.endKind("たてに てん"), null);
});

test("見本どおりの はやさの ままでも、はらい・はねの 画は 合格", () => {
  for (const ch of ["人", "入", "八", "大", "水", "小", "力", "字", "雨"]) {
    S[ch].paths.forEach((p, i) => {
      const kind = C.endKind(S[ch].rows[i]);
      if (kind !== "harai" && kind !== "hane") return;
      const { pts, ts } = timed(p);
      const r = C.checkEnd(pts, ts, ts[ts.length - 1] + 10, p, kind);
      assert.ok(r.ok, `${ch} ${i + 1}画目 ${kind}`);
    });
  }
});

test("はらいを とめて かくと だめ(ゆっくり おわる / とまってから はなす)", () => {
  const p = S["人"].paths[0];
  let { pts, ts } = timed(p, slowEnd);
  assert.deepStrictEqual(C.checkEnd(pts, ts, ts[ts.length - 1] + 10, p, "harai"), { ok: false, kind: "harai", got: "tome" });
  ({ pts, ts } = timed(p));
  assert.strictEqual(C.checkEnd(pts, ts, ts[ts.length - 1] + 300, p, "harai").ok, false);
});

test("とめ: ゆっくり とめれば 合格、はやいまま ぬけると だめ", () => {
  const p = S["一"].paths[0];
  let { pts, ts } = timed(p, slowEnd);
  assert.ok(C.checkEnd(pts, ts, ts[ts.length - 1] + 150, p, "tome").ok);
  ({ pts, ts } = timed(p));
  assert.deepStrictEqual(C.checkEnd(pts, ts, ts[ts.length - 1] + 5, p, "tome"), { ok: false, kind: "tome", got: "harai" });
});

test("はね: はねずに まっすぐ おわると だめ", () => {
  const p = S["水"].paths[0];
  const cut = p.slice(0, 2);   /* たて だけ(はね なし) */
  const { pts, ts } = timed(cut);
  assert.deepStrictEqual(C.checkEnd(pts, ts, ts[ts.length - 1] + 10, p, "hane"), { ok: false, kind: "hane", got: "none" });
});

test("じこくが ないときは とめ・はらいを みない", () => {
  const p = S["人"].paths[0];
  assert.ok(C.checkEnd(C.resample(p, 30), null, null, p, "harai").ok);
});

test("きびしさごとの あつかい: easy=みない、normal=こえかけ、strict=やりなおし", () => {
  assert.strictEqual(C.LEVELS.easy.end, "off");
  assert.strictEqual(C.LEVELS.normal.end, "warn");
  assert.strictEqual(C.LEVELS.strict.end, "fail");
});

test("はねが みじかい 画(折・前・姉 など)も、見本どおりなら 合格", () => {
  const bad = [];
  for (const [ch, v] of Object.entries(S)) {
    if (!/\p{Script=Han}/u.test(ch)) continue;
    v.paths.forEach((p, i) => {
      if (C.endKind((v.rows || [])[i]) !== "hane") return;
      const { pts, ts } = timed(p);
      if (!C.checkEnd(pts, ts, ts[ts.length - 1] + 10, p, "hane").ok) bad.push(`${ch}${i + 1}`);
    });
  }
  assert.deepStrictEqual(bad, []);
});
