/* テスト: もんだいの えらびかた・もんだいの だしかた・てんすう・けっかの 保存(ブラウザでも Node でも使える) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KakuuExam = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const MAX_RESULTS = 100;   /* ユーザーごとに のこす テストの かず(あたらしい ほうから) */
  const SIZES = [5, 10];
  const CATS = ["hiragana", "katakana", "number", "kanji", "upper", "lower"];
  const CAT_JA = { hiragana: "ひらがな", katakana: "カタカナ", number: "すうじ", kanji: "かんじ", upper: "ABC", lower: "abc" };
  const MAX_TRIES = 3;       /* おなじ 画で かたちの まちがいが 3かい つづいたら × */

  const pad2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const hm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const isKey = (k) => typeof k === "string" && k.length >= 1 && k.length <= 2;

  /* ---------- てんすう ---------- */
  function score(items) {
    if (!items.length) return 0;
    return Math.round(items.filter((x) => x.ok).length / items.length * 100);
  }
  /* がくねん(かんじの 1〜6ねん)。ほかは null */
  const cleanGrade = (cat, g) => cat === "kanji" && Number.isInteger(g) && g >= 1 && g <= 6 ? g : null;
  function makeResult({ cat, grade = null, items, now = new Date() }) {
    const its = items.filter((x) => x && isKey(x.k)).map((x) => ({ k: x.k, ok: !!x.ok }));
    const c = CATS.includes(cat) ? cat : "mix", r = { at: now.toISOString(), date: ymd(now), time: hm(now), cat: c, score: score(its), items: its };
    const g = cleanGrade(c, grade); if (g) r.grade = g;
    return r;
  }
  /* きろくの なまえ(れい: かんじ 3ねん) */
  const catLabel = (r) => (CAT_JA[r.cat] || "いろいろ") + (r.grade ? ` ${r.grade}ねん` : "");

  /* ---------- 保存した けっかを たしかめる ---------- */
  function cleanResult(r) {
    if (!r || typeof r !== "object" || !Array.isArray(r.items)) return null;
    const items = r.items.filter((x) => x && isKey(x.k)).slice(0, 50).map((x) => ({ k: x.k, ok: x.ok === true }));
    if (!items.length || typeof r.at !== "string" || Number.isNaN(Date.parse(r.at))) return null;
    const cat = CATS.includes(r.cat) ? r.cat : "mix";
    const out = { at: new Date(r.at).toISOString(),
      date: typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : r.at.slice(0, 10),
      time: typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time : "",
      cat, score: score(items), items };
    const g = cleanGrade(cat, r.grade); if (g) out.grade = g;
    return out;
  }
  /* ふるい じゅん に ならべ、おなじ ものは 1つに、あたらしい 100かいぶん だけ のこす */
  function cleanResults(list) {
    const src = Array.isArray(list) ? list : list && Array.isArray(list.list) ? list.list : [];
    const seen = new Set(), out = [];
    src.map(cleanResult).filter(Boolean).forEach((r) => {
      const id = r.at + r.cat + r.items.map((x) => x.k).join("");
      if (!seen.has(id)) { seen.add(id); out.push(r); }
    });
    out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    return out.slice(-MAX_RESULTS);
  }
  const addResult = (list, r) => cleanResults([...cleanResults(list), r]);
  const mergeResults = (a, b) => cleanResults([...cleanResults(a), ...cleanResults(b)]);

  /* ---------- もじごとの せいせき ---------- */
  function stats(results) {
    const s = {};
    cleanResults(results).forEach((r) => r.items.forEach((x) => {
      const t = (s[x.k] = s[x.k] || { k: x.k, ok: 0, wrong: 0, last: true, lastDate: "" });
      if (x.ok) t.ok++; else t.wrong++;
      t.last = x.ok; t.lastDate = r.date;
    }));
    return s;
  }
  /* にがてな 字: さいごに × だった 字。まちがえが おおい じゅん。つぎに ◯ が とれたら はずれる */
  function weak(results) {
    return Object.values(stats(results)).filter((t) => !t.last)
      .sort((a, b) => b.wrong - a.wrong || (a.lastDate < b.lastDate ? 1 : a.lastDate > b.lastDate ? -1 : 0));
  }

  /* ---------- もんだいを えらぶ ---------- */
  function shuffle(a, rnd = Math.random) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* keys: だせる 字。n もん(たりなければ あるだけ)。おなじ 字は 2かい ださない */
  const pick = (keys, n, rnd) => shuffle([...new Set(keys)], rnd).slice(0, Math.max(0, n));

  /* ---------- もんだいの みせかた ---------- */
  const hide = (text, k) => String(text).split(k).join("□");
  const toHira = (c) => c.replace(/[ァ-ヶ]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 0x60));
  /* d: index.html の KANJI の 1つ。lines: [{ label, text, small }]、say/lang: 🔊 で よむ もの */
  function prompt(d) {
    const lines = [];
    let say = "", lang = "", pic = "";
    if (d.alpha) {
      lines.push({ label: d.cat === "upper" ? "おおもじ" : "こもじ", text: d.alpha.name });
      if (d.alpha.w.includes(d.k)) lines.push({ label: "ことば", text: hide(d.alpha.w, d.k), small: d.alpha.jp });
      pic = d.alpha.e || ""; say = d.k.toUpperCase(); lang = "en-US";
    } else if (d.cat === "number") {
      const r = String(d.sub || "").split(" ")[0];
      lines.push({ label: "よみ", text: r }); say = r;
    } else if (d.cat === "hiragana" || d.cat === "katakana") {
      if (d.cat === "katakana") lines.push({ label: "ひらがなで", text: toHira(d.k) });
      if (d.ex && d.ex[0].includes(d.k)) { lines.push({ label: "ことば", text: hide(d.ex[0], d.k) }); pic = d.ex[2] || ""; }
      say = d.k;
    } else {
      if (d.ex && d.ex[0].includes(d.k)) { lines.push({ label: "ぶん", text: hide(d.ex[0], d.k), small: d.ex[1] }); pic = d.ex[2] || ""; say = d.ex[1]; }
      if (d.kun && d.kun.length) lines.push({ label: "くんよみ", text: d.kun.join("、") });
      if (d.on && d.on.length) lines.push({ label: "おんよみ", text: d.on.join("、") });
      if (!say) say = [...(d.kun || []), ...(d.on || [])].join("、");
    }
    return { lines, pic, say, lang };
  }

  /* ---------- CSV(1かいの テストが 1ぎょう) ---------- */
  const CSV_HEAD = ["ひにち", "じかん", "しゅるい", "もんだいの かず", "てんすう", "◯の もじ", "×の もじ"];
  const cell = (v) => { const s = String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function toCSV(results) {
    const rows = cleanResults(results).map((r) => [r.date, r.time, catLabel(r), r.items.length, r.score,
      r.items.filter((x) => x.ok).map((x) => x.k).join(" "), r.items.filter((x) => !x.ok).map((x) => x.k).join(" ")].map(cell).join(","));
    return "﻿" + [CSV_HEAD.join(","), ...rows].join("\r\n") + "\r\n";
  }

  return { MAX_RESULTS, SIZES, CATS, CAT_JA, MAX_TRIES, score, makeResult, catLabel, cleanResult, cleanResults, addResult, mergeResults,
    stats, weak, shuffle, pick, prompt, toCSV };
});
