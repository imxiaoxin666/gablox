/* GALBOX · player shell logic v0.4 —— 悬浮菜单 / 攻略 / 截图 / 画面·操控·翻译·外置 / 错误报告 / 性能 HUD */
(function () {
  'use strict';

  var L = window.GalLib;
  var PLAYER_VERSION = '0.4.0';
  var BASE = new URL('./', location.href).pathname;
  var id = new URLSearchParams(location.search).get('id');
  var $ = function (s) { return document.querySelector(s); };
  var frame = $('#gameFrame');
  var frameWrap = $('#frameWrap');
  var loading = $('#loading');
  var loadTitle = $('#loadTitle');
  var loadSub = $('#loadSub');
  var loadChip = $('#loadChip');
  var loadTip = $('#loadTip');
  var barName = $('#barName');
  var barEngine = $('#barEngine');
  var fab = $('#fab');
  var layer = $('#menuLayer');
  var backdrop = $('#menuBackdrop');
  var toastEl = $('#toast');
  var shotFlash = $('#shotFlash');
  var hud = $('#hud');
  var panels = { main: $('#panelMain'), more: $('#panelMore'), sub: $('#panelSub') };
  var subTitle = $('#subTitle');
  var subBody = $('#subBody');

  var game = null;
  var isFlash = false;
  var isWasm = false;
  var loaded = false;
  var loadStart = Date.now();
  var loadMs = 0;
  var startedAt = 0;
  var errors = [];

  /* ---------- tiny helpers ---------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtBytes(n) {
    if (!n || n < 1024) return '';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function prefGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function prefSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function debounce(fn, ms) { var t = null; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  var toastTimer = null;
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1700);
  }
  function haptic(ms) { if (SET.haptic && navigator.vibrate) { try { navigator.vibrate(ms || 8); } catch (e) { /* ignore */ } } }

  /* ---------- settings ---------- */
  var SET = {
    fit: prefGet('galbox.play.fit', 'fit'),
    bright: prefGet('galbox.play.bright', 100),
    wake: prefGet('galbox.play.wake', true),
    tapMenu: prefGet('galbox.play.tapMenu', true),
    haptic: prefGet('galbox.play.haptic', true),
    translate: prefGet('galbox.play.translate', false),
    external: prefGet('galbox.play.external', false),
    hud: prefGet('galbox.play.hud', false)
  };
  function saveSet(key) { prefSet('galbox.play.' + key, SET[key]); }
  function applyDisplay() {
    frameWrap.classList.remove('ratio-fit', 'ratio-169', 'ratio-43');
    frameWrap.classList.add(SET.fit === '169' ? 'ratio-169' : SET.fit === '43' ? 'ratio-43' : 'ratio-fit');
    frameWrap.style.filter = SET.bright === 100 ? '' : 'brightness(' + (SET.bright / 100) + ')';
  }
  applyDisplay();

  /* ---------- error capture ---------- */
  function noteError(msg) {
    var t = new Date();
    errors.push({ t: pad2(t.getHours()) + ':' + pad2(t.getMinutes()) + ':' + pad2(t.getSeconds()), msg: String(msg || '').slice(0, 320) });
    if (errors.length > 20) errors.shift();
  }
  window.addEventListener('error', function (ev) {
    noteError((ev.message || 'Script error') + (ev.filename ? ' @' + String(ev.filename).split('/').pop() + ':' + (ev.lineno || 0) : ''));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    noteError('Unhandled rejection: ' + ((r && (r.message || r)) || 'unknown'));
  });
  function watchFrame() {
    try {
      var w = frame.contentWindow;
      if (!w || w.__galboxWatched) return;
      w.__galboxWatched = true;
      w.addEventListener('error', function (ev) {
        noteError('[作品内] ' + (ev.message || 'Script error') + (ev.filename ? ' @' + String(ev.filename).split('/').pop() + ':' + (ev.lineno || 0) : ''));
      });
      w.addEventListener('unhandledrejection', function (ev) {
        var r = ev.reason;
        noteError('[作品内] Unhandled rejection: ' + ((r && (r.message || r)) || 'unknown'));
      });
    } catch (e) { /* cross-origin */ }
  }

  /* ---------- tiny IDB helper ---------- */
  var dbp = null;
  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('galbox', 1);
        r.onupgradeneeded = function () {
          if (!r.result.objectStoreNames.contains('games')) r.result.createObjectStore('games', { keyPath: 'id' });
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function reqP(req) { return new Promise(function (res, rej) { req.onsuccess = function () { res(req.result); }; req.onerror = function () { rej(req.error); }; }); }
  async function dbGet(gid) {
    var db = await openDB();
    var tx = db.transaction('games', 'readonly');
    return (await reqP(tx.objectStore('games').get(gid))) || null;
  }
  async function dbPatch(gid, fn) {
    try {
      if (typeof indexedDB === 'undefined') return;
      var db = await openDB();
      await new Promise(function (res, rej) {
        var tx = db.transaction('games', 'readwrite');
        var store = tx.objectStore('games');
        var rq = store.get(gid);
        rq.onsuccess = function () {
          var g = rq.result;
          if (g) { fn(g); store.put(g); }
        };
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error); };
        tx.onabort = function () { rej(tx.error); };
      });
    } catch (e) { /* ignore */ }
  }

  /* ---------- playtime + activity log ---------- */
  var lastFlush = 0;
  function startClock() {
    if (startedAt) return;
    startedAt = Date.now();
    lastFlush = Date.now();
  }
  function flushTime() {
    if (!startedAt || !id) return;
    var now = Date.now();
    var delta = now - lastFlush;
    lastFlush = now;
    if (delta > 500 && delta < 3600000) {
      dbPatch(id, function (g) {
        g.playtime = (g.playtime || 0) + delta;
        var k = todayKey();
        if (!g.daily) g.daily = {};
        g.daily[k] = (g.daily[k] || 0) + delta;
      });
    }
  }
  setInterval(function () { if (document.visibilityState === 'visible') flushTime(); }, 10000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushTime();
    else lastFlush = Date.now();
  });
  window.addEventListener('pagehide', function () { flushTime(); });

  /* ---------- exit / reload ---------- */
  function exitGame() {
    closeMenu();
    flushTime();
    // 用 replace 回游戏库：不把播放器留在返回栈里，并固定落到「库」标签页
    location.replace(BASE + 'index.html#library');
  }
  function reloadGame() {
    loaded = false;
    errors.length = 0;
    loadStart = Date.now();
    fab.classList.add('off');
    closeMenu();
    toast('正在重新载入作品…', 900);
    loading.classList.remove('hide', 'error');
    loadChip.textContent = '正在重新载入';
    loadTitle.textContent = '正在重新载入…';
    loadSub.textContent = '重新读取作品资源';
    startSlowTimer();
    frame.src = frame.src;
  }
  $('#loadBack').addEventListener('click', function () {
    flushTime();
    location.replace(BASE + 'index.html#library');
  });

  /* ---------- loading state ---------- */
  var slowTimer = null;
  function startSlowTimer(msg) {
    clearTimeout(slowTimer);
    slowTimer = setTimeout(function () {
      if (!loaded) loadSub.textContent = msg || '首次加载较慢，请稍候…（大体积作品需要读取与解压资源）';
    }, 8000);
  }
  function onReady() {
    if (loaded) return;
    loaded = true;
    loadMs = Date.now() - loadStart;
    clearTimeout(slowTimer);
    loading.classList.add('hide');
    startClock();
    watchFrame();
    frameFadeIn();
    syncHud();
    applyPresetToFrame();
    if (!prefGet('galbox.play.fabSeen', false)) {
      prefSet('galbox.play.fabSeen', true);
      fab.classList.add('nudge');
      setTimeout(function () { fab.classList.remove('nudge'); }, 2600);
    }
    syncWakeLock();
  }
  function frameFadeIn() {
    fab.classList.remove('off');
  }
  function applyPresetToFrame() {
    // 把当前偏好同步给支持 GalBox 控制协议的作品（内置示例会读取设置并回执状态）
    try { frame.contentWindow.postMessage({ type: 'galbox-settings', settings: { translate: SET.translate, external: SET.external } }, location.origin); } catch (e) { /* ignore */ }
  }
  function fail(msg) {
    loaded = false;
    clearTimeout(slowTimer);
    fab.classList.add('off');
    hud.classList.add('hidden');
    loading.classList.remove('hide');
    loading.classList.add('error');
    loadChip.textContent = '启动失败';
    loadTitle.textContent = '无法开始游玩';
    loadSub.textContent = msg;
  }
  frame.addEventListener('load', function () {
    if (!isFlash && !isWasm) onReady();
  });

  /* ---------- wake lock ---------- */
  var wakeLock = null;
  async function syncWakeLock() {
    try {
      if (SET.wake && loaded && document.visibilityState === 'visible' && 'wakeLock' in navigator) {
        if (!wakeLock) {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', function () { wakeLock = null; });
        }
      } else if (wakeLock) {
        try { await wakeLock.release(); } catch (e) { /* ignore */ }
        wakeLock = null;
      }
    } catch (e) { wakeLock = null; }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncWakeLock();
    else if (wakeLock) { try { wakeLock.release(); } catch (e) { /* ignore */ } wakeLock = null; }
  });

  /* ---------- menu panels ---------- */
  var currentPanel = null;
  var currentSub = null;
  var subParent = 'main';

  fab.classList.add('off');
  function openMenu(panel) {
    if (!loaded) return;
    haptic(8);
    showPanel(panel || 'main');
  }
  function closeMenu() {
    layer.classList.remove('open');
    layer.setAttribute('aria-hidden', 'true');
    currentPanel = null;
    if (loaded) fab.classList.remove('off');
  }
  function showPanel(name) {
    currentPanel = name;
    Object.keys(panels).forEach(function (k) { panels[k].classList.toggle('hidden', k !== name); });
    layer.classList.add('open');
    layer.setAttribute('aria-hidden', 'false');
    fab.classList.add('off');
    if (name === 'main') { updateMoreValues(); updateTileStates(); syncSwitches(); }
    if (name === 'more') updateMoreValues();
  }
  backdrop.addEventListener('click', function () { haptic(6); closeMenu(); });
  $('#tapzone').addEventListener('click', function () { if (SET.tapMenu && loaded) openMenu('main'); });

  var fabLast = 0;
  fab.addEventListener('click', function () {
    if (!loaded) return;
    var now = Date.now();
    if (now - fabLast < 330) { fabLast = 0; reloadGame(); return; }
    fabLast = now;
    openMenu('main');
  });

  function updateMoreValues() {
    var vt = $('#valTranslate'), ve = $('#valExternal');
    if (vt) vt.textContent = SET.translate ? '已开启' : '已关闭';
    if (ve) ve.textContent = SET.external ? '已开启' : '已关闭';
    syncSwitches();
  }
  function syncSwitches() {
    var sws = document.querySelectorAll('.switch[data-set]');
    for (var i = 0; i < sws.length; i++) {
      var k = sws[i].dataset.set;
      if (k in SET) sws[i].setAttribute('aria-checked', SET[k] ? 'true' : 'false');
    }
  }
  function toggleSet(key) {
    if (!(key in SET)) return;
    SET[key] = !SET[key];
    saveSet(key);
    haptic(8);
    syncSwitches();
    updateMoreValues();
    if (key === 'hud') syncHud();
    if (key === 'wake') syncWakeLock();
    if (key === 'translate' || key === 'external') applyPresetToFrame();
  }

  /* ---------- 8 宫格控制（postMessage 协议：内置示例已支持，其余引擎渐进接入） ---------- */
  var ackWaiters = {};
  var ACT_LABEL = { save: '存档', load: '读档', rewind: '后退', skip: '快进', history: '历史对话', auto: '自动播放', mouse: '鼠标', gmenu: '菜单' };
  function setTile(act, on) {
    var el = document.querySelector('.tile[data-act="' + act + '"]');
    if (el) el.classList.toggle('on', !!on);
  }
  function updateTileStates() {
    /* 占位：状态由 galbox-state 消息驱动；切回主面板时不清空 */
  }
  function runControl(act) {
    if (!loaded) { toast('作品还在加载中，请稍候'); return; }
    var label = ACT_LABEL[act] || act;
    var token = act + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    var settled = false;
    ackWaiters[token] = {
      act: act,
      done: function (ack) {
        settled = true;
        if (ack && ack.ok === false) { toast(ack.message || ('「' + label + '」操作没有成功')); return; }
        if (ack && ack.message) toast(ack.message);
        // 历史对话 / 菜单等会把界面还给作品自身，自动收起面板避免遮挡
        if (ack && ack.ok && (act === 'history' || act === 'gmenu')) closeMenu();
      }
    };
    try {
      frame.contentWindow.postMessage({ type: 'galbox-control', action: act, token: token }, location.origin);
    } catch (e) {
      delete ackWaiters[token];
      settled = true;
      toast('无法向作品发送「' + label + '」指令');
      return;
    }
    setTimeout(function () {
      if (!ackWaiters[token]) return;
      delete ackWaiters[token];
      if (settled) return;
      var eng = game && (game.engineName || (L.engineInfo(game.engine) || {}).name) || '当前引擎';
      toast('「' + eng + '」暂未接入「' + label + '」快捷控制，请在作品内操作', 2200);
    }, 450);
  }

  /* ---------- 二级页面 ---------- */
  function swRow(key, label, small) {
    return '<div class="set-row"><div class="lab">' + label + '<small>' + small + '</small></div>' +
      '<button class="switch" role="switch" data-set="' + key + '" aria-checked="' + (SET[key] ? 'true' : 'false') + '" aria-label="' + label + '"><i></i></button></div>';
  }
  function openSub(kind, parent) {
    currentSub = kind;
    subParent = parent || 'main';
    renderSub(kind);
    showPanel('sub');
  }
  function openSubBack() {
    var p = subParent;
    currentSub = null;
    showPanel(p === 'more' ? 'more' : 'main');
  }

  function guideKey() { return 'galbox.guide.v1.' + (id || 'demo'); }
  function guideGet() { try { return localStorage.getItem(guideKey()) || ''; } catch (e) { return ''; } }
  function guideSet(v) { try { localStorage.setItem(guideKey(), v); } catch (e) { /* ignore */ } }

  function reportText() {
    var g = game || {};
    var lines = [];
    lines.push('GalBox 播放器 v' + PLAYER_VERSION);
    lines.push('作品：' + (g.title || '未知') + '  引擎：' + (g.engineName || g.engine || '未知') + ' (' + (g.engine || '?') + ')');
    lines.push('时间：' + new Date().toString());
    lines.push('地址：' + location.href);
    lines.push('环境：' + navigator.userAgent);
    lines.push('跨源隔离：' + (window.crossOriginIsolated ? '是' : '否') + '  加载耗时：' + loadMs + ' ms');
    lines.push('错误记录：' + errors.length + ' 条');
    return lines.join('\n');
  }

  function renderSub(kind) {
    if (kind === 'display') {
      subTitle.textContent = '画面设置';
      subBody.innerHTML =
        '<div class="set-card">' +
          '<div class="set-row"><div class="lab">显示比例<small>适应：铺满可用区域；16:9 / 4:3：按比例居中留黑边</small></div>' +
            '<div class="seg">' +
              '<button data-fit="fit" class="' + (SET.fit === 'fit' ? 'on' : '') + '">适应</button>' +
              '<button data-fit="169" class="' + (SET.fit === '169' ? 'on' : '') + '">16:9</button>' +
              '<button data-fit="43" class="' + (SET.fit === '43' ? 'on' : '') + '">4:3</button>' +
            '</div></div>' +
          '<div class="set-row"><div class="lab">画面亮度</div><div class="set-row" style="flex:1;min-height:0;gap:8px"><input id="setBright" type="range" min="70" max="130" step="5" value="' + SET.bright + '"><b id="setBrightVal" style="width:42px;text-align:right;font-size:12.5px;color:rgba(255,255,255,.8)">' + SET.bright + '%</b></div></div>' +
          swRow('wake', '保持屏幕常亮', '阅读时不自动熄屏（需要浏览器支持 Wake Lock，iOS Safari 16.4+）') +
        '</div>' +
        '<p class="sub-note">画面设置只影响本机显示，不会改动作品文件与存档。</p>';
      var br = $('#setBright');
      if (br) br.addEventListener('input', function () {
        SET.bright = parseInt(br.value, 10) || 100;
        saveSet('bright');
        applyDisplay();
        var v = $('#setBrightVal');
        if (v) v.textContent = SET.bright + '%';
      });
    } else if (kind === 'control') {
      subTitle.textContent = '操控设置';
      subBody.innerHTML =
        '<div class="set-card">' +
          swRow('tapMenu', '点击屏幕顶部唤出菜单', '关闭后只能用右侧悬浮把手打开菜单，避免误触') +
          swRow('haptic', '震动反馈', '支持的设备上点击菜单按钮时轻微震动') +
        '</div>' +
        '<p class="sub-note">双击右侧悬浮把手可重新载入作品。「存档 / 读档 / 后退 / 快进 / 历史对话 / 自动播放 / 鼠标 / 菜单」按钮需要作品支持 GalBox 控制协议：内置示例已支持，其余引擎会提示“暂未接入”，可在作品内操作。</p>';
    } else if (kind === 'translate') {
      subTitle.textContent = '翻译设置';
      subBody.innerHTML =
        '<div class="set-card">' +
          swRow('translate', '自动翻译对话（预览）', '开启后会记住本机偏好；离线翻译服务将在后续版本接入') +
        '</div>' +
        '<p class="sub-note">当前版本暂未内置离线翻译引擎，开关状态会被记住，方便后续接入后直接生效。</p>';
    } else if (kind === 'external') {
      subTitle.textContent = '外置对话框';
      subBody.innerHTML =
        '<div class="set-card">' +
          swRow('external', '启用外置对话框', '把对话框独立到面板外显示，需要作品 / 引擎支持') +
        '</div>' +
        '<p class="sub-note">当前仅保存开关偏好；支持外置对话框的引擎会在后续适配中接入。</p>';
    } else if (kind === 'guide') {
      subTitle.textContent = '攻略';
      subBody.innerHTML =
        '<textarea id="guideText" class="guide-area" placeholder="粘贴或输入本作攻略、路线、密码提示……内容只保存在这台设备的浏览器里。"></textarea>' +
        '<div class="sub-actions"><button class="sub-btn" data-act="clear-guide">清空</button><button class="sub-btn pink" data-act="save-guide">保存攻略</button></div>' +
        '<p class="sub-note">攻略按作品分别保存，下次进入游戏时点面板右上角的书本图标即可查看。</p>';
      var gt = $('#guideText');
      gt.value = guideGet();
      gt.addEventListener('input', debounce(function () { guideSet(gt.value); }, 450));
    } else if (kind === 'report') {
      subTitle.textContent = '错误报告';
      var items = errors.map(function (it) { return '<div class="report-item">[' + it.t + '] ' + esc(it.msg) + '</div>'; }).join('');
      subBody.innerHTML =
        '<pre class="report-box" id="reportText">' + esc(reportText()) + '</pre>' +
        '<div class="report-list" id="reportList">' + (items || '<div class="report-empty">本次运行没有捕获到脚本错误。</div>') + '</div>' +
        '<div class="sub-actions"><button class="sub-btn" data-act="copy-report">复制报告</button><button class="sub-btn pink" data-act="reload">重新载入作品</button></div>' +
        '<p class="sub-note">错误报告只保存在本页内存里，点击“复制报告”后可发送给开发者排查问题。</p>';
    }
  }

  function copyReportText() {
    var base = reportText();
    var detail = errors.map(function (it) { return '[' + it.t + '] ' + it.msg; }).join('\n');
    return base + '\n' + (detail ? '\n--- 错误明细 ---\n' + detail : '');
  }
  function doCopy(text, done) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        ta.remove(); done(ok);
      } catch (e) { done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else fallback();
  }

  /* ---------- 截图（Canvas 作品可直接截取；非 Canvas 作品给出说明） ---------- */
  function stamp() { var d = new Date(); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()); }
  async function takeShot() {
    closeMenu();
    shotFlash.classList.remove('go'); void shotFlash.offsetWidth; shotFlash.classList.add('go');
    await new Promise(function (r) { setTimeout(r, 140); });
    var dataUrl = null;
    try {
      var doc = frame.contentDocument;
      if (doc) {
        var canvases = Array.prototype.slice.call(doc.querySelectorAll('canvas'));
        canvases.sort(function (a, b) { return (b.width * b.height) - (a.width * a.height); });
        for (var i = 0; i < canvases.length; i++) {
          try {
            if (!canvases[i].width || !canvases[i].height) continue;
            var u = canvases[i].toDataURL('image/png');
            if (u && u.length > 1500) { dataUrl = u; break; }
          } catch (e) { /* tainted */ }
        }
      }
    } catch (e) { /* cross-origin */ }
    if (dataUrl) {
      try {
        var a = document.createElement('a');
        var name = ((game && game.title) || 'galbox').replace(/[\\/:*?"<>|]/g, '_');
        a.href = dataUrl; a.download = name + '_' + stamp() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        toast('已截图，正在保存为 PNG…', 1800);
      } catch (e) { toast('截图保存失败'); }
    } else {
      toast('当前画面不是 Canvas 渲染，无法自动截图（DOM / Flash 画面请用系统截屏）', 2400);
    }
  }

  /* ---------- 性能 HUD ---------- */
  var hudRaf = 0, hudFrames = 0, hudLastTs = 0, hudRunning = false;
  function tickHud(ts) {
    if (!SET.hud || !loaded) { hudRunning = false; return; }
    hudRunning = true;
    if (!hudLastTs) hudLastTs = ts;
    hudFrames++;
    if (ts - hudLastTs >= 500) {
      var fps = Math.round((hudFrames * 1000) / (ts - hudLastTs));
      hudFrames = 0; hudLastTs = ts;
      var el = Math.max(0, Math.floor((Date.now() - (startedAt || Date.now())) / 1000));
      var f = $('#hudFps'), tm = $('#hudTime'), mm = $('#hudMem');
      if (f) f.textContent = fps + ' FPS';
      if (tm) tm.textContent = pad2(Math.floor(el / 60)) + ':' + pad2(el % 60);
      if (mm) {
        var mem = '';
        try { if (performance.memory && performance.memory.usedJSHeapSize) mem = Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB'; } catch (e) { /* ignore */ }
        mm.textContent = mem;
      }
    }
    hudRaf = requestAnimationFrame(tickHud);
  }
  function syncHud() {
    if (SET.hud && loaded) {
      hud.classList.remove('hidden');
      if (!hudRunning) { hudLastTs = 0; hudFrames = 0; hudRaf = requestAnimationFrame(tickHud); }
    } else {
      hud.classList.add('hidden');
      if (hudRunning) { cancelAnimationFrame(hudRaf); hudRunning = false; }
    }
    syncSwitches();
  }

  /* ---------- click delegation ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act],[data-set],[data-fit]') : null;
    if (!el) return;
    if (el.dataset.set) { toggleSet(el.dataset.set); return; }
    if (el.dataset.fit) {
      haptic(8);
      SET.fit = el.dataset.fit;
      saveSet('fit');
      applyDisplay();
      renderSub('display');
      return;
    }
    var act = el.dataset.act;
    if (!act) return;
    if (act === 'close') { haptic(6); closeMenu(); return; }
    if (act === 'more') { haptic(8); showPanel('more'); return; }
    if (act === 'back-main') { haptic(8); showPanel('main'); return; }
    if (act === 'sub') { haptic(8); openSub(el.dataset.sub, 'more'); return; }
    if (act === 'sub-back') { haptic(8); openSubBack(); return; }
    if (act === 'guide') { haptic(8); openSub('guide', 'main'); return; }
    if (act === 'report') { haptic(8); openSub('report', 'main'); return; }
    if (act === 'shot') { takeShot(); return; }
    if (act === 'exit') { haptic(10); exitGame(); return; }
    if (act === 'reload') { haptic(8); reloadGame(); return; }
    if (act === 'copy-report') {
      doCopy(copyReportText(), function (ok) { toast(ok ? '已复制错误报告' : '复制失败，请手动长按选择文本'); });
      return;
    }
    if (act === 'save-guide') {
      var gt = $('#guideText');
      if (gt) guideSet(gt.value);
      toast('攻略已保存到本机');
      return;
    }
    if (act === 'clear-guide') {
      var gt2 = $('#guideText');
      if (gt2) { gt2.value = ''; guideSet(''); toast('已清空本机攻略'); }
      return;
    }
    if (ACT_LABEL[act]) { haptic(8); runControl(act); return; }
  });

  /* ---------- messages from game / flash runner ---------- */
  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    var d = ev.data;
    if (d.type === 'galbox-flash-ready' || d.type === 'galbox-wasm-ready') { onReady(); }
    else if (d.type === 'galbox-flash-error') { fail(d.message || 'Flash 作品启动失败'); }
    else if (d.type === 'galbox-wasm-error') { fail(d.message || '作品启动失败'); }
    else if (d.type === 'galbox-wasm-status') { if (d.text && !loaded && !loading.classList.contains('error')) loadSub.textContent = d.text; }
    else if (d.type === 'galbox-control-ack') {
      var w = ackWaiters[d.token];
      if (w && w.act === d.action) { delete ackWaiters[d.token]; w.done(d); }
    } else if (d.type === 'galbox-state') {
      setTile('auto', !!d.auto);
      setTile('skip', !!d.skip);
    }
  });

  var TIPS = {
    flash: '首次启动会加载内置 Ruffle（WASM，约 15 MB），之后离线可用；AS1/AS2 兼容良好，AS3 仅部分支持。',
    unityweb: 'Unity WebGL 作品首次加载需要编译 WASM，大体积作品可能要等几十秒，请保持前台。',
    godotweb: 'Godot Web 作品依赖 WASM 与 .pck 数据包，首次加载较慢；已开启跨源隔离支持多线程导出。',
    rpgmv: 'RPG Maker MV 作品的存档写在浏览器 IndexedDB 里，不会随页面刷新丢失。',
    rpgmz: 'RPG Maker MZ 作品的存档写在浏览器 IndexedDB 里，不会随页面刷新丢失。',
    renpyweb: 'Ren\'Py 官方 Web 导出包首次加载要下载并实例化 WASM（通常 20–40 MB），大作品请保持前台多等一会儿；存档保存在浏览器里。',
    monogatari: 'Monogatari 作品会直接读取本地脚本与素材，首次进入稍等即可；存档保存在浏览器 localStorage 里。',
    webgal: 'WebGAL 作品首次进入会加载引擎脚本与素材，请保持前台稍候。',
    reallive: 'RealLive 作品由内置 rlvm（WASM）运行：首次启动要联网加载约 5 MB 引擎，需要完整的 Gameexe.ini + Seen.txt 作品目录；不兼容的作品可能停在加载页，重新打开应用即可；存档保存在浏览器里。',
    nscript: 'NScripter 作品由内置 ONScripter（WASM）运行：首次启动要联网加载约 5 MB 引擎，脚本编码（GBK / Shift-JIS）会自动识别；存档保存在浏览器里。',
    vnds: 'VNDS 作品由内置 VNDS-LOVE（LÖVE WASM）运行：触屏用方向键 + 确定选择，首次启动要联网加载约 5 MB 引擎。',
    krkr: 'KRKR 作品由内置 Kirikiroid2（WebAssembly）运行：首次启动要联网加载约 30 MB 内核；需完整的 .xp3 作品（data.xp3 等），商业化插件有重实现但不是 100% 兼容。',
    siglus: 'SiglusEngine 作品由内置 siglus_rs（WASM）运行：首次启动要联网加载约 16 MB 内核；需要完整的 Scene*.pck + Gameexe 作品目录，兼容性仍在完善。',
    renpy: 'Ren\'Py 作品由官方 Web 运行时（WASM）直接运行：首次启动要联网加载约 20 MB 内核；已做按需分块读取与音频 / 纹理内存回收，iPhone 上也能长时间游玩；Live2D 与部分视频特性不支持。',
    prototype: 'LUCA System 作品由内置 LUCA 运行时（WASM）运行：按需读取 .PAK 区段，内存占用低；需要含 files/SCRIPT.PAK 的完整作品目录。',
  };

  /* ---------- boot ---------- */
  if (!id) {
    fail('缺少作品参数，请从展示柜重新进入。');
  } else {
    (async function () {
      try {
        var g = await dbGet(id);
        if (!g) { fail('找不到这部作品，它可能已经被移除了。'); return; }
        game = g;
        var info = L.engineInfo(g.engine);
        var engName = g.engineName || info.name;
        document.title = (g.title || '游玩中') + ' · GALBOX';
        barName.textContent = g.title || '游玩中';
        barEngine.textContent = engName;
        loadChip.textContent = engName;
        loadTitle.textContent = '正在启动「' + (g.title || '作品') + '」';
        loadTip.textContent = TIPS[g.engine] || '作品文件只保存在本机，运行过程不会上传任何数据。';
        loadStart = Date.now();

        var src;
        if (g.directPath) src = new URL(g.directPath, location.href).href;
        else src = BASE + 'vg/' + encodeURIComponent(id) + '/' + L.encodePath(g.entry || 'index.html');

        dbPatch(id, function (x) {
          x.lastPlayed = Date.now();
          var k = todayKey();
          if (!x.sessionsByDay) x.sessionsByDay = {};
          x.sessionsByDay[k] = (x.sessionsByDay[k] || 0) + 1;
        });

        // 旧版本导入的作品没有 g.wasm 字段：按引擎（及入口文件特征）现算一次
        var wasmRun = g.wasm || L.wasmRuntimeFor(g.engine, [g.entry || '']);
        if (g.engine === 'flash') {
          isFlash = true;
          loadSub.textContent = '正在准备 Flash 运行器（Ruffle）';
          startSlowTimer('Flash 运行器首次加载较慢（约 15 MB WASM），请稍候…');
          frame.src = BASE + 'runner-flash.html?swf=' + encodeURIComponent(src);
        } else if (wasmRun) {
          isWasm = true;
          loadSub.textContent = '正在准备内置 WASM 引擎与作品文件' + (g.size ? ' · 约 ' + fmtBytes(g.size) : '');
          startSlowTimer('WASM 引擎首次启动要加载约 5 MB 内核，大作品还需要读取全部文件，请保持前台稍候…');
          frame.src = BASE + 'runner-wasm.html?engine=' + encodeURIComponent(wasmRun) + '&id=' + encodeURIComponent(g.id);
        } else {
          var heavy = !!L.engineProfile(g.engine).heavy;
          var sizeTxt = g.size ? ' · 约 ' + fmtBytes(g.size) : '';
          loadSub.textContent = heavy ? '正在加载 WASM 运行时' + sizeTxt + '，请保持前台' : '正在读取作品资源' + sizeTxt;
          startSlowTimer(heavy ? 'WASM 作品首次加载较慢，请再等一会儿…' : '首次加载较慢，请稍候…（大体积作品需要读取与解压资源）');
          frame.src = src;
        }
      } catch (e) {
        console.error(e);
        fail('启动失败：' + ((e && e.message) || e));
      }
    })();
  }
})();
