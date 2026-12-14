/* 学習データの書き出し・読み込み(ブラウザでも Node でも使える) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.KakuuData = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const VERSION = 1;
  const DEFAULT_SETTINGS = { peekSeconds: 3, strictness: "easy", speech: true };
  const MARKS = ["practice", "done"];
  const int = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e6) : 0);
  const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  /* テストの けっかは exam.js で たしかめる(ブラウザでは data.js より まえに よみこむ) */
  const EXAM = typeof module === "object" && module.exports ? require("./exam.js") : self.KakuuExam;

  function cleanSettings(s) {
    s = s && typeof s === "object" ? s : {};
    const out = Object.assign({}, DEFAULT_SETTINGS);
    if ([2, 3, 4, 5].includes(Number(s.peekSeconds))) out.peekSeconds = Number(s.peekSeconds);
    if (["easy", "normal", "strict"].includes(s.strictness)) out.strictness = s.strictness;
    if (typeof s.speech === "boolean") out.speech = s.speech;
    return out;
  }
  function cleanRecord(r) {
    r = r && typeof r === "object" ? r : {};
    const w = {};
    if (r.wrongStrokes && typeof r.wrongStrokes === "object") {
      Object.keys(r.wrongStrokes).forEach((k) => { if (/^\d{1,2}$/.test(k)) w[k] = int(r.wrongStrokes[k]); });
    }
    return { practice: int(r.practice), stage1Done: int(r.stage1Done), stage2Done: int(r.stage2Done),
      peeks: int(r.peeks), hints: int(r.hints), lastDate: isDate(r.lastDate) ? r.lastDate : "", wrongStrokes: w };
  }
  function cleanRecords(rs) {
    const out = {};
    if (rs && typeof rs === "object") Object.keys(rs).forEach((k) => { if (k.length <= 2) out[k] = cleanRecord(rs[k]); });
    return out;
  }
  function cleanMarks(ms) {
    const out = {};
    if (ms && typeof ms === "object") Object.keys(ms).forEach((k) => { if (k.length <= 2 && MARKS.includes(ms[k])) out[k] = ms[k]; });
    return out;
  }

  function makeExport(state, now = new Date()) {
    return { app: "kakuu", version: VERSION, exportedAt: now.toISOString(),
      settings: cleanSettings(state.settings), records: cleanRecords(state.records), marks: cleanMarks(state.marks),
      tests: EXAM.cleanResults(state.tests) };
  }
  /* 読み込んだ中身をたしかめる。だめなら { ok:false, error } */
  function parse(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: "json" }; }
    if (!obj || obj.app !== "kakuu") return { ok: false, error: "app" };
    if (obj.version !== VERSION) return { ok: false, error: "version" };
    if (typeof obj.records !== "object" || obj.records === null) return { ok: false, error: "records" };
    return { ok: true, data: { settings: cleanSettings(obj.settings), records: cleanRecords(obj.records),
      marks: cleanMarks(obj.marks), tests: EXAM.cleanResults(obj.tests), exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : "" } };
  }
  const better = (a, b) => (a.practice !== b.practice ? (a.practice > b.practice ? a : b) : (a.lastDate >= b.lastDate ? a : b));
  /* まぜる: 同じ漢字は、れんしゅうの回数が多いほうを残す。しるしは「おぼえた」を優先。テストは 両方を あわせる */
  function merge(cur, inc) {
    const records = Object.assign({}, cleanRecords(cur.records));
    const incR = cleanRecords(inc.records);
    Object.keys(incR).forEach((k) => { records[k] = records[k] ? better(records[k], incR[k]) : incR[k]; });
    const marks = Object.assign({}, cleanMarks(cur.marks));
    const incM = cleanMarks(inc.marks);
    Object.keys(incM).forEach((k) => { if (marks[k] !== "done") marks[k] = incM[k]; });
    return { settings: cleanSettings(cur.settings), records, marks, tests: EXAM.mergeResults(cur.tests, inc.tests) };
  }

  /* ---------- CSV(Excel で ひらけるように BOM つき UTF-8) ---------- */
  const CSV_HEAD = ["もじ", "しるし", "れんしゅう回数", "なぞる合格", "みないで合格", "みかえす回数", "ヒント回数", "さいごの日", "まちがえた画"];
  const CSV_NUM = { "れんしゅう回数": "practice", "なぞる合格": "stage1Done", "みないで合格": "stage2Done", "みかえす回数": "peeks", "ヒント回数": "hints" };
  const MARK_JA = { practice: "みた", done: "おぼえた" };
  const csvCell = (v) => { const s = String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  /* order: ならべる じゅんばんの もじ。わたすと、この なかの もじ だけを かきだす */
  function toCSV(state, order) {
    const records = cleanRecords(state.records), marks = cleanMarks(state.marks);
    let keys = [...new Set([...Object.keys(records), ...Object.keys(marks)])];
    if (Array.isArray(order)) keys = order.filter((k) => keys.includes(k));
    const rows = keys.map((k) => {
      const r = records[k] || cleanRecord({});
      const wrong = Object.keys(r.wrongStrokes).filter((i) => r.wrongStrokes[i] > 0)
        .sort((a, b) => a - b).map((i) => `${Number(i) + 1}:${r.wrongStrokes[i]}`).join(";");
      return [k, MARK_JA[marks[k]] || "", r.practice, r.stage1Done, r.stage2Done, r.peeks, r.hints, r.lastDate, wrong].map(csvCell).join(",");
    });
    return "\ufeff" + [CSV_HEAD.join(","), ...rows].join("\r\n") + "\r\n";
  }
  function csvRows(text) {
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  /* Excel で ひらくと 2026/1/5 の かたちに なることも ある */
  const csvDate = (s) => { const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(s).trim()); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };
  function parseCSV(text) {
    const rows = csvRows(String(text).replace(/^\ufeff/, ""));
    const head = rows.length ? rows[0].map((h) => h.trim()) : [];
    if (head[0] !== "もじ") return { ok: false, error: "csv" };
    const col = (name) => head.indexOf(name);
    const records = {}, marks = {};
    rows.slice(1).forEach((r) => {
      const k = (r[0] || "").trim(); if (!k || k.length > 2) return;
      const at = (name) => (col(name) >= 0 ? (r[col(name)] || "").trim() : "");
      const m = at("しるし"), mk = m === "おぼえた" || m === "done" ? "done" : m === "みた" || m === "practice" ? "practice" : "";
      if (mk) marks[k] = mk;
      const rec = { lastDate: csvDate(at("さいごの日")), wrongStrokes: {} };
      Object.keys(CSV_NUM).forEach((name) => { rec[CSV_NUM[name]] = Number(at(name)) || 0; });
      at("まちがえた画").split(/[;;]/).forEach((p) => {
        const w = /^(\d{1,2})[::](\d+)$/.exec(p.trim()); if (w && Number(w[1]) >= 1) rec.wrongStrokes[Number(w[1]) - 1] = Number(w[2]);
      });
      const c = cleanRecord(rec);
      if (c.practice || c.stage1Done || c.stage2Done || c.peeks || c.hints || c.lastDate || Object.keys(c.wrongStrokes).length) records[k] = c;
    });
    return { ok: true, data: { settings: null, records, marks } };
  }
  function summary(data) {
    const rec = Object.keys(data.records).filter((k) => data.records[k].practice > 0).length;
    const m = Object.values(data.marks);
    return { practiced: rec, seen: m.filter((v) => v === "practice").length, done: m.filter((v) => v === "done").length,
      tests: EXAM.cleanResults(data.tests).length };
  }
  return { VERSION, DEFAULT_SETTINGS, cleanSettings, cleanRecord, makeExport, parse, merge, summary, toCSV, parseCSV };
});
