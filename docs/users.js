/* ユーザー(子ども)の切りかえ。なまえだけを もち、きろく・しるし・せっていを ユーザーごとに保存する。
   ブラウザでも Node でも使える。index.html の本体スクリプトより前に読み込む。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    const api = factory();
    let ls = null;
    try { ls = root.localStorage; ls.getItem("kakuu-users"); } catch (e) { ls = null; }
    api.session = api.create(ls);
    root.KakuuUsers = api;
  }
})(typeof self !== "undefined" ? self : this, function () {
  const UKEY = "kakuu-users";
  const MAX_USERS = 10, MAX_NAME = 12;
  const KINDS = ["settings", "records", "marks", "tests"];
  /* まえの版の保存場所(ひとりぶん)。はじめて開いたときに ユーザー1 へ うつす。古いほうは消さない */
  const OLD = { settings: "kakuu-settings", records: "kakuu-records", marks: "kanji-marks" };
  const key = (id, kind) => `kakuu-${kind}@${id}`;

  function cleanName(s) {
    return String(s == null ? "" : s).normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  }
  function cleanUsers(u) {
    if (!u || typeof u !== "object" || !Array.isArray(u.list)) return null;
    const seen = new Set(), list = [];
    u.list.forEach((x) => {
      if (!x || typeof x.id !== "string" || !/^u\d{1,6}$/.test(x.id) || seen.has(x.id)) return;
      const name = cleanName(x.name); if (!name) return;
      seen.add(x.id); if (list.length < MAX_USERS) list.push({ id: x.id, name });
    });
    if (!list.length) return null;
    return { current: list.some((x) => x.id === u.current) ? u.current : list[0].id, list };
  }
  function memoryStorage() {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  }

  function create(storage) {
    const st = storage || memoryStorage();
    const get = (k) => { try { return st.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { st.setItem(k, v); } catch (e) { /* 保存できない端末 */ } };
    const del = (k) => { try { st.removeItem(k); } catch (e) { /* */ } };
    const json = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

    let u = cleanUsers(json(get(UKEY)));
    if (!u) {
      u = { current: "u1", list: [{ id: "u1", name: "ユーザー1" }] };
      KINDS.forEach((kind) => { if (!OLD[kind]) return; const v = get(OLD[kind]); if (v !== null && get(key("u1", kind)) === null) put(key("u1", kind), v); });
    }
    const persist = () => put(UKEY, JSON.stringify(u));
    persist();

    const find = (id) => u.list.find((x) => x.id === id);
    const nextId = () => "u" + (Math.max(0, ...u.list.map((x) => Number(x.id.slice(1)))) + 1);
    const check = (name, selfId) => {
      const n = cleanName(name);
      if (!n) return { ok: false, error: "empty" };
      if (u.list.some((x) => x.name === n && x.id !== selfId)) return { ok: false, error: "dup" };
      return { ok: true, name: n };
    };

    return {
      get current() { return u.current; },
      get currentName() { return find(u.current).name; },
      list: () => u.list.map((x) => Object.assign({}, x)),
      switchTo(id) { if (!find(id)) return false; u.current = id; persist(); return true; },
      add(name) {
        if (u.list.length >= MAX_USERS) return { ok: false, error: "max" };
        const c = check(name); if (!c.ok) return c;
        const id = nextId(); u.list.push({ id, name: c.name }); persist();
        return { ok: true, id };
      },
      rename(id, name) {
        const x = find(id); if (!x) return { ok: false, error: "none" };
        const c = check(name, id); if (!c.ok) return c;
        x.name = c.name; persist(); return { ok: true };
      },
      remove(id) {
        if (!find(id)) return { ok: false, error: "none" };
        if (u.list.length <= 1) return { ok: false, error: "last" };
        u.list = u.list.filter((x) => x.id !== id);
        if (u.current === id) u.current = u.list[0].id;
        KINDS.forEach((kind) => del(key(id, kind)));
        persist(); return { ok: true };
      },
      /* いまの ユーザーの データ */
      load(kind, fallback) { const v = json(get(key(u.current, kind))); return v && typeof v === "object" ? v : fallback; },
      save(kind, value) { put(key(u.current, kind), JSON.stringify(value)); }
    };
  }

  return { create, cleanName, cleanUsers, key, MAX_USERS, MAX_NAME };
});
