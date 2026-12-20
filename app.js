/* GALBOX · app shell logic (v0.2 · 首页 / 展示柜 / 活动 / 设置 / 引擎与运行时) */
(function () {
  'use strict';

  var L = window.GalLib;
  var BASE = new URL('./', location.href).pathname;
  var CACHE_NAME = 'galbox-files-v1';
  var DB_NAME = 'galbox';
  var STORE = 'games';
  var DEMO_ID = 'demo-sample';
  var DEMO_ENTRY = 'demo-game/index.html';
  var APP_VERSION = '0.2.0';

  var state = {
    tab: 'home', page: null, games: [], sw: false, busy: false,
    theme: 'violet',
    home: { filter: 'all', index: 0 },
    lib: { q: '', status: 'all', sort: 'recent', engine: 'all', grouped: true, selecting: false, selected: {} },
    eng: { q: '', status: 'all' },
    act: { range: 'month' }
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- key-value prefs ---------------- */
  function prefGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function prefSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } }

  /* ---------------- IndexedDB (with in-memory fallback) ---------------- */
  var dbPromise = null;
  var mem = [];
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = function () {
          if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    return dbPromise;
  }
  function reqP(req) { return new Promise(function (res, rej) { req.onsuccess = function () { res(req.result); }; req.onerror = function () { rej(req.error); }; }); }
  async function dbGetAll() {
    try { var db = await openDB(); var tx = db.transaction(STORE, 'readonly'); return (await reqP(tx.objectStore(STORE).getAll())) || []; }
    catch (e) { return mem.slice(); }
  }
  async function dbGet(id) {
    try { var db = await openDB(); var tx = db.transaction(STORE, 'readonly'); return (await reqP(tx.objectStore(STORE).get(id))) || null; }
    catch (e) { return mem.filter(function (g) { return g.id === id; })[0] || null; }
  }
  async function dbPut(g) {
    try {
      var db = await openDB();
      await new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(g);
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error); };
        tx.onabort = function () { rej(tx.error); };
      });
    } catch (e) {
      var i = mem.findIndex(function (x) { return x.id === g.id; });
      if (i >= 0) mem[i] = g; else mem.push(g);
    }
  }
  async function dbDel(id) {
    try {
      var db = await openDB();
      await new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error); };
      });
    } catch (e) { /* ignore */ }
    mem = mem.filter(function (g) { return g.id !== id; });
  }
  function cacheGame(g) {
    var i = state.games.findIndex(function (x) { return x.id === g.id; });
    if (i >= 0) state.games[i] = g; else state.games.push(g);
  }

  /* ---------------- formatting ---------------- */
  function fmtSize(n) {
    if (n == null) return '—';
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }
  function fmtDuration(ms) {
    if (!ms) return '还没开始';
    if (ms < 60000) return '不到 1 分钟';
    var m = Math.floor(ms / 60000);
    if (m < 60) return m + ' 分钟';
    return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分';
  }
  function fmtMinutes(ms) {
    var m = Math.round(ms / 60000);
    if (m < 60) return Math.max(0, m) + ' 分钟';
    return (m / 60).toFixed(1) + ' 小时';
  }
  function fmtAxis(ms) {
    if (ms <= 0) return '0';
    if (ms >= 3600000) { var h = ms / 3600000; return (h % 1 === 0 ? h : h.toFixed(1)) + 'h'; }
    return Math.round(ms / 60000) + 'm';
  }
  function fmtDate(ts) { var d = new Date(ts); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function dayKeyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function startOfToday() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function hashIdx(s) { var h = 0; var str = String(s); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h % 6; }
  function firstChar(s) { var a = Array.from(String(s || '').trim()); return a[0] || '？'; }
  function abbr(name) {
    var letters = String(name).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (letters.length >= 2) return letters.slice(0, 2);
    return Array.from(String(name)).slice(0, 2).join('');
  }
  function sortGames(arr) {
    return arr.slice().sort(function (a, b) { return (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.addedAt || 0) - (a.addedAt || 0); });
  }

  /* ---------------- status ---------------- */
  var STATUS = {
    unstarted: { label: '未开始' },
    playing: { label: '在玩' },
    completed: { label: '已通关' },
    shelved: { label: '搁置' }
  };
  function statusOf(g) { return (g.status && STATUS[g.status]) ? g.status : (g.lastPlayed ? 'playing' : 'unstarted'); }

  /* ---------------- icons ---------------- */
  function svg(paths, extra) {
    return '<svg viewBox="0 0 24 24" width="' + (extra && extra.size || 20) + '" height="' + (extra && extra.size || 20) + '" fill="' + (extra && extra.fill || 'none') + '" stroke="currentColor" stroke-width="' + (extra && extra.sw || 1.9) + '" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
  }
  var ICON = {
    heart: function (fill) { return svg('<path d="M12 20.3 4.9 13.4a4.6 4.6 0 0 1 0-6.5 4.5 4.5 0 0 1 6.4 0l.7.7.7-.7a4.5 4.5 0 0 1 6.4 0 4.6 4.6 0 0 1 0 6.5z"/>', { fill: fill ? 'currentColor' : 'none', size: 19 }); },
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/>', { size: 19 }),
    gear: svg('<circle cx="12" cy="12" r="3.1"/><path d="M19.3 14.8a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.1 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1.03z"/>', { size: 20 }),
    cube: svg('<path d="M12 3 4 7.4v9.2L12 21l8-4.4V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9"/>', { size: 20 }),
    plus: svg('<path d="M12 5v14M5 12h14"/>', { sw: 2.2, size: 20 }),
    sliders: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', { size: 18 }),
    check: svg('<path d="m5 12.5 4.6 4.6L19 7.5"/>', { sw: 2.2, size: 18 }),
    tick: svg('<path d="m5 12.5 4.6 4.6L19 7.5"/>', { sw: 2.6, size: 14 }),
    sort: svg('<path d="M8 5v14M8 5 5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3"/>', { size: 17 }),
    rows: svg('<rect x="4" y="5" width="16" height="4" rx="1.4"/><rect x="4" y="15" width="16" height="4" rx="1.4"/><path d="M4 12h16"/>', { size: 17 }),
    edit: svg('<path d="M4 20h4.2L19.5 8.7a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L4 15.8z"/><path d="m14 6.5 3.5 3.5"/>', { size: 18 }),
    back: svg('<path d="m14.5 5-7 7 7 7"/>', { sw: 2.4, size: 20 }),
    chev: svg('<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>', { size: 16, sw: 2 }),
    play: svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>', { size: 15 }),
    folder: svg('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2.4h8.8A1.5 1.5 0 0 1 21 9.9v7.6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>', { size: 19 }),
    zip: svg('<rect x="3.5" y="4" width="17" height="4.5" rx="1.5"/><path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5"/><path d="M10 12.5h4"/>', { size: 19 }),
    trash: svg('<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12"/>', { size: 18 }),
    archive: svg('<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M5.5 9v9.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V9"/><path d="M10 13h4"/>', { size: 18 }),
    palette: svg('<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-.6-.3-1-.3-1.6 0-.9.7-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><circle cx="8" cy="11" r="1.1" fill="currentColor"/><circle cx="11" cy="7.6" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.6" r="1.1" fill="currentColor"/>', { size: 18 }),
    cloud: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.4 1.2A4 4 0 0 1 17 18z"/>', { size: 18 }),
    drive: svg('<rect x="4" y="8" width="16" height="9" rx="2"/><path d="M6.5 12.5h11M8 5.5h8"/>', { size: 18 }),
    info: svg('<circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.4M12 7.8v.3"/>', { size: 18 }),
    doc: svg('<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4M9 12h6M9 16h4"/>', { size: 18 }),
    shield: svg('<path d="M12 3 5 6v6c0 4.2 2.9 7.5 7 9 4.1-1.5 7-4.8 7-9V6z"/><path d="m9 12 2.2 2.2L15 10.5"/>', { size: 18 }),
    box: svg('<path d="M12 3 4 7.4v9.2L12 21l8-4.4V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9"/>', { size: 18 }),
    grid: svg('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>', { size: 18 }),
    cpu: svg('<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v3M14 3v3M10 18v3M14 18v3M3 10h3M3 14h3M18 10h3M18 14h3"/>', { size: 18 }),
    spark: svg('<path d="M12 3.5 13.8 9l5.7 1.5-5.7 1.5L12 17.5 10.2 12 4.5 10.5 10.2 9z"/>', { size: 18 })
  };

  /* ---------------- covers ---------------- */
  function toneIdx(g) { return hashIdx((g.title || '') + '|' + (g.engine || '') + '|' + (g.id || '')); }
  function coverHTML(g, extra) {
    return '<div class="cover tone' + toneIdx(g) + ' ' + (extra || '') + '">' +
      '<span class="cover-orb"></span><span class="cover-orb b"></span>' +
      '<span class="cover-spine"></span>' +
      '<span class="cover-char">' + esc(firstChar(g.title)) + '</span>' +
      '<span class="cover-gloss"></span></div>';
  }

  /* ---------------- HOME ---------------- */
  function homeList() {
    var list = sortGames(state.games);
    if (state.home.filter === 'playing') list = list.filter(function (g) { return statusOf(g) === 'playing'; });
    return list;
  }
  function quickImport() {
    return '<div class="quick-grid">' +
      '<button class="quick-btn" data-action="pick-folder"><span class="q-ico violet">' + ICON.folder + '</span><span class="q-text"><b>导入文件夹</b><span>整个游戏目录</span></span></button>' +
      '<button class="quick-btn" data-action="pick-zip"><span class="q-ico blue">' + ICON.zip + '</span><span class="q-text"><b>导入 ZIP</b><span>在「文件」里压缩</span></span></button>' +
      '</div>';
  }
  function heroInfo(cur) {
    var info = L.engineInfo(cur.engine), st = statusOf(cur);
    var desc = info.note || '视觉小说作品';
    return '<div class="hero-info" id="heroInfo">' +
      '<div class="hero-title">' + esc(cur.title) + '</div>' +
      '<div class="hero-meta">' + esc(cur.engineName || info.name) + ' · ' + fmtDate(cur.addedAt) + ' 导入' + (cur.demo ? ' · 内置示例' : '') + '</div>' +
      '<div class="hero-desc">' + esc(desc) + '</div>' +
      '<div class="hero-chips">' +
      '<span class="hchip st-' + st + '"><i class="dot"></i>' + STATUS[st].label + '</span>' +
      (cur.demo ? '<span class="hchip">内置 · 即点即玩</span>' : '<span class="hchip">' + fmtSize(cur.size) + '</span>') +
      (cur.playtime ? '<span class="hchip">已玩 ' + esc(fmtDuration(cur.playtime)) + '</span>' : (cur.fileCount ? '<span class="hchip">' + cur.fileCount + ' 个文件</span>' : '<span class="hchip">短篇示例</span>')) +
      '</div>' +
      '<div class="hero-cta"><button class="btn hero-play" data-action="launch" data-id="' + esc(cur.id) + '">' + ICON.play + (cur.playtime ? '继续游玩' : '开始游玩') + '</button>' +
      '<button class="btn hero-ghost" data-action="open-game" data-id="' + esc(cur.id) + '">详情</button></div>' +
      '</div>';
  }
  function renderHome() {
    var list = homeList();
    var idx = Math.max(0, Math.min(state.home.index, list.length - 1));
    state.home.index = idx;
    var cur = list[idx];
    var filterLabel = state.home.filter === 'playing' ? '在玩' : '全部';
    var hero = '<section class="hero' + (cur ? ' has' : '') + '" id="hero">' +
      '<div class="hero-bg tone' + (cur ? toneIdx(cur) : 3) + '" id="heroBg"></div><div class="hero-shade"></div>' +
      '<div class="hero-top">' +
      '<button class="hero-pill" data-action="home-filter"><i class="dot' + (state.home.filter === 'playing' ? ' on' : '') + '"></i>' + filterLabel + '<span class="cv">▾</span></button>' +
      '<div class="hero-acts">' +
      (cur ? '<button class="hero-circle' + (cur.favorite ? ' on' : '') + '" data-action="home-fav" aria-label="收藏">' + ICON.heart(cur.favorite) + '</button>' : '') +
      '<button class="hero-circle" data-action="home-search" aria-label="搜索作品">' + ICON.search + '</button>' +
      '</div></div>' +
      (cur ? heroStage(list, idx) + heroInfo(cur) : '<div class="hero-empty"><b>这里还没有作品</b><span>' + (state.home.filter === 'playing' ? '还没有标记为「在玩」的作品' : '导入一部作品，或在下方切换回全部') + '</span><button class="btn hero-ghost" data-action="home-filter">查看全部作品</button></div>') +
      '<div class="hero-bottom">' +
      '<button class="hero-circle lg" data-action="tab" data-tab="settings" aria-label="设置">' + ICON.gear + '</button>' +
      '<button class="hero-circle lg" data-action="open-engines" aria-label="引擎与运行时">' + ICON.cube + '</button>' +
      '</div></section>';
    return hero + renderHomeBelow();
  }
  function heroStage(list, idx) {
    var slides = list.map(function (g, i) {
      return '<div class="hero-slide' + (i === idx ? ' active' : '') + '" data-index="' + i + '">' +
        '<div class="cover-fan">' +
        '<div class="fan-card l tone' + ((toneIdx(g) + 3) % 6) + '"></div>' +
        '<div class="fan-card r tone' + ((toneIdx(g) + 1) % 6) + '"></div>' +
        '<button class="hero-cover-btn" data-action="open-game" data-id="' + esc(g.id) + '" aria-label="' + esc(g.title) + '">' + coverHTML(g, 'hero-cover') + '</button>' +
        '</div></div>';
    }).join('');
    var dots = list.length > 1 ? '<div class="hero-dots" id="heroDots">' + list.map(function (g, i) {
      return '<button class="hero-dot' + (i === idx ? ' on' : '') + '" data-action="hero-dot" data-index="' + i + '" aria-label="第 ' + (i + 1) + ' 部"></button>';
    }).join('') + '</div>' : '<div class="hero-dots" id="heroDots"></div>';
    return '<div class="hero-stage"><div class="hero-track" id="heroTrack">' + slides + '</div></div>' + dots;
  }
  function miniCard(g) {
    return '<button class="mini-card" data-action="open-game" data-id="' + esc(g.id) + '">' + coverHTML(g, 'mini-cover') +
      '<span class="mini-title">' + esc(g.title) + '</span><span class="mini-engine">' + esc(g.engineName) + '</span></button>';
  }
  function renderHomeBelow() {
    var ready = L.ENGINES.filter(function (e) { return e.status === 'ready'; });
    var beta = L.ENGINES.filter(function (e) { return e.status === 'beta'; });
    var next = L.ENGINES.filter(function (e) { return e.status === 'next'; });
    var recent = state.games.slice().sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); }).slice(0, 8);
    return '<div class="home-below">' +
      quickImport() +
      (recent.length > 1 ? '<div class="section-head"><h2>最近添加</h2><button class="link" data-action="tab" data-tab="library">全部 ' + state.games.length + ' 部 ›</button></div><div class="hscroll">' + recent.map(miniCard).join('') + '</div>' : '') +
      '<div class="section-head"><h2>引擎适配进度</h2><button class="link" data-action="open-engines">全部 ' + L.ENGINES.length + ' 个 ›</button></div>' +
      '<div class="glass progress-card">' +
      '<div class="pc-top"><div class="pc-title">本版可运行</div><span class="chip ready"><i class="dot"></i>' + ready.length + ' 个</span></div>' +
      '<div class="chips wrap" style="margin-top:10px">' + ready.map(function (e) { return '<span class="chip ready"><i class="dot"></i>' + esc(e.name) + '</span>'; }).join('') + '</div>' +
      '<div class="pc-top" style="margin-top:15px"><div class="pc-title">预览 · 需 Web 导出包</div><span class="chip beta"><i class="dot"></i>' + beta.length + ' 个</span></div>' +
      '<div class="chips wrap" style="margin-top:10px">' + beta.map(function (e) { return '<span class="chip beta"><i class="dot"></i>' + esc(e.name) + '</span>'; }).join('') + '</div>' +
      '<div class="pc-top" style="margin-top:15px"><div class="pc-title">下一批 · 原生内核</div><span class="chip next"><i class="dot"></i>' + next.length + ' 个</span></div>' +
      '<div class="chips wrap" style="margin-top:10px">' + next.map(function (e) { return '<span class="chip next"><i class="dot"></i>' + esc(e.name) + '</span>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="section-head"><h2>怎么导入作品</h2></div>' +
      '<div class="glass guide-card"><ol class="step-list">' +
      '<li><span class="step-num">1</span><span>在「文件」里放好游戏文件夹，长按 →「压缩」得到同名 ZIP</span></li>' +
      '<li><span class="step-num">2</span><span>回到这里点「导入 ZIP」或右上角 ＋，选文件夹也可以</span></li>' +
      '<li><span class="step-num">3</span><span>识别出引擎后自动加入展示柜，点开就能玩</span></li>' +
      '</ol></div>' +
      '<div class="home-foot">只提供运行环境，不包含、不下载、不分发任何游戏内容 · 请导入你合法拥有的作品</div>' +
      '</div>';
  }
  function syncHero(list) {
    var idx = state.home.index, cur = list[idx];
    if (!cur) return;
    var bg = $('#heroBg'); if (bg) bg.className = 'hero-bg tone' + toneIdx(cur);
    $$('#heroTrack .hero-slide').forEach(function (el, i) { el.classList.toggle('active', i === idx); });
    $$('#heroDots .hero-dot').forEach(function (el, i) { el.classList.toggle('on', i === idx); });
    var info = $('#heroInfo'); if (info) info.outerHTML = heroInfo(cur);
    var fav = $('[data-action="home-fav"]'); if (fav) { fav.classList.toggle('on', !!cur.favorite); fav.innerHTML = ICON.heart(!!cur.favorite); }
  }
  function centerHero(smooth) {
    var track = $('#heroTrack'); if (!track) return;
    var slide = track.children[state.home.index]; if (!slide) return;
    var left = slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
    if (smooth && track.scrollTo) track.scrollTo({ left: left, behavior: 'smooth' }); else track.scrollLeft = left;
  }
  function bindHero() {
    var track = $('#heroTrack'); if (!track) return;
    centerHero(false);
    var raf = null;
    track.addEventListener('scroll', function () {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var center = track.scrollLeft + track.clientWidth / 2;
        var best = 0, bestD = Infinity;
        Array.prototype.forEach.call(track.children, function (el, i) {
          var d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - center);
          if (d < bestD) { bestD = d; best = i; }
        });
        if (best !== state.home.index) { state.home.index = best; syncHero(homeList()); }
      });
    }, { passive: true });
  }

  /* ---------------- LIBRARY (展示柜) ---------------- */
  var SORTS = { recent: '最近游玩', added: '导入时间', name: '名称', size: '体积' };
  var LIB_STATUS = [['all', '全部'], ['fav', '收藏'], ['unstarted', '未开始'], ['playing', '在玩'], ['completed', '已通关'], ['shelved', '搁置']];
  function engineOrder(k) { for (var i = 0; i < L.ENGINES.length; i++) if (L.ENGINES[i].key === k) return i; return 999; }
  function libFiltered() {
    var q = state.lib.q.trim().toLowerCase();
    var arr = state.games.filter(function (g) {
      if (state.lib.status === 'fav') { if (!g.favorite) return false; }
      else if (state.lib.status !== 'all') { if (statusOf(g) !== state.lib.status) return false; }
      if (state.lib.engine !== 'all' && g.engine !== state.lib.engine) return false;
      if (q && (String(g.title).toLowerCase().indexOf(q) === -1 && String(g.engineName || '').toLowerCase().indexOf(q) === -1)) return false;
      return true;
    });
    var s = state.lib.sort;
    arr.sort(function (a, b) {
      if (s === 'added') return (b.addedAt || 0) - (a.addedAt || 0);
      if (s === 'name') return String(a.title).localeCompare(String(b.title), 'zh-CN');
      if (s === 'size') return (b.size || 0) - (a.size || 0);
      return (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.addedAt || 0) - (a.addedAt || 0);
    });
    return arr;
  }
  function libCard(g) {
    var st = statusOf(g);
    var sel = !!state.lib.selected[g.id];
    return '<button class="shelf-game' + (state.lib.selecting ? ' selecting' : '') + (sel ? ' sel' : '') + '" data-action="open-game" data-id="' + esc(g.id) + '">' +
      '<div class="shelf-cover-wrap">' + coverHTML(g, 'shelf-cover') +
      (g.favorite ? '<span class="fav-mark">' + ICON.heart(true) + '</span>' : '') +
      (state.lib.selecting ? '<span class="sel-mark">' + (sel ? ICON.tick : '') + '</span>' : '') +
      '</div>' +
      '<div class="shelf-title">' + esc(g.title) + '</div>' +
      '<div class="shelf-status st-' + st + '"><i class="dot"></i>' + STATUS[st].label + '</div>' +
      '</button>';
  }
  function libStatusChipsHTML() {
    return LIB_STATUS.map(function (p) {
      return '<button class="chip-tab' + (state.lib.status === p[0] ? ' on' : '') + '" data-action="lib-status" data-status="' + p[0] + '">' + p[1] + '</button>';
    }).join('');
  }
  function libListHTML() {
    var arr = libFiltered();
    if (!arr.length) {
      if (!state.games.length) {
        return '<div class="glass empty-block"><div class="empty-orb"></div><b>书架还是空的</b><span>从「文件」里选一个游戏 ZIP，或者直接选整个文件夹</span>' + quickImport() + '</div>';
      }
      return '<div class="glass empty-block"><div class="empty-orb"></div><b>没有符合条件的作品</b><span>换个关键词，或者清除筛选看看</span><button class="btn btn-soft" data-action="lib-reset">清除筛选</button></div>';
    }
    if (!state.lib.grouped) {
      return '<div class="flat-grid">' + arr.map(function (g) { return '<div class="flat-item">' + libCard(g) + '</div>'; }).join('') + '</div>';
    }
    var groups = [], map = {};
    arr.forEach(function (g) { var k = g.engine || 'unknown'; if (!map[k]) { map[k] = []; groups.push(k); } map[k].push(g); });
    groups.sort(function (a, b) { return map[b].length - map[a].length || engineOrder(a) - engineOrder(b); });
    return groups.map(function (k) {
      var list = map[k], info = L.engineInfo(k), rows = [];
      for (var i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3));
      return '<section class="shelf-group" data-engine="' + esc(k) + '">' +
        '<div class="shelf-head"><span class="eng-badge st-' + info.status + '">' + esc(abbr(info.name)) + '</span><b>' + esc(info.name) + '</b><i>' + list.length + '</i></div>' +
        rows.map(function (row) {
          return '<div class="shelf-row"><div class="shelf-items">' + row.map(libCard).join('') + '</div><div class="shelf-ledge"></div></div>';
        }).join('') +
        '</section>';
    }).join('');
  }
  function selectBarHTML() {
    if (!state.lib.selecting) return '';
    var n = Object.keys(state.lib.selected).filter(function (k) { return state.lib.selected[k]; }).length;
    return '<div class="select-bar"><span>已选 ' + n + ' 部</span><button data-action="lib-select-all">全选</button><button class="danger" data-action="lib-remove-selected"' + (n ? '' : ' disabled') + '>移除所选</button><button data-action="lib-select-toggle">完成</button></div>';
  }
  function renderLibrary() {
    return '<div class="page-head"><h1>展示柜</h1><div class="head-acts">' +
      '<div class="act-pill-group">' +
      '<button class="act-icon' + (state.lib.selecting ? ' on' : '') + '" data-action="lib-select-toggle" aria-label="批量管理">' + ICON.check + '</button>' +
      '<button class="act-icon" data-action="lib-filter" aria-label="筛选与排序">' + ICON.sliders + '</button>' +
      '<button class="act-icon accent" data-action="open-import" aria-label="导入作品">' + ICON.plus + '</button>' +
      '</div></div></div>' +
      '<div class="search-box">' + ICON.search + '<input id="libSearch" type="search" autocomplete="off" placeholder="搜索作品名称或别名" value="' + esc(state.lib.q) + '">' +
      (state.lib.q ? '<button class="search-clear" data-action="lib-clear-q" aria-label="清除">×</button>' : '') + '</div>' +
      '<div class="chips-row" id="libStatusChips">' + libStatusChipsHTML() + '</div>' +
      '<div class="tool-row">' +
      '<button class="tool-sort" data-action="lib-filter">' + ICON.sort + '<span>' + SORTS[state.lib.sort] + '</span><span class="cv">▾</span></button>' +
      '<span class="tool-pill">' + ICON.tick + '已安装</span>' +
      '<button class="tool-sort right' + (state.lib.grouped ? ' on' : '') + '" data-action="lib-group">' + ICON.rows + '<span>' + (state.lib.grouped ? '按引擎分组' : '平铺') + '</span></button>' +
      '</div>' +
      '<div id="libList">' + libListHTML() + '</div>' +
      '<div id="selectBar">' + selectBarHTML() + '</div>';
  }
  function refreshLibList() {
    var el = $('#libList'); if (el) el.innerHTML = libListHTML();
    var bar = $('#selectBar'); if (bar) bar.innerHTML = selectBarHTML();
  }
  function refreshLibChips() {
    var el = $('#libStatusChips'); if (el) el.innerHTML = libStatusChipsHTML();
  }
  function openFilterSheet() {
    var engines = [];
    state.games.forEach(function (g) { if (engines.indexOf(g.engine) === -1) engines.push(g.engine); });
    engines.sort(function (a, b) { return engineOrder(a) - engineOrder(b); });
    openSheet(
      '<div class="sheet-title">筛选与排序</div>' +
      '<div class="sheet-label">排序方式</div>' +
      '<div class="opt-grid">' + Object.keys(SORTS).map(function (k) {
        return '<button class="opt-btn' + (state.lib.sort === k ? ' on' : '') + '" data-action="lib-sort-set" data-sort="' + k + '">' + SORTS[k] + '</button>';
      }).join('') + '</div>' +
      '<div class="sheet-label">只看引擎</div>' +
      '<div class="chips wrap">' +
      '<button class="chip-tab' + (state.lib.engine === 'all' ? ' on' : '') + '" data-action="lib-engine-set" data-engine="all">全部引擎</button>' +
      engines.map(function (k) { return '<button class="chip-tab' + (state.lib.engine === k ? ' on' : '') + '" data-action="lib-engine-set" data-engine="' + esc(k) + '">' + esc(L.engineName(k)) + '</button>'; }).join('') +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="lib-reset">恢复默认</button><button class="btn btn-primary" data-action="close-sheet">完成</button></div>'
    );
  }
  function openSortSheet() { openFilterSheet(); }

  /* ---------------- ACTIVITY (活动) ---------------- */
  var RANGES = [['week', '本周'], ['30d', '30 天'], ['month', '本月'], ['year', '今年'], ['all', '全部']];
  function collectDaily() {
    var daily = {}, sessions = {};
    state.games.forEach(function (g) {
      if (g.daily) Object.keys(g.daily).forEach(function (k) { daily[k] = (daily[k] || 0) + (g.daily[k] || 0); });
      if (g.sessionsByDay) Object.keys(g.sessionsByDay).forEach(function (k) { sessions[k] = (sessions[k] || 0) + (g.sessionsByDay[k] || 0); });
    });
    return { daily: daily, sessions: sessions };
  }
  function sumBetween(map, a, b) {
    var s = 0;
    if (!a || !b) return 0;
    Object.keys(map).forEach(function (k) { if (k >= a && k <= b) s += map[k] || 0; });
    return s;
  }
  function buildActivity(range) {
    var today = startOfToday(), end = today;
    var all = collectDaily(), daily = all.daily, sessions = all.sessions;
    var buckets = [], startKey = '0000-01-01', endKey = dayKeyOf(end), prevTotal = null, title = '';
    var kind = 'day';

    function dayBuckets(start) {
      var arr = [];
      for (var d = start; d <= end; d = addDays(d, 1)) {
        var k = dayKeyOf(d), v = daily[k] || 0;
        arr.push({ key: k, label: (d.getMonth() + 1) + '/' + d.getDate(), value: v });
      }
      return arr;
    }
    function monthSum(y, m) {
      var v = 0;
      Object.keys(daily).forEach(function (k) { var p = k.split('-'); if (+p[0] === y && (+p[1] - 1) === m) v += daily[k] || 0; });
      return v;
    }

    if (range === 'week' || range === '30d' || range === 'month') {
      var start;
      if (range === 'week') { start = addDays(end, -6); title = '本周有效游玩'; }
      else if (range === '30d') { start = addDays(end, -29); title = '近 30 天有效游玩'; }
      else { start = new Date(end.getFullYear(), end.getMonth(), 1); title = '本月有效游玩'; }
      buckets = dayBuckets(start);
      startKey = dayKeyOf(start);
      var len = buckets.length;
      prevTotal = sumBetween(daily, dayKeyOf(addDays(start, -len)), dayKeyOf(addDays(start, -1)));
    } else {
      var startM, dailyMode = false;
      if (range === 'year') { startM = new Date(end.getFullYear(), 0, 1); title = '今年有效游玩'; }
      else {
        title = '累计有效游玩';
        var keys = Object.keys(daily).filter(function (k) { return daily[k] > 0; }).sort();
        var earliest = keys.length ? parseKey(keys[0]) : addDays(end, -29);
        if ((end - earliest) <= 62 * 86400000) { dailyMode = true; startM = earliest; }
        else startM = new Date(earliest.getFullYear(), earliest.getMonth(), 1);
      }
      if (dailyMode) {
        buckets = dayBuckets(startM);
        startKey = dayKeyOf(startM);
      } else {
        kind = 'month';
        var cur = new Date(startM.getFullYear(), startM.getMonth(), 1);
        var endM = new Date(end.getFullYear(), end.getMonth(), 1);
        while (cur <= endM) {
          var y = cur.getFullYear(), m = cur.getMonth();
          buckets.push({ key: y + '-' + pad2(m + 1), label: (m + 1) + '月', value: monthSum(y, m) });
          cur = new Date(y, m + 1, 1);
        }
        startKey = dayKeyOf(startM);
        if (range === 'year') {
          var py = end.getFullYear() - 1, pm = end.getMonth(), pt = 0;
          for (var mm = 0; mm <= pm; mm++) pt += monthSum(py, mm);
          prevTotal = pt;
        }
      }
    }

    var total = buckets.reduce(function (a, b) { return a + b.value; }, 0);
    var gamesPlayed = 0, engineMs = {};
    state.games.forEach(function (g) {
      var inWindow = 0;
      if (g.daily) Object.keys(g.daily).forEach(function (k) { if (k >= startKey && k <= endKey) inWindow += g.daily[k] || 0; });
      if (inWindow > 0) { gamesPlayed++; engineMs[g.engine] = (engineMs[g.engine] || 0) + inWindow; }
    });
    var activeDays = 0;
    Object.keys(daily).forEach(function (k) { if (k >= startKey && k <= endKey && daily[k] > 0) activeDays++; });
    var sessionCount = sumBetween(sessions, startKey, endKey);
    var streak = 0, d0 = today;
    if (!(daily[dayKeyOf(d0)] > 0)) d0 = addDays(d0, -1);
    while (daily[dayKeyOf(d0)] > 0) { streak++; d0 = addDays(d0, -1); }
    return { buckets: buckets, kind: kind, total: total, prevTotal: prevTotal, gamesPlayed: gamesPlayed, activeDays: activeDays, sessionCount: sessionCount, streak: streak, title: title, engineMs: engineMs, daily: daily, startKey: startKey, endKey: endKey };
  }
  function niceMax(v) {
    var steps = [15 * 60000, 30 * 60000, 3600000, 2 * 3600000, 3 * 3600000, 4 * 3600000, 6 * 3600000, 8 * 3600000, 12 * 3600000, 24 * 3600000, 48 * 3600000];
    if (v <= 0) return 3600000;
    for (var i = 0; i < steps.length; i++) if (v <= steps[i]) return steps[i];
    return Math.ceil(v / (12 * 3600000)) * 12 * 3600000;
  }
  function renderTrendChart(a) {
    var W = 340, H = 152, Lp = 30, Rp = 8, Tp = 10, Bp = 22;
    var iw = W - Lp - Rp, ih = H - Tp - Bp;
    var n = a.buckets.length;
    if (!n) return '<div class="chart-empty">还没有可绘制的数据</div>';
    var maxV = a.buckets.reduce(function (m, b) { return Math.max(m, b.value); }, 0);
    var ymax = niceMax(maxV);
    function xAt(i) { return n === 1 ? Lp + iw / 2 : Lp + (i / (n - 1)) * iw; }
    function yAt(v) { return Tp + ih - Math.max(0, Math.min(1, v / ymax)) * ih; }
    var line = '', dots = '';
    a.buckets.forEach(function (b, i) {
      var x = xAt(i), y = yAt(b.value);
      line += (i ? ' L ' : 'M ') + x.toFixed(1) + ' ' + y.toFixed(1);
      if (n <= 14) dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.1" fill="var(--accent-2)" stroke="rgba(8,11,24,.9)" stroke-width="1"/>';
    });
    var area = line + ' L ' + xAt(n - 1).toFixed(1) + ' ' + (Tp + ih) + ' L ' + xAt(0).toFixed(1) + ' ' + (Tp + ih) + ' Z';
    var grid = '';
    [0, 0.5, 1].forEach(function (f) {
      var y = (Tp + ih - f * ih).toFixed(1);
      grid += '<line x1="' + Lp + '" y1="' + y + '" x2="' + (W - Rp) + '" y2="' + y + '" stroke="rgba(255,255,255,.08)" stroke-width="1" stroke-dasharray="' + (f === 0 ? '0' : '3 4') + '"/>' +
        '<text x="' + (Lp - 6) + '" y="' + (Number(y) + 3.5).toFixed(1) + '" text-anchor="end" class="axis-t">' + fmtAxis(ymax * f) + '</text>';
    });
    var idxs = [];
    if (n <= 4) { for (var q = 0; q < n; q++) idxs.push(q); }
    else { idxs = [0, Math.round((n - 1) / 3), Math.round((n - 1) * 2 / 3), n - 1]; }
    var xlabels = idxs.filter(function (v, i, arr) { return arr.indexOf(v) === i; }).map(function (i) {
      var anchor = i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle');
      return '<text x="' + xAt(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + anchor + '" class="axis-t">' + esc(a.buckets[i].label) + '</text>';
    }).join('');
    var emptyNote = a.total <= 0 ? '<text x="' + (Lp + iw / 2) + '" y="' + (Tp + ih / 2 - 6) + '" text-anchor="middle" class="axis-hint">还没有游玩记录 · 开一部作品试试</text>' : '';
    var series = a.total <= 0 ? emptyNote
      : '<path d="' + area + '" fill="url(#trendFill)"/>' +
        '<path d="' + line + '" fill="none" stroke="var(--accent-2)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots;
    return '<svg class="trend-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="时长趋势">' +
      '<defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent-2)" stop-opacity=".42"/><stop offset="1" stop-color="var(--accent-2)" stop-opacity="0"/></linearGradient></defs>' +
      grid + series + xlabels + '</svg>';
  }
  function renderHeatmap(daily) {
    var today = startOfToday();
    var dow = (today.getDay() + 6) % 7; // Mon=0
    var startMon = addDays(today, -dow - 15 * 7);
    var cells = '';
    for (var w = 0; w < 16; w++) {
      for (var d = 0; d < 7; d++) {
        var day = addDays(startMon, w * 7 + d);
        if (day > today) { cells += '<i class="hm-cell future"></i>'; continue; }
        var v = daily[dayKeyOf(day)] || 0, lv = 0;
        if (v > 0) lv = v < 15 * 60000 ? 1 : v < 45 * 60000 ? 2 : v < 90 * 60000 ? 3 : 4;
        cells += '<i class="hm-cell lv' + lv + '" title="' + dayKeyOf(day) + ' · ' + (v ? esc(fmtDuration(v)) : '没有游玩') + '"></i>';
      }
    }
    return '<div class="heatmap">' + cells + '</div>' +
      '<div class="hm-legend"><span>少</span><i class="hm-cell lv0"></i><i class="hm-cell lv1"></i><i class="hm-cell lv2"></i><i class="hm-cell lv3"></i><i class="hm-cell lv4"></i><span>多</span><em>每列一周 · 共 16 周</em></div>';
  }
  function renderEnginePrefs(a) {
    var arr = Object.keys(a.engineMs).map(function (k) { return { key: k, ms: a.engineMs[k] }; }).sort(function (x, y) { return y.ms - x.ms; }).slice(0, 4);
    if (!arr.length) return '<div class="chart-empty">这个时间段还没有游玩记录</div>';
    var max = arr[0].ms;
    return '<div class="pref-list">' + arr.map(function (x) {
      var info = L.engineInfo(x.key);
      return '<div class="pref-row"><span class="eng-badge st-' + info.status + '">' + esc(abbr(info.name)) + '</span>' +
        '<div class="pref-main"><div class="pref-top"><b>' + esc(info.name) + '</b><span>' + esc(fmtDuration(x.ms)) + '</span></div>' +
        '<div class="bar"><div class="bar-fill" style="width:' + Math.max(4, Math.round(x.ms / max * 100)) + '%"></div></div></div></div>';
    }).join('') + '</div>';
  }
  function renderActivity() {
    var a = buildActivity(state.act.range);
    var bigVal, bigUnit;
    if (a.total < 360000) { bigVal = String(Math.max(0, Math.round(a.total / 60000))); bigUnit = '分钟'; }
    else { bigVal = (a.total / 3600000).toFixed(1); bigUnit = '小时'; }
    var delta = '';
    if (a.prevTotal != null && a.prevTotal > 0 && a.total > 0) {
      var pct = (a.total - a.prevTotal) / a.prevTotal * 100;
      delta = '<span class="act-delta ' + (pct >= 0 ? 'up' : 'down') + '">' + (pct >= 0 ? '↗' : '↘') + ' 较上一周期 ' + (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%</span>';
    } else if (a.total > 0 && a.prevTotal === 0) {
      delta = '<span class="act-delta up">↗ 新周期的第一段故事</span>';
    }
    var played = state.games.map(function (g) { return { g: g, ms: sumBetweenOf(g, a.startKey, a.endKey) }; })
      .filter(function (x) { return x.ms > 0; }).sort(function (x, y) { return y.ms - x.ms; }).slice(0, 3);
    var collage = played.length
      ? '<div class="act-collage">' + played.map(function (x, i) { return '<span class="col-cover c' + i + '">' + coverHTML(x.g, 'col-cover-inner') + '</span>'; }).join('') + '</div>'
      : '<div class="act-collage empty"><span class="col-ph">' + ICON.box + '</span></div>';
    return '<div class="page-head"><h1>活动</h1><button class="head-circle" data-action="act-more" aria-label="活动设置">' + ICON.edit + '</button></div>' +
      '<div class="seg-control" id="actRanges">' + RANGES.map(function (r) {
        return '<button class="' + (state.act.range === r[0] ? 'on' : '') + '" data-action="act-range" data-range="' + r[0] + '">' + r[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="glass act-summary">' +
      '<div class="act-sum-row"><div class="act-sum-main">' +
      '<div class="eyebrow">' + esc(a.title) + '</div>' +
      '<div class="act-big">' + bigVal + '<span>' + bigUnit + '</span></div>' +
      delta +
      '</div>' + collage + '</div>' +
      '<div class="act-tiles">' +
      '<div class="act-tile"><b>' + a.gamesPlayed + '<small>部</small></b><span>游玩作品</span></div>' +
      '<div class="act-tile"><b>' + a.activeDays + '<small>天</small></b><span>活动天数</span></div>' +
      '<div class="act-tile"><b>' + a.streak + '<small>天</small></b><span>连续游玩</span></div>' +
      '<div class="act-tile"><b>' + a.sessionCount + '<small>条</small></b><span>会话</span></div>' +
      '</div></div>' +
      '<div class="glass act-card"><div class="chart-head"><b>时长趋势</b><span>' + (a.total > 0 ? '活跃日均 ' + esc(fmtMinutes(a.total / Math.max(1, a.activeDays))) : '还没有记录') + '</span></div>' + renderTrendChart(a) + '</div>' +
      '<div class="glass act-card"><div class="chart-head"><b>故事足迹</b><span>近 16 周</span></div>' + renderHeatmap(a.daily) + '</div>' +
      '<div class="glass act-card"><div class="chart-head"><b>引擎偏好</b><span>按本段游玩时长</span></div>' + renderEnginePrefs(a) + '</div>' +
      '<div class="act-foot">活动数据只保存在这台设备上 · 在播放器里游玩时自动记录</div>';
  }
  function sumBetweenOf(g, a, b) {
    var s = 0;
    if (g.daily) Object.keys(g.daily).forEach(function (k) { if (k >= a && k <= b) s += g.daily[k] || 0; });
    return s;
  }

  /* ---------------- ENGINES PAGE ---------------- */
  var ENG_STATUS = { ready: '可运行', beta: '预览', next: '原生内核', plan: '规划' };
  var ENG_FILTERS = [['all', '全部'], ['ready', '可运行'], ['beta', '预览'], ['next', '原生内核'], ['plan', '规划']];
  function runtimeLabel(prof) {
    if (prof.runtime === 'web') return 'Web 运行时';
    if (prof.runtime === 'ruffle') return 'Ruffle 0.8 WASM';
    if (prof.runtime === 'native') return '原生内核 · 待接入';
    return '暂未适配';
  }
  function engMatches(e) {
    if (state.eng.status !== 'all' && e.status !== state.eng.status) return false;
    var q = state.eng.q.trim().toLowerCase();
    if (q && e.name.toLowerCase().indexOf(q) === -1 && e.key.indexOf(q) === -1 && (e.note || '').toLowerCase().indexOf(q) === -1) return false;
    return true;
  }
  function engCardHTML(info) {
    var prof = L.engineProfile(info.key);
    var tags = (prof.tags || []).map(function (t) { return '<span class="etag">' + esc(t) + '</span>'; }).join('');
    return '<button class="eng-card st-' + info.status + '" data-action="open-engine" data-key="' + esc(info.key) + '">' +
      '<span class="eng-badge st-' + info.status + '">' + esc(abbr(info.name)) + '</span>' +
      '<span class="eng-main">' +
      '<span class="eng-name"><b>' + esc(info.name) + '</b><em class="eng-status st-' + info.status + '">' + ENG_STATUS[info.status] + '</em></span>' +
      (info.note ? '<span class="eng-note">' + esc(info.note) + '</span>' : '') +
      '<span class="eng-tags"><span class="etag rt">' + runtimeLabel(prof) + '</span>' + tags + '</span>' +
      '</span></button>';
  }
  function engListHTML() {
    var html = '';
    ['ready', 'beta', 'next'].forEach(function (st) {
      var list = L.ENGINES.filter(function (e) { return e.status === st && engMatches(e); });
      if (!list.length) return;
      var desc = st === 'ready' ? '导入后直接用内置运行时启动' : st === 'beta' ? '需要 Web 导出包，性能取决于体积' : '开源引擎移植到 App 原生层，需要 Xcode 工程与签名';
      html += '<div class="group-title"><span>' + ({ ready: '可运行', beta: '预览', next: '原生内核 · 下一批' })[st] + ' · ' + list.length + '</span></div>' +
        '<p class="group-desc">' + desc + '</p>' +
        '<div class="eng-list">' + list.map(engCardHTML).join('') + '</div>';
    });
    var plan = L.ENGINES.filter(function (e) { return e.status === 'plan' && engMatches(e); });
    if (plan.length) {
      html += '<div class="group-title"><span>规划中 / 暂缓 · ' + plan.length + '</span></div>' +
        '<p class="group-desc">多为社区复刻或逆向内核，兼容成本与法律风险较高，暂不处理</p>' +
        '<div class="glass plan-grid">' + plan.map(function (e) {
          return '<button class="plan-chip" data-action="open-engine" data-key="' + esc(e.key) + '">' + esc(e.name) + '</button>';
        }).join('') + '</div>';
    }
    if (!html) html = '<div class="glass empty-block"><div class="empty-orb"></div><b>没有匹配的引擎</b><span>换个关键词，或切换到「全部」</span></div>';
    return html;
  }
  function engSummaryHTML() {
    var counts = { ready: 0, beta: 0, next: 0, plan: 0 };
    L.ENGINES.forEach(function (e) { counts[e.status]++; });
    var total = L.ENGINES.length;
    var runnable = L.RUNNABLE.length;
    return '<div class="glass eng-summary">' +
      '<div class="eng-sum-row"><div><div class="eyebrow">本版可运行</div><div class="act-big">' + runnable + '<span>/ ' + total + '</span></div></div>' +
      '<div class="eng-bars"><i class="ready" style="width:' + (counts.ready / total * 100) + '%"></i><i class="beta" style="width:' + (counts.beta / total * 100) + '%"></i><i class="next" style="width:' + (counts.next / total * 100) + '%"></i><i class="plan" style="width:' + (counts.plan / total * 100) + '%"></i></div></div>' +
      '<div class="eng-legend"><span><i class="dot ready"></i>可运行 ' + counts.ready + '</span><span><i class="dot beta"></i>预览 ' + counts.beta + '</span><span><i class="dot next"></i>原生内核 ' + counts.next + '</span><span><i class="dot plan"></i>规划 ' + counts.plan + '</span></div>' +
      '<p class="eng-sum-note">Web 运行时覆盖 HTML5 系与 RPG Maker；Flash 由内置 Ruffle (WASM) 运行；Ren\'Py 方案与宿主接口已就绪，KRKR / NScripter 属下一批原生内核。</p>' +
      '</div>';
  }
  function renderEnginesPage() {
    return '<div class="sub-head"><button class="head-circle" data-action="eng-back" aria-label="返回">' + ICON.back + '</button><h1>引擎与运行时</h1></div>' +
      engSummaryHTML() +
      '<div class="search-box">' + ICON.search + '<input id="engSearch" type="search" autocomplete="off" placeholder="搜索引擎名称或标识" value="' + esc(state.eng.q) + '"></div>' +
      '<div class="chips-row" id="engChips">' + ENG_FILTERS.map(function (p) {
        return '<button class="chip-tab' + (state.eng.status === p[0] ? ' on' : '') + '" data-action="eng-status" data-status="' + p[0] + '">' + p[1] + '</button>';
      }).join('') + '</div>' +
      '<div id="engList">' + engListHTML() + '</div>';
  }
  function refreshEngList() { var el = $('#engList'); if (el) el.innerHTML = engListHTML(); }
  function refreshEngChips() {
    var el = $('#engChips'); if (el) el.innerHTML = ENG_FILTERS.map(function (p) {
      return '<button class="chip-tab' + (state.eng.status === p[0] ? ' on' : '') + '" data-action="eng-status" data-status="' + p[0] + '">' + p[1] + '</button>';
    }).join('');
  }

  /* ---------------- SETTINGS ---------------- */
  var THEMES = [['violet', '星夜紫', '#7c5cff', '#4aa8ff'], ['cyan', '极光青', '#22d3ee', '#3b82f6'], ['amber', '暮色橙', '#f6a14b', '#ff6b8b']];
  function applyTheme(t) {
    state.theme = t;
    document.documentElement.dataset.theme = t;
    prefSet('galbox.theme', t);
  }
  function setRow(ico, color, title, sub, action, extra) {
    return '<button class="set-row"' + (action ? ' data-action="' + action + '"' : '') + (extra || '') + '>' +
      '<span class="set-ico" style="background:' + color + '">' + ico + '</span>' +
      '<span class="set-main"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
      '<span class="chev">' + ICON.chev + '</span></button>';
  }
  function renderSettings() {
    var readyCount = L.ENGINES.filter(function (e) { return e.status === 'ready'; }).length;
    var used = state.games.reduce(function (a, g) { return a + (g.size || 0); }, 0);
    return '<div class="page-head center"><h1>设置</h1></div>' +
      '<div class="set-section">运行与引擎</div>' +
      '<div class="glass set-card">' +
      setRow(ICON.cpu, 'linear-gradient(140deg,#8b7bff,#4f46e5)', '引擎与运行时', L.ENGINES.length + ' 个引擎 · ' + L.RUNNABLE.length + ' 个可运行 · Ruffle / Web / 原生内核', 'open-engines') +
      setRow(ICON.plus, 'linear-gradient(140deg,#34d399,#059669)', '导入新作品', 'ZIP 压缩包或整个作品文件夹', 'open-import') +
      setRow(ICON.archive, 'linear-gradient(140deg,#60a5fa,#2563eb)', '存储与数据', '作品合计 ' + fmtSize(used) + ' · 查看存储配额与明细', 'open-storage') +
      setRow(ICON.trash, 'linear-gradient(140deg,#fb7185,#e11d48)', '清空导入的作品', '移除已导入作品与本地文件、活动记录一并清除', 'open-clear') +
      '</div>' +
      '<div class="set-section">外观与显示</div>' +
      '<div class="glass set-card">' +
      setRow(ICON.palette, 'linear-gradient(140deg,#f472b6,#db2777)', '外观与背景', '主题色：' + esc((THEMES.filter(function (t) { return t[0] === state.theme; })[0] || THEMES[0])[1]) + ' · 共 3 套', 'open-theme') +
      setRow(ICON.grid, 'linear-gradient(140deg,#fbbf24,#d97706)', '封面与书架', '展示柜按引擎分组，实体书架样式', 'toast-soon', ' data-soon="书架样式切换会在后续版本开放"') +
      '</div>' +
      '<div class="set-section">数据与同步</div>' +
      '<div class="glass set-card">' +
      setRow(ICON.cloud, 'linear-gradient(140deg,#38bdf8,#0284c7)', 'iCloud 同步', '规划中 · 存档与作品清单跨设备同步', 'planned') +
      setRow(ICON.drive, 'linear-gradient(140deg,#818cf8,#4f46e5)', '远端作品库', '规划中 · 通过 WebDAV 读取 NAS 上的作品', 'planned') +
      '</div>' +
      '<div class="set-section">关于</div>' +
      '<div class="glass set-card">' +
      setRow(ICON.info, 'linear-gradient(140deg,#fb923c,#ea580c)', '关于 GalBox', 'v' + APP_VERSION + ' · 视觉小说口袋盒 · ' + readyCount + ' 个引擎可直接运行', 'open-about') +
      setRow(ICON.doc, 'linear-gradient(140deg,#2dd4bf,#0d9488)', '开源许可', 'Ruffle (MIT / Apache-2.0) 与运行时组件说明', 'open-licenses') +
      setRow(ICON.shield, 'linear-gradient(140deg,#94a3b8,#475569)', '隐私与数据', '不收集、不追踪，所有数据只留在本机', 'open-privacy') +
      '</div>' +
      '<div class="settings-foot">GALBOX v' + APP_VERSION + ' · 只提供运行环境，不包含、不分发任何游戏内容</div>';
  }

  /* ---------------- SHEETS ---------------- */
  function openSheet(html) {
    closeSheet();
    $('#sheetRoot').innerHTML = '<div class="sheet-backdrop" data-action="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grab"></div>' + html + '</div>';
    document.documentElement.style.overflow = 'hidden';
  }
  function closeSheet() {
    var root = $('#sheetRoot'); if (root) root.innerHTML = '';
    document.documentElement.style.overflow = '';
  }
  function openImportSheet() {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">导入作品</div>' +
      '<p class="sheet-sub">选择你已合法拥有的作品文件，只会保存在这台设备上。</p>' +
      '<button class="import-opt" data-action="pick-folder"><span class="q-ico violet">' + ICON.folder + '</span><span><b>选择文件夹</b><span>适用于已解压的 TyranoScript / HTML5 / RPG Maker / Flash 作品目录</span></span></button>' +
      '<button class="import-opt" data-action="pick-zip"><span class="q-ico blue">' + ICON.zip + '</span><span><b>选择 ZIP 压缩包</b><span>推荐：在「文件」里长按文件夹 → 压缩</span></span></button>' +
      '<div class="notice info"><b>自动识别引擎：</b>导入后扫描文件特征（.xp3 / nscript.dat / game/*.rpyc / js/rp?_core.js / tyrano/ / .swf / Build/*.wasm …）。当前可运行：HTML5 系、RPG Maker MV·MZ、Unity WebGL、Godot Web 与 Flash（内置 Ruffle）。</div>' +
      '<div class="notice warn"><b>提示：</b>需要原生内核的引擎（KRKR、NScripter、Ren\'Py 等）本版只识别、不写入展示柜。iOS 网页存储有配额上限，数 GB 的超大作品可能写入失败。</div>'
    );
  }
  function openBlockedSheet(engineKey, info) {
    var why = info.status === 'next'
      ? '它属于「下一批 · 原生内核」：将基于开源引擎（Kirikiroid2 / ONScripter / Ren\'Py）移植到 iOS 原生层，而不是靠网页模拟。'
      : info.status === 'beta'
        ? '它需要额外的 Web 导出包或运行时，当前文件形态不满足要求。'
        : '这类引擎需要社区复刻或逆向内核，兼容成本与法律风险都较高，排在更后面。';
    openSheet(
      '<div class="sheet-title" style="margin-top:4px">识别到引擎：' + esc(info.name) + '</div>' +
      '<div class="sheet-tags"><span class="chip next"><i class="dot"></i>' + (info.status === 'next' ? '下一批 · 原生内核' : info.status === 'beta' ? '预览' : '规划中') + '</span></div>' +
      '<div class="notice warn">' + esc(why) + '</div>' +
      '<div class="notice info">本次没有写入展示柜，也没有占用存储空间。' + (info.note ? '<br>引擎说明：' + esc(info.note) : '') + '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn btn-primary" data-action="open-engines">查看引擎与运行时</button>' +
      '<button class="btn btn-soft" data-action="close-sheet">换一个可运行的作品试试</button>' +
      '</div>'
    );
  }
  function openEngineSheet(key) {
    var info = L.engineInfo(key), prof = L.engineProfile(key);
    var stText = info.status === 'ready' ? '本版可直接运行' : info.status === 'beta' ? '需要特定导出包，可尝试运行' : info.status === 'next' ? '已排入下一批原生内核' : '暂缓 · 暂无适配计划';
    var runnable = L.RUNNABLE.indexOf(key) !== -1;
    var tags = (prof.tags || []).map(function (t) { return '<span class="etag">' + esc(t) + '</span>'; }).join('');
    openSheet(
      '<div class="eng-sheet-head"><span class="eng-badge big st-' + info.status + '">' + esc(abbr(info.name)) + '</span><div><div class="sheet-title" style="margin:0">' + esc(info.name) + '</div><div class="sheet-sub" style="margin:2px 0 0">引擎标识 ' + esc(info.key) + ' · ' + ENG_STATUS[info.status] + '</div></div></div>' +
      '<div class="sheet-tags"><span class="chip ' + info.status + '"><i class="dot"></i>' + stText + '</span><span class="chip"><i class="dot"></i>' + runtimeLabel(prof) + '</span></div>' +
      (info.note ? '<div class="notice info">' + esc(info.note) + '</div>' : '') +
      (tags ? '<div class="sheet-label">适配要点</div><div class="eng-tags roomy">' + tags + '</div>' : '') +
      (info.status === 'next' && key === 'renpy' ? '<div class="notice info">Ren\'Py 采用以官方 renios 工程为基底的移植方案：入口只改一处 trampoline，用 <code>basedir</code> 与 <code>--savedir</code> 运行任意导入作品；方案与宿主接口见 docs/renpy-native-port.md。</div>' : '') +
      '<div class="sheet-actions">' +
      (runnable ? '<button class="btn btn-primary" data-action="pick-zip">导入这类作品（ZIP）</button>' : '<button class="btn btn-soft" data-action="close-sheet">知道了</button>') +
      (runnable ? '<button class="btn btn-soft" data-action="close-sheet">关闭</button>' : '') +
      '</div>'
    );
  }
  function openGameSheet(g) {
    var info = L.engineInfo(g.engine);
    var prof = L.engineProfile(g.engine);
    var st = statusOf(g);
    var statusBtns = Object.keys(STATUS).map(function (k) {
      return '<button class="chip-tab' + (st === k ? ' on' : '') + '" data-action="set-status" data-id="' + esc(g.id) + '" data-status="' + k + '">' + STATUS[k].label + '</button>';
    }).join('');
    openSheet(
      '<div class="sheet-banner tone' + toneIdx(g) + '"><div class="sb-glow"></div>' + coverHTML(g, 'sheet-cover') +
      '<div class="sb-info"><div class="sheet-title" style="margin:0">' + esc(g.title) + '</div>' +
      '<div class="sheet-tags" style="margin-top:8px"><span class="chip ready"><i class="dot"></i>' + esc(g.engineName) + '</span><span class="chip">' + esc(runtimeLabel(prof)) + '</span>' + (g.demo ? '<span class="chip next"><i class="dot"></i>内置示例</span>' : '') + '</div></div>' +
      '<button class="fav-btn' + (g.favorite ? ' on' : '') + '" data-action="game-fav" data-id="' + esc(g.id) + '" aria-label="收藏">' + ICON.heart(g.favorite) + '</button></div>' +
      '<div class="meta-grid">' +
      '<div class="meta-cell"><div class="k">文件数量</div><div class="v">' + (g.demo ? '内置' : (g.fileCount || 0) + ' 个') + '</div></div>' +
      '<div class="meta-cell"><div class="k">占用空间</div><div class="v">' + (g.demo ? '约 40 KB' : fmtSize(g.size)) + '</div></div>' +
      '<div class="meta-cell"><div class="k">加入时间</div><div class="v">' + fmtDate(g.addedAt) + '</div></div>' +
      '<div class="meta-cell"><div class="k">累计游玩</div><div class="v">' + esc(fmtDuration(g.playtime)) + '</div></div>' +
      '</div>' +
      '<div class="sheet-label">游玩状态</div>' +
      '<div class="chips" id="gameStatusChips">' + statusBtns + '</div>' +
      (info.note ? '<div class="notice info" style="margin-top:14px">' + esc(info.note) + '</div>' : '') +
      '<div class="sheet-actions">' +
      '<button class="btn btn-primary" data-action="launch" data-id="' + esc(g.id) + '">' + ICON.play + ' ' + (g.playtime ? '继续游玩' : '开始游玩') + ' <small>' + esc(g.demo ? '示例作品' : g.engineName) + '</small></button>' +
      (g.demo
        ? '<div class="sheet-note">示例作品用于体验运行流程，常驻展示柜、不占用额外存储</div>'
        : '<button class="btn btn-danger-ghost" data-action="ask-delete" data-id="' + esc(g.id) + '">移除作品</button>') +
      '</div>'
    );
  }
  function openClearSheet() {
    var count = state.games.filter(function (g) { return !g.demo; }).length;
    if (!count) { showToast('还没有导入的作品'); return; }
    openSheet(
      '<div class="sheet-title" style="margin-top:4px">清空导入的作品？</div>' +
      '<div class="notice warn">会移除 ' + count + ' 部导入的作品及其本地文件，存档与活动记录也会一起清除；内置示例会保留。此操作不可恢复。</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn btn-danger-ghost" data-action="confirm-clear">确认清空</button>' +
      '<button class="btn btn-soft" data-action="close-sheet">取消</button>' +
      '</div>'
    );
  }
  function openThemeSheet() {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">外观与背景</div>' +
      '<p class="sheet-sub">主题色会应用到按钮、高亮、图表与背景光晕。</p>' +
      '<div class="theme-grid">' + THEMES.map(function (t) {
        return '<button class="theme-opt' + (state.theme === t[0] ? ' on' : '') + '" data-action="set-theme" data-theme="' + t[0] + '">' +
          '<span class="theme-swatch" style="background:linear-gradient(135deg,' + t[2] + ',' + t[3] + ')"></span><b>' + t[1] + '</b><i>' + (state.theme === t[0] ? ICON.tick : '') + '</i></button>';
      }).join('') + '</div>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="close-sheet">完成</button></div>'
    );
  }
  function openStorageSheet(quotaHtml) {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">存储与数据</div>' +
      '<p class="sheet-sub">导入的作品文件、页面缓存与示例作品都保存在本机浏览器存储中。</p>' +
      '<div class="glass storage-card"><div class="storage-num"><b id="stUsed">—</b><span id="stQuota">正在读取…</span></div>' +
      '<div class="bar" style="margin:10px 0 0"><div class="bar-fill" id="stBar" style="width:0%"></div></div>' +
      '<div class="storage-foot" id="stFoot">正在统计存储占用…</div></div>' +
      '<div class="meta-grid" style="margin-top:12px">' +
      '<div class="meta-cell"><div class="k">作品数量</div><div class="v">' + state.games.length + ' 部</div></div>' +
      '<div class="meta-cell"><div class="k">作品体积</div><div class="v">' + fmtSize(state.games.reduce(function (a, g) { return a + (g.size || 0); }, 0)) + '</div></div>' +
      '<div class="meta-cell"><div class="k">活动记录</div><div class="v">' + Object.keys(collectDaily().daily).length + ' 天</div></div>' +
      '<div class="meta-cell"><div class="k">缓存版本</div><div class="v">files-v1</div></div>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="close-sheet">完成</button></div>'
    );
    updateStorageInfo();
  }
  function openAboutSheet() {
    openSheet(
      '<div class="about-hero"><div class="about-mark"><svg viewBox="0 0 64 64" width="56" height="56"><defs><linearGradient id="abg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a3df0"/><stop offset="1" stop-color="#2a1a7a"/></linearGradient></defs><rect width="64" height="64" rx="17" fill="url(#abg)"/><path d="M40 14a18 18 0 1 0 10 30 15 15 0 1 1-10-30z" fill="#f3f0ff"/><circle cx="46" cy="20" r="2.4" fill="#ffe9b0"/><circle cx="52" cy="30" r="1.6" fill="#ffe9b0"/><circle cx="38" cy="11" r="1.4" fill="#ffe9b0"/></svg></div>' +
      '<div class="sheet-title" style="margin:0">GALBOX</div><div class="sheet-sub" style="margin-top:2px">v' + APP_VERSION + ' · 视觉小说口袋盒</div></div>' +
      '<div class="notice info">把合法拥有的视觉小说装进口袋：导入 ZIP 或文件夹，自动识别引擎，在本机运行。<br>只提供运行环境，不包含、不下载、不分发任何游戏内容；不收集数据、不需要账号。</div>' +
      '<div class="sheet-label">本版能力</div>' +
      '<ul class="about-list"><li>Web 运行时：HTML5 系、TyranoScript、WebGAL、Monogatari、RPG Maker MV / MZ</li><li>WASM 运行时：内置 Ruffle 0.8 运行 Flash (.swf)；Unity WebGL / Godot Web 导出包（跨源隔离已开启）</li><li>原生内核预留：Ren\'Py（方案与宿主接口就绪）、KRKR、NScripter</li><li>展示柜 · 活动统计 · 主题外观 · 批量管理</li></ul>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="close-sheet">完成</button></div>'
    );
  }
  function openLicensesSheet() {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">开源许可</div>' +
      '<div class="notice info"><b>Ruffle 0.8</b>（Flash 运行器，WASM）<br>MIT OR Apache-2.0 · https://ruffle.rs · 随包附带 LICENSE_MIT / LICENSE_APACHE</div>' +
      '<div class="notice info"><b>Ren\'Py</b>（原生内核，规划中）<br>主体 MIT，含 LGPL 等组件；接入时随包附完整许可全文与官方声明。</div>' +
      '<div class="notice info"><b>iOS 原生壳（ios/）</b><br>ZIPFoundation 0.9.19（MIT）；SwiftUI / WebKit / StoreKit 2 系统框架。</div>' +
      '<div class="notice info"><b>引擎名称</b><br>各引擎名称与商标归其各自权利人所有，本应用与它们没有隶属或授权关系。</div>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="close-sheet">完成</button></div>'
    );
  }
  function openPrivacySheet() {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">隐私与数据</div>' +
      '<div class="notice info">所有导入的作品文件、存档缓存、游玩记录都保存在本机浏览器存储中，不会上传到任何服务器。</div>' +
      '<div class="notice info">没有账号体系、没有第三方统计与广告 SDK；离线也能打开首页与已缓存的作品。</div>' +
      '<div class="notice info">需要联网的场景只有：首次加载页面、首次启动 Flash 作品时加载 Ruffle WASM（之后离线可用）。</div>' +
      '<div class="sheet-actions"><button class="btn btn-soft" data-action="close-sheet">完成</button></div>'
    );
  }
  function openActivityMoreSheet() {
    openSheet(
      '<div class="sheet-title" style="margin-top:0">活动记录</div>' +
      '<p class="sheet-sub">活动数据来自播放器的游玩时长统计（每 10 秒与离开页面时写入本机）。</p>' +
      '<div class="notice info">记录内容：每天的游玩时长、会话次数、作品累计时长与最近游玩时间。</div>' +
      '<div class="sheet-actions"><button class="btn btn-danger-ghost" data-action="act-clear">清空活动记录</button><button class="btn btn-soft" data-action="close-sheet">取消</button></div>'
    );
  }

  /* ---------------- overlay / toast ---------------- */
  function showProgress(title, sub) {
    $('#overlay').classList.remove('hidden');
    $('#ovTitle').textContent = title || '正在处理…';
    $('#ovSub').textContent = sub || '请保持页面在前台，不要锁屏';
    $('#ovBar').style.width = '0%';
  }
  function updateProgress(ratio, sub) {
    $('#ovBar').style.width = Math.round(Math.max(0, Math.min(1, ratio)) * 100) + '%';
    if (sub) $('#ovSub').textContent = sub;
  }
  function hideProgress() { $('#overlay').classList.add('hidden'); }
  var toastTimer = null;
  function showToast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2400);
  }

  /* ---------------- service worker ---------------- */
  async function initSW() {
    if (!('serviceWorker' in navigator) || !('caches' in window)) return false;
    if (location.protocol === 'file:') return false;
    try {
      var reg = await navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE });
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise(function (res) {
          var done = false;
          var fin = function () { if (!done) { done = true; res(); } };
          navigator.serviceWorker.addEventListener('controllerchange', fin, { once: true });
          setTimeout(fin, 1200);
        });
      }
      return !!(reg.active || reg.installing || reg.waiting);
    } catch (e) {
      console.warn('[GalBox] service worker register failed:', e);
      return false;
    }
  }
  async function purgeGameCache(id) {
    if (typeof caches === 'undefined') return;
    try {
      var cache = await caches.open(CACHE_NAME);
      var keys = await cache.keys();
      var prefix = new URL(BASE + 'vg/' + id + '/', location.origin).href;
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].url.indexOf(prefix) === 0) await cache.delete(keys[i]);
      }
    } catch (e) { console.warn(e); }
  }
  function clearCacheV2() {
    if (typeof caches === 'undefined') return;
    var keepFiles = CACHE_NAME;
    caches.keys().then(function (keys) {
      keys.forEach(function (k) {
        if (k.indexOf('galbox-files-') === 0 && k !== keepFiles) caches.delete(k);
      });
    }).catch(function () {});
  }

  /* ---------------- render dispatcher ---------------- */
  function render() {
    var view = $('#view');
    var html;
    if (state.page === 'engines') html = renderEnginesPage();
    else if (state.tab === 'library') html = renderLibrary();
    else if (state.tab === 'activity') html = renderActivity();
    else if (state.tab === 'settings') html = renderSettings();
    else html = renderHome();
    view.innerHTML = html;
    view.classList.toggle('is-sub', state.page === 'engines');
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === state.tab); });
    if (state.page === null && state.tab === 'home') bindHero();
    if (state.page === 'engines') { var ei = $('#engSearch'); if (ei && state.eng.q) { /* keep value */ } }
  }
  function goTab(tab) {
    state.page = null;
    state.tab = tab;
    render();
    window.scrollTo(0, 0);
  }

  /* ---------------- demo ---------------- */
  async function ensureDemo() {
    var all = await dbGetAll();
    if (!all.some(function (g) { return g.id === DEMO_ID; })) {
      await dbPut({
        id: DEMO_ID, title: '星灯 · 夏夜的小小停电', engine: 'html5', engineName: 'HTML5',
        size: 0, fileCount: 0, entry: DEMO_ENTRY, directPath: DEMO_ENTRY, demo: true,
        addedAt: Date.now(), lastPlayed: 0, playtime: 0, favorite: false
      });
    }
  }
  async function refresh() {
    state.games = sortGames(await dbGetAll());
    render();
  }

  async function updateStorageInfo() {
    var usedEl = $('#stUsed');
    if (!usedEl) return;
    if (!navigator.storage || !navigator.storage.estimate) {
      usedEl.textContent = fmtSize(state.games.reduce(function (a, g) { return a + (g.size || 0); }, 0));
      $('#stQuota').textContent = '作品合计';
      $('#stFoot').textContent = '当前环境不支持读取存储配额';
      return;
    }
    try {
      var est = await navigator.storage.estimate();
      var used = est.usage || 0, quota = est.quota || 0;
      usedEl.textContent = fmtSize(used);
      $('#stQuota').textContent = quota ? '可用配额 ' + fmtSize(quota) : '';
      var pct = quota ? Math.min(100, used / quota * 100) : 0;
      $('#stBar').style.width = Math.max(pct, used > 0 ? 1.5 : 0) + '%';
      $('#stFoot').textContent = '已使用 ' + fmtSize(used) + (quota ? ' / ' + fmtSize(quota) : '') + ' · 包含游戏文件与页面缓存';
    } catch (e) {
      $('#stFoot').textContent = '读取存储占用失败';
    }
  }

  /* ---------------- import ---------------- */
  function openZipPicker() { $('#fileZip').click(); }
  function openFolderPicker() { $('#fileFolder').click(); }

  async function onFolderPicked(e) {
    var input = e.target;
    var files = Array.prototype.slice.call(input.files || []);
    if (!files.length) return;
    var entries = files.map(function (f) {
      return { path: (f.webkitRelativePath || f.name).replace(/\\/g, '/'), blob: f, size: f.size };
    });
    var root = entries[0].path.split('/')[0] || '未命名作品';
    try { await ingest(entries, root); }
    finally { try { input.value = ''; } catch (err) { /* ignore */ } }
  }

  async function onZipPicked(e) {
    var input = e.target;
    var f = input.files && input.files[0];
    if (!f) return;
    if (state.busy) { input.value = ''; showToast('正在处理上一个导入，请稍候'); return; }
    state.busy = true;
    showProgress('正在解压「' + f.name + '」', '大压缩包需要几十秒，请保持在前台');
    try {
      var buf = await f.arrayBuffer();
      var all = await L.unzip(buf);
      var entries = all.filter(function (x) { return !L.isJunkPath(x.path); });
      if (!entries.length) throw new Error('压缩包里没有可用的游戏文件');
      await ingest(entries, f.name, true);
    } catch (err) {
      console.error(err);
      state.busy = false;
      hideProgress();
      openSheet(
        '<div class="sheet-title" style="margin-top:4px">解压失败</div>' +
        '<div class="notice warn">' + esc((err && err.message) || String(err)) + '</div>' +
        '<div class="notice info">建议：在电脑上解压后重新压缩为普通 ZIP（不要分卷、不要加密），或改用「选择文件夹」。</div>' +
        '<button class="btn btn-soft" data-action="close-sheet">知道了</button>'
      );
    } finally {
      try { input.value = ''; } catch (err2) { /* ignore */ }
    }
  }

  async function ingest(entries, sourceName, alreadyBusy) {
    if (state.busy && !alreadyBusy) { showToast('正在处理上一个导入，请稍候'); return; }
    state.busy = true;
    var id = null;
    try {
      if (!state.sw) state.sw = await initSW();
      if (!state.sw || typeof caches === 'undefined') {
        throw new Error('这个环境暂时不能写入作品：需要 HTTPS 或 localhost 打开页面，并允许 Service Worker（iPhone 上用 Safari）。');
      }
      var paths = entries.map(function (x) { return x.path; });
      var engine = L.detectEngine(paths);
      var entry = L.entryFor(engine, paths);
      var info = L.engineInfo(engine);
      if (!L.isRunnable(engine, entry)) {
        state.busy = false;
        hideProgress();
        openBlockedSheet(engine, info);
        return;
      }

      id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var title = L.titleFrom(sourceName, paths);
      var total = entries.reduce(function (a, x) { return a + (x.size || x.blob.size || 0); }, 0);
      var cache = await caches.open(CACHE_NAME);
      var done = 0, doneBytes = 0;
      showProgress('正在写入「' + title + '」', '0 / ' + entries.length + ' 个文件');
      for (var i = 0; i < entries.length; i++) {
        var x = entries[i];
        var key = new URL(BASE + 'vg/' + id + '/' + L.encodePath(x.path), location.origin).href;
        await cache.put(key, new Response(x.blob, { headers: { 'Content-Type': L.mimeOf(x.path) } }));
        done++;
        doneBytes += (x.size || x.blob.size || 0);
        if (done % 4 === 0 || done === entries.length) {
          updateProgress(done / entries.length, done + ' / ' + entries.length + ' 个文件 · ' + fmtSize(doneBytes) + ' / ' + fmtSize(total));
          await new Promise(function (r) { setTimeout(r, 0); });
        }
      }
      var g = {
        id: id, title: title, engine: engine, engineName: info.name,
        size: total, fileCount: entries.length, entry: entry, virtual: true,
        addedAt: Date.now(), lastPlayed: 0, playtime: 0, favorite: false
      };
      await dbPut(g);
      state.busy = false;
      hideProgress();
      cacheGame(g);
      state.games = sortGames(state.games);
      state.lib.status = 'all'; state.lib.q = ''; state.lib.engine = 'all';
      state.home.index = 0;
      goTab('library');
      showToast('已导入「' + g.title + '」· ' + info.name, 2800);
    } catch (err) {
      console.error(err);
      await purgeGameCache(id);
      state.busy = false;
      hideProgress();
      var msg = (err && err.message) || String(err);
      if (err && (err.name === 'QuotaExceededError' || /quota/i.test(msg))) {
        msg = '设备存储空间不足，没能写入这部作品。删掉一些作品后再试，或者换体积更小的作品。';
      }
      openSheet(
        '<div class="sheet-title" style="margin-top:4px">导入没有完成</div>' +
        '<div class="notice warn">' + esc(msg) + '</div>' +
        '<button class="btn btn-soft" data-action="close-sheet">知道了</button>'
      );
    }
  }

  /* ---------------- game mutations ---------------- */
  async function patchGame(id, fn) {
    var g = await dbGet(id);
    if (!g) return null;
    fn(g);
    await dbPut(g);
    cacheGame(g);
    return g;
  }
  async function deleteGame(id) {
    var g = await dbGet(id);
    if (!g) return;
    closeSheet();
    if (g.virtual) await purgeGameCache(id);
    await dbDel(id);
    await refresh();
    showToast('已移除「' + g.title + '」');
  }
  async function deleteMany(ids) {
    var n = 0;
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] === DEMO_ID) continue;
      var g = await dbGet(ids[i]);
      if (!g || g.demo) continue;
      if (g.virtual) await purgeGameCache(g.id);
      await dbDel(g.id);
      n++;
    }
    state.lib.selected = {};
    state.lib.selecting = false;
    await refresh();
    showToast(n ? '已移除 ' + n + ' 部作品' : '没有可移除的作品');
  }
  async function clearImported() {
    var all = await dbGetAll();
    for (var i = 0; i < all.length; i++) {
      if (all[i].demo) continue;
      if (all[i].virtual) await purgeGameCache(all[i].id);
      await dbDel(all[i].id);
    }
    closeSheet();
    await refresh();
    showToast('已清空导入的作品');
  }
  async function clearActivity() {
    for (var i = 0; i < state.games.length; i++) {
      await patchGame(state.games[i].id, function (g) { g.playtime = 0; g.daily = {}; g.sessionsByDay = {}; });
    }
    state.games = sortGames(await dbGetAll());
    closeSheet();
    render();
    showToast('已清空活动记录');
  }

  /* ---------------- event handling ---------------- */
  document.addEventListener('click', async function (e) {
    var el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var a = el.dataset.action;
    var id = el.dataset.id;

    if (a === 'tab') { goTab(el.dataset.tab); return; }
    if (a === 'open-import') { openImportSheet(); return; }
    if (a === 'close-sheet') { closeSheet(); return; }
    if (a === 'pick-folder') { closeSheet(); openFolderPicker(); return; }
    if (a === 'pick-zip') { closeSheet(); openZipPicker(); return; }
    if (a === 'open-engines') { closeSheet(); state.page = 'engines'; state.eng.status = 'all'; render(); window.scrollTo(0, 0); return; }
    if (a === 'eng-back') { state.page = null; render(); window.scrollTo(0, 0); return; }
    if (a === 'open-engine') { openEngineSheet(el.dataset.key); return; }
    if (a === 'eng-status') { state.eng.status = el.dataset.status; refreshEngChips(); refreshEngList(); return; }
    if (a === 'home-filter') {
      state.home.filter = state.home.filter === 'playing' ? 'all' : 'playing';
      state.home.index = 0;
      render();
      return;
    }
    if (a === 'home-fav') {
      var hlist = homeList(), hcur = hlist[state.home.index];
      if (hcur) {
        var updated = await patchGame(hcur.id, function (g) { g.favorite = !g.favorite; });
        if (updated) { el.classList.toggle('on', !!updated.favorite); el.innerHTML = ICON.heart(!!updated.favorite); showToast(updated.favorite ? '已收藏「' + updated.title + '」' : '已取消收藏'); }
      }
      return;
    }
    if (a === 'home-search') { goTab('library'); var si = $('#libSearch'); if (si) { si.focus(); } return; }
    if (a === 'hero-dot') { state.home.index = Number(el.dataset.index); syncHero(homeList()); centerHero(true); return; }
    if (a === 'lib-status') { state.lib.status = el.dataset.status; refreshLibChips(); refreshLibList(); return; }
    if (a === 'lib-filter') { openFilterSheet(); return; }
    if (a === 'lib-sort-set') { state.lib.sort = el.dataset.sort; closeSheet(); render(); return; }
    if (a === 'lib-engine-set') { state.lib.engine = el.dataset.engine; render(); openFilterSheet(); return; }
    if (a === 'lib-group') { state.lib.grouped = !state.lib.grouped; render(); return; }
    if (a === 'lib-clear-q') { state.lib.q = ''; var li = $('#libSearch'); if (li) li.value = ''; refreshLibList(); var sc = $('.search-clear'); if (sc) sc.remove(); return; }
    if (a === 'lib-reset') { state.lib.q = ''; state.lib.status = 'all'; state.lib.engine = 'all'; state.lib.sort = 'recent'; closeSheet(); render(); return; }
    if (a === 'lib-select-toggle') { state.lib.selecting = !state.lib.selecting; state.lib.selected = {}; render(); return; }
    if (a === 'lib-select-all') {
      var vis = libFiltered();
      var allSel = vis.every(function (g) { return state.lib.selected[g.id]; });
      vis.forEach(function (g) { state.lib.selected[g.id] = !allSel; });
      refreshLibList();
      return;
    }
    if (a === 'lib-remove-selected') {
      var ids = Object.keys(state.lib.selected).filter(function (k) { return state.lib.selected[k]; });
      if (!ids.length) return;
      closeSheet();
      openSheet(
        '<div class="sheet-title" style="margin-top:4px">移除所选作品？</div>' +
        '<div class="notice warn">会移除 ' + ids.length + ' 部作品及其本地文件与记录，此操作不可恢复。</div>' +
        '<div class="sheet-actions"><button class="btn btn-danger-ghost" data-action="confirm-remove-selected">确认移除</button><button class="btn btn-soft" data-action="close-sheet">取消</button></div>'
      );
      return;
    }
    if (a === 'confirm-remove-selected') {
      el.disabled = true;
      var selIds = Object.keys(state.lib.selected).filter(function (k) { return state.lib.selected[k]; });
      await deleteMany(selIds);
      return;
    }
    if (a === 'open-game') {
      if (state.lib.selecting) {
        state.lib.selected[id] = !state.lib.selected[id];
        refreshLibList();
        return;
      }
      var g = state.games.filter(function (x) { return x.id === id; })[0];
      if (g) openGameSheet(g);
      return;
    }
    if (a === 'launch') { location.href = BASE + 'play.html?id=' + encodeURIComponent(id); return; }
    if (a === 'ask-delete') {
      if (el.dataset.confirm === '1') { el.disabled = true; await deleteGame(id); return; }
      el.dataset.confirm = '1';
      el.innerHTML = '再点一次确认移除';
      setTimeout(function () { if (el && el.isConnected && el.dataset.confirm === '1') { el.dataset.confirm = ''; el.innerHTML = '移除作品'; } }, 2600);
      return;
    }
    if (a === 'game-fav') {
      var fg = state.games.filter(function (x) { return x.id === id; })[0];
      if (fg) {
        var nf = await patchGame(id, function (x) { x.favorite = !x.favorite; });
        if (nf) { openGameSheet(nf); showToast(nf.favorite ? '已收藏' : '已取消收藏'); }
      }
      return;
    }
    if (a === 'set-status') {
      var sg = await patchGame(id, function (x) { x.status = el.dataset.status; });
      if (sg) { openGameSheet(sg); showToast('已标记为「' + STATUS[sg.status].label + '」'); }
      return;
    }
    if (a === 'open-clear') { openClearSheet(); return; }
    if (a === 'confirm-clear') { el.disabled = true; el.textContent = '正在清空…'; await clearImported(); return; }
    if (a === 'act-range') { state.act.range = el.dataset.range; render(); return; }
    if (a === 'act-more') { openActivityMoreSheet(); return; }
    if (a === 'act-clear') { el.disabled = true; el.textContent = '正在清空…'; await clearActivity(); return; }
    if (a === 'open-theme') { openThemeSheet(); return; }
    if (a === 'set-theme') { applyTheme(el.dataset.theme); openThemeSheet(); render(); showToast('已切换为「' + (THEMES.filter(function (t) { return t[0] === state.theme; })[0] || THEMES[0])[1] + '」'); return; }
    if (a === 'open-storage') { openStorageSheet(); return; }
    if (a === 'open-about') { openAboutSheet(); return; }
    if (a === 'open-licenses') { openLicensesSheet(); return; }
    if (a === 'open-privacy') { openPrivacySheet(); return; }
    if (a === 'planned') { closeSheet(); showToast('该功能还在规划中，当前版本数据只保存在本机'); return; }
    if (a === 'toast-soon') { closeSheet(); showToast(el.dataset.soon || '该选项会在后续版本开放'); return; }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'libSearch') {
      state.lib.q = t.value;
      var box = t.closest('.search-box');
      if (box) {
        var btn = box.querySelector('.search-clear');
        if (state.lib.q && !btn) { btn = document.createElement('button'); btn.className = 'search-clear'; btn.dataset.action = 'lib-clear-q'; btn.setAttribute('aria-label', '清除'); btn.textContent = '×'; box.appendChild(btn); }
        if (!state.lib.q && btn) btn.remove();
      }
      refreshLibList();
    } else if (t.id === 'engSearch') {
      state.eng.q = t.value;
      refreshEngList();
    }
  });

  $('#fileFolder').addEventListener('change', onFolderPicked);
  $('#fileZip').addEventListener('change', onZipPicked);

  window.addEventListener('pageshow', function (ev) { if (ev.persisted) refresh(); });

  async function init() {
    applyTheme(prefGet('galbox.theme', 'violet'));
    await ensureDemo();
    state.games = sortGames(await dbGetAll());
    render();
    state.sw = await initSW();
    clearCacheV2();
    if (navigator.storage && navigator.storage.persist) {
      try { navigator.storage.persist(); } catch (e) { /* ignore */ }
    }
  }

  init().catch(function (e) {
    console.error(e);
    showToast('初始化失败：' + ((e && e.message) || e), 4000);
  });
})();
