/* AIRI 中文运行时词典 - 由 zh-dict.json 生成，不要手改本文件 */
(function () {
  if (window.__AIRI_ZH_RUNTIME__) { return }
  var S = window.__AIRI_ZH_RUNTIME__ = {
    active: true, hits: 0, misses: 0, samples: {},
    elements: 0, textNodes: 0, replaced: 0, missSamples: [],
    spacedHits: 0, spacedTotal: 0, trimConflicts: 0,
    probeDone: false, error: null, booted: false, flushCount: 0
  };

  // ---- 探针 A：标题（会被应用自己的 setTitle 覆盖，留作辅助）----
  var ORIG_TITLE = '';
  // 只记录，不改标题。早期版本把调试串写进 document.title，用户看到的标题变成
  // 「[中文] AIRI · e135 r22 s0」——那是给开发看的，不该出现在界面上。
  function tagTitle(isErr) {
    try {
      if (!ORIG_TITLE) { ORIG_TITLE = document.title || '' }
      S.title = document.title;
      S.titleErr = !!isErr;
    } catch (e) {}
  }
  try {
    tagTitle(false);
    document.documentElement.dataset.airiZh = '1';
    S.probeDone = true;
    S.probeAt = Date.now();
  } catch (e) { S.error = 'probe:' + String(e && e.message || e) }

  var DICT = __DICT_JSON__;
  var PAT = __PATTERN_JSON__;
  var SOURCES = __SOURCES_JSON__;

  // ---- 三级索引：原文（含首尾空格）→ trim → 小写 ----
  // 有 24 个键本身带首尾空格（如 " Confirm Restart "），只 trim 查表会永远命中不了。
  var DICT_TRIM = {};
  var DICT_LOWER = {};
  (function buildIndex() {
    var spaced = 0;
    for (var k in DICT) {
      if (k !== k.trim()) spaced++;
      var tk = k.trim();
      // 关键：DICT_TRIM / DICT_LOWER 存的值也要 trim。
      // 否则键 " Save " 的值 " 保存 " 会在「不带空格的界面文本」上译出多余首尾空格。
      var tv = String(DICT[k]).trim();
      if (!Object.prototype.hasOwnProperty.call(DICT_TRIM, tk)) {
        DICT_TRIM[tk] = tv;
      } else if (DICT_TRIM[tk] !== tv) {
        S.trimConflicts++;
        S.trimConflictSamples = S.trimConflictSamples || [];
        if (S.trimConflictSamples.length < 10) {
          S.trimConflictSamples.push({ key: tk, first: DICT_TRIM[tk], later: tv });
        }
      }
      var lk = tk.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(DICT_LOWER, lk)) DICT_LOWER[lk] = tv;
    }
    S.spacedTotal = spaced;
    S.dictSize = (function () { var n = 0; for (var x in DICT) n++; return n })();
    S.patSize = (function () { var n = 0; for (var y in PAT) n++; return n })();
    S.sources = SOURCES || {};
  })();

  // ---- 标题汉化：document.title 不是 DOM 文本节点，运行时词典够不到，需拦截 setter ----
  // 源码把标题拼成 `AIRI - Chat Window - ${label}`，label 取自 SURFACE_LABELS 的英文值。
  // 这里在赋值瞬间翻译：先整体查词典，再逐段替换 + label 查词典。
  (function installTitleTranslator() {
    try {
      var d = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
      if (!d || !d.set || !d.get) { return }
      var PREFIX = 'AIRI - Chat Window';
      var PREFIX_ZH = 'AIRI - 聊天窗口';
      function tr(s) {
        if (!s) { return s }
        if (Object.prototype.hasOwnProperty.call(DICT, s)) { return DICT[s] }
        if (Object.prototype.hasOwnProperty.call(DICT_TRIM, s)) { return DICT_TRIM[s] }
        var lower = String(s).toLowerCase();
        if (Object.prototype.hasOwnProperty.call(DICT_LOWER, lower)) { return DICT_LOWER[lower] }
        return null
      }
      function translate(v) {
        try {
          if (typeof v !== 'string' || !v) { return v }
          var whole = tr(v);
          if (whole) { return whole }
          var out = v;
          if (out.indexOf(PREFIX) === 0) {
            var rest = out.substring(PREFIX.length);
            var lead = '';
            if (rest.indexOf(' - ') === 0) { lead = ' - '; rest = rest.substring(3) }
            var restZh = tr(rest) || rest;
            out = PREFIX_ZH + lead + restZh;
          }
          return out
        } catch (e) { return v }
      }
      Object.defineProperty(document, 'title', {
        configurable: true,
        get: function () { return d.get.call(document) },
        set: function (v) {
          var nv = translate(v);
          S.titleSets = (S.titleSets || 0) + 1;
          if (nv !== v) { S.titleTranslated = (S.titleTranslated || 0) + 1 }
          d.set.call(document, nv);
        }
      });
      S.titleHook = true;
    } catch (e) { S.titleHookError = String(e && e.message || e) }
  })();

  // ---- 探针 B：落盘到 localStorage（AIRI 的 localStorage 落在 LevelDB，关掉应用后可离线读）----
  // 应用自己的 setTitle 会覆盖标题，所以这份才是可靠证据。
  var lastFlush = 0;
  function flushStats(force) {
    try {
      var now = Date.now();
      if (!force && now - lastFlush < 1000) { return }   // 节流 1s
      lastFlush = now;
      var payload = {
        dict: S.dictSize || 0,
        dictSize: S.dictSize || 0,
        sources: S.sources || {},
        pat: S.patSize || 0,
        elements: S.elements || 0,
        textNodes: S.textNodes || 0,
        hits: S.hits || 0,
        replaced: S.replaced || 0,
        misses: S.misses || 0,
        shadowRoots: S.shadowRoots || 0,
        spacedHits: S.spacedHits || 0,
        spacedTotal: S.spacedTotal || 0,
        trimConflicts: S.trimConflicts || 0,
        trimConflictSamples: S.trimConflictSamples || [],
        maxElements: S.maxElements || 0,
    budgetAbort: S.budgetAbort || 0,
    pendingOverflow: S.pendingOverflow || 0,
        lastSeqElements: S.lastSeqElements || 0,
        scans: S.scans || 0,
        scanLog: (S.scanLog || []).slice(0, 12),
        error: S.error || null,
        observerError: S.observerError || null,
        missSamples: (S.missSamples || []).slice(0, 20),
        ts: now,
        seq: ++S.flushCount
      };
      S.lastSeqElements = S.elements || 0;
      if ((S.elements || 0) > (S.maxElements || 0)) { S.maxElements = S.elements }
      localStorage.setItem('airi-zh-stats', JSON.stringify(payload));
      S.flushed = true;
    } catch (e) { S.flushError = String(e && e.message || e) }
  }

  var ATTRS = { placeholder: 1, title: 1, 'aria-label': 1, alt: 1 };
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };

  function norm(raw) {
    if (raw === null || raw === undefined) { return null }
    var t = String(raw);
    var lead = '';
    var tail = '';
    var i = 0;
    while (i < t.length && (t.charCodeAt(i) === 32 || t.charCodeAt(i) === 10 || t.charCodeAt(i) === 9 || t.charCodeAt(i) === 13)) { lead += t.charAt(i); i++ }
    var j = t.length - 1;
    while (j >= i && (t.charCodeAt(j) === 32 || t.charCodeAt(j) === 10 || t.charCodeAt(j) === 9 || t.charCodeAt(j) === 13)) { tail = t.charAt(j) + tail; j-- }
    return { core: t.substring(i, j + 1), lead: lead, tail: tail }
  }

  var PURE_EN = /^[A-Za-z][A-Za-z0-9 \t.,:;!?'"()\/&+\-–—·%$#@*]*$/;

  // 命中顺序：① 整串原文（含空格）② trim 后 ③ 小写 ④ PAT 前缀
  function lookup(rawText, core) {
    if (Object.prototype.hasOwnProperty.call(DICT, rawText)) {
      if (rawText !== String(rawText).trim()) { S.spacedHits++ }
      return DICT[rawText]
    }
    if (!core) { return null }
    if (Object.prototype.hasOwnProperty.call(DICT, core)) {
      if (core !== core.trim()) { S.spacedHits++ }
      return DICT[core]
    }
    if (Object.prototype.hasOwnProperty.call(DICT_TRIM, core)) { return DICT_TRIM[core] }
    var lower = core.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(DICT_LOWER, lower)) { return DICT_LOWER[lower] }
    for (var k in PAT) {
      var p = PAT[k];
      if (core.indexOf(p.from) === 0 && core.length > p.from.length) {
        return p.to + core.substring(p.from.length);
      }
      if (lower.indexOf(p.from.toLowerCase()) === 0 && lower.length > p.from.length) {
        return p.to + core.substring(p.from.length);
      }
    }
    return null
  }

  function note(core, out) {
    if (out) {
      S.hits++;
      if (Object.keys(S.samples).length < 40) { S.samples[core] = out }
    } else {
      S.misses++;
      if (S.missSamples.length < 20 && core.length >= 3 && core.length <= 80 && PURE_EN.test(core)) {
        S.missSamples.push(core)
      }
    }
  }

  function doText(node) {
    S.textNodes++;
    var p = node.parentNode;
    while (p && p.nodeType === 1) {
      if (SKIP[p.tagName]) { return }
      p = p.parentNode;
    }
    var raw = node.nodeValue;
    var n = norm(raw);
    if (!n || !n.core) { return }
    var out = lookup(raw, n.core);
    if (out !== null && out !== undefined) {
      note(n.core, out);
      // 若整串原文正好是词典键（例如键本身带首尾空格 " Confirm Restart "），
      // 译文里已经含了应有的空格，不能再套 lead/tail，否则会出现双空格。
      var next = Object.prototype.hasOwnProperty.call(DICT, raw) ? out : (n.lead + out + n.tail);
      if (next !== raw) { node.nodeValue = next; S.replaced++ }
    } else {
      note(n.core, null)
    }
  }

  function doAttrs(el) {
    if (!el || el.nodeType !== 1) { return }
    if (SKIP[el.tagName]) { return }
    for (var a in ATTRS) {
      var v = el.getAttribute(a);
      if (v === null) { continue }
      var n = norm(v);
      if (!n || !n.core) { continue }
      var out = lookup(v, n.core);
      if (out !== null && out !== undefined) {
        note(n.core, out);
        if (out !== v) { el.setAttribute(a, out); S.replaced++ }
      }
    }
  }

  // ---- 遍历：支持 shadow DOM 穿透 ----
  function walkFragment(frag) {
    var fw = document.createTreeWalker(frag, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    var fc = fw.nextNode();
    while (fc) {
      if (fc.nodeType === 3) { doText(fc) } else { doAttrs(fc); walkShadow(fc) }
      fc = fw.nextNode();
    }
  }

  function walkShadow(host) {
    if (!host || !host.shadowRoot) { return }
    S.shadowRoots = (S.shadowRoots || 0) + 1;
    walkFragment(host.shadowRoot)
  }

  // 单次遍历的节点预算：防止在舞台/3D 视图这种超大 DOM 上把主线程占满
  var WALK_BUDGET = 4000;
  var budgetUsed = 0;
  function budgetLeft() { return budgetUsed < WALK_BUDGET }
  function walk(root) {
    if (!root) { return }
    if (root.nodeType === 3) { doText(root); return }
    if (root.nodeType === 11) { walkFragment(root); return }
    if (root.nodeType !== 1) { return }
    if (!budgetLeft()) { S.budgetAbort = (S.budgetAbort || 0) + 1; return }
    S.elements++; budgetUsed++;
    doAttrs(root);
    walkShadow(root);
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    var cur = tw.nextNode();
    while (cur) {
      if (!budgetLeft()) { S.budgetAbort = (S.budgetAbort || 0) + 1; return }
      if (cur.nodeType === 3) { doText(cur); budgetUsed++ } else { S.elements++; budgetUsed++; doAttrs(cur); walkShadow(cur) }
      cur = tw.nextNode();
    }
  }

  function boot() {
    if (S.booted) { return }
    S.booted = true;
    try {
      walk(document.body);
      S.afterWalk = { elements: S.elements, textNodes: S.textNodes, hits: S.hits, replaced: S.replaced, misses: S.misses, shadowRoots: S.shadowRoots || 0 };
      tagTitle(false);
      flushStats(true);                      // boot 完成立刻落盘一次
      // 变更批次排队处理：不直接在 observer 回调里遍历（舞台视图一次可产生上千节点）
      var pendingRoots = [];
      var pendingAttrs = [];
      var pendingTexts = [];
      var drainScheduled = false;
      var PENDING_MAX = 6000;

      function drainPending() {
        drainScheduled = false;
        budgetUsed = 0;
        try {
          // 属性与文本变更优先（便宜，且用户立刻能感知）
          var tt = pendingTexts; pendingTexts = [];
          for (var a = 0; a < tt.length && a < 300; a++) { doText(tt[a]) }
          var aa = pendingAttrs; pendingAttrs = [];
          for (var b = 0; b < aa.length && b < 300; b++) { doAttrs(aa[b]) }
          // 新增节点：一次处理预算内的一批，剩下的下一帧继续
          while (pendingRoots.length && budgetLeft()) {
            walk(pendingRoots.shift());
          }
        } catch (e7) { S.observerError = String(e7 && e7.message || e7) }
        flushStats(false);
        if (pendingRoots.length && !drainScheduled) scheduleDrain();
      }
      function scheduleDrain() {
        if (drainScheduled) { return }
        drainScheduled = true;
        // requestIdleCallback 优先；退回到 setTimeout(0) 让出主线程
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(function () { drainPending() }, { timeout: 300 });
        } else {
          setTimeout(function () { drainPending() }, 0);
        }
      }

      var mo = new MutationObserver(function (records) {
        try {
          for (var i = 0; i < records.length; i++) {
            var r = records[i];
            if (r.type === 'characterData') { if (pendingTexts.length < 500) pendingTexts.push(r.target); continue }
            if (r.type === 'attributes') { if (pendingAttrs.length < 500) pendingAttrs.push(r.target); continue }
            var added = r.addedNodes;
            if (!added) { continue }
            // 必须用下标访问：NodeList 有索引但不保证有 .at（v3 就是被 added.at 打挂的）
            for (var k = 0; k < added.length; k++) {
              if (pendingRoots.length >= PENDING_MAX) { S.pendingOverflow = (S.pendingOverflow || 0) + 1; break }
              pendingRoots.push(added[k]);
            }
          }
        } catch (e2) { S.observerError = String(e2 && e2.message || e2) }
        scheduleDrain();
      });
      // body 可能被框架整块替换，挂到 documentElement 更稳
      var observeTarget = document.documentElement || document.body;
      mo.observe(observeTarget, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: Object.keys(ATTRS) });

      // SPA 的内容是异步渲染的：boot 那一刻 body 往往还是空的（v3 实测 elements=13，空转）。
      // 指数退避重扫：0/120/400/1000/2500ms，直到某次累计元素数 > 50 或重试耗尽。
      var BACKOFF = [0, 120, 400, 1000, 2500];
      S.scans = 0;
      S.maxElements = S.elements || 0;
      S.scanLog = [];
      var attempt = 0;
      function scanOnce() {
        var before = S.elements || 0;
        budgetUsed = 0;                          // 每次全量扫描重置预算，避免被上一次拖累
        try { if (document.body) { walk(document.body) } } catch (e5) { S.scanError = String(e5 && e5.message || e5) }
        S.scans++;
        var delta = (S.elements || 0) - before;
        S.lastSeqElements = S.elements || 0;
        if ((S.elements || 0) > (S.maxElements || 0)) { S.maxElements = S.elements }
        if (S.scanLog.length < 12) { S.scanLog.push({ added: delta, total: S.elements || 0, replaced: S.replaced || 0 }) }
        tagTitle(false);
        flushStats(true);                       // 每次扫描都落盘，外部能看到元素数随时间增长
        return S.elements || 0;
      }
      function scheduleScan() {
        if (attempt >= BACKOFF.length) { return }
        var delay = BACKOFF[attempt++];
        setTimeout(function () {
          var total = scanOnce();
          if (total > 50) { return }              // 已经扫到真实内容，停止退避
          scheduleScan();
        }, delay);
      }
      scheduleScan();
      window.addEventListener('load', function () {
        try { scanOnce() } catch (e6) { S.loadError = String(e6 && e6.message || e6) }
      });
    } catch (e) {
      S.error = 'walk:' + String(e && e.message || e);
      tagTitle(true);
      flushStats(true);                      // 出错也要落盘，error 是决定性证据
      try { console.error('[AIRI_ZH_RUNTIME] walk failed:', e) } catch (e3) {}
    }
    try { console.log('[AIRI_ZH_RUNTIME] ' + JSON.stringify({ dict: S.dictSize, pat: S.patSize, elements: S.elements, textNodes: S.textNodes, hits: S.hits, replaced: S.replaced, misses: S.misses, shadowRoots: S.shadowRoots || 0, spacedHits: S.spacedHits, spacedTotal: S.spacedTotal, error: S.error })) } catch (e4) {}
  }

  // 先落一次（哪怕 DOM 还没好），保证「脚本被加载了」这件事本身可观测
  flushStats(true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else { boot() }
})();