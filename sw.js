/* GalBox service worker
   - Virtual file system for imported web games:
       files live in Cache Storage under  <BASE>vg/<gameId>/<encoded/relative/path>
   - Offline app shell: same-origin static files (network-first, cache fallback)
   - Cross-origin isolation: every same-origin response carries COOP + COEP,
     so SharedArrayBuffer is available for Unity WebGL / Godot (threads) exports.
*/
'use strict';

var BASE = new URL('./', self.location.href).pathname; // e.g. "/" or "/galbox/"
var CACHE = 'galbox-files-v1';    // imported games: keep name so existing libraries survive updates
var SHELL = 'galbox-shell-v3';
var VG_PREFIX = BASE + 'vg/';
var SHELL_FILES = [
  'index.html', 'app.css', 'app.js', 'lib.js', 'manifest.webmanifest',
  'play.html', 'play.css', 'play.js',
  'runner-flash.html', 'runner-flash.js',
  'runner-wasm.html', 'runner-wasm.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'demo-game/index.html', 'demo-game/style.css', 'demo-game/game.js'
];
/* vendor/ruffle/* is cached on demand by networkFirst (first Flash launch needs network). */

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL).then(function (cache) {
      return Promise.all(SHELL_FILES.map(function (f) {
        var url = new URL(f, self.location.href).href;
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { /* optional asset */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('galbox-shell-') === 0 && k !== SHELL) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.indexOf(VG_PREFIX) === 0) {
    event.respondWith(serveVirtual(req, url));
    return;
  }
  if (url.pathname.indexOf(BASE) === 0) {
    event.respondWith(networkFirst(req));
  }
});

/* ---------- COOP / COEP: enable crossOriginIsolated (SharedArrayBuffer) ---------- */
function isolated(res) {
  if (!res || res.status === 0) return res;
  var headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: headers });
}

/* ---------- offline shell: network first, cache fallback ---------- */
async function networkFirst(req) {
  var cache = await caches.open(SHELL);
  try {
    var fresh = await fetch(req);
    if (fresh && fresh.ok && req.method === 'GET' && fresh.status === 200) {
      cache.put(req, fresh.clone()).catch(function () {});
      return isolated(fresh);
    }
    return isolated(fresh);
  } catch (err) {
    var hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return isolated(hit);
    return new Response('GalBox：当前离线，且这份资源还没有缓存。请联网后再打开一次。', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

/* ---------- virtual file system ---------- */
function guessType(path) {
  var m = /\.([a-z0-9]+)$/i.exec(path);
  var ext = m ? m[1].toLowerCase() : '';
  var map = {
    html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
    js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
    txt: 'text/plain; charset=utf-8', xml: 'application/xml; charset=utf-8',
    svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
    mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
    aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg',
    mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', m4v: 'video/mp4', mov: 'video/quicktime',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
    wasm: 'application/wasm', map: 'application/json', swf: 'application/x-shockwave-flash',
    zip: 'application/zip'
  };
  return map[ext] || 'application/octet-stream';
}

async function serveVirtual(req, url) {
  var cache = await caches.open(CACHE);
  var key = url.origin + url.pathname;
  var res = await cache.match(key);
  if (!res && url.pathname.slice(-1) === '/') res = await cache.match(key + 'index.html');
  if (!res) {
    try { res = await cache.match(key + '/index.html'); } catch (e) { /* ignore */ }
  }
  if (!res) {
    return new Response('GalBox: file not found\n' + url.pathname, {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  var storedType = res.headers.get('Content-Type') || '';
  var type = storedType && storedType !== 'application/octet-stream' ? storedType : guessType(url.pathname);
  var range = req.headers.get('range');

  if (!range) {
    // 没有 Range 的普通请求：直接把缓存响应的 body 流式透传，不再 await res.blob() 整文件读进内存
    // （Unity / Godot 等大体积作品的静态资源与音视频可显著省内存、缩短首字节时间）
    if (req.method === 'HEAD') {
      var headBlob = await res.blob();
      return isolated(new Response(null, {
        status: 200,
        headers: { 'Content-Type': type, 'Content-Length': String(headBlob.size), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
      }));
    }
    return isolated(new Response(res.body, {
      status: 200,
      headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
    }));
  }

  var blob = await res.blob();
  var total = blob.size;

  if (range) {
    var m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      var start, end;
      if (m[1] === '' && m[2] !== '') {
        var suffix = parseInt(m[2], 10);
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = m[1] === '' ? 0 : parseInt(m[1], 10);
        end = m[2] === '' ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
      }
      if (isNaN(start) || isNaN(end) || start > end || start >= total) {
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': 'bytes */' + total, 'Accept-Ranges': 'bytes' }
        });
      }
      var slice = blob.slice(start, end + 1, type);
      return isolated(new Response(req.method === 'HEAD' ? null : slice, {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'Content-Type': type,
          'Content-Length': String(end - start + 1),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store'
        }
      }));
    }
  }

  return isolated(new Response(req.method === 'HEAD' ? null : blob, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    }
  }));
}
