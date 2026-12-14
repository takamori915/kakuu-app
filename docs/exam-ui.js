/* テストの がめん: えらぶ → もんだい(みないで かく)→ けっか → きろく
   practice.js の あとに 読み込む(KANJI, marks, $, esc, KakuuPractice, KakuuExam, KakuuCheck を使う)。 */
(function () {
  "use strict";
  const C = window.KakuuCheck, X = window.KakuuExam, P = window.KakuuPractice;

  /* ---------- 画面 ---------- */
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "exam-btn"; btn.id = "examBtn";
  btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-controls", "examScrim");
  btn.innerHTML = `<span aria-hidden="true">✏️</span>テストを する`;
  const row = document.createElement("div");
  row.className = "exam-row"; row.appendChild(btn);
  document.querySelector(".controls").after(row);   /* さがす の したに */

  const scrim = document.createElement("div");
  scrim.className = "scrim"; scrim.id = "examScrim"; scrim.hidden = true;
  scrim.innerHTML = `<div class="sheet small exam" role="dialog" aria-modal="true" aria-labelledby="exTitle">
    <div class="sheet-head"><h2 id="exTitle">テスト</h2><button class="icon-btn" id="exClose" type="button" aria-label="とじる">×</button></div>

    <div class="set-body" id="exSetup">
      <section class="ex-sec"><h3>もじの しゅるい</h3><div class="chips wrap" id="exCat" role="group" aria-label="もじの しゅるい"></div></section>
      <section class="ex-sec" id="exGradeSec"><h3>がくねん</h3><div class="chips wrap" id="exGrade" role="group" aria-label="がくねん"></div></section>
      <section class="ex-sec"><h3>もんだいの かず</h3><div class="chips wrap" id="exSize" role="group" aria-label="もんだいの かず"></div></section>
      <section class="ex-sec"><h3>だす もじ</h3><div class="chips wrap" id="exFrom" role="group" aria-label="だす もじ"></div></section>
      <p class="set-msg" id="exSetupMsg" aria-live="polite"></p>
      <div class="set-actions">
        <button class="pbtn primary" type="button" id="exStart">はじめる</button>
        <button class="pbtn" type="button" id="exOpenLog">📒 きろく</button>
      </div>
      <p class="set-note">よみや えを みて、みほん なしで かくよ。1かいで ただしく かけたら ◯。</p>
    </div>

    <div class="ex-q" id="exQ" hidden>
      <div class="ex-qhead"><span class="ex-count" id="exCount"></span><button class="spk-btn" type="button" id="exSay" aria-label="もんだいを きく">🔊</button></div>
      <div class="ex-prompt"><span class="pic" id="exPic" aria-hidden="true"></span><dl class="facts ex-facts" id="exFacts"></dl></div>
      <div class="pad-wrap ex-pad-wrap"><canvas class="pad" id="exPad" width="900" height="900" tabindex="0"
        role="img" aria-label="かく ところ。ゆびか マウスで かきます"></canvas></div>
      <p class="pmsg" id="exMsg" aria-live="polite"></p>
      <div class="pbtns">
        <button class="pbtn" type="button" id="exGiveUp">わからない</button>
        <button class="pbtn primary" type="button" id="exNext" hidden>つぎへ</button>
      </div>
    </div>

    <div class="set-body" id="exResult" hidden>
      <p class="ex-score" id="exScore"></p>
      <ul class="ex-items" id="exItems"></ul>
      <div class="set-actions">
        <button class="pbtn primary" type="button" id="exRetry">まちがえた もじだけ もう一度</button>
        <button class="pbtn" type="button" id="exAgain">べつの テスト</button>
        <button class="pbtn" type="button" id="exToLog">📒 きろくを みる</button>
      </div>
    </div>

    <div class="set-body" id="exLog" hidden>
      <section class="ex-sec"><h3>にがてな もじ</h3><p class="set-note" id="exWeakNote"></p><ul class="ex-items" id="exWeak"></ul></section>
      <section class="ex-sec"><h3>これまでの テスト</h3><ul class="ex-hist" id="exHist"></ul></section>
      <div class="set-actions">
        <button class="pbtn" type="button" id="exCsv">CSVで かきだす</button>
        <button class="pbtn primary" type="button" id="exBack">テストに もどる</button>
      </div>
      <p class="set-msg" id="exLogMsg" aria-live="polite"></p>
    </div>
  </div>`;
  document.body.appendChild(scrim);

  const pad = $("exPad"), ctx = pad.getContext("2d"), msg = $("exMsg");
  ctx.scale(1.5, 1.5);
  const VIEWS = ["exSetup", "exQ", "exResult", "exLog"];
  const view = (id) => VIEWS.forEach((v) => { $(v).hidden = v !== id; });
  const say_ = (t, cls) => { msg.textContent = t; msg.className = "pmsg" + (cls ? " " + cls : ""); };
  const chips = (vals, cur, attr) => vals.map(([v, label, off]) =>
    `<button class="chip" type="button" data-${attr}="${esc(v)}" aria-pressed="${String(v) === String(cur)}"${off ? " disabled" : ""}>${esc(label)}</button>`).join("");

  /* ---------- えらぶ ---------- */
  const opt = { cat: "kanji", grade: null, size: 5, from: "all" };
  const withStrokes = (cat, grade) => KANJI.filter((d) => d.cat === cat && (!grade || d.grade === grade) && P.strokes && P.strokes[d.k]);
  function pool(from, cat) {
    const all = withStrokes(cat, cat === "kanji" ? opt.grade : null).map((d) => d.k);
    if (from === "seen") return all.filter((k) => marks[k] === "practice" || marks[k] === "done");
    if (from === "weak") { const w = new Set(X.weak(P.loadTests()).map((t) => t.k)); return all.filter((k) => w.has(k)); }
    return all;
  }
  function renderSetup() {
    const cats = X.CATS.filter((c) => withStrokes(c).length);
    if (!cats.includes(opt.cat)) opt.cat = cats[0] || "kanji";
    $("exCat").innerHTML = chips(cats.map((c) => [c, X.CAT_JA[c]]), opt.cat, "cat");
    const gs = [...new Set(withStrokes(opt.cat).map((d) => d.grade).filter(Boolean))].sort((a, b) => a - b);
    if (!gs.includes(opt.grade)) opt.grade = null;
    $("exGradeSec").hidden = opt.cat !== "kanji" || gs.length < 2;
    $("exGrade").innerHTML = chips([["", "ぜんぶ"], ...gs.map((g) => [g, `${g}ねん`])], opt.grade || "", "grade");
    $("exSize").innerHTML = chips(X.SIZES.map((n) => [n, `${n}もん`]), opt.size, "size");
    const n = { all: pool("all", opt.cat).length, seen: pool("seen", opt.cat).length, weak: pool("weak", opt.cat).length };
    if (!n[opt.from]) opt.from = "all";
    $("exFrom").innerHTML = chips([["all", `ぜんぶ ${n.all}`], ["seen", `みた・おぼえた ${n.seen}`, !n.seen], ["weak", `にがて ${n.weak}`, !n.weak]], opt.from, "from");
    $("exStart").disabled = !n[opt.from];
    $("exSetupMsg").textContent = P.strokes ? "" : "じゅんびちゅう…すこし まってね";
  }
  $("exSetup").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat],button[data-grade],button[data-size],button[data-from]"); if (!b || b.disabled) return;
    if (b.dataset.cat) { opt.cat = b.dataset.cat; opt.from = "all"; }
    if (b.dataset.grade !== undefined) { opt.grade = b.dataset.grade ? Number(b.dataset.grade) : null; opt.from = "all"; }
    if (b.dataset.size) opt.size = Number(b.dataset.size);
    if (b.dataset.from) opt.from = b.dataset.from;
    renderSetup();
  });

  /* ---------- もんだい ---------- */
  const Q = { keys: [], i: 0, items: [], cat: "", grade: null, d: null, p: null, strokes: [], n: 0, done: new Set(), lines: [],
    tries: 0, finished: true, drawing: null, flash: null, hintUntil: 0 };
  const now = () => performance.now();
  function start(keys, cat, grade = null) {
    if (!keys.length) return;
    Object.assign(Q, { keys, i: 0, items: [], cat, grade });
    view("exQ"); ask();
  }
  function ask() {
    const k = Q.keys[Q.i];
    Q.d = KANJI.find((x) => x.k === k); Q.p = X.prompt(Q.d);
    Object.assign(Q, { strokes: P.strokes[k].paths, n: 0, done: new Set(), lines: [], tries: 0, finished: false, drawing: null, flash: null, hintUntil: 0 });
    $("exCount").textContent = `${Q.i + 1} / ${Q.keys.length}もんめ`;
    $("exPic").textContent = Q.p.pic; $("exPic").hidden = !Q.p.pic;
    $("exFacts").innerHTML = Q.p.lines.map((l) => `<dt>${esc(l.label)}</dt><dd><span${Q.d.alpha ? ' class="latin"' : ""}>${esc(l.text)}</span>${l.small ? `<small class="jp">${esc(l.small)}</small>` : ""}</dd>`).join("");
    $("exSay").hidden = !P.canSpeak();
    $("exGiveUp").hidden = false; $("exNext").hidden = true;
    say_(Q.p.lines.length ? "この もじを かいてね" : "🔊 を きいて かいてね");
    draw(); speak();
  }
  const speak = () => { if (P.canSpeak() && Q.p) P.say(Q.p.say, Q.p.lang); };
  $("exSay").addEventListener("click", speak);

  function answer(ok, text) {
    if (Q.finished) return;
    Q.finished = true; Q.drawing = null;
    Q.items.push({ k: Q.d.k, ok });
    say_(ok ? "◯ せいかい!" : text || "× ざんねん。あおい せんが ただしい かきじゅんだよ", ok ? "good" : "warn");
    $("exGiveUp").hidden = true;
    $("exNext").textContent = Q.i + 1 < Q.keys.length ? "つぎへ" : "けっかを みる"; $("exNext").hidden = false;
    draw(); $("exNext").focus();
  }
  $("exGiveUp").addEventListener("click", () => answer(false, "× この もじだよ。あおい せんの じゅんに かくよ"));
  $("exNext").addEventListener("click", () => { if (++Q.i < Q.keys.length) ask(); else finishTest(); });

  /* ---------- かく ---------- */
  const col = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
  function line(pts, w, color, alpha = 1) {
    if (!pts.length) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (pts.length === 1) pts = [pts[0], [pts[0][0] + .1, pts[0][1]]];
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.restore();
  }
  function badge(i, color) {
    const p = Q.strokes[i] && Q.strokes[i][0]; if (!p) return;
    ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], 20, 0, 7); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "700 22px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), p[0], p[1] + 1); ctx.restore();
  }
  function draw() {
    const t = now(), accent = col("--accent", "#0f7fc0"), ink = col("--ink", "#1b2230"), guide = col("--guide", "#b5d9ee");
    ctx.clearRect(0, 0, 600, 600); ctx.fillStyle = col("--card", "#fff"); ctx.fillRect(0, 0, 600, 600);
    ctx.save(); ctx.strokeStyle = guide; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(300, 0); ctx.lineTo(300, 600); ctx.moveTo(0, 300); ctx.lineTo(600, 300); ctx.stroke(); ctx.restore();
    Q.lines.forEach((l) => line(l, 24, ink, 0.92));
    if (Q.flash && t < Q.flash.until) line(Q.flash.pts, 24, "#e5484d", 0.9);
    if (Q.drawing) line(Q.drawing.pts, 24, ink, 0.8);
    if (Q.finished && Q.strokes.length) {   /* こたえ: ただしい かきじゅんを ばんごうつきで */
      Q.strokes.forEach((s) => line(s, 10, accent, 0.9));
      Q.strokes.forEach((s, i) => badge(i, accent));
    }
  }
  const toPt = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 600, (e.clientY - r.top) / r.height * 600]; };
  pad.addEventListener("pointerdown", (e) => {
    if (Q.finished || Q.drawing) return;
    e.preventDefault(); pad.setPointerCapture(e.pointerId);
    Q.drawing = { id: e.pointerId, pts: [toPt(e)] }; draw();
  });
  pad.addEventListener("pointermove", (e) => {
    const d = Q.drawing; if (!d || d.id !== e.pointerId) return;
    const p = toPt(e), q = d.pts[d.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 2) { d.pts.push(p); draw(); }
  });
  const end = (e) => {
    const d = Q.drawing; if (!d || d.id !== e.pointerId) return;
    Q.drawing = null;
    if (e.type !== "pointercancel") judge(d.pts);
    draw();
  };
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", end);
  const padWrap = pad.parentElement, noScroll = (e) => { if (e.cancelable) e.preventDefault(); };
  ["touchstart", "touchmove"].forEach((t) => padWrap.addEventListener(t, noScroll, { passive: false }));
  ["contextmenu", "selectstart", "dragstart"].forEach((t) => padWrap.addEventListener(t, (e) => e.preventDefault()));

  /* かきじゅん・むきの まちがいは すぐ ×。かたちの まちがいは おなじ 画で 3かい まで やりなおせる */
  function judge(pts) {
    if (!pts.length || Q.finished) return;
    const r = C.judge(pts, Q.strokes, Q.n, Q.done, P.settings.strictness);
    if (r.ok) {
      Q.done.add(Q.n); Q.lines.push(pts); Q.n++; Q.tries = 0;
      if (Q.n >= Q.strokes.length) return answer(true);
      say_(`${Q.n}かくめ OK`, "good"); return;
    }
    Q.flash = { pts, until: now() + 450 }; setTimeout(draw, 480);
    if (r.reason === "order") return answer(false, `× かきじゅんが ちがうよ。${Q.n + 1}かくめは あおい ${Q.n + 1} の せんだよ`);
    if (r.reason === "reverse") return answer(false, "× むきが ぎゃくだよ。あおい せんの ばんごうの ほうから かくよ");
    if (++Q.tries >= X.MAX_TRIES) return answer(false, "× ざんねん。あおい せんが ただしい かたちだよ");
    say_(r.reason === "short" ? "もうすこし ながく、ひとふでで かいてね" : `おしい! もういっかい(あと ${X.MAX_TRIES - Q.tries}かい)`, "warn");
  }

  /* ---------- けっか ---------- */
  let last = null;
  function finishTest() {
    last = X.makeResult({ cat: Q.cat, grade: Q.grade, items: Q.items });
    P.saveTests(X.addResult(P.loadTests(), last));
    $("exScore").innerHTML = `<b>${last.score}</b>てん<small>${Q.items.filter((x) => x.ok).length} / ${Q.items.length}もん せいかい</small>`;
    $("exItems").innerHTML = itemsHtml(last.items);
    const wrong = last.items.filter((x) => !x.ok);
    $("exRetry").hidden = !wrong.length;
    $("exScore").className = "ex-score" + (last.score === 100 ? " perfect" : "");
    view("exResult"); (wrong.length ? $("exRetry") : $("exAgain")).focus();
    if (P.canSpeak()) P.say(last.score === 100 ? "ぜんもん せいかい! すごい!" : `${last.score}てん`);
  }
  const itemsHtml = (items) => items.map((x) => `<li class="${x.ok ? "ok" : "ng"}"><span class="k${/[A-Za-z]/.test(x.k) ? " latin" : ""}">${esc(x.k)}</span><span class="r">${x.ok ? "◯" : "×"}</span></li>`).join("");
  $("exRetry").addEventListener("click", () => { if (last) start(X.shuffle(last.items.filter((x) => !x.ok).map((x) => x.k)), last.cat, last.grade || null); });
  $("exAgain").addEventListener("click", () => { renderSetup(); view("exSetup"); });

  /* ---------- きろく ---------- */
  function renderLog() {
    const tests = P.loadTests(), w = X.weak(tests);
    $("exWeakNote").textContent = w.length ? "さいごに × だった もじ。◯が とれたら きえるよ" : tests.length ? "いまは ないよ。すごい!" : "まだ テストを していないよ";
    $("exWeak").innerHTML = w.map((t) => `<li class="ng"><span class="k${/[A-Za-z]/.test(t.k) ? " latin" : ""}">${esc(t.k)}</span><span class="r">×${t.wrong}</span></li>`).join("");
    $("exHist").innerHTML = tests.slice().reverse().map((r) => {
      const ng = r.items.filter((x) => !x.ok).map((x) => x.k).join(" ");
      return `<li><span class="d">${esc(r.date.slice(5).replace("-", "/"))} ${esc(r.time)}</span><span class="c">${esc(X.catLabel(r))} ${r.items.length}もん</span><b class="s">${r.score}てん</b>${ng ? `<span class="w">× ${esc(ng)}</span>` : ""}</li>`;
    }).join("") || `<li class="none">まだ ないよ</li>`;
    $("exCsv").disabled = !tests.length; $("exLogMsg").textContent = "";
  }
  const openLog = () => { renderLog(); view("exLog"); $("exBack").focus(); };
  $("exOpenLog").addEventListener("click", openLog);
  $("exToLog").addEventListener("click", openLog);
  $("exBack").addEventListener("click", () => { renderSetup(); view("exSetup"); });
  $("exCsv").addEventListener("click", () => {
    const name = P.download(X.toCSV(P.loadTests()), "text/csv;charset=utf-8", "csv");
    $("exLogMsg").textContent = `「${name}」を かきだしたよ`;
  });
  $("exStart").addEventListener("click", () => { if (P.strokes) start(X.pick(pool(opt.from, opt.cat), opt.size), opt.cat, opt.cat === "kanji" ? opt.grade : null); });

  /* ---------- ひらく・とじる ---------- */
  function open() { renderSetup(); view("exSetup"); scrim.hidden = false; $("exClose").focus(); }
  function close() { P.stopSpeech(); Q.finished = true; Q.drawing = null; scrim.hidden = true; btn.focus(); }
  btn.addEventListener("click", open);
  $("exClose").addEventListener("click", close);
  /* もんだいの とちゅうは そとを おしても とじない(まちがえて きえないように) */
  scrim.addEventListener("click", (e) => { if (e.target === scrim && $("exQ").hidden) close(); });
  document.addEventListener("keydown", (e) => { if (!scrim.hidden && e.key === "Escape") close(); });
  new MutationObserver(() => { if (!scrim.hidden) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
