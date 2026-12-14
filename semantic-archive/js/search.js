/* ============================================================
   محرك البحث الدلالي — Semantic Search Engine
   يفهم المعنى عبر توسيع المرادفات، يطابق الألفاظ، ويولّد ملخصاً
   يعمل بالكامل داخل المتصفح (لا يحتاج خادماً ولا مفتاح API)
   ============================================================ */
(function () {
  "use strict";

  var STOP = ["من", "في", "على", "إلى", "عن", "مع", "هذا", "هذه", "ذلك", "كانت", "كان",
    "قد", "لقد", "إن", "ان", "ما", "لا", "التي", "الذي", "الذين", "كل", "بعد", "قبل",
    "بين", "حوال", "حول", "مع", "عد", "عدد", " Mohamed", "منذ", "خلال", "اجراء", "اجرا"];

  /* توحيد الكتابة العربية: إزالة التشكيل وتوحيد الهمزات والياء والتاء المربوطة */
  function normalize(text) {
    return String(text || "")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function tokenize(text) {
    return normalize(text).split(/\s+/).filter(function (w) {
      return w.length > 1 && STOP.indexOf(w) === -1;
    });
  }

  /* توسيع الاستعلام إلى مفاهيم مرادفة (ثنائي الاتجاه) */
  function expand(token) {
    var syn = window.ARCHIVE_SYNONYMS || {};
    var variants = [token];
    Object.keys(syn).forEach(function (key) {
      var nk = normalize(key);
      if (nk === token || syn[key].some(function (s) { return normalize(s) === token; })) {
        variants.push(key, nk);
        syn[key].forEach(function (s) { variants.push(s, normalize(s)); });
      }
    });
    return variants.filter(function (v, i, a) { return v && a.indexOf(v) === i; });
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* إبراز الكلمات المطابقة داخل النص (بعد آمنة HTML) */
  function highlight(text, variants) {
    var out = escapeHTML(text);
    var usable = variants.filter(function (v) { return v && v.length > 1 && !STOP.includes(v); });
    if (!usable.length) return out;
    usable.sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp("(" + usable.map(function (v) {
      return v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("|") + ")", "giu");
    return out.replace(re, "<mark>$1</mark>");
  }

  /* اختيار أفضل جملة من المتن تحتوي على أكبر عدد من المفاهيم */
  function snippet(doc, variants) {
    var sentences = String(doc.body || "").split(/(?<=[.!?])\s+/u);
    var best = doc.summary, bestHits = -1;
    sentences.forEach(function (s) {
      var n = normalize(s);
      var hits = variants.reduce(function (acc, v) {
        return acc + (v.length > 1 && n.indexOf(v) !== -1 ? 1 : 0);
      }, 0);
      if (hits > bestHits && s.length > 20) { bestHits = hits; best = s; }
    });
    if (best.length > 260) best = best.slice(0, 257).trim() + "…";
    return highlight(best, variants);
  }

  function scoreDoc(doc, tokens, variants, queryRaw) {
    var title = normalize(doc.title);
    var tags = normalize((doc.tags || []).join(" "));
    /* الحقول المخصصة (EAV) تدخل ضمن البحث أيضاً */
    var custom = "";
    if (window.ArchiveStore && doc.tableId) {
      custom = window.ArchiveStore.fieldsFor(doc.tableId).map(function (f) {
        var v = (doc.customValues || {})[f.id];
        var text = v == null ? "" : (typeof v === "object" ? (v.name || "") : v);
        return f.label + " " + text;
      }).join(" ");
    }
    var body = normalize([
      doc.title, doc.summary, doc.body, tags, custom,
      doc.ref, doc.entity, doc.channel, doc.type, doc.scope, doc.status
    ].join(" "));
    var score = 0, matched = [];

    tokens.forEach(function (t) {
      var set = expand(t).concat(variants);
      var hit = false, semantic = false;
      set.forEach(function (v) {
        if (!v || v.length < 2) return;
        if (title.indexOf(v) !== -1) { score += 6; hit = true; }
        if (tags.indexOf(v) !== -1) { score += 4; hit = true; }
        if (body.indexOf(v) !== -1) { score += 2; hit = true; }
        if (hit && normalize(t) !== v) semantic = true;
      });
      if (hit) matched.push({ token: t, semantic: semantic });
    });

    /* مكافأة المطابقة الحرفية للعبارة كاملة */
    if (normalize(queryRaw).indexOf(normalize(doc.title)) !== -1 ||
        normalize(doc.title).indexOf(normalize(queryRaw)) !== -1) score += 4;

    /* ترجيح بسيط للوثائق الأحدث والأكثر استعمالاً */
    score += Math.max(0, doc.year - 2020) * 0.25;
    score += Math.min(Number(doc.accessed) || 0, 100) / 60;

    return { score: score, matched: matched };
  }

  function search(query, docs) {
    var tokens = tokenize(query);
    if (!tokens.length) return { results: [], tokens: [], variants: [] };
    var variants = [];
    tokens.forEach(function (t) { variants = variants.concat(expand(t)); });
    variants = variants.filter(function (v, i, a) { return v && a.indexOf(v) === i; });

    var results = (docs || window.ARCHIVE_DOCS).map(function (doc) {
      var s = scoreDoc(doc, tokens, variants, query);
      return Object.assign({}, doc, {
        score: s.score,
        matched: s.matched,
        snippet: snippet(doc, variants),
        variants: variants
      });
    }).sort(function (a, b) { return b.score - a.score; });

    /* عتبة تكيّفية: لا نعرض المستندات الضعيفة نسبياً لأعلى نتيجة */
    var topScore = results.length ? results[0].score : 0;
    var cutoff = Math.max(5, topScore * 0.07);
    results = results.filter(function (r) { return r.score >= cutoff; });

    return { results: results.slice(0, 12), tokens: tokens, variants: variants };
  }

  /* توليد "الإجابة الذكية" من أعلى المستندات numerically + المفاهيم المفهومة */
  function buildAnswer(query, results, tokens) {
    var concepts = [];
    tokens.forEach(function (t) {
      var set = expand(t);
      var semantic = set.length > 1;
      concepts.push({ label: t, semantic: semantic, alias: set.filter(function (s) { return s !== normalize(t); }).slice(0, 3) });
    });

    if (!results.length) {
      return {
        text: "لم أجد مستنداً مطابقاً في الأرشيف الحالي. جرّب صياغة أخرى أو استعمل إحدى الأسئلة المقترحة أدناه.",
        concepts: concepts,
        confidence: 0
      };
    }

    var top = results.slice(0, 3);
    var sentences = [];
    top.forEach(function (r) {
      var parts = String(r.summary || "").split(/(?<=[.!?])\s+/u);
      if (parts.length) sentences.push(parts[0]);
    });

    var unique = sentences.filter(function (s, i, a) { return a.indexOf(s) === i; });

    var text = "بناءً على " + results.length + " مستنداً ذا صلة في أرشيف الجامعة، " +
      "يأتي في المقدمة «" + top[0].title + "» (" + top[0].date + "). ";
    if (unique[0]) text += "ويُفيد ملخّصه: «" + unique[0] + "» ";
    if (unique[1] && top[1]) text += "ويُكمل مستند «" + top[1].title + "»: «" + unique[1] + "» ";
    text += "افتح أي مستند أدناه لمعاينة نصه الكامل.";

    /* ثقة محسوبة من نسبة المفاهيم المطابقة + هيمنة أعلى نتيجة */
    var matchedCount = top[0].matched.length;
    var matchRatio = tokens.length ? matchedCount / tokens.length : 0;
    var second = results.length > 1 ? results[1].score : 0;
    var gap = top[0].score + second ? top[0].score / (top[0].score + second) : 1;
    var confidence = Math.max(52, Math.min(96, Math.round(56 + 21 * matchRatio + 19 * gap)));

    return { text: text, concepts: concepts, confidence: confidence };
  }

  window.SemanticArchive = { search: search, buildAnswer: buildAnswer, normalize: normalize, highlight: highlight, escapeHTML: escapeHTML };
})();
