import path from 'path';
/* v0.7 · 虚拟文件系统内存 / Range 优化回归：流式切片 206、后缀区间、开放区间、416、HEAD、旧缓存回退、大文件只读需要字节 */
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';
  const results = [];
  const check = (name, cond, detail) => { results.push([name, !!cond, detail]); console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 220) : '')); };

  await api.goto(base + 'index.html', 2200);
  await api.sleep(800);
  // 确保 SW 已接管
  for (let i = 0; i < 30; i++) {
    const ctrl = await api.eval(`!!(navigator.serviceWorker && navigator.serviceWorker.controller)`);
    if (ctrl) break;
    await api.sleep(300);
  }
  const tabOk = await api.eval(`!!document.querySelector('.tab[data-tab="library"]')`);
  if (tabOk) { await api.click('.tab[data-tab="library"]'); await api.sleep(500); }
  await api.click('.act-icon.accent[data-action="open-import"]');
  await api.sleep(350);
  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'tyrano-full.zip')]);
  for (let i = 0; i < 60; i++) {
    const ok = await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).some(x => x.textContent.includes('星灯物语'))`);
    if (ok) break;
    await api.sleep(250);
  }
  await api.sleep(500);

  const out = await api.eval(`(async () => {
    const R = [];
    const add = (name, ok, detail) => R.push([name, !!ok, detail || '']);
    const cache = await caches.open('galbox-files-v1');
    const keys = (await cache.keys()).filter(r => r.url.includes('/vg/'));
    add('imported files in cache', keys.length >= 3, keys.length + ' keys');
    // 找缓存里最大的文件（带 Content-Length 头）
    let target = null, targetLen = 0;
    for (const k of keys) {
      const m = await cache.match(k.url);
      const len = parseInt(m.headers.get('Content-Length') || '0', 10);
      if (len > targetLen) { targetLen = len; target = k.url; }
    }
    add('cached entries carry Content-Length', targetLen > 0, 'largest=' + targetLen + ' ' + (target || '').replace(location.origin, ''));
    const full = new Uint8Array(await (await fetch(target)).arrayBuffer());
    add('full fetch size matches', full.length === targetLen, full.length + '/' + targetLen);

    async function range(header, method) {
      const r = await fetch(target, { method: method || 'GET', headers: { Range: header } });
      const buf = new Uint8Array(await r.arrayBuffer());
      return { status: r.status, cr: r.headers.get('content-range'), cl: r.headers.get('content-length'), buf };
    }
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

    const r1 = await range('bytes=2-9');
    add('range 206 + content-range', r1.status === 206 && r1.cr === 'bytes 2-9/' + full.length && r1.cl === '8', r1.status + ' ' + r1.cr + ' cl=' + r1.cl);
    add('range bytes match', same(r1.buf, full.slice(2, 10)));

    const r2 = await range('bytes=-5');
    add('suffix range 206', r2.status === 206 && r2.cr === 'bytes ' + (full.length - 5) + '-' + (full.length - 1) + '/' + full.length && same(r2.buf, full.slice(full.length - 5)), r2.status + ' ' + r2.cr);

    const r3 = await range('bytes=10-');
    add('open-ended range 206', r3.status === 206 && same(r3.buf, full.slice(10)), r3.status + ' len=' + r3.buf.length);

    const r4 = await range('bytes=99999999-');
    add('unsatisfiable -> 416', r4.status === 416, r4.status + ' ' + r4.cr);

    const h = await fetch(target, { method: 'HEAD' });
    add('HEAD carries length, empty body', h.status === 200 && h.headers.get('content-length') === String(full.length) && (await h.arrayBuffer()).byteLength === 0, h.status + ' cl=' + h.headers.get('content-length'));

    // 旧版本缓存（没有 Content-Length 头）→ 回退路径
    const legacyURL = location.origin + '/vg/__memtest__/legacy.bin';
    await cache.put(legacyURL, new Response(new Uint8Array([0,1,2,3,4,5,6,7,8,9])));
    const lr = await fetch(legacyURL, { headers: { Range: 'bytes=3-5' } });
    const lb = new Uint8Array(await lr.arrayBuffer());
    add('legacy cache (no Content-Length) range fallback', lr.status === 206 && lr.headers.get('content-range') === 'bytes 3-5/10' && same(lb, new Uint8Array([3,4,5])), lr.status + ' ' + lr.headers.get('content-range'));
    await cache.delete(legacyURL);

    // 大文件（40 MB）+ 流式切片：只读取中间 100 字节，并验证内容与首尾
    const BIG = 40 * 1024 * 1024;
    const big = new Uint8Array(BIG);
    for (let i = 0; i < 1024; i++) { big[i] = i & 255; big[BIG - 1 - i] = (255 - (i & 255)); }
    big[20 * 1024 * 1024] = 0xAB; big[20 * 1024 * 1024 + 1] = 0xCD; big[20 * 1024 * 1024 + 2] = 0xEF; big[20 * 1024 * 1024 + 3] = 0x12;
    const bigURL = location.origin + '/vg/__memtest__/big.bin';
    await cache.put(bigURL, new Response(big, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(BIG) } }));
    const t0 = performance.now();
    const br = await fetch(bigURL, { headers: { Range: 'bytes=' + (20 * 1024 * 1024) + '-' + (20 * 1024 * 1024 + 3) } });
    const bb = new Uint8Array(await br.arrayBuffer());
    const dt = Math.round(performance.now() - t0);
    add('big file mid-range 206 via stream slice', br.status === 206 && br.headers.get('content-range') === 'bytes ' + (20 * 1024 * 1024) + '-' + (20 * 1024 * 1024 + 3) + '/' + BIG && same(bb, new Uint8Array([0xAB, 0xCD, 0xEF, 0x12])), br.status + ' ' + br.headers.get('content-range') + ' ' + dt + 'ms');
    const br2 = await fetch(bigURL, { headers: { Range: 'bytes=-3' } });
    const bb2 = new Uint8Array(await br2.arrayBuffer());
    // 大文件尾部：big[BIG-1-i] = 255-(i&255)，i=0..2 → [255,254,253]（此处数组即为尾部 3 字节原样）
    add('big file suffix 206', br2.status === 206 && bb2.length === 3 && bb2[0] === 253 && bb2[1] === 254 && bb2[2] === 255, Array.from(bb2).join(','));
    await cache.delete(bigURL);
    return JSON.stringify(R);
  })()`);
  const rows = JSON.parse(out);
  for (const [name, ok, detail] of rows) check(name, ok, detail);
  const failed = results.filter(r => !r[1]);
  console.log('SUMMARY', results.length - failed.length, '/', results.length, 'passed', failed.length ? ('FAILED: ' + failed.map(f => f[0]).join('; ')) : '');
}
