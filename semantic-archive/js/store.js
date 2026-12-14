/* ============================================================
   طبقة التخزين — localStorage الآن، Supabase لاحقاً
   واجهة واحدة ثابتة حتى لا تتغير بقية التطبيقات عند الربط
   ============================================================ */
(function () {
  "use strict";

  var KEY = "smart_archive_v4";
  var data = null;

  function seed() {
    return {
      users: JSON.parse(JSON.stringify(window.ARCHIVE_USERS || [])),
      docs: JSON.parse(JSON.stringify(window.ARCHIVE_DOCS || [])),
      tables: JSON.parse(JSON.stringify(window.ARCHIVE_TABLES || [])),
      fields: JSON.parse(JSON.stringify(window.ARCHIVE_FIELDS || [])),
      audit: [],
      session: null
    };
  }

  function load() {
    if (data) return data;
    try {
      var raw = localStorage.getItem(KEY);
      data = raw ? JSON.parse(raw) : seed();
    } catch (e) { data = seed(); }
    /* ترحيل بسيط إن تغيّرت البنية */
    ["users", "docs", "tables", "fields", "audit"].forEach(function (k) {
      if (!Array.isArray(data[k])) data[k] = [];
    });
    return data;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { console.warn("Archive storage full", e); }
  }

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function log(action, detail) {
    var d = load();
    d.audit.unshift({ id: uid("a"), at: new Date().toISOString(), userId: d.session, action: action, detail: detail || "" });
    d.audit = d.audit.slice(0, 300);
    save();
  }

  function currentUser() {
    var d = load();
    return d.users.find(function (u) { return u.id === d.session; }) || null;
  }

  function can(action) {
    var u = currentUser();
    return !!(u && u.active && u.permissions && u.permissions.actions && u.permissions.actions[action]);
  }

  function hasPage(page) {
    var u = currentUser();
    return !!(u && u.active && u.permissions && u.permissions.pages && u.permissions.pages[page]);
  }

  function visibleDocs() {
    var d = load();
    var u = currentUser();
    if (!u) return [];
    if (!u.permissions || u.permissions.scope !== "own") return d.docs;
    return d.docs.filter(function (doc) { return doc.createdBy === u.id; });
  }

  function upsert(list, item) {
    var i = list.findIndex(function (x) { return x.id === item.id; });
    if (i >= 0) list[i] = Object.assign({}, list[i], item);
    else list.unshift(item);
  }

  window.ArchiveStore = {
    KEY: KEY,
    load: load,
    save: save,
    reset: function () { data = seed(); save(); },
    uid: uid,
    log: log,
    currentUser: currentUser,
    can: can,
    hasPage: hasPage,
    visibleDocs: visibleDocs,

    login: function (email, password) {
      var d = load();
      var u = d.users.find(function (x) { return x.email.toLowerCase() === String(email).toLowerCase().trim() && x.password === password; });
      if (!u) return { error: "البريد أو كلمة المرور غير صحيحة" };
      if (!u.active) return { error: "هذا الحساب معطّل — راجع سوبر أدمن" };
      d.session = u.id; save(); log("login", u.email);
      return { user: u };
    },
    logout: function () { load().session = null; save(); },

    users: function () { return load().users; },
    getUser: function (id) { return load().users.find(function (u) { return u.id === id; }); },
    saveUser: function (u) { upsert(load().users, u); save(); },
    deleteUser: function (id) { var d = load(); d.users = d.users.filter(function (u) { return u.id !== id; }); save(); },

    docs: visibleDocs,
    allDocs: function () { return load().docs; },
    getDoc: function (id) { return load().docs.find(function (x) { return x.id === id; }); },
    saveDoc: function (doc) { upsert(load().docs, doc); save(); },
    deleteDoc: function (id) { var d = load(); d.docs = d.docs.filter(function (x) { return x.id !== id; }); save(); },

    tables: function () { return load().tables; },
    getTable: function (id) { return load().tables.find(function (t) { return t.id === id; }); },
    saveTable: function (t) { upsert(load().tables, t); save(); },
    deleteTable: function (id) {
      var d = load();
      /* حذف العقدة وكل أبنائها (شجرة: ولاية ← بريد صادر ← رد وارد) */
      var ids = [id], changed = true;
      while (changed) {
        changed = false;
        d.tables.forEach(function (t) {
          if (t.parentId && ids.indexOf(t.parentId) !== -1 && ids.indexOf(t.id) === -1) {
            ids.push(t.id); changed = true;
          }
        });
      }
      d.tables = d.tables.filter(function (t) { return ids.indexOf(t.id) === -1; });
      d.fields = d.fields.filter(function (f) { return ids.indexOf(f.tableId) === -1; });
      save();
    },

    /* مسار العقدة في الشجرة: ولاية / بريد صادر / رد وارد */
    tablePath: function (id) {
      var d = load(), parts = [], cur = d.tables.find(function (t) { return t.id === id; }), guard = 0;
      while (cur && guard++ < 8) {
        parts.unshift(cur.name);
        cur = cur.parentId ? d.tables.find(function (t) { return t.id === cur.parentId; }) : null;
      }
      return parts.join(" / ");
    },

    fields: function () { return load().fields; },
    fieldsFor: function (tableId) { return load().fields.filter(function (f) { return f.tableId === tableId; }).sort(function (a, b) { return a.order - b.order; }); },
    saveField: function (f) { upsert(load().fields, f); save(); },
    deleteField: function (id) { var d = load(); d.fields = d.fields.filter(function (f) { return f.id !== id; }); save(); },

    audit: function () { return load().audit; }
  };
})();
