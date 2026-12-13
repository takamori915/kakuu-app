/* れんしゅう機能: なぞる / みないで かく / みかえす / 書き順チェック / よみあげ / きろくの保存と読み込み
   index.html の本体スクリプトの後に読み込む(KANJI, marks, saveMarks, update, $, esc を使う)。 */
(function () {
  "use strict";
  const C = window.KakuuCheck, DATA = window.KakuuData;
  const S = window.KakuuUsers.session;   /* いまの ユーザーの 保存場所 */
  const LEVEL_LABEL = { easy: "やさしい", normal: "ふつう", strict: "きびしい" };
  const PRAISE = ["いいね!", "そう!", "じょうず!", "ばっちり!"];

  /* ---------- 保存 ---------- */
  let settings, records;
  function loadUser() {
    settings = DATA.cleanSettings(S.load("settings", {}));
    try { records = DATA.parse(JSON.stringify({ app: "kakuu", version: 1, records: S.load("records", {}) })).data.records; } catch (e) { records = {}; }
  }
  loadUser();
  const saveSettings = () => S.save("settings", settings);
  const saveRecords = () => S.save("records", records);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const rec = (k) => (records[k] = records[k] || DATA.cleanRecord({}));

  /* ---------- 線のデータ ---------- */
  let STROKES = null;
  fetch("strokes.json?v=20261213c").then((r) => (r.ok ? r.json() : Promise.reject())).then((j) => { STROKES = j; applyAvailability(); }).catch(() => { STROKES = null; });

  /* ---------- 画面の部品 ---------- */
  const sheetBody = document.querySelector(".sheet-body");
  const videoBox = document.querySelector(".video-box");
  const speedRow = document.querySelector(".speed");
  const facts = $("facts");

  const modes = document.createElement("div");
  modes.className = "modes"; modes.hidden = true;
  modes.setAttribute("role", "group"); modes.setAttribute("aria-label", "どうがと れんしゅう");
  modes.innerHTML = `<button class="seg" type="button" data-mode="video" aria-pressed="true">どうが</button>
    <button class="seg" type="button" data-mode="practice" aria-pressed="false">れんしゅう</button>`;
  videoBox.before(modes);

  const panel = document.createElement("div");
  panel.className = "prac-panel"; panel.id = "practice"; panel.hidden = true;
  panel.innerHTML = `
    <div class="stages" role="group" aria-label="れんしゅうの だんかい">
      <button class="chip" type="button" data-stage="1" aria-pressed="true">① なぞる</button>
      <button class="chip" type="button" data-stage="2" aria-pressed="false">② みないで かく</button>
      <button class="chip" type="button" data-stage="listen" aria-pressed="false">③ きく</button>
    </div>
    <div class="write" id="pWrite">
    <div class="pad-wrap"><canvas class="pad" id="pad" width="900" height="900" tabindex="0"
      role="img" aria-label="かく ところ。ゆびか マウスで かきます"></canvas></div>
    <p class="pmsg" id="pmsg" aria-live="polite"></p>
    <div class="pbtns">
      <button class="pbtn" type="button" id="pPeek" hidden>👀 みかえす</button>
      <button class="pbtn" type="button" id="pHint" hidden>💡 ヒント</button>
      <button class="pbtn" type="button" id="pReset">やりなおす</button>
      <button class="pbtn primary" type="button" id="pNext" hidden></button>
      <button class="pbtn primary" type="button" id="pListen" hidden>③ きく →</button>
    </div>
    </div>
    <div class="listen-pic" id="pPicBox" hidden><img id="pPic" alt="かいた もじ"></div>`;
  videoBox.after(panel);

  const sayRow = document.createElement("div");
  sayRow.className = "say-row"; sayRow.hidden = true;
  facts.after(sayRow);

  const pad = $("pad"), ctx = pad.getContext("2d"), msg = $("pmsg");
  ctx.scale(1.5, 1.5);

  /* ---------- 練習の状態 ---------- */
  let cur = null;             /* いま開いている字 */
  let mode = "video";
  let listen = false;         /* れんしゅうの「🔊 きく」: かく わくの かわりに よみ・いみを みせる */
  const P = { stage: 1, strokes: [], ends: [], done: new Set(), lines: [], n: 0, drawing: null, flash: null,
    ghostUntil: 0, hintUntil: 0, finished: false, peeks: 0, hints: 0, wrong: {}, saved: false };
  const now = () => performance.now();

  function resetPractice(stage) {
    P.stage = stage || P.stage;
    P.strokes = cur && STROKES && STROKES[cur.k] ? STROKES[cur.k].paths : [];
    /* とめ・はね・はらい は 漢字だけ みる。画の せつめいの ことばで きめる */
    const rows = cur && STROKES && STROKES[cur.k] && STROKES[cur.k].rows || [];
    P.ends = /\p{Script=Han}/u.test(cur ? cur.k : "") ? P.strokes.map((_, i) => C.endKind(rows[i])) : [];
    Object.assign(P, { done: new Set(), lines: [], n: 0, drawing: null, flash: null, ghostUntil: 0, hintUntil: 0,
      finished: false, peeks: 0, hints: 0, wrong: {}, saved: false });
    listen = false; applyView();
    $("pPeek").hidden = $("pHint").hidden = P.stage !== 2;
    $("pNext").hidden = true; $("pListen").hidden = true;
    say_(P.stage === 1 ? "① の まるから、うすい せんを なぞってね" : "みほんを けしたよ。おもいだして かいてみよう");
    draw();
  }
  function say_(t, cls) { msg.textContent = t; msg.className = "pmsg" + (cls ? " " + cls : ""); }

  /* ---------- 描く ---------- */
  const col = (n, fb) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
  function strokePath(pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); }
  function line(pts, w, color, alpha = 1) {
    if (!pts.length) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (pts.length === 1) pts = [pts[0], [pts[0][0] + .1, pts[0][1]]];
    strokePath(pts); ctx.stroke(); ctx.restore();
  }
  function badge(i) {
    const p = P.strokes[i] && P.strokes[i][0]; if (!p) return;
    ctx.save();
    ctx.fillStyle = col("--accent", "#0f7fc0"); ctx.beginPath(); ctx.arc(p[0], p[1], 22, 0, 7); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "700 24px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), p[0], p[1] + 1); ctx.restore();
  }
  function draw() {
    const t = now(), accent = col("--accent", "#0f7fc0"), ink = col("--ink", "#1b2230"), guide = col("--guide", "#b5d9ee"), card = col("--card", "#fff");
    ctx.clearRect(0, 0, 600, 600);
    ctx.fillStyle = card; ctx.fillRect(0, 0, 600, 600);
    ctx.save(); ctx.strokeStyle = guide; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(300, 0); ctx.lineTo(300, 600); ctx.moveTo(0, 300); ctx.lineTo(600, 300); ctx.stroke(); ctx.restore();
    if (!P.strokes.length) return;
    if (P.stage === 1 && !P.finished) {
      P.strokes.forEach((s, i) => { if (!P.done.has(i)) line(s, 46, ink, 0.1); });
      if (P.n < P.strokes.length) line(P.strokes[P.n], 46, accent, 0.28);
    }
    if (P.stage === 2 && t < P.ghostUntil) P.strokes.forEach((s) => line(s, 46, accent, 0.28));
    if (t < P.hintUntil && P.n < P.strokes.length) line(P.strokes[P.n], 46, accent, 0.4);
    P.lines.forEach((l) => line(l, 24, ink, 0.92));
    if (P.flash && t < P.flash.until) line(P.flash.pts, 24, "#e5484d", 0.9);
    if (P.drawing) line(P.drawing.pts, 24, ink, 0.8);
    if (P.finished && P.stage === 2) P.strokes.forEach((s) => line(s, 5, accent, 0.95));   /* みほんを かさねる */
    if (!P.finished && P.n < P.strokes.length && (P.stage === 1 || t < P.hintUntil)) badge(P.n);
  }
  const later = (ms) => setTimeout(draw, ms + 30);

  /* ---------- 書く ---------- */
  const toPt = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 600, (e.clientY - r.top) / r.height * 600]; };
  pad.addEventListener("pointerdown", (e) => {
    if (!P.strokes.length || P.finished || P.drawing) return;
    e.preventDefault(); pad.setPointerCapture(e.pointerId);
    P.drawing = { id: e.pointerId, pts: [toPt(e)], ts: [now()] }; draw();
  });
  pad.addEventListener("pointermove", (e) => {
    const d = P.drawing; if (!d || d.id !== e.pointerId) return;
    const p = toPt(e), q = d.pts[d.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 2) { d.pts.push(p); d.ts.push(now()); draw(); }
  });
  const end = (e) => {
    const d = P.drawing; if (!d || d.id !== e.pointerId) return;
    P.drawing = null;
    if (e.type !== "pointercancel") judge(d.pts, d.ts, now());
    draw();
  };
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", end);
  /* iPhone: touch-action だけでは 画面が スクロールしてしまう ことが あるので、
     かく わくの うえの タッチは スクロールに つかわせない(pointer の できごとは そのまま とどく) */
  const padWrap = pad.parentElement;
  const noScroll = (e) => { if (e.cancelable) e.preventDefault(); };
  ["touchstart", "touchmove"].forEach((t) => padWrap.addEventListener(t, noScroll, { passive: false }));
  ["contextmenu", "selectstart", "dragstart"].forEach((t) => padWrap.addEventListener(t, (e) => e.preventDefault()));

  const END_TIP = { hane: "さいごは ぴょんと はねよう", harai: "さいごは すっと はらおう", tome: "さいごは ぴたっと とめよう" };
  function judge(pts, ts, upTime) {
    if (!pts.length) return;
    let r = C.judge(pts, P.strokes, P.n, P.done, settings.strictness);
    /* とめ・はね・はらい(ふつう=こえかけ だけ、きびしい=やりなおし) */
    let endTip = "";
    const endMode = (C.LEVELS[settings.strictness] || C.LEVELS.easy).end;
    if (r.ok && endMode !== "off" && P.ends[P.n]) {
      const e = C.checkEnd(pts, ts, upTime, P.strokes[P.n], P.ends[P.n]);
      if (!e.ok) {
        endTip = END_TIP[e.kind];
        if (endMode === "fail") r = { ok: false, reason: "end", d: r.d };
      }
    }
    if (r.ok) {
      P.done.add(P.n); P.lines.push(pts); P.n++;
      if (P.n >= P.strokes.length) return finish(endTip);
      say_(endTip ? `かけたね! ${endTip}` : r.shifted ? "かたちは ばっちり! いちが すこし ずれたよ" : PRAISE[P.n % PRAISE.length], endTip ? "warn" : "good");
      return;
    }
    P.wrong[P.n] = (P.wrong[P.n] || 0) + 1;
    P.flash = { pts, until: now() + 450 }; later(450);
    const hint = () => { P.hintUntil = now() + 1800; later(1800); };
    if (r.reason === "order") { say_(`かきじゅんが ちがうよ。いまは ${P.n + 1}かくめ だよ`, "warn"); hint(); }
    else if (r.reason === "reverse") { say_("むきが ぎゃくだよ。まるの ほうから かいてね", "warn"); hint(); }
    else if (r.reason === "start") { say_("はじまりを まるの ちかくに してね", "warn"); hint(); }
    else if (r.reason === "end") say_(`おしい! ${endTip}`, "warn");
    else if (r.reason === "short") say_("もうすこし ながく、ひとふでで かいてね", "warn");
    else say_("おしい! もういっかい", "warn");
  }

  function finish(endTip) {
    const tip = endTip ? `(${endTip})` : "";
    P.finished = true;
    $("pPeek").hidden = $("pHint").hidden = true;
    if (cur && !P.saved) {
      P.saved = true;
      const r = rec(cur.k);
      r.practice++; r.lastDate = today(); r.peeks += P.peeks; r.hints += P.hints;
      if (P.stage === 1) r.stage1Done++; else r.stage2Done++;
      Object.keys(P.wrong).forEach((i) => { r.wrongStrokes[i] = (r.wrongStrokes[i] || 0) + P.wrong[i]; });
      saveRecords(); refreshSummary();
    }
    if (P.stage === 1) {
      say_("できた! つぎは みないで かいてみよう" + tip, "good");
      $("pNext").textContent = "② みないで かく →"; $("pNext").hidden = false; $("pNext").dataset.go = "2"; $("pNext").classList.add("primary");
    } else {
      say_((P.peeks === 0 && P.hints === 0 ? "ひとりで かけた! すごい! あおい せんが おてほんだよ" : "できた! あおい せんが おてほんだよ。くらべてみよう") + tip, "good");
      $("pNext").textContent = "もういちど"; $("pNext").hidden = false; $("pNext").dataset.go = "again"; $("pNext").classList.remove("primary");
      $("pListen").hidden = false;
    }
    draw();
    if (P.stage === 2 && cur) snap = { k: cur.k, url: pad.toDataURL("image/png") };   /* ③ きく で ちいさく みせる */
  }
  /* ② で かいた 字(なければ おてほん)を ③ で みせる */
  let snap = null;
  function modelPic() {
    const c = document.createElement("canvas"); c.width = c.height = 600;
    const g = c.getContext("2d"), card = col("--card", "#fff"), guide = col("--guide", "#b5d9ee"), ink = col("--ink", "#1b2230");
    g.fillStyle = card; g.fillRect(0, 0, 600, 600);
    g.strokeStyle = guide; g.lineWidth = 2; g.setLineDash([10, 8]);
    g.beginPath(); g.moveTo(300, 0); g.lineTo(300, 600); g.moveTo(0, 300); g.lineTo(600, 300); g.stroke(); g.setLineDash([]);
    g.strokeStyle = ink; g.lineWidth = 24; g.lineCap = g.lineJoin = "round";
    (cur && STROKES && STROKES[cur.k] ? STROKES[cur.k].paths : []).forEach((pts) => {
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    });
    return c.toDataURL("image/png");
  }

  /* ---------- ボタン ---------- */
  panel.addEventListener("click", (e) => {
    const st = e.target.closest("[data-stage]"); if (!st) return;
    if (st.dataset.stage === "listen") return openListen();
    resetPractice(Number(st.dataset.stage));
  });
  /* れんしゅう中は、よみ・いみを「🔊 きく」の ときだけ だす(かく ときは スクロール させない) */
  function applyView() {
    const prac = mode === "practice";
    panel.querySelectorAll("[data-stage]").forEach((b) => b.setAttribute("aria-pressed",
      String(listen ? b.dataset.stage === "listen" : Number(b.dataset.stage) === P.stage)));
    $("pWrite").hidden = prac && listen;
    $("pPicBox").hidden = doneRow.hidden = !(prac && listen);
    sheetBody.hidden = prac && !listen;
    if (!(prac && listen)) stopQuiz();
  }
  function openListen() {
    listen = true; P.drawing = null;
    $("pPic").src = snap && cur && snap.k === cur.k ? snap.url : modelPic();
    applyView();
  }
  /* ③ きく の いちばん したの「おぼえた」 */
  const doneRow = document.createElement("div");
  doneRow.className = "done-row"; doneRow.hidden = true;
  doneRow.innerHTML = `<button class="pbtn primary" type="button" id="pDone">おぼえた</button>`;
  sheetBody.appendChild(doneRow);
  $("pListen").addEventListener("click", openListen);
  $("pReset").addEventListener("click", () => resetPractice());
  $("pNext").addEventListener("click", (e) => { const g = e.currentTarget.dataset.go; resetPractice(g === "2" ? 2 : P.stage); });
  $("pPeek").addEventListener("click", () => {
    if (P.finished) return;
    P.peeks++; P.ghostUntil = now() + settings.peekSeconds * 1000; later(settings.peekSeconds * 1000);
    say_(`みほんを ${settings.peekSeconds}びょう だけ みせるよ`); draw();
  });
  $("pHint").addEventListener("click", () => {
    if (P.finished) return;
    P.hints++; P.hintUntil = now() + 2500; later(2500); say_(`つぎは ${P.n + 1}かくめ。まるから はじめよう`); draw();
  });
  $("pDone").addEventListener("click", () => {
    if (!cur) return;
    marks[cur.k] = "done"; saveMarks(); update();
    closeDialog();   /* おぼえたら 一覧に もどる */
  });

  /* ---------- どうが / れんしゅう の切りかえ ---------- */
  function setMode(m) {
    if (m === "practice" && !(cur && STROKES && STROKES[cur.k])) m = "video";
    mode = m;
    modes.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    videoBox.hidden = speedRow.hidden = m === "practice";
    panel.hidden = m !== "practice";
    const v = $("video");
    if (m === "practice") { v.pause(); resetPractice(); } else if (cur && v.src) v.play().catch(() => {});
    applyView();
  }
  modes.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });
  function applyAvailability() { if (cur) { modes.hidden = !(STROKES && STROKES[cur.k]); if (modes.hidden && mode === "practice") setMode("video"); } }

  /* ---------- よみあげ・こえに だす ---------- */
  const canSpeak = "speechSynthesis" in window;
  /* 読み上げ: 終わるまで待てる版(iOSで onend が来ない時のために保険のタイマーつき) */
  let runId = 0;
  /* 声えらび: まず en-US など ことばと くにが ぴったりの声、なければ おなじ ことばの声 */
  function pickVoice(lang) {
    const norm = (l) => (l || "").replace("_", "-").toLowerCase();
    const want = norm(lang), pre = want.slice(0, 2);
    const vs = speechSynthesis.getVoices();
    return vs.find((x) => norm(x.lang) === want) || vs.find((x) => norm(x.lang).slice(0, 2) === pre);
  }
  function say(text, lang) {
    return new Promise((res) => {
      if (!canSpeak || !text) return res();
      let ended = false; const fin = () => { if (!ended) { ended = true; res(); } };
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text); u.lang = lang || "ja-JP"; u.rate = lang ? 0.8 : 0.85;
        const v = pickVoice(u.lang); if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        speechSynthesis.speak(u);
        setTimeout(fin, 1500 + text.length * 450);
      } catch (e) { fin(); }
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const WAIT = { "おんよみ": 3, "くんよみ": 3, "よみ": 3, "ことば": 3, "れい": 5, "いみ": 4 };

  function stopQuiz() {
    runId++;
    if (canSpeak) { try { speechSynthesis.cancel(); } catch (e) { /* */ } }
    facts.querySelectorAll(".now").forEach((x) => x.classList.remove("now"));
    quizBtn.textContent = QUIZ_LABEL; quizBtn.dataset.run = "";
    quizMsg.textContent = "";
  }
  async function runQuiz() {
    const id = ++runId, rows = [...facts.querySelectorAll(".spk")];
    quizBtn.textContent = "■ とめる"; quizBtn.dataset.run = "1";
    for (const cell of rows) {
      if (id !== runId) return;
      const label = cell.dataset.label, secs = WAIT[label] || 3;
      const els = [cell.previousElementSibling, cell.previousElementSibling.previousElementSibling];
      facts.querySelectorAll(".now").forEach((x) => x.classList.remove("now"));
      els.forEach((x) => x.classList.add("now"));
      quizMsg.textContent = `${label}を よんでね`;
      await say(label);
      for (let t = secs; t > 0; t--) { if (id !== runId) return; quizMsg.textContent = `${label}を よんでね … ${t}`; await wait(1000); }
    }
    if (id !== runId) return;
    await say("よく できました");
    stopQuiz(); quizMsg.textContent = "よく できました!";
  }

  const QUIZ_LABEL = "🗣 こえに だして よんでみよう";
  const quizBtn = document.createElement("button");
  quizBtn.className = "pbtn"; quizBtn.type = "button"; quizBtn.textContent = QUIZ_LABEL;
  const quizMsg = document.createElement("p");
  quizMsg.className = "quiz-msg"; quizMsg.setAttribute("aria-live", "polite");
  sayRow.append(quizBtn, quizMsg);
  quizBtn.addEventListener("click", () => { if (quizBtn.dataset.run) stopQuiz(); else runQuiz(); });

  function buildSayRow() {
    stopQuiz();
    const on = !!(canSpeak && settings.speech && cur);
    sayRow.hidden = !on;
    facts.querySelectorAll(".spk").forEach((c) => {
      c.innerHTML = on && !c.dataset.mute ? `<button class="spk-btn" type="button" aria-label="${c.dataset.label}を きく">🔊</button>` : "";
    });
  }
  facts.addEventListener("click", (e) => {
    const b = e.target.closest(".spk-btn"); if (!b) return;
    stopQuiz(); say(b.parentElement.dataset.say, b.parentElement.dataset.lang);
  });

  /* ---------- 本体との連携 ---------- */
  document.addEventListener("kakuu:show", (e) => {
    cur = e.detail.d;
    P.stage = 1; listen = false;   /* 字や しゅるいが かわったら「① なぞる」から */
    modes.hidden = !(STROKES && STROKES[cur.k]);
    buildSayRow();
    if (mode === "practice" && !modes.hidden) setMode("practice"); else setMode("video");
  });
  document.addEventListener("kakuu:close", () => { cur = null; stopQuiz(); });
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  /* ---------- せってい・きろく ---------- */
  const set = document.createElement("div");
  set.className = "scrim"; set.id = "setScrim"; set.hidden = true;
  set.innerHTML = `<div class="sheet small" role="dialog" aria-modal="true" aria-labelledby="setTitle">
    <div class="sheet-head"><h2 id="setTitle">せってい・きろく</h2><button class="icon-btn" id="setClose" type="button" aria-label="とじる">×</button></div>
    <div class="set-body">
      <div class="set-row"><label for="setPeek">みかえす じかん</label>
        <select id="setPeek"><option value="2">2びょう</option><option value="3">3びょう</option><option value="4">4びょう</option><option value="5">5びょう</option></select></div>
      <div class="set-row"><label for="setLevel">かきじゅんの チェック</label>
        <select id="setLevel"><option value="easy">やさしい</option><option value="normal">ふつう</option><option value="strict">きびしい</option></select></div>
      <div class="set-row"><label class="check"><input type="checkbox" id="setSpeech">よみあげを つかう</label></div>
      <hr class="set-hr">
      <div class="set-row"><span class="lbl">れんしゅうの きろく</span><p class="set-note" id="setSummary"></p></div>
      <div class="set-actions">
        <button class="pbtn primary" type="button" id="setExport">きろくを かきだす</button>
        <button class="pbtn" type="button" id="setImportBtn">きろくを よみこむ</button>
        <input class="sr-only" type="file" id="setFile" accept="application/json,.json" tabindex="-1">
      </div>
      <div class="import-box" id="importBox" hidden>
        <p class="set-note" id="importInfo"></p>
        <div class="set-actions">
          <button class="pbtn primary" type="button" id="impMerge">いまの きろくに まぜる</button>
          <button class="pbtn" type="button" id="impReplace">ぜんぶ おきかえる</button>
          <button class="pbtn" type="button" id="impCancel">やめる</button>
        </div>
      </div>
      <p class="set-msg" id="setMsg" aria-live="polite"></p>
      <p class="set-note">きろくは、この ブラウザの なかに だけ のこります。きかいを かえるときは「かきだす」で ファイルに ほぞんして、あたらしい ほうで「よみこむ」を してね。</p>
    </div></div>`;
  document.body.appendChild(set);
  const foot = document.querySelector(".foot");
  const openBtn = document.createElement("button");
  openBtn.type = "button"; openBtn.className = "link-btn"; openBtn.id = "openSettings"; openBtn.textContent = "せってい・きろくの ほぞん";
  foot.appendChild(openBtn);

  const setMsg = (t, bad) => { $("setMsg").textContent = t; $("setMsg").className = "set-msg" + (bad ? " bad" : ""); };
  const EXAM = window.KakuuExam;
  const loadTests = () => EXAM.cleanResults(S.load("tests", { list: [] }));
  const saveTests = (list) => S.save("tests", { list: EXAM.cleanResults(list) });
  const state = () => ({ settings, records, marks, tests: loadTests() });
  function refreshSummary() {
    const s = DATA.summary(state());
    $("setSummary").textContent = `${S.currentName}さん: れんしゅうした もじ ${s.practiced}こ ・ みた ${s.seen}こ ・ おぼえた ${s.done}こ ・ テスト ${s.tests}かい`;
  }
  function openSettings() {
    $("setPeek").value = String(settings.peekSeconds); $("setLevel").value = settings.strictness; $("setSpeech").checked = settings.speech;
    setMsg(""); $("importBox").hidden = true; refreshSummary(); set.hidden = false; $("setClose").focus();
  }
  const closeSettings = () => { set.hidden = true; openBtn.focus(); };
  openBtn.addEventListener("click", openSettings);
  $("setClose").addEventListener("click", closeSettings);
  set.addEventListener("click", (e) => { if (e.target === set) closeSettings(); });
  document.addEventListener("keydown", (e) => { if (!set.hidden && e.key === "Escape") closeSettings(); });
  $("setPeek").addEventListener("change", (e) => { settings.peekSeconds = Number(e.target.value); saveSettings(); });
  $("setLevel").addEventListener("change", (e) => { settings.strictness = e.target.value; saveSettings(); });
  $("setSpeech").addEventListener("change", (e) => { settings.speech = e.target.checked; saveSettings(); if (!settings.speech && canSpeak) speechSynthesis.cancel(); });

  /* ファイルを ほぞんする(なまえは kakuu-なまえ-日付.拡張子) */
  function download(text, type, ext) {
    const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const name = `kakuu-${S.currentName.replace(/[\\/:*?"<>|\s.]/g, "_")}-${ymd}.${ext}`;
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  }
  $("setExport").addEventListener("click", () => {
    const name = download(JSON.stringify(DATA.makeExport(state()), null, 2), "application/json", "json");
    setMsg(`「${name}」を かきだしたよ`);
  });
  let incoming = null;
  $("setImportBtn").addEventListener("click", () => $("setFile").click());
  $("setFile").addEventListener("change", (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (f.size > 2e6) return setMsg("ファイルが おおきすぎて よみこめません", true);
    const rd = new FileReader();
    rd.onload = () => {
      const r = DATA.parse(String(rd.result));
      if (!r.ok) { incoming = null; $("importBox").hidden = true; return setMsg("このファイルは よみこめませんでした。カクーで かきだした ファイルを えらんでね", true); }
      incoming = r.data; const s = DATA.summary(incoming);
      $("importInfo").textContent = `ファイルの なかみ: れんしゅうした もじ ${s.practiced}こ ・ みた ${s.seen}こ ・ おぼえた ${s.done}こ ・ テスト ${s.tests}かい。どうしますか?`;
      $("importBox").hidden = false; setMsg("");
    };
    rd.onerror = () => setMsg("ファイルを よめませんでした", true);
    rd.readAsText(f);
  });
  function applyData(next) {
    settings = next.settings; records = next.records;
    if (next.tests) saveTests(next.tests);   /* CSV には テストが ないので、そのときは いまの まま */
    Object.keys(marks).forEach((k) => delete marks[k]); Object.assign(marks, next.marks);
    saveSettings(); saveRecords(); saveMarks(); update(); refreshSummary();
    $("setPeek").value = String(settings.peekSeconds); $("setLevel").value = settings.strictness; $("setSpeech").checked = settings.speech;
    $("importBox").hidden = true; incoming = null;
  }
  $("impMerge").addEventListener("click", () => { if (!incoming) return; applyData(DATA.merge(state(), incoming)); setMsg("まぜて よみこんだよ", false); });
  $("impReplace").addEventListener("click", () => { if (!incoming) return; applyData({ settings: incoming.settings, records: incoming.records, marks: incoming.marks }); setMsg("おきかえて よみこんだよ", false); });
  $("impCancel").addEventListener("click", () => { incoming = null; $("importBox").hidden = true; setMsg("よみこみを やめたよ"); });

  /* ---------- ユーザー(右上の メニュー) ---------- */
  const uscrim = document.createElement("div");
  uscrim.className = "dscrim"; uscrim.id = "uscrim"; uscrim.hidden = true;
  uscrim.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="utitle">
    <div class="drawer-head"><h2 id="utitle">ユーザー</h2><button class="icon-btn" id="uclose" type="button" aria-label="とじる">×</button></div>
    <div class="drawer-body">
      <section class="fsec"><h3>だれが れんしゅうする?</h3><div class="ulist" id="ulist" role="group" aria-label="ユーザーを えらぶ"></div></section>
      <p class="set-msg" id="uMsg" aria-live="polite"></p>
      <section class="fsec"><h3>ユーザーを ふやす</h3>
        <form class="uform" id="uaddForm"><input id="uaddName" maxlength="12" autocomplete="off" placeholder="なまえ" aria-label="あたらしい ユーザーの なまえ"><button class="pbtn primary" type="submit">ふやす</button></form></section>
      <section class="fsec"><h3 id="ucurTitle"></h3>
        <form class="uform" id="urenForm"><input id="urenName" maxlength="12" autocomplete="off" aria-label="なまえ"><button class="pbtn" type="submit">なまえを かえる</button></form>
        <button class="pbtn" type="button" id="udel">この ユーザーを けす</button>
        <div class="import-box" id="udelBox" hidden>
          <p class="set-note" id="udelInfo"></p>
          <div class="set-actions"><button class="pbtn danger" type="button" id="udelYes">けす</button><button class="pbtn" type="button" id="udelNo">やめる</button></div>
        </div></section>
      <section class="fsec"><h3>きろく(CSV)</h3>
        <p class="set-note" id="uSummary"></p>
        <div class="set-actions">
          <button class="pbtn primary" type="button" id="ucsvOut">CSVで かきだす</button>
          <button class="pbtn" type="button" id="ucsvIn">CSVを よみこむ</button>
          <input class="sr-only" type="file" id="ucsvFile" accept=".csv,text/csv" tabindex="-1">
        </div>
        <div class="import-box" id="uimpBox" hidden>
          <p class="set-note" id="uimpInfo"></p>
          <div class="set-actions">
            <button class="pbtn primary" type="button" id="uimpMerge">いまの きろくに まぜる</button>
            <button class="pbtn" type="button" id="uimpReplace">ぜんぶ おきかえる</button>
            <button class="pbtn" type="button" id="uimpCancel">やめる</button>
          </div>
        </div></section>
      <section class="fsec"><button class="pbtn" type="button" id="uSettings">⚙ せってい・きろく(JSON)</button></section>
    </div></aside>`;
  document.body.appendChild(uscrim);
  const uMsg = (t, bad) => { $("uMsg").textContent = t; $("uMsg").className = "set-msg" + (bad ? " bad" : ""); };
  const NAME_ERR = { empty: "なまえを いれてね", dup: "おなじ なまえの ユーザーが いるよ", max: "ユーザーは 10にんまで だよ", last: "さいごの ひとりは けせないよ" };
  function renderUsers() {
    $("userName").textContent = S.currentName;
    $("ulist").innerHTML = S.list().map((x) =>
      `<button class="ubtn-item" type="button" data-uid="${esc(x.id)}" aria-pressed="${x.id === S.current}"><span class="ck" aria-hidden="true">${x.id === S.current ? "✓" : ""}</span>${esc(x.name)}</button>`).join("");
    $("ucurTitle").textContent = `${S.currentName}さんの なまえを かえる・けす`;
    $("urenName").value = S.currentName;
    $("udel").disabled = S.list().length <= 1;
    const sm = DATA.summary(state());
    $("uSummary").textContent = `${S.currentName}さん: れんしゅうした もじ ${sm.practiced}こ ・ みた ${sm.seen}こ ・ おぼえた ${sm.done}こ`;
  }
  /* ユーザーを かえたら、きろく・しるし・せっていを いれかえる */
  function switched() {
    loadUser();
    Object.keys(marks).forEach((k) => delete marks[k]); Object.assign(marks, S.load("marks", {}));
    update(); refreshSummary(); renderUsers();
    $("udelBox").hidden = $("uimpBox").hidden = true; uIncoming = null;
  }
  $("userBtn").addEventListener("click", (e) => { uMsg(""); $("udelBox").hidden = $("uimpBox").hidden = true; renderUsers(); openDrawer(uscrim, e.currentTarget); });
  wireDrawer(uscrim, $("uclose"));
  $("ulist").addEventListener("click", (e) => {
    const b = e.target.closest("[data-uid]"); if (!b || b.dataset.uid === S.current) return;
    S.switchTo(b.dataset.uid); switched(); uMsg(`${S.currentName}さんに かえたよ`);
  });
  $("uaddForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = S.add($("uaddName").value); if (!r.ok) return uMsg(NAME_ERR[r.error] || "ふやせませんでした", true);
    $("uaddName").value = ""; S.switchTo(r.id); switched(); uMsg(`${S.currentName}さんを ふやして、きりかえたよ`);
  });
  $("urenForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = S.rename(S.current, $("urenName").value); if (!r.ok) return uMsg(NAME_ERR[r.error] || "かえられませんでした", true);
    renderUsers(); uMsg("なまえを かえたよ");
  });
  $("udel").addEventListener("click", () => { $("udelInfo").textContent = `${S.currentName}さんの きろくも ぜんぶ きえます。ほんとうに けしますか?`; $("udelBox").hidden = false; $("udelNo").focus(); });
  $("udelNo").addEventListener("click", () => { $("udelBox").hidden = true; $("udel").focus(); });
  $("udelYes").addEventListener("click", () => {
    const name = S.currentName, r = S.remove(S.current); if (!r.ok) return uMsg(NAME_ERR[r.error] || "けせませんでした", true);
    switched(); uMsg(`${name}さんを けしたよ。いまは ${S.currentName}さん`); $("uclose").focus();
  });
  $("ucsvOut").addEventListener("click", () => {
    const name = download(DATA.toCSV(state(), KANJI.map((d) => d.k)), "text/csv;charset=utf-8", "csv");
    uMsg(`「${name}」を かきだしたよ`);
  });
  let uIncoming = null;
  $("ucsvIn").addEventListener("click", () => $("ucsvFile").click());
  $("ucsvFile").addEventListener("change", (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (f.size > 2e6) return uMsg("ファイルが おおきすぎて よみこめません", true);
    const rd = new FileReader();
    rd.onload = () => {
      const r = DATA.parseCSV(String(rd.result));
      if (!r.ok) { uIncoming = null; $("uimpBox").hidden = true; return uMsg("この CSV は よみこめませんでした。カクーで かきだした CSV(UTF-8)を えらんでね", true); }
      const ok = new Set(KANJI.map((d) => d.k));   /* カクーに ない もじは すてる */
      Object.keys(r.data.records).forEach((k) => { if (!ok.has(k)) delete r.data.records[k]; });
      Object.keys(r.data.marks).forEach((k) => { if (!ok.has(k)) delete r.data.marks[k]; });
      uIncoming = r.data; const sm = DATA.summary(uIncoming);
      $("uimpInfo").textContent = `${S.currentName}さんに よみこみます。ファイルの なかみ: れんしゅうした もじ ${sm.practiced}こ ・ みた ${sm.seen}こ ・ おぼえた ${sm.done}こ。どうしますか?`;
      $("uimpBox").hidden = false; uMsg("");
    };
    rd.onerror = () => uMsg("ファイルを よめませんでした", true);
    rd.readAsText(f);
  });
  $("uimpMerge").addEventListener("click", () => { if (!uIncoming) return; applyData(DATA.merge(state(), uIncoming)); $("uimpBox").hidden = true; uIncoming = null; renderUsers(); uMsg("まぜて よみこんだよ"); });
  $("uimpReplace").addEventListener("click", () => { if (!uIncoming) return; applyData({ settings, records: uIncoming.records, marks: uIncoming.marks }); $("uimpBox").hidden = true; uIncoming = null; renderUsers(); uMsg("おきかえて よみこんだよ"); });
  $("uimpCancel").addEventListener("click", () => { uIncoming = null; $("uimpBox").hidden = true; uMsg("よみこみを やめたよ"); });
  $("uSettings").addEventListener("click", () => { closeDrawer(uscrim); openSettings(); });
  renderUsers();

  /* テスト(exam-ui.js)からも つかう */
  window.KakuuPractice = { get settings() { return settings; }, get records() { return records; }, get strokes() { return STROKES; },
    say, stopSpeech: stopQuiz, download, loadTests, saveTests, canSpeak: () => !!(canSpeak && settings.speech) };
})();
