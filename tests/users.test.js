const test = require("node:test");
const assert = require("node:assert");
const U = require("../docs/users.js");

const fake = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test("はじめて ひらくと、まえの きろくを ユーザー1 に うつす(古いのは のこす)", () => {
  const st = fake({ "kanji-marks": '{"雨":"done"}', "kakuu-records": '{"雨":{"practice":2}}' });
  const s = U.create(st);
  assert.strictEqual(s.currentName, "ユーザー1");
  assert.deepStrictEqual(s.load("marks", {}), { 雨: "done" });
  assert.strictEqual(s.load("records", {})["雨"].practice, 2);
  assert.deepStrictEqual(s.load("settings", {}), {});
  assert.strictEqual(st.getItem("kanji-marks"), '{"雨":"done"}');
});

test("ユーザーごとに べつべつに 保存する", () => {
  const st = fake(), s = U.create(st);
  s.save("marks", { 水: "practice" });
  const r = s.add("はなこ"); assert.ok(r.ok);
  s.switchTo(r.id);
  assert.deepStrictEqual(s.load("marks", {}), {});
  s.save("marks", { 雨: "done" });
  s.switchTo("u1");
  assert.deepStrictEqual(s.load("marks", {}), { 水: "practice" });
  /* ひらきなおしても いまの ユーザーと 一覧が のこる */
  s.switchTo(r.id);
  const s2 = U.create(st);
  assert.strictEqual(s2.currentName, "はなこ");
  assert.strictEqual(s2.list().length, 2);
});

test("なまえの チェックと、さいごの ひとりは けせない", () => {
  const s = U.create(fake());
  assert.strictEqual(s.add("  ").error, "empty");
  assert.strictEqual(s.add("ユーザー1").error, "dup");
  assert.strictEqual(s.rename("u1", "たろう<b>").ok, true);
  assert.strictEqual(s.currentName, "たろうb");
  assert.strictEqual(s.remove("u1").error, "last");
  for (let i = 0; i < 9; i++) assert.ok(s.add("こ" + i).ok);
  assert.strictEqual(s.add("おおすぎ").error, "max");
});

test("けすと、その ユーザーの データも きえる", () => {
  const st = fake(), s = U.create(st);
  const id = s.add("じろう").id; s.switchTo(id); s.save("records", { 雨: {} });
  assert.ok(st.getItem(U.key(id, "records")));
  assert.ok(s.remove(id).ok);
  assert.strictEqual(s.current, "u1");
  assert.strictEqual(st.getItem(U.key(id, "records")), null);
});

test("こわれた 保存データは つかわない", () => {
  const s = U.create(fake({ "kakuu-users": '{"current":"x","list":[{"id":"../a","name":"x"},{"id":"u3","name":""}]}' }));
  assert.deepStrictEqual(s.list(), [{ id: "u1", name: "ユーザー1" }]);
});

test("テストの けっかも ユーザーごと。ユーザーを けすと きえる", () => {
  const st = fake(), s = U.create(st);
  s.save("tests", { list: [1] });
  const r = s.add("たろう"); s.switchTo(r.id);
  assert.deepStrictEqual(s.load("tests", { list: [] }), { list: [] });
  s.remove(r.id);
  s.switchTo("u1");
  assert.deepStrictEqual(s.load("tests", {}), { list: [1] });
  assert.strictEqual(st.getItem(U.key(r.id, "tests")), null);
});
