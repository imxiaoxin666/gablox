/* GalBox · WASM 引擎运行器（NScripter / RealLive / VNDS）
   把作品文件从缓存仓库（/vg/<id>/）取出后交给内置 WASM 内核：
   - NScripter → OnscripterYuri（GBK / Shift-JIS 自动识别），Ponscripter（UTF-8 脚本）作为变体
   - RealLive  → rlvm
   - VNDS      → VNDS-LOVE（LÖVE WASM）
   运行器页面（vendor/engines/<name>/xxx.html）通过 postMessage 上报 status / booting / running / error，
   这里转成 galbox-wasm-status / galbox-wasm-ready / galbox-wasm-error 发给 play.js。 */
(function () {
  'use strict';

  var BASE = new URL('./', location.href).pathname;
  var qs = new URLSearchParams(location.search);
  var kind = qs.get('engine') || '';
  var id = qs.get('id') || '';
  /* 原生壳（iOS 本地服务）模式：作品文件不在 Cache Storage，改由本地服务提供清单与文件地址 */
  var NATIVE = qs.get('native') === '1';
  var NATIVE_BASE = qs.get('base') || '';
  var NATIVE_FILES = qs.get('files') || '';
  var NATIVE_TITLE = qs.get('title') || '';
  var FILES_CACHE = 'galbox-files-v1';
  var DB_NAME = 'galbox', STORE = 'games';

  var RT = {
    rlvm: { html: 'vendor/engines/rlvm/rlvm.html', fn: 'RLVMInstallAndBoot', src: 'rlvm-runtime', label: 'rlvm', mode: 'files', heavy: true },
    ons: { html: 'vendor/engines/ons/ons.html', fn: 'ONSInstallAndBoot', src: 'onscripter-runtime', label: 'ONScripter', mode: 'files', heavy: true },
    pons: { html: 'vendor/engines/pons/pons.html', fn: 'PonsInstallAndBoot', src: 'ponscripter-runtime', label: 'Ponscripter', mode: 'files', heavy: true },
    vnds: { html: 'vendor/engines/vnds/vnds.html', fn: 'VNDSInstallAndBoot', src: 'vnds-runtime', label: 'VNDS-LOVE', mode: 'entries', needsLove: true, heavy: false },
    krkr: { html: 'vendor/engines/kirikiri/nojspi/index.html', fn: 'KrKrInstallAndBoot', src: 'kirikiri-runtime', label: 'Kirikiroid2', mode: 'files', heavy: true },
    siglus: { html: 'vendor/engines/siglus/noberu.html', fn: 'SiglusInstallAndBoot', src: 'siglus-runtime', label: 'siglus_rs', mode: 'files', heavy: true },
    renpy: { html: 'vendor/engines/renpy/renpy.html', fn: 'RenPyInstallAndBoot', src: 'renpy-runtime', label: "Ren'Py", mode: 'files', heavy: true },
    luca: { html: 'vendor/engines/luca/noberu.html', fn: 'LucaInstallAndBoot', src: 'luca-runtime', label: 'LUCA System', mode: 'files', heavy: false },
    onsru: { html: 'vendor/engines/onsru/onscripter-ru.html', fn: 'ONSRUInstallAndBoot', src: 'onscripter-ru-runtime', label: 'onscripter-ru', mode: 'files', heavy: true }
  };
  /* 运行器引擎里带「变体」的：按作品特征选页面（Ren'Py 8 / 7 两套运行时；Umineko → onscripter-ru） */
  var bootState = null;   // { root, entries } 用于 relaunch 重建 iframe
  var rt = RT[kind];
  var frame = document.getElementById('rt');
  var statusEl = document.getElementById('rtStatus');
  var ready = false;
  var failed = false;
  var lastNote = '';

  function send(type, payload) {
    var msg = { type: type };
    if (payload) for (var k in payload) { if (Object.prototype.hasOwnProperty.call(payload, k)) msg[k] = payload[k]; }
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin); } catch (e) { /* ignore */ }
  }
  function setStatus(text, isErr) {
    if (statusEl) {
      statusEl.textContent = text;
      statusEl.classList.toggle('err', !!isErr);
      statusEl.classList.remove('hidden');
    }
    if (text && text !== lastNote) {
      lastNote = text;
      send('galbox-wasm-status', { text: text });
    }
  }
  function hideStatus() { if (statusEl) statusEl.classList.add('hidden'); }
  function fail(message) {
    if (failed) return;
    failed = true;
    setStatus(message, true);
    send('galbox-wasm-error', { message: message });
  }

  function encodeRel(p) {
    return String(p).replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }

  function listNativeFiles() {
    return fetch(NATIVE_FILES, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('读取作品文件清单失败（' + r.status + '）');
      return r.json();
    }).then(function (data) {
      var arr = (data && data.files) || [];
      return arr.map(function (f) { return { url: NATIVE_BASE + encodeRel(f.path), rel: f.path }; });
    });
  }

  function openGameMeta(gameId) {
    if (NATIVE) return Promise.resolve({ id: gameId, title: NATIVE_TITLE });
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onerror = function () { resolve(null); };
        req.onsuccess = function () {
          try {
            var db = req.result;
            var tx = db.transaction(STORE, 'readonly');
            var g = tx.objectStore(STORE).get(gameId);
            g.onsuccess = function () { resolve(g.result || null); };
            g.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        };
      } catch (e) { resolve(null); }
    });
  }

  function listGameFiles(gameId) {
    if (NATIVE) return listNativeFiles();
    return caches.open(FILES_CACHE).then(function (cache) {
      return cache.keys();
    }).then(function (reqs) {
      var prefix = new URL(BASE + 'vg/' + gameId + '/', location.origin).pathname;
      var out = [];
      reqs.forEach(function (req) {
        var u = new URL(req.url);
        if (u.origin !== location.origin) return;
        if (u.pathname.indexOf(prefix) !== 0) return;
        var rel;
        try { rel = u.pathname.slice(prefix.length).split('/').map(decodeURIComponent).join('/'); }
        catch (e) { rel = u.pathname.slice(prefix.length); }
        if (!rel) return;
        out.push({ url: u.href, rel: rel });
      });
      out.sort(function (a, b) { return a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0; });
      return out;
    });
  }

  /* 压缩包或文件夹常常只有一个顶层目录（作品名）；运行时都要求文件位于 /game 根下，这里剥掉它 */
  function stripTop(rels) {
    if (!rels.length) return { top: '', rels: rels.slice() };
    var top = null, single = true;
    for (var i = 0; i < rels.length; i++) {
      var p = rels[i];
      var j = p.indexOf('/');
      if (j <= 0) { single = false; break; }
      var seg = p.slice(0, j);
      if (top === null) top = seg;
      else if (top !== seg) { single = false; break; }
    }
    if (!single || !top) return { top: '', rels: rels.slice() };
    return { top: top, rels: rels.map(function (p) { return p.slice(top.length + 1); }) };
  }

  async function fetchBlob(url) {
    var res = await fetch(url);
    if (!res.ok) throw new Error('读取作品文件失败（' + res.status + '）：' + url);
    return await res.blob();
  }

  async function stageFiles(list, withData) {
    var out = new Array(list.length);
    var done = 0, BATCH = 4;
    for (var i = 0; i < list.length; i += BATCH) {
      var batch = list.slice(i, i + BATCH);
      await Promise.all(batch.map(async function (item, k) {
        var idx = i + k;
        var blob = await fetchBlob(item.url);
        if (withData) out[idx] = { relative: item.rel, blob: blob };
        else {
          var name = item.rel.split('/').pop();
          var f = new File([blob], name, { type: blob.type || '' });
          try { Object.defineProperty(f, 'webkitRelativePath', { value: item.rootPrefix + item.rel, configurable: true }); } catch (e) { /* ignore */ }
          out[idx] = f;
        }
      }));
      done += batch.length;
      if (done < list.length) setStatus('正在准备作品文件 ' + done + ' / ' + list.length + '…');
    }
    return out;
  }

  /* Ren'Py 8 跑 Python 3、Ren'Py 7 跑 Python 2，字节码互不兼容：按 script_version.txt / renpy/__init__.py / bytecode 缓存挑页面 */
  async function renpyPageFor(items, rels) {
    var R8 = 'vendor/engines/renpy/renpy.html', R7 = 'vendor/engines/renpy/renpy7.html';
    async function textOf(i) {
      try { var r = await fetch(items[i].url); if (r.ok) return await r.text(); } catch (e) { /* ignore */ }
      return '';
    }
    var idx = -1;
    for (var i = 0; i < rels.length; i++) { if (/(^|\/)game\/script_version\.txt$/i.test(rels[i])) { idx = i; break; } }
    if (idx >= 0) {
      var parts = (await textOf(idx)).trim().replace(/[()\s]/g, '').split(',').map(Number);
      if (isFinite(parts[0]) && parts[0] > 0) return parts[0] < 8 ? R7 : R8;
    }
    for (var j = 0; j < rels.length; j++) {
      if (!/(^|\/)renpy\/__init__\.py$/i.test(rels[j])) continue;
      var m = /^version_tuple\s*=\s*\((\d+),\s*(\d+),\s*(\d+)/m.exec(await textOf(j));
      if (m) return Number(m[1]) < 8 ? R7 : R8;
    }
    for (var k = 0; k < rels.length; k++) { if (/(^|\/)cache\/bytecode-3\d+\.rpyb$/i.test(rels[k])) return R8; }
    return R7;
  }

  /* 启动（或重新启动）运行器 iframe，并等待其暴露入口函数 */
  async function loadRuntime(page, bust) {
    var loaded = new Promise(function (resolve) { frame.addEventListener('load', resolve, { once: true }); });
    frame.src = BASE + page + (bust ? (page.indexOf('?') >= 0 ? '&' : '?') + '_r=' + Date.now() : '');
    await loaded;
    var win = frame.contentWindow;
    await waitForRuntime(win, rt.fn, !!rt.needsLove);
    return win;
  }

  async function invokeRuntime(win) {
    var root = bootState.root, entries = bootState.entries;
    if (rt.mode === 'entries') {
      var payload = [];
      for (var i = 0; i < entries.length; i++) {
        var buf = await entries[i].blob.arrayBuffer();
        payload.push({ relative: entries[i].relative, data: new Uint8Array(buf) });
      }
      // 交给内核后释放 JS 侧引用，避免整份作品数据在页面里留两份
      for (var j = 0; j < entries.length; j++) entries[j].blob = null;
      win[rt.fn](root, payload);
    } else if (kind === 'ons') {
      win[rt.fn](root, entries, { encoding: 'auto' });
    } else {
      win[rt.fn](root, entries);
    }
  }

  function waitForRuntime(win, fnName, needLove) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now();
      (function poll() {
        if (failed) return reject(new Error('aborted'));
        var ok = false;
        try { ok = typeof win[fnName] === 'function' && (!needLove || typeof win.Love === 'function'); } catch (e) { ok = false; }
        if (ok) return resolve();
        if (Date.now() - t0 > 90000) return reject(new Error('WASM 运行时加载超时：首次运行需要联网下载内核文件（5–30 MB），请检查网络后重试'));
        setTimeout(poll, 120);
      })();
    });
  }

  window.addEventListener('message', function (ev) {
    if (!rt) return;
    var d = ev.data;
    if (!d || d.source !== rt.src) return;
    if (ev.source !== frame.contentWindow) return;
    if (d.type === 'status') {
      setStatus(d.text || '正在载入资源…');
    } else if (d.type === 'booting') {
      setStatus('正在启动 ' + rt.label + ' 引擎…');
    } else if (d.type === 'loaded') {
      if (!ready) setStatus('正在按需读取作品资源…');
    } else if (d.type === 'relaunch') {
      // 内核要求换一个干净的 iframe 重启（Umineko Project 修改设置后）
      if (!bootState || kind !== 'onsru') return;
      ready = false; hideStatus(); setStatus('正在重新启动 ' + rt.label + '…');
      (async function () {
        try { var win = await loadRuntime(rt.page, true); if (!failed) await invokeRuntime(win); }
        catch (e) { fail((e && e.message) || String(e)); }
      })();
    } else if (d.type === 'running') {
      ready = true;
      hideStatus();
      send('galbox-wasm-ready', { engine: rt.label });
    } else if (d.type === 'error') {
      fail(d.message || ('「' + rt.label + '」引擎报错，作品可能不兼容这个内核'));
    } else if (d.type === 'exited') {
      if (failed) return;   // 已经因为具体错误失败，退出事件不再覆盖错误文案
      if (!ready) fail('「' + rt.label + '」在启动阶段退出：作品文件可能不完整、已损坏，或不受这个内核支持');
      else send('galbox-wasm-status', { text: '作品已退出' });
    }
  });

  (async function main() {
    if (!rt) { fail('未知的 WASM 引擎：' + (kind || '(空)')); return; }
    if (!id) { fail('缺少作品参数'); return; }
    if (!NATIVE && (!window.caches || !window.indexedDB)) { fail('当前环境不支持离线存储，无法启动 WASM 引擎'); return; }

    try {
      setStatus('正在读取作品列表…');
      var meta = await openGameMeta(id);
      var files = await listGameFiles(id);
      if (!files.length) { fail('没有找到这部作品的文件，请重新导入'); return; }

      var stripped = stripTop(files.map(function (f) { return f.rel; }));
      var root = String(id).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 40) || 'game';
      if (kind === 'vnds') {
        // VNDS-LOVE 会把 root 当作作品名显示在书架上（默认字体只有拉丁字形），优先用 ASCII 标题
        var t = String((meta && meta.title) || '').replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '_').slice(0, 24);
        if (t) root = t;
      }
      var rels = stripped.rels;
      var items = files.map(function (f, i) { return { url: f.url, rel: rels[i], rootPrefix: root + '/' }; });

      setStatus('正在准备作品文件（' + files.length + ' 个）…');
      var entries = await stageFiles(items, rt.mode === 'entries');
      if (failed) return;

      bootState = { root: root, entries: entries };
      rt.page = rt.html;
      if (kind === 'renpy') {
        setStatus('正在识别 Ren\'Py 版本…');
        // scale=1：按 1x 像素渲染，避免 Retina 屏按 3x 分配画布（显存 / 内存省 4–9 倍）
        rt.page = (await renpyPageFor(items, rels)) + '?scale=1';
      }
      var firstKB = kind === 'renpy' ? '约 20 MB' : (kind === 'krkr' ? '约 30 MB' : (kind === 'siglus' ? '约 16 MB' : '约 5–7 MB'));
      setStatus('正在加载 ' + rt.label + ' 引擎（首次' + firstKB + '）…');
      var win = await loadRuntime(rt.page);
      if (failed) return;

      setStatus('正在启动 ' + rt.label + ' 引擎…');
      await invokeRuntime(win);
    } catch (err) {
      console.error('[runner-wasm]', err);
      fail((err && err.message) || String(err));
    }
  })();
})();
