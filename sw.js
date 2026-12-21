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
var SHELL = 'galbox-shell-v4';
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

/* 解析 Range 头（单段）：返回 {start, end} 或 {invalid:true} */
function parseRange(header, total) {
  var m = /bytes=(\d*)-(\d*)/.exec(header);
  if (!m) return null;
  var start, end;
  if (m[1] === '' && m[2] !== '') {
    var suffix = parseInt(m[2], 10);
    if (!isFinite(suffix)) return { invalid: true };
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = m[1] === '' ? 0 : parseInt(m[1], 10);
    end = m[2] === '' ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
  }
  if (isNaN(start) || isNaN(end) || start > end || start >= total) return { invalid: true };
  return { start: start, end: end };
}

/* 只从缓存响应的流里取出 [start, start+length) 这一段，读完立刻取消读取。
   以前 Range 请求要 await res.blob() 把整文件读进内存再 slice：拖音频/视频进度条、引擎分段读大文件时内存翻倍；
   现在只搬运需要的字节，峰值内存 ≈ 一个读取分片（通常 64 KB 级）。 */
function sliceBody(res, start, length) {
  if (!res.body) return null;
  var reader = res.body.getReader();
  var offset = 0, remaining = length;
  return new ReadableStream({
    pull: async function (controller) {
      try {
        // 一次 pull 里循环读取：跳过 start 之前的分片，直到攒够本次要输出的数据（或读完）
        while (remaining > 0) {
          var r = await reader.read();
          if (r.done) break;
          var chunk = r.value;
          var chunkStart = offset;
          offset += chunk.byteLength;
          if (offset <= start) continue;                 // 还在起点之前：丢弃
          var from = Math.max(0, start - chunkStart);
          var take = Math.min(chunk.byteLength - from, remaining);
          if (take > 0) {
            controller.enqueue(chunk.subarray(from, from + take));
            remaining -= take;
            if (remaining <= 0) {
              reader.cancel().catch(function () {});
              break;
            }
            // 只输出一个分片就返回，让消费者按自己的节奏拉取；下一轮 pull 继续
            return;
          }
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
    cancel: function (reason) { reader.cancel(reason).catch(function () {}); }
  });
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
  var lenHeader = res.headers.get('Content-Length');
  var total = lenHeader ? parseInt(lenHeader, 10) : NaN;
  if (!isFinite(total) || total < 0) total = NaN;

  if (!range) {
    // 没有 Range 的普通请求：直接把缓存响应的 body 流式透传，不再 await res.blob() 整文件读进内存
    if (req.method === 'HEAD') {
      if (!isFinite(total)) { try { total = (await res.blob()).size; } catch (e) { total = 0; } }
      return isolated(new Response(null, {
        status: 200,
        headers: { 'Content-Type': type, 'Content-Length': String(total), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
      }));
    }
    return isolated(new Response(res.body, {
      status: 200,
      headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }
    }));
  }

  // 旧版本导入的作品缓存没有 Content-Length：退回整块读取（只影响升级前导入的作品）
  if (!isFinite(total)) {
    var blob = await res.blob();
    total = blob.size;
    var pr0 = parseRange(range, total);
    if (!pr0 || pr0.invalid) {
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total, 'Accept-Ranges': 'bytes' } });
    }
    var slice = blob.slice(pr0.start, pr0.end + 1, type);
    return isolated(new Response(req.method === 'HEAD' ? null : slice, {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': type,
        'Content-Length': String(pr0.end - pr0.start + 1),
        'Content-Range': 'bytes ' + pr0.start + '-' + pr0.end + '/' + total,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
    }));
  }

  var pr = parseRange(range, total);
  if (pr && pr.invalid) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total, 'Accept-Ranges': 'bytes' } });
  }
  if (!pr) {
    // 无法解析的 Range：按整文件流式返回
    if (req.method === 'HEAD') {
      return isolated(new Response(null, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(total), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' } }));
    }
    return isolated(new Response(res.body, { status: 200, headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' } }));
  }

  var length = pr.end - pr.start + 1;
  var body = null;
  if (req.method !== 'HEAD') {
    body = sliceBody(res, pr.start, length);
    // 极少数环境缓存响应没有可读流：退回 Blob 切片
    if (!body) {
      body = (await res.blob()).slice(pr.start, pr.end + 1, type);
    }
  }
  return isolated(new Response(body, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type,
      'Content-Length': String(length),
      'Content-Range': 'bytes ' + pr.start + '-' + pr.end + '/' + total,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    }
  }));
}
