/* GALBOX · player shell logic v0.2 */
(function () {
  'use strict';

  var L = window.GalLib;
  var BASE = new URL('./', location.href).pathname;
  var id = new URLSearchParams(location.search).get('id');
  var frame = document.getElementById('gameFrame');
  var bar = document.getElementById('bar');
  var loading = document.getElementById('loading');
  var loadTitle = document.getElementById('loadTitle');
  var loadSub = document.getElementById('loadSub');
  var loadChip = document.getElementById('loadChip');
  var loadTip = document.getElementById('loadTip');
  var barName = document.getElementById('barName');
  var barEngine = document.getElementById('barEngine');

  var isFlash = false;
  var loaded = false;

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

  /* ---------- date key for activity log ---------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function goBack() {
    flushTime(true);
    if (history.length > 1) history.back();
    else location.href = BASE + 'index.html';
  }
  document.getElementById('btnBack').addEventListener('click', goBack);
  document.getElementById('loadBack').addEventListener('click', function () { location.href = BASE + 'index.html'; });
  document.getElementById('btnReload').addEventListener('click', function () {
    loaded = false;
    loading.classList.remove('hide', 'error');
    loadChip.textContent = '正在重新载入';
    loadTitle.textContent = '正在重新载入…';
    loadSub.textContent = '重新读取作品资源';
    frame.src = frame.src;
  });

  /* ---------- bar auto hide ---------- */
  var dimTimer = null;
  function showBar() {
    bar.classList.remove('dim');
    clearTimeout(dimTimer);
    dimTimer = setTimeout(function () { bar.classList.add('dim'); }, 2600);
  }
  document.getElementById('tapzone').addEventListener('click', showBar);
  showBar();

  /* ---------- playtime + activity log ---------- */
  var started = false;
  var lastFlush = 0;
  function startClock() {
    if (started) return;
    started = true;
    lastFlush = Date.now();
  }
  function flushTime(sync) {
    if (!started || !id) return;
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

  /* ---------- load ---------- */
  function onReady() {
    if (loaded) return;
    loaded = true;
    loading.classList.add('hide');
    startClock();
  }
  frame.addEventListener('load', function () {
    if (!isFlash) onReady();
  });

  /* 内置 Ruffle 运行器通过 postMessage 报告状态 */
  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    var d = ev.data;
    if (d.type === 'galbox-flash-ready') { onReady(); }
    else if (d.type === 'galbox-flash-error') { fail(d.message || 'Flash 作品启动失败'); }
  });

  var slowTimer = null;
  function startSlowTimer(msg) {
    clearTimeout(slowTimer);
    slowTimer = setTimeout(function () {
      if (!loaded) loadSub.textContent = msg || '首次加载较慢，请稍候…（大体积作品需要读取与解压资源）';
    }, 8000);
  }

  function fail(msg) {
    loading.classList.remove('hide');
    loading.classList.add('error');
    loadChip.textContent = '启动失败';
    loadTitle.textContent = '无法开始游玩';
    loadSub.textContent = msg;
  }

  var TIPS = {
    flash: '首次启动会加载内置 Ruffle（WASM，约 15 MB），之后离线可用；AS1/AS2 兼容良好，AS3 仅部分支持。',
    unityweb: 'Unity WebGL 作品首次加载需要编译 WASM，大体积作品可能要等几十秒，请保持前台。',
    godotweb: 'Godot Web 作品依赖 WASM 与 .pck 数据包，首次加载较慢；已开启跨源隔离支持多线程导出。',
    rpgmv: 'RPG Maker MV 作品的存档写在浏览器 IndexedDB 里，不会随页面刷新丢失。',
    rpgmz: 'RPG Maker MZ 作品的存档写在浏览器 IndexedDB 里，不会随页面刷新丢失。'
  };

  if (!id) {
    fail('缺少作品参数，请从展示柜重新进入。');
  } else {
    (async function () {
      try {
        var g = await dbGet(id);
        if (!g) { fail('找不到这部作品，它可能已经被移除了。'); return; }
        var info = L.engineInfo(g.engine);
        var engName = g.engineName || info.name;
        document.title = (g.title || '游玩中') + ' · GALBOX';
        barName.textContent = g.title || '游玩中';
        barEngine.textContent = engName;
        loadChip.textContent = engName;
        loadTitle.textContent = '正在启动「' + (g.title || '作品') + '」';
        loadTip.textContent = TIPS[g.engine] || '作品文件只保存在本机，运行过程不会上传任何数据。';

        var src;
        if (g.directPath) {
          src = new URL(g.directPath, location.href).href;
        } else {
          src = BASE + 'vg/' + encodeURIComponent(id) + '/' + L.encodePath(g.entry || 'index.html');
        }

        dbPatch(id, function (x) {
          x.lastPlayed = Date.now();
          var k = todayKey();
          if (!x.sessionsByDay) x.sessionsByDay = {};
          x.sessionsByDay[k] = (x.sessionsByDay[k] || 0) + 1;
        });

        if (g.engine === 'flash') {
          isFlash = true;
          loadSub.textContent = '正在准备 Flash 运行器（Ruffle）';
          startSlowTimer('Flash 运行器首次加载较慢（约 15 MB WASM），请稍候…');
          frame.src = BASE + 'runner-flash.html?swf=' + encodeURIComponent(src);
        } else {
          var heavy = g.engine === 'unityweb' || g.engine === 'godotweb';
          loadSub.textContent = heavy ? '正在加载 WASM 运行时，请保持前台' : '正在读取作品资源';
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
