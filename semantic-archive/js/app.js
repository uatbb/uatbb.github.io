/* ============================================================
   الأرشيف الذكي — متحكم التطبيق
   ============================================================ */
(function () {
  "use strict";

  var S = window.ArchiveStore;
  var SA = window.SemanticArchive;
  var esc = SA.escapeHTML;
  var $ = function (id) { return document.getElementById(id); };

  var TITLES = {
    dashboard: "لوحة التحكم", archive: "الأرشيف والمراسلات", ask: "اسأل الأرشيف",
    accounts: "إدارة الحسابات والصلاحيات", schema: "الإدارات والجداول والحقول", settings: "الإعدادات والنفق"
  };

  var state = { page: "dashboard", ask: null, currentDoc: null, bound: false, selectedDept: null, selectedTable: null };
  var ACTION_LABELS = {
    view: "قراءة", create: "إنشاء", edit: "تعديل", delete: "حذف", export: "تصدير",
    search: "بحث دلالي", accounts: "إدارة الحسابات", schema_create: "إنشاء جداول", schema_edit: "تحكم بالجداول"
  };

  /* ---------------- التهيئة ---------------- */
  function init() {
    initTheme();
    bindLogin();
    if (S.currentUser()) startApp(); else showLogin();
  }

  function showLogin() {
    $("sa-app").classList.add("hidden");
    $("sa-login").classList.remove("hidden");
  }

  function startApp() {
    var u = S.currentUser();
    if (!u) { S.logout(); showLogin(); return; }
    $("sa-login").classList.add("hidden");
    $("sa-app").classList.remove("hidden");
    applyRoleUI(u);
    renderUser(u);
    if (!state.bound) { bindApp(); state.bound = true; }
    navigate("dashboard");
    loadTunnelURL();
  }

  function initTheme() {
    var saved = localStorage.getItem("sa-theme");
    if (saved) document.documentElement.setAttribute("data-theme", saved);
    $("sa-theme-btn").addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("sa-theme", next);
      $("sa-theme-btn").textContent = next === "dark" ? "☀" : "☾";
    });
    if (document.documentElement.getAttribute("data-theme") === "dark") $("sa-theme-btn").textContent = "☀";
  }

  function bindLogin() {
    $("sa-login-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var r = S.login($("sa-email").value, $("sa-pass").value);
      if (r.error) {
        $("sa-login-error").textContent = r.error;
        $("sa-login-error").classList.remove("hidden");
      } else {
        $("sa-login-error").classList.add("hidden");
        startApp();
      }
    });
    document.querySelectorAll("[data-login]").forEach(function (b) {
      b.addEventListener("click", function () {
        $("sa-email").value = b.getAttribute("data-login");
        $("sa-pass").value = "Admin@123";
        $("sa-login-form").requestSubmit();
      });
    });
  }

  function renderUser(u) {
    var role = window.ARCHIVE_ROLES[u.role] || { label: u.role, color: "#047857" };
    $("sa-avatar").textContent = u.name.charAt(0);
    $("sa-avatar").style.background = role.color;
    $("sa-user-name").textContent = u.name;
    var pill = $("sa-user-role");
    pill.textContent = role.icon + " " + role.label;
    pill.style.color = role.color;
    pill.style.background = "var(--sa-soft)";
    var hello = $("sa-hello");
    if (hello) hello.textContent = u.name.split(" — ")[0];
  }

  function applyRoleUI(u) {
    document.querySelectorAll(".sa-nav-item").forEach(function (b) {
      var page = b.getAttribute("data-required");
      b.classList.toggle("hidden-nav", !S.hasPage(page));
    });
    document.querySelectorAll("[data-can]").forEach(function (el) {
      var action = el.getAttribute("data-can");
      el.classList.toggle("hidden", !S.can(action));
    });
  }

  /* ---------------- التنقل ---------------- */
  function navigate(page) {
    if (!S.hasPage(page)) return;
    document.querySelectorAll(".sa-page").forEach(function (p) { p.classList.add("hidden"); });
    var target = $("page-" + page);
    if (!target) return;
    target.classList.remove("hidden");
    document.querySelectorAll(".sa-nav-item").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-page") === page);
    });
    $("sa-page-title").textContent = TITLES[page] || page;
    state.page = page;
    $("sa-sidebar").classList.remove("sa-open");
    if (page === "dashboard") renderDashboard();
    if (page === "archive") renderArchive();
    if (page === "accounts") renderAccounts();
    if (page === "schema") renderSchema();
    if (page === "settings") loadTunnelURL();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindApp() {
    document.querySelectorAll(".sa-nav-item").forEach(function (b) {
      b.addEventListener("click", function () { navigate(b.getAttribute("data-page")); });
    });
    document.querySelectorAll("[data-goto]").forEach(function (b) {
      b.addEventListener("click", function () { navigate(b.getAttribute("data-goto")); });
    });
    $("sa-menu-btn").addEventListener("click", function () { $("sa-sidebar").classList.toggle("sa-open"); });
    $("sa-logout").addEventListener("click", function () { S.logout(); showLogin(); });

    $("sa-add-doc").addEventListener("click", function () { openDocForm(); });
    $("sa-add-user").addEventListener("click", function () { openUserForm(); });
    $("sa-add-table").addEventListener("click", function () { openTableForm(null, "group"); });
    $("sa-add-entity").addEventListener("click", function () { openTableForm(null, "group"); });

    ["direction", "scope", "channel", "status"].forEach(function (k) {
      var el = $("sa-f-" + k);
      var values = k === "direction" ? window.ARCHIVE_DIRECTIONS : k === "scope" ? window.ARCHIVE_SCOPES : k === "channel" ? window.ARCHIVE_CHANNELS : window.ARCHIVE_STATUSES;
      values.forEach(function (v) { var o = document.createElement("option"); o.value = v; o.textContent = v; el.appendChild(o); });
      el.addEventListener("change", renderArchive);
    });
    $("sa-archive-search").addEventListener("input", renderArchive);
    $("sa-clear-filters").addEventListener("click", function () {
      $("sa-archive-search").value = "";
      ["direction", "scope", "channel", "status"].forEach(function (k) { $("sa-f-" + k).value = ""; });
      renderArchive();
    });

    $("sa-search-form").addEventListener("submit", function (e) { e.preventDefault(); runAsk($("sa-query").value); });
    document.querySelectorAll(".sa-chip").forEach(function (c) {
      c.addEventListener("click", function () { $("sa-query").value = c.getAttribute("data-q"); runAsk(c.getAttribute("data-q")); });
    });
    $("sa-mic").addEventListener("click", voiceSearch);

    $("sa-backdrop").addEventListener("click", closeDrawer);
    $("sa-close").addEventListener("click", closeDrawer);
    $("sa-copy-id").addEventListener("click", function () {
      if (!state.currentDoc) return;
      if (navigator.clipboard) navigator.clipboard.writeText(state.currentDoc.ref || state.currentDoc.id);
      $("sa-copy-id").textContent = "✓ تم النسخ";
      var btn = $("sa-copy-id");
      setTimeout(function () { btn.textContent = "نسخ المرجع"; }, 1500);
    });
    $("sa-ask-doc").addEventListener("click", function () {
      if (!state.currentDoc) return;
      closeDrawer(); navigate("ask");
      $("sa-query").value = "ملخص " + state.currentDoc.title;
      runAsk($("sa-query").value);
    });

    $("sa-modal").addEventListener("click", function (e) { if (e.target === $("sa-modal")) closeModal(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeModal(); closeDrawer(); }
    });

    $("sa-export-json").addEventListener("click", exportJSON);
    $("sa-reset-data").addEventListener("click", function () {
      if (confirm("سيُعاد كل شيء إلى البيانات التجريبية. هل أنت متأكد؟")) {
        S.reset(); S.log("reset", "إعادة ضبط البيانات"); location.reload();
      }
    });
  }

  /* ---------------- لوحة التحكم ---------------- */
  function renderDashboard() {
    var docs = S.docs();
    var out = docs.filter(function (d) { return d.type === "صادر"; }).length;
    var inc = docs.filter(function (d) { return d.type === "وارد"; }).length;
    var ext = docs.filter(function (d) { return d.channel !== "عام"; }).length;
    var years = new Set(docs.map(function (d) { return d.year; })).size;

    $("sa-dash-stats").innerHTML = [
      stat("إجمالي الوثائق", docs.length, "مؤرشفة في النظام"),
      stat("الصادر", out, "مراسلات وقرارات صادرة"),
      stat("الوارد", inc, "مراسلات مستلمة"),
      stat("جهات خارجية", ext, "ولاية + وزارة")
    ].join("");

    var recent = docs.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 6);
    $("sa-recent").innerHTML = recent.length ? recent.map(function (d) {
      return '<div class="sa-mini-row"><span class="sa-mini-badge ' + (d.type === "وارد" ? "in" : "") + '">' + esc(d.type) + "</span>" +
        "<b>" + esc(d.title) + "</b><small>" + esc(d.date) + "</small></div>";
    }).join("") : '<p class="sa-settings-note">لا توجد وثائق بعد.</p>';

    var channels = window.ARCHIVE_CHANNELS.map(function (c) {
      return { label: c, n: docs.filter(function (d) { return d.channel === c; }).length };
    });
    var max = Math.max.apply(null, channels.map(function (c) { return c.n; })) || 1;
    $("sa-distribution").innerHTML = channels.map(function (c) {
      return '<div class="sa-bar-row"><div><span>' + esc(c.label) + "</span><b>" + c.n + "</b></div>" +
        '<div class="sa-bar-track"><div class="sa-bar-fill" style="width:' + Math.max(2, c.n / max * 100) + '%"></div></div></div>';
    }).join("");

    var audit = S.audit().slice(0, 6);
    $("sa-audit").innerHTML = audit.length ? audit.map(function (a) {
      var u = S.getUser(a.userId);
      return '<div class="sa-audit-row"><b>' + esc(a.action) + "</b><span>" + esc(a.detail) + "</span>" +
        "<small>" + esc(u ? u.name.split(" — ")[0] : "نظام") + " · " + esc(a.at.slice(0, 16).replace("T", " ")) + "</small></div>";
    }).join("") : '<p class="sa-settings-note">لا توجد نشاطات مسجّلة بعد.</p>';

    renderEntities();
  }

  /* مركز الإنشاء داخل الداشبورد: إدارة ← بريد صادر / بريد وارد ← حقول */
  function renderEntities() {
    var wrap = $("sa-entities");
    if (!wrap) return;
    var roots = S.tables().filter(function (t) { return !t.parentId && (t.kind === "group" || t.kind === "generic"); });
    if (!roots.length) {
      wrap.innerHTML = '<p class="sa-settings-note">لا توجد إدارات بعد. اضغط «＋ إضافة إدارة» لتبدأ من الصفر.</p>';
      return;
    }

    var typeLabel = function (type) {
      var found = (window.ARCHIVE_FIELD_TYPES || []).find(function (x) { return x.value === type; });
      return found ? found.label : type;
    };

    function mailHTML(node) {
      var fields = S.fieldsFor(node.id);
      var kindLabel = node.kind === "outgoing" ? "صادر" : node.kind === "incoming" ? "وارد" : "";
      return '<div class="sa-mail-node"><div class="sa-mail-head">' +
        '<span class="sa-schema-icon">' + esc(node.icon || (node.kind === "outgoing" ? "📤" : "📥")) + "</span>" +
        "<b>" + esc(node.name) + "</b><span class='sa-tag'>" + kindLabel + "</span></div>" +
        '<div class="sa-mail-fields">' + (fields.length ? fields.map(function (f) {
          return '<span class="sa-field-chip">' + esc(f.label) + " <small>" + esc(typeLabel(f.type)) + "</small>" +
            (S.can("schema_edit") ? '<button type="button" data-entity-edit-field="' + esc(f.id) + '">✎</button>' : "") + "</span>";
        }).join("") : '<small class="sa-settings-note">لا توجد حقول بعد</small>') + "</div>" +
        (S.can("schema_edit") ? '<button type="button" class="sa-btn-ghost sa-mail-add" data-entity-add-field="' + esc(node.id) + '">＋ حقل جديد</button>' : "") +
        "</div>";
    }

    wrap.innerHTML = roots.map(function (t) {
      var children = S.tables().filter(function (x) { return x.parentId === t.id; });
      return '<div class="sa-entity-card"><div class="sa-entity-head">' +
        '<div class="sa-schema-icon">' + esc(t.icon || "🏛️") + "</div>" +
        "<div><b>" + esc(t.name) + "</b><small>" + esc(t.description || "") + "</small></div>" +
        '<span class="sa-tag">' + children.length + " أقسام</span></div>" +
        '<div class="sa-entity-actions">' +
        (S.can("schema_create") ? '<button type="button" class="sa-btn-ghost" data-entity-add-child="' + esc(t.id) + '" data-child-kind="outgoing">📤 جدول الصادر</button>' +
          '<button type="button" class="sa-btn-ghost" data-entity-add-child="' + esc(t.id) + '" data-child-kind="incoming">📥 جدول الوارد</button>' : "") +
        (S.can("schema_edit") ? '<button type="button" class="sa-btn-ghost" data-entity-edit="' + esc(t.id) + '">✎ تعديل</button>' +
          '<button type="button" class="sa-btn-ghost" data-entity-del="' + esc(t.id) + '">حذف</button>' : "") +
        "</div>" +
        (children.length ? children.map(mailHTML).join("") : '<p class="sa-settings-note">لم تُضف أي بريد بعد.</p>') +
        "</div>";
    }).join("");

    document.querySelectorAll("[data-entity-add-child]").forEach(function (b) {
      b.onclick = function () { openTableForm(b.getAttribute("data-entity-add-child"), b.getAttribute("data-child-kind")); };
    });
    document.querySelectorAll("[data-entity-add-field]").forEach(function (b) {
      b.onclick = function () { openFieldForm(b.getAttribute("data-entity-add-field")); };
    });
    document.querySelectorAll("[data-entity-edit-field]").forEach(function (b) {
      b.onclick = function () { openFieldForm(null, b.getAttribute("data-entity-edit-field")); };
    });
    document.querySelectorAll("[data-entity-edit]").forEach(function (b) {
      b.onclick = function () { openTableForm(null, null, b.getAttribute("data-entity-edit")); };
    });
    document.querySelectorAll("[data-entity-del]").forEach(function (b) {
      b.onclick = function () {
        if (confirm("حذف الإدارة وكل بريدها وحقولها؟")) { S.deleteTable(b.getAttribute("data-entity-del")); renderDashboard(); }
      };
    });
  }

  function stat(label, value, hint) {
    return '<div class="sa-dash-stat"><small>' + esc(label) + '</small><b>' + value + "</b><i>" + esc(hint) + "</i></div>";
  }

  /* ---------------- الأرشيف ---------------- */
  function renderArchive() {
    var q = ($("sa-archive-search").value || "").trim();
    var d = $("sa-f-direction").value, s = $("sa-f-scope").value, c = $("sa-f-channel").value, st = $("sa-f-status").value;
    var list = S.docs().filter(function (x) {
      if (d && x.type !== d) return false;
      if (s && x.scope !== s) return false;
      if (c && x.channel !== c) return false;
      if (st && x.status !== st) return false;
      if (q && (x.title + " " + x.ref + " " + x.entity + " " + x.summary).indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    $("sa-doc-rows").innerHTML = list.map(function (x) {
      var chClass = x.channel.indexOf("وزارة") !== -1 ? "ministry" : x.channel === "ولاية" ? "wilaya" : "";
      return "<tr><td dir='ltr'>" + esc(x.ref) + "</td>" +
        '<td class="sa-title-cell">' + esc(x.title) + "<small>" + esc(x.entity) + "</small></td>" +
        '<td><span class="sa-tag ' + (x.type === "وارد" ? "in" : "out") + '">' + esc(x.type) + "</span> " +
        '<span class="sa-tag status">' + esc(x.scope) + "</span></td>" +
        '<td><span class="sa-tag ' + chClass + '">' + esc(x.channel) + "</span></td>" +
        "<td>" + esc(x.date) + "</td><td>" + esc(x.status) + "</td>" +
        '<td><div class="sa-table-actions">' +
        '<button type="button" data-preview="' + esc(x.id) + '">معاينة</button>' +
        (S.can("edit") ? '<button type="button" data-edit-doc="' + esc(x.id) + '">تعديل</button>' : "") +
        (S.can("delete") ? '<button type="button" class="danger" data-delete-doc="' + esc(x.id) + '">حذف</button>' : "") +
        "</div></td></tr>";
    }).join("") || '<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--sa-muted)">لا توجد وثائق مطابقة</td></tr>';

    $("sa-doc-count").textContent = "عدد الوثائق: " + list.length + " من " + S.docs().length;

    document.querySelectorAll("[data-preview]").forEach(function (b) { b.onclick = function () { openDrawer(b.getAttribute("data-preview")); }; });
    document.querySelectorAll("[data-edit-doc]").forEach(function (b) { b.onclick = function () { openDocForm(b.getAttribute("data-edit-doc")); }; });
    document.querySelectorAll("[data-delete-doc]").forEach(function (b) {
      b.onclick = function () {
        if (confirm("حذف هذه الوثيقة نهائياً؟")) {
          S.deleteDoc(b.getAttribute("data-delete-doc")); S.log("delete", "وثيقة"); renderArchive();
        }
      };
    });
  }

  /* ---------------- اسأل الأرشيف ---------------- */
  function runAsk(raw) {
    var q = String(raw || "").trim();
    if (!q) { $("sa-query").focus(); return; }
    $("sa-query").value = q;
    var docs = S.docs();
    var out = SA.search(q, docs);
    state.ask = out;
    var answer = SA.buildAnswer(q, out.results, out.tokens);

    var concepts = answer.concepts.map(function (c) {
      var cls = c.semantic ? "sa-concept sa-semantic" : "sa-concept";
      var alias = c.alias.length ? " <small>≈ " + esc(c.alias.join("، ")) + "</small>" : "";
      return '<span class="' + cls + '">' + esc(c.label) + alias + "</span>";
    }).join("");

    var filters = ["direction", "scope", "channel"].map(function (key) {
      var values = key === "direction" ? window.ARCHIVE_DIRECTIONS : key === "scope" ? window.ARCHIVE_SCOPES : window.ARCHIVE_CHANNELS;
      return '<div class="sa-filter-group"><label>' + (key === "direction" ? "الاتجاه" : key === "scope" ? "النطاق" : "الجهة") + "</label><div class='sa-filter-chips' id='sa-qf-" + key + "'>" +
        values.map(function (v) { return '<button type="button" class="sa-filter-chip" data-qf="' + key + '" data-value="' + esc(v) + '">' + esc(v) + "</button>"; }).join("") + "</div></div>";
    }).join("");

    var resultsHTML = out.results.map(function (r) {
      return '<article class="sa-result-card"><div class="sa-result-top">' +
        '<div class="sa-result-badges"><span class="sa-type-badge">' + esc(r.type) + " · " + esc(r.channel) + "</span>" +
        (r.matched.some(function (m) { return m.semantic; }) ? '<span class="sa-sa-hit">✦ مطابقة دلالية</span>' : "") + "</div>" +
        '<span class="sa-result-id">' + esc(r.ref) + "</span></div>" +
        "<h4>" + esc(r.title) + "</h4><p>" + r.snippet + "</p>" +
        '<div style="margin-top:10px"><button type="button" class="sa-open-btn" data-preview="' + esc(r.id) + '">معاينة ✦</button></div></article>';
    }).join("");

    $("sa-ask-output").innerHTML =
      '<div class="sa-answer"><div class="sa-answer-top"><div class="sa-answer-title"><span class="sa-answer-star">✦</span> الإجابة الذكية</div>' +
      '<div class="sa-answer-meta"><b>' + answer.confidence + "%</b> نسبة ثقة <span class='sa-meta-sep'>•</span> <b>" + out.results.length + "</b> مصدر</div></div>" +
      '<p class="sa-answer-text">' + esc(answer.text) + "</p>" +
      '<div class="sa-concepts"><span class="sa-concepts-label">المفاهيم التي فهمها المحرك:</span>' + concepts + "</div>" +
      '<div class="sa-answer-foot"><span class="sa-auto-note">تولّدت تلقائياً من محتوى الوثائق — راجع المصادر قبل الاعتماد</span></div></div>' +
      '<div class="sa-layout"><aside class="sa-filters-mini"><div class="sa-filter-head"><h4>تصفية</h4><button type="button" id="sa-qf-clear">إعادة ضبط</button></div>' + filters + "</aside>" +
      '<div class="sa-results-panel"><div class="sa-results-head"><h3>الوثائق ذات الصلة <span>(' + out.results.length + ')</span></h3></div>' +
      '<div id="sa-q-results">' + (resultsHTML || '<div class="sa-no-results"><b>لا نتائج</b><span>جرّب صياغة أخرى.</span></div>') + "</div></div></div>";

    document.querySelectorAll("#sa-ask-output [data-preview]").forEach(function (b) {
      b.onclick = function () { openDrawer(b.getAttribute("data-preview")); };
    });
    document.querySelectorAll("[data-qf]").forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute("data-qf"), val = b.getAttribute("data-value");
        document.querySelectorAll('[data-qf="' + key + '"]').forEach(function (x) { x.classList.toggle("sa-active", x === b && !b.classList.contains("sa-active")); });
        var active = Array.from(document.querySelectorAll('[data-qf="' + key + '"].sa-active')).map(function (x) { return x.getAttribute("data-value"); });
        var shown = out.results.filter(function (r) {
          return active.every(function (v) { return key === "direction" ? r.type === v : key === "scope" ? r.scope === v : r.channel === v; });
        });
        $("sa-q-results").innerHTML = shown.map(function (r) {
          return '<article class="sa-result-card"><h4>' + esc(r.title) + "</h4><p>" + r.snippet + '</p><div style="margin-top:10px"><button type="button" class="sa-open-btn" data-preview="' + esc(r.id) + '">معاينة ✦</button></div></article>';
        }).join("") || '<div class="sa-no-results"><b>لا نتائج بعد التصفية</b></div>';
        document.querySelectorAll("#sa-q-results [data-preview]").forEach(function (x) { x.onclick = function () { openDrawer(x.getAttribute("data-preview")); }; });
      };
    });
    $("sa-qf-clear").onclick = function () { runAsk(q); };
    S.log("search", q);
  }

  function voiceSearch() {
    var mic = $("sa-mic");
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      var rec = new SR(); rec.lang = "ar-DZ"; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = function (e) { runAsk(e.results[0][0].transcript); };
      rec.onerror = function () {};
      rec.onend = function () {};
      rec.start();
    } else {
      var pick = ["زيادة الرسوم الجامعية", "مراسلات الولاية الواردة", "توجيهات وزارة التعليم العالي"];
      $("sa-query").value = pick[Math.floor(Math.random() * pick.length)];
      runAsk($("sa-query").value);
    }
  }

  /* ---------------- معاينة الوثيقة ---------------- */
  function openDrawer(id) {
    var doc = S.getDoc(id);
    if (!doc) return;
    state.currentDoc = doc;
    $("sa-d-title").textContent = doc.title;
    var fields = S.fieldsFor(doc.tableId || "").map(function (f) {
      var v = (doc.customValues || {})[f.id];
      if (v == null || v === "") return "";
      var shown;
      if (typeof v === "object") {
        shown = "📎 " + esc(v.name || "ملف") + (v.data ? ' <a href="' + esc(v.data) + '" download="' + esc(v.name || "ملف") + '">تنزيل</a>' : v.tooBig ? " (كبير جداً)" : "");
      } else {
        shown = esc(v);
      }
      return '<div class="sa-d-fact"><small>' + esc(f.label) + "</small><b>" + shown + "</b></div>";
    }).join("");
    $("sa-d-body").innerHTML =
      '<div class="sa-d-facts">' +
      fact("المرجع", doc.ref) + fact("التاريخ", doc.date) + fact("الاتجاه", doc.type) + fact("النطاق", doc.scope) +
      fact("الجهة", doc.channel) + fact("الحالة", doc.status) + fields +
      "</div>" +
      '<div class="sa-d-section"><h5>الملخّص</h5><p>' + esc(doc.summary) + "</p></div>" +
      '<div class="sa-d-section"><h5>النص الكامل</h5><p>' + esc(doc.body) + "</p></div>" +
      '<div class="sa-d-section"><h5>اسأل عن هذه الوثيقة</h5><div class="sa-d-ask"><p>اطرح سؤالاً محدداً وسيبحث المحرك داخل النص فقط.</p>' +
      '<input id="sa-doc-q" type="text" placeholder="مثال: متى تُطبّق الزيادة؟">' +
      '<button type="button" id="sa-doc-ask">اسأل ✦</button><div id="sa-doc-answer"></div></div></div>';
    $("sa-doc-ask").onclick = answerAboutDoc;
    $("sa-doc-q").onkeydown = function (e) { if (e.key === "Enter") answerAboutDoc(); };
    $("sa-drawer").classList.add("sa-open");
    $("sa-backdrop").classList.remove("hidden");
  }

  function fact(label, value) {
    return '<div class="sa-d-fact"><small>' + esc(label) + "</small><b>" + esc(value || "—") + "</b></div>";
  }

  function closeDrawer() {
    $("sa-drawer").classList.remove("sa-open");
    $("sa-backdrop").classList.add("hidden");
  }

  function answerAboutDoc() {
    var q = ($("sa-doc-q").value || "").trim();
    var doc = state.currentDoc;
    if (!q || !doc) return;
    var tokens = q.split(/\s+/).map(SA.normalize).filter(function (t) { return t.length > 2; });
    var hits = doc.body.split(/(?<=[.!?])\s+/u).filter(function (s) {
      var n = SA.normalize(s);
      return tokens.some(function (t) { return n.indexOf(t) !== -1; });
    });
    var out = hits.slice(0, 2).map(function (s) { return SA.highlight(s, tokens.concat(q.split(/\s+/))); });
    $("sa-doc-answer").innerHTML = '<div class="sa-d-answer">' +
      (out.length ? out.join("<br><br>") : "لا توجد إجابة مباشرة في هذه الوثيقة. جرّب كلمات أخرى من النص.") + "</div>";
  }

  /* ---------------- الحسابات ---------------- */
  function renderAccounts() {
    $("sa-user-rows").innerHTML = S.users().map(function (u) {
      var role = window.ARCHIVE_ROLES[u.role] || { label: u.role, color: "#047857" };
      var perms = Object.keys(u.permissions.actions).filter(function (k) { return u.permissions.actions[k]; })
        .map(function (k) { return ACTION_LABELS[k] || k; });
      return "<tr><td><b>" + esc(u.name) + "</b><br><small dir='ltr'>" + esc(u.email) + "</small></td>" +
        '<td><span class="sa-tag" style="background:' + role.color + '18;color:' + role.color + '">' + esc(role.label) + "</span></td>" +
        "<td>" + (u.permissions.scope === "all" ? "كل الوثائق" : "وثائقه فقط") + "</td>" +
        "<td><small>" + esc(perms.slice(0, 4).join("، ")) + (perms.length > 4 ? " …" : "") + "</small></td>" +
        "<td>" + (u.active ? '<span class="sa-tag">نشط</span>' : '<span class="sa-tag status">معطّل</span>') + "</td>" +
        '<td><div class="sa-table-actions">' +
        (S.can("accounts") ? '<button type="button" data-edit-user="' + esc(u.id) + '">الصلاحيات</button>' : "") +
        (S.can("accounts") && u.id !== S.currentUser().id ? '<button type="button" class="danger" data-del-user="' + esc(u.id) + '">حذف</button>' : "") +
        "</div></td></tr>";
    }).join("");
    document.querySelectorAll("[data-edit-user]").forEach(function (b) { b.onclick = function () { openUserForm(b.getAttribute("data-edit-user")); }; });
    document.querySelectorAll("[data-del-user]").forEach(function (b) {
      b.onclick = function () {
        if (confirm("حذف هذا الحساب؟")) { S.deleteUser(b.getAttribute("data-del-user")); S.log("delete", "حساب"); renderAccounts(); }
      };
    });
  }

  /* ---------------- منشئ الهيكل: إدارة ← جداول ← حقول ---------------- */
  function renderSchema() {
    var all = S.tables();
    var depts = all.filter(function (t) { return !t.parentId && (t.kind === "group" || t.kind === "generic"); });

    /* الحفاظ على الاختيار أو اختيار أول عنصر تلقائياً */
    if (!state.selectedDept || !depts.some(function (d) { return d.id === state.selectedDept; })) {
      state.selectedDept = depts.length ? depts[0].id : null;
    }
    var tables = all.filter(function (t) { return t.parentId === state.selectedDept; });
    if (!state.selectedTable || !tables.some(function (t) { return t.id === state.selectedTable; })) {
      state.selectedTable = tables.length ? tables[0].id : null;
    }

    var kindLabel = function (k) { return k === "group" ? "إدارة" : k === "outgoing" ? "صادر" : k === "incoming" ? "وارد" : "جدول"; };
    var typeLabel = function (type) {
      var f = (window.ARCHIVE_FIELD_TYPES || []).find(function (x) { return x.value === type; });
      return f ? f.label : type;
    };

    /* ① الإدارات */
    $("sa-builder-depts").innerHTML = (depts.length ? depts.map(function (d) {
      return '<div class="sa-builder-item' + (d.id === state.selectedDept ? " selected" : "") + '" data-sel-dept="' + esc(d.id) + '">' +
        '<span class="sa-schema-icon">' + esc(d.icon || "🏛️") + "</span><div><b>" + esc(d.name) + "</b><small>" + esc(d.slug) + "</small></div>" +
        '<span class="sa-mini-actions">' +
        (S.can("schema_edit") ? '<button type="button" data-edit-dept="' + esc(d.id) + '">✎</button><button type="button" data-del-dept="' + esc(d.id) + '">✕</button>' : "") +
        "</div></div>";
    }).join("") : '<p class="sa-settings-note">لا توجد إدارات بعد.</p>') +
      (S.can("schema_create") ? '<button type="button" class="sa-schema-add" id="sa-builder-add-dept">＋ إضافة إدارة</button>' : "");

    /* ② جداول الإدارة المختارة */
    var dept = all.find(function (d) { return d.id === state.selectedDept; });
    $("sa-builder-tables").innerHTML = (dept
      ? '<p class="sa-builder-hint">جداول: <b>' + esc(dept.name) + "</b></p>" +
        (tables.length ? tables.map(function (t) {
          return '<div class="sa-builder-item' + (t.id === state.selectedTable ? " selected" : "") + '" data-sel-table="' + esc(t.id) + '">' +
            '<span class="sa-schema-icon">' + esc(t.icon || "▤") + "</span><div><b>" + esc(t.name) + "</b><small>" + kindLabel(t.kind || "generic") + "</small></div>" +
            '<span class="sa-mini-actions">' +
            (S.can("schema_edit") ? '<button type="button" data-edit-table="' + esc(t.id) + '">✎</button><button type="button" data-del-table="' + esc(t.id) + '">✕</button>' : "") +
            "</div></div>";
        }).join("") : '<p class="sa-settings-note">لا توجد جداول لهذه الإدارة.</p>') +
        (S.can("schema_create") ? '<button type="button" class="sa-schema-add" id="sa-builder-add-out">＋ إضافة جدول الصادر</button>' +
          '<button type="button" class="sa-schema-add" id="sa-builder-add-in">＋ إضافة جدول الوارد</button>' : "")
      : '<p class="sa-settings-note">اختر إدارة أولاً.</p>');

    /* ③ حقول الجدول المختار */
    var table = all.find(function (t) { return t.id === state.selectedTable; });
    var fields = table ? S.fieldsFor(table.id) : [];
    $("sa-builder-fields").innerHTML = (table
      ? '<p class="sa-builder-hint">حقول جدول: <b>' + esc(table.name) + "</b></p>" +
        (fields.length ? fields.map(function (f) {
          return '<div class="sa-field-row"><span>' + esc(f.label) + "</span>" +
            '<span class="sa-field-type">' + esc(typeLabel(f.type)) + "</span>" +
            '<span class="sa-mini-actions">' +
            (S.can("schema_edit") ? '<button type="button" data-edit-field="' + esc(f.id) + '">✎</button><button type="button" data-del-field="' + esc(f.id) + '">✕</button>' : "") +
            "</span></div>";
        }).join("") : '<p class="sa-settings-note">لا توجد حقول في هذا الجدول.</p>') +
        (S.can("schema_edit") ? '<button type="button" class="sa-schema-add" id="sa-builder-add-field">＋ إضافة حقل</button>' : "")
      : '<p class="sa-settings-note">اختر جدولاً أولاً.</p>');

    /* الأحداث */
    document.querySelectorAll("[data-sel-dept]").forEach(function (el) {
      el.onclick = function (e) {
        if (e.target.closest("button")) return;
        state.selectedDept = el.getAttribute("data-sel-dept"); state.selectedTable = null; renderSchema();
      };
    });
    document.querySelectorAll("[data-sel-table]").forEach(function (el) {
      el.onclick = function (e) {
        if (e.target.closest("button")) return;
        state.selectedTable = el.getAttribute("data-sel-table"); renderSchema();
      };
    });
    var addDept = $("sa-builder-add-dept");
    if (addDept) addDept.onclick = function () { openTableForm(null, "group"); };
    ["out", "in"].forEach(function (kind) {
      var b = $("sa-builder-add-" + kind);
      if (b) b.onclick = function () { openTableForm(state.selectedDept, kind === "out" ? "outgoing" : "incoming"); };
    });
    var addField = $("sa-builder-add-field");
    if (addField) addField.onclick = function () { openFieldForm(state.selectedTable); };
    document.querySelectorAll("[data-edit-dept]").forEach(function (b) { b.onclick = function () { openTableForm(null, null, b.getAttribute("data-edit-dept")); }; });
    document.querySelectorAll("[data-edit-table]").forEach(function (b) { b.onclick = function () { openTableForm(null, null, b.getAttribute("data-edit-table")); }; });
    document.querySelectorAll("[data-edit-field]").forEach(function (b) { b.onclick = function () { openFieldForm(null, b.getAttribute("data-edit-field")); }; });
    document.querySelectorAll("[data-del-dept], [data-del-table]").forEach(function (b) {
      b.onclick = function () {
        if (confirm("حذف هذا العنصر وكل ما تحته؟")) {
          S.deleteTable(b.getAttribute("data-del-dept") || b.getAttribute("data-del-table"));
          state.selectedDept = null; state.selectedTable = null; renderSchema();
        }
      };
    });
    document.querySelectorAll("[data-del-field]").forEach(function (b) {
      b.onclick = function () { if (confirm("حذف هذا الحقل؟")) { S.deleteField(b.getAttribute("data-del-field")); renderSchema(); } };
    });
  }

  /* ---------------- النوافذ والنماذج ---------------- */
  function openModal(html) {
    $("sa-modal-box").innerHTML = html;
    $("sa-modal").classList.remove("hidden");
  }
  function closeModal() { $("sa-modal").classList.add("hidden"); }
  function modalHead(title, sub) {
    return "<h3>" + esc(title) + "</h3><p>" + esc(sub) + "</p>";
  }

  function openDocForm(id) {
    var doc = id ? S.getDoc(id) : { id: "", ref: "", title: "", type: "صادر", scope: "داخلي", channel: "عام", entity: "", date: new Date().toISOString().slice(0, 10), status: "مؤرشف", summary: "", body: "", tags: [], tableId: "", customValues: {} };
    if (!doc) return;
    var tableOpts = '<option value="">بدون جدول مخصص</option>' + S.tables().map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (doc.tableId === t.id ? " selected" : "") + ">" + esc(S.tablePath(t.id)) + "</option>";
    }).join("");
    openModal(modalHead(id ? "تعديل الوثيقة" : "وثيقة جديدة", "املأ البيانات الأساسية ثم اختر الجدول المخصص إن وُجد.") +
      '<form id="sa-doc-form"><div class="sa-form-grid">' +
      field("المرجع", '<input name="ref" value="' + esc(doc.ref) + '" required placeholder="مثال: ص-310/2024">') +
      field("الجهة", '<input name="entity" value="' + esc(doc.entity) + '" placeholder="رئاسة الجامعة / الولاية / الوزارة">') +
      field("العنوان", '<input name="title" value="' + esc(doc.title) + '" required class="full-input">', true) +
      field("الاتجاه", selectHTML("type", window.ARCHIVE_DIRECTIONS, doc.type)) +
      field("النطاق", selectHTML("scope", window.ARCHIVE_SCOPES, doc.scope)) +
      field("الجهة الخارجية", selectHTML("channel", window.ARCHIVE_CHANNELS, doc.channel)) +
      field("الحالة", selectHTML("status", window.ARCHIVE_STATUSES, doc.status)) +
      field("التاريخ", '<input type="date" name="date" value="' + esc(doc.date) + '">') +
      field("الجدول المخصص", '<select name="tableId" id="sa-doc-table">' + tableOpts + "</select>") +
      field("الملخص", '<textarea name="summary">' + esc(doc.summary) + "</textarea>", true) +
      field("النص الكامل", '<textarea name="body">' + esc(doc.body) + "</textarea>", true) +
      '<div class="sa-form-field full" id="sa-doc-custom"></div>' +
      "</div>" +
      '<div class="sa-modal-foot"><button type="button" class="sa-btn-outline" onclick="document.getElementById(\'sa-modal\').classList.add(\'hidden\')">إلغاء</button><button type="submit" class="sa-btn-primary">حفظ الوثيقة</button></div></form>');

    function renderCustom() {
      var tid = $("sa-doc-table").value;
      var wrap = $("sa-doc-custom");
      var fields = S.fieldsFor(tid);
      wrap.innerHTML = fields.length ? '<label>حقول «' + esc(S.tablePath(tid)) + '»</label><div class="sa-form-grid">' + fields.map(function (f) {
        var v = (doc.customValues || {})[f.id];
        var input;
        if (f.type === "select") {
          input = selectHTML("cf-" + f.id, f.options, typeof v === "string" ? v : "", true);
        } else if (f.type === "long_text" || f.type === "textarea") {
          input = '<textarea name="cf-' + f.id + '"' + (f.required ? " required" : "") + ">" + esc(typeof v === "string" ? v : "") + "</textarea>";
        } else if (f.type === "file") {
          var old = v && typeof v === "object" ? v : null;
          input = (old ? '<div class="sa-file-old">📎 ' + esc(old.name) + (old.data ? ' <a href="' + esc(old.data) + '" download="' + esc(old.name) + '">تنزيل</a>' : "") + "</div>" : "") +
            '<input type="file" name="cf-' + f.id + '" data-file-field="' + esc(f.id) + '"' + (f.required && !old ? " required" : "") + ">";
        } else {
          var type = f.type === "number" ? "number" : f.type === "date" ? "date" : "text";
          var val = typeof v === "string" || typeof v === "number" ? v : "";
          input = '<input name="cf-' + f.id + '" type="' + type + '" value="' + esc(val) + '"' + (f.required ? " required" : "") + ">";
        }
        return '<div class="sa-form-field"><label>' + esc(f.label) + (f.required ? ' <span class="sa-req">*</span>' : "") + "</label>" + input + "</div>";
      }).join("") + "</div>" : "";
    }
    $("sa-doc-table").onchange = renderCustom;
    renderCustom();

    $("sa-doc-form").onsubmit = function (e) {
      e.preventDefault();
      var form = e.target;
      var f = new FormData(form);
      var tid = f.get("tableId");
      var fields = S.fieldsFor(tid);

      /* حقول الملف تُقرأ كـ data URL لتُحفظ محلياً */
      var reads = fields.filter(function (x) { return x.type === "file"; }).map(function (x) {
        return new Promise(function (resolve) {
          var input = form.querySelector('[data-file-field="' + x.id + '"]');
          var file = input && input.files && input.files[0];
          if (!file || !file.size) { resolve({ id: x.id, value: (doc.customValues || {})[x.id] || "" }); return; }
          if (file.size > 2 * 1024 * 1024) { resolve({ id: x.id, value: { name: file.name, data: "", tooBig: true } }); return; }
          var reader = new FileReader();
          reader.onload = function () { resolve({ id: x.id, value: { name: file.name, data: reader.result, size: file.size } }); };
          reader.onerror = function () { resolve({ id: x.id, value: { name: file.name, data: "" } }); };
          reader.readAsDataURL(file);
        });
      });

      Promise.all(reads).then(function (results) {
        var custom = {};
        results.forEach(function (r) { custom[r.id] = r.value; });
        fields.forEach(function (x) { if (x.type !== "file") custom[x.id] = f.get("cf-" + x.id) || ""; });
        var next = Object.assign({}, doc, {
          ref: f.get("ref"), entity: f.get("entity"), title: f.get("title"), type: f.get("type"),
          scope: f.get("scope"), channel: f.get("channel"), status: f.get("status"), date: f.get("date"),
          summary: f.get("summary"), body: f.get("body"), tableId: tid, customValues: custom,
          year: Number(String(f.get("date")).slice(0, 4)), tags: doc.tags || [],
          createdBy: doc.createdBy || S.currentUser().id
        });
        S.saveDoc(next); S.log(id ? "edit_doc" : "new_doc", next.title);
        closeModal(); if (state.page === "archive") renderArchive(); if (state.page === "dashboard") renderDashboard();
      });
    };
  }

  function openUserForm(id) {
    var u = id ? S.getUser(id) : { id: "", name: "", email: "", password: "Admin@123", role: "secretary", active: true, permissions: { scope: "own", actions: defaultActions("secretary"), pages: defaultPages("secretary") } };
    if (!u) return;
    var roleOpts = Object.keys(window.ARCHIVE_ROLES).map(function (r) {
      return '<option value="' + r + '"' + (u.role === r ? " selected" : "") + ">" + esc(window.ARCHIVE_ROLES[r].label) + "</option>";
    }).join("");
    var checks = Object.keys(ACTION_LABELS).map(function (k) {
      return '<label class="sa-perm-check"><input type="checkbox" name="perm-' + k + '"' + (u.permissions.actions[k] ? " checked" : "") + ">" + esc(ACTION_LABELS[k]) + "</label>";
    }).join("");
    openModal(modalHead(id ? "صلاحيات الحساب" : "حساب جديد", "سوبر أدمن فقط يمنح الصلاحيات.") +
      '<form id="sa-user-form"><div class="sa-form-grid">' +
      field("الاسم الكامل", '<input name="name" value="' + esc(u.name) + '" required>') +
      field("البريد", '<input type="email" name="email" value="' + esc(u.email) + '" required dir="ltr">') +
      field("كلمة المرور", '<input name="password" value="' + esc(u.password) + '" required dir="ltr">') +
      field("الدور", "<select name='role'>" + roleOpts + "</select>") +
      '<div class="sa-form-field full"><label>نطاق الوصول</label><div class="sa-scope-row">' +
      '<input type="radio" name="scope" id="sc-all" value="all"' + (u.permissions.scope === "all" ? " checked" : "") + '><label for="sc-all">كل الوثائق</label>' +
      '<input type="radio" name="scope" id="sc-own" value="own"' + (u.permissions.scope === "own" ? " checked" : "") + '><label for="sc-own">وثائقه فقط</label></div></div>' +
      '<div class="sa-form-field full"><label>الصلاحيات</label><div class="sa-perm-grid">' + checks + "</div></div>" +
      '<label class="sa-perm-check full"><input type="checkbox" name="active"' + (u.active ? " checked" : "") + "> الحساب نشط</label>" +
      "</div><div class=\"sa-modal-foot\"><button type=\"button\" class=\"sa-btn-outline\" onclick=\"document.getElementById('sa-modal').classList.add('hidden')\">إلغاء</button>" +
      '<button type="submit" class="sa-btn-primary">حفظ الحساب</button></div></form>');

    $("sa-user-form").onsubmit = function (e) {
      e.preventDefault();
      var f = new FormData(e.target);
      var actions = {};
      Object.keys(ACTION_LABELS).forEach(function (k) { actions[k] = f.get("perm-" + k) === "on"; });
      var role = f.get("role");
      var pages = defaultPages(role);
      if (actions.accounts) pages.accounts = true;
      if (actions.schema_create || actions.schema_edit) pages.schema = true;
      var next = Object.assign({}, u, {
        name: f.get("name"), email: f.get("email"), password: f.get("password"), role: role,
        active: f.get("active") === "on",
        permissions: { scope: f.get("scope"), actions: actions, pages: pages }
      });
      S.saveUser(next); S.log(id ? "edit_user" : "new_user", next.email);
      closeModal(); renderAccounts(); applyRoleUI(S.currentUser());
    };
  }

  function defaultActions(role) {
    if (role === "super_admin") return { view: true, create: true, edit: true, delete: true, export: true, search: true, accounts: true, schema_create: true, schema_edit: true };
    if (role === "admin") return { view: true, create: true, edit: true, delete: true, export: true, search: true, accounts: false, schema_create: true, schema_edit: true };
    if (role === "secretary_general") return { view: true, create: false, edit: false, delete: false, export: true, search: true, accounts: false, schema_create: false, schema_edit: false };
    return { view: true, create: true, edit: true, delete: false, export: false, search: true, accounts: false, schema_create: false, schema_edit: false };
  }
  function defaultPages(role) {
    if (role === "super_admin") return { dashboard: true, archive: true, ask: true, accounts: true, schema: true, settings: true };
    if (role === "admin") return { dashboard: true, archive: true, ask: true, accounts: false, schema: true, settings: true };
    if (role === "secretary_general") return { dashboard: true, archive: true, ask: true, accounts: false, schema: false, settings: true };
    return { dashboard: true, archive: true, ask: true, accounts: false, schema: false, settings: false };
  }

  function openTableForm(parentId, childKind, editId) {
    var existing = editId ? S.getTable(editId) : null;
    var kind = existing ? (existing.kind || "generic") : (childKind || "group");
    var parent = existing ? (existing.parentId || "") : (parentId || "");
    var title = editId ? "تعديل العنصر" : kind === "outgoing" ? "جدول الصادر" : kind === "incoming" ? "جدول الوارد" : "إدارة جديدة";
    var kinds = [["group", "إدارة (ولاية / وزارة)"], ["outgoing", "جدول الصادر"], ["incoming", "جدول الوارد"], ["generic", "جدول عام"]];
    var kindSelect = kinds.map(function (k) {
      return '<option value="' + k[0] + '"' + (kind === k[0] ? " selected" : "") + ">" + k[1] + "</option>";
    }).join("");
    var parentOpts = '<option value="">— جذر (لا جهة أم) —</option>' + S.tables().filter(function (t) { return t.id !== editId; }).map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (parent === t.id ? " selected" : "") + ">" + esc(S.tablePath(t.id)) + "</option>";
    }).join("");

    openModal(modalHead(title, "الترتيب: إدارة ← جداولها (الصادر / الوارد) ← حقول كل جدول.") +
      '<form id="sa-table-form"><div class="sa-form-grid">' +
      field("اسم الجدول/الإدارة", '<input name="name" value="' + esc(existing ? existing.name : kind === "outgoing" ? "الصادر" : kind === "incoming" ? "الوارد" : "") + '" required placeholder="مثال: ولاية عين تموشنت">') +
      field("المعرّف (slug)", '<input name="slug" value="' + esc(existing ? existing.slug : "") + '" required dir="ltr" placeholder="wilaya_out">') +
      field("النوع", "<select name='kind'>" + kindSelect + "</select>") +
      field("الجهة الأم", "<select name='parentId'>" + parentOpts + "</select>") +
      field("الأيقونة", '<input name="icon" value="' + esc(existing ? existing.icon : kind === "outgoing" ? "📤" : kind === "incoming" ? "📥" : "🏛️") + '">') +
      field("الوصف", '<input name="description" value="' + esc(existing ? existing.description : "") + '" placeholder="وصف مختصر">') +
      "</div><div class=\"sa-modal-foot\"><button type=\"button\" class=\"sa-btn-outline\" onclick=\"document.getElementById('sa-modal').classList.add('hidden')\">إلغاء</button>" +
      '<button type="submit" class="sa-btn-primary">' + (editId ? "حفظ التعديل" : "إنشاء العقدة") + "</button></div></form>");

    $("sa-table-form").onsubmit = function (e) {
      e.preventDefault(); var f = new FormData(e.target);
      var t = Object.assign({}, existing || {}, {
        id: existing ? existing.id : S.uid("t"),
        name: f.get("name"), slug: f.get("slug"), icon: f.get("icon") || "▤",
        description: f.get("description"), kind: f.get("kind"), parentId: f.get("parentId") || null,
        createdBy: existing ? existing.createdBy : S.currentUser().id
      });
      S.saveTable(t); S.log(editId ? "edit_node" : "new_node", t.name); closeModal();
      if (state.page === "schema") renderSchema();
      if (state.page === "dashboard") renderDashboard();
    };
  }

  function openFieldForm(tableId, fieldId) {
    var f0 = fieldId ? S.fields().find(function (x) { return x.id === fieldId; }) : { id: "", tableId: tableId, label: "", key: "", type: "text", required: false, options: [], order: S.fieldsFor(tableId).length + 1 };
    if (!f0) return;
    var typeOpts = (window.ARCHIVE_FIELD_TYPES || []).map(function (t) {
      return '<option value="' + t.value + '"' + (f0.type === t.value ? " selected" : "") + ">" + esc(t.label) + "</option>";
    }).join("");
    openModal(modalHead(fieldId ? "تعديل الحقل" : "حقل جديد", "الحقول الديناميكية تُملأ داخل الوثيقة المرتبطة بالجدول.") +
      '<form id="sa-field-form"><div class="sa-form-grid">' +
      field("اسم الحقل", '<input name="label" value="' + esc(f0.label) + '" required>') +
      field("المعرّف", '<input name="key" value="' + esc(f0.key) + '" required dir="ltr">') +
      field("النوع", "<select name='type'>" + typeOpts + "</select>") +
      field("الترتيب", '<input type="number" name="order" value="' + f0.order + '">') +
      field("الخيارات (لـ select)", '<input name="options" value="' + esc((f0.options || []).join("، ")) + '" placeholder="عادية، مهمة، عاجلة">', true) +
      '<label class="sa-perm-check full"><input type="checkbox" name="required"' + (f0.required ? " checked" : "") + "> حقل إلزامي</label>" +
      "</div><div class=\"sa-modal-foot\"><button type=\"button\" class=\"sa-btn-outline\" onclick=\"document.getElementById('sa-modal').classList.add('hidden')\">إلغاء</button>" +
      '<button type="submit" class="sa-btn-primary">حفظ الحقل</button></div></form>');
    $("sa-field-form").onsubmit = function (e) {
      e.preventDefault(); var f = new FormData(e.target);
      var next = Object.assign({}, f0, {
        id: f0.id || S.uid("f"), tableId: f0.tableId, label: f.get("label"), key: f.get("key"),
        type: f.get("type"), order: Number(f.get("order")) || 1, required: f.get("required") === "on",
        options: String(f.get("options") || "").split(/[،,]/).map(function (s) { return s.trim(); }).filter(Boolean)
      });
      S.saveField(next); S.log(fieldId ? "edit_field" : "new_field", next.label); closeModal();
      if (state.page === "schema") renderSchema();
      if (state.page === "dashboard") renderDashboard();
    };
  }

  function field(label, input, full) {
    return '<div class="sa-form-field' + (full ? " full" : "") + '"><label>' + label + "</label>" + input + "</div>";
  }
  function selectHTML(name, values, current, withEmpty) {
    return "<select name='" + name + "'>" + (withEmpty ? '<option value="">—</option>' : "") + values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("") + "</select>";
  }

  /* ---------------- الإعدادات ---------------- */
  function loadTunnelURL() {
    fetch("../ARCHIVE_TUNNEL.url").then(function (r) { return r.ok ? r.text() : null; }).then(function (txt) {
      var url = txt && txt.trim().match(/https?:\/\/[^\s]+/);
      if (url && $("sa-tunnel-url")) {
        $("sa-tunnel-url").innerHTML = '<a href="' + esc(url[0]) + '" target="_blank" rel="noopener">' + esc(url[0]) + "</a>";
      }
    }).catch(function () {});
  }

  function exportJSON() {
    var d = S.load();
    var blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "smart-archive-backup.json";
    a.click();
    URL.revokeObjectURL(a.href);
    S.log("export", "JSON");
  }

  init();
})();
