import path from 'path';
/* v0.7 · Ren'Py 原生工程（官方 Web 运行时 8/7 自动选页）启动 + LUCA（PROTOTYPE）/ Umineko（onscripter-ru）识别与错误链路 */
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';
  const results = [];
  const check = (name, cond, detail) => { results.push([name, !!cond, detail]); console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 220) : '')); };

  async function gotoLibrary() {
    await api.goto(base + 'index.html', 2000);
    await api.sleep(700);
    await api.click('.tab[data-tab="library"]');
    await api.sleep(500);
  }
  async function importZip(zip, titlePart) {
    await gotoLibrary();
    await api.click('.act-icon.accent');
    await api.sleep(350);
    await api.click('.import-opt[data-action="pick-zip"]');
    await api.setFiles('#fileZip', [path.join(tmp, zip)]);
    let ok = false;
    for (let i = 0; i < 80; i++) {
      ok = await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).some(x => x.textContent.includes(${JSON.stringify(titlePart)}))`);
      if (ok) break;
      await api.sleep(250);
    }
    await api.sleep(400);
    return ok;
  }
  const stateExpr = `(() => {
    try {
      const loading = document.querySelector('#loading');
      const f = document.querySelector('#gameFrame');
      const d = f && f.contentDocument;
      const rt = d && d.querySelector('#rt');
      const rd = rt && rt.contentDocument;
      const st = d && d.querySelector('#rtStatus');
      return JSON.stringify({
        hidden: loading.classList.contains('hide'),
        error: loading.classList.contains('error') ? (document.querySelector('#loadSub')?.textContent || '').slice(0, 200) : null,
        chip: document.querySelector('#loadChip')?.textContent,
        isolated: window.crossOriginIsolated,
        frameIsolated: f && f.contentWindow ? f.contentWindow.crossOriginIsolated : null,
        rtSrc: rt ? rt.src.replace(location.origin, '') : null,
        rtStatus: st ? st.textContent.slice(0, 160) : null,
        canvases: rd ? Array.from(rd.querySelectorAll('canvas')).map(c => [c.width, c.height]) : null
      });
    } catch (e) { return JSON.stringify({ crash: String(e) }); }
  })()`;

  async function openAndLaunch(titlePart) {
    await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes(${JSON.stringify(titlePart)})).click()`);
    await api.sleep(600);
    const sheet = JSON.parse(await api.eval(`JSON.stringify({ title: document.querySelector('.sheet-title')?.textContent, tags: Array.from(document.querySelectorAll('.sheet-tags .chip')).map(x => x.textContent.trim()) })`));
    await api.click('[data-action="launch"]');
    return sheet;
  }
  async function waitEnd(maxSec) {
    const t0 = Date.now();
    let last = null, blocked = false;
    while (Date.now() - t0 < maxSec * 1000) {
      const res = await Promise.race([api.eval(stateExpr), api.sleep(5000).then(() => 'TIMEOUT')]);
      if (res === 'TIMEOUT') { blocked = true; break; }
      last = JSON.parse(res);
      if (last.hidden || last.error) break;
      await api.sleep(1000);
    }
    return { last, blocked, sec: Math.round((Date.now() - t0) / 1000) };
  }

  await api.goto(base + 'index.html', 2400);

  /* 1) Ren'Py 原生工程（Ren'Py 7 运行时）：真实启动到画面出现 */
  console.log('import renpy:', await importZip('renpy.zip', '星灯物语RenPy'));
  const s1 = await openAndLaunch('星灯物语RenPy');
  console.log('renpy sheet:', JSON.stringify(s1));
  check('renpy detected & tagged', s1.tags.some(t => t.includes("Ren'Py")) && s1.tags.some(t => t.includes('内置 WASM 引擎')), s1.tags.join(' | '));
  const r1 = await waitEnd(260);
  console.log('renpy result:', JSON.stringify(r1));
  await api.sleep(1400);
  await api.shot('v6-01-renpy7');
  check('renpy boots (loading hidden)', r1.last && r1.last.hidden === true && !r1.last.error, 'sec=' + r1.sec);
  check('renpy 7 page chosen with scale=1', r1.last && /vendor\/engines\/renpy\/renpy7\.html\?scale=1/.test(r1.last.rtSrc || ''), r1.last && r1.last.rtSrc);
  check('renpy frame isolated', r1.last && r1.last.isolated === true && r1.last.frameIsolated === true);
  const rcache = await api.eval(`(async () => { const c = await caches.open('galbox-shell-v4'); const ks = await c.keys(); return ks.map(k => k.url.replace(location.origin, '')).filter(u => u.includes('/engines/renpy/')).join(' | '); })()`);
  console.log('renpy cached:', rcache.slice(0, 500));
  check('renpy runtime assets cached', /renpy7\.html/.test(rcache) && /stage\.js/.test(rcache) && /v7\/index\.wasm/.test(rcache) && /v7\/engine-7\.8\.7\.zip/.test(rcache), rcache.length);

  /* 2) LUCA System（PROTOTYPE）：假 PAK 只验证 识别 → 启动 → 内核报错（可读中文提示） */
  console.log('import luca:', await importZip('luca.zip', '星灯物语Luca'));
  const s2 = await openAndLaunch('星灯物语Luca');
  console.log('luca sheet:', JSON.stringify(s2));
  check('luca detected & tagged', s2.tags.some(t => t.includes('LUCA System')), s2.tags.join(' | '));
  const r2 = await waitEnd(40);
  await api.shot('v6-02-luca');
  console.log('luca result:', JSON.stringify(r2.last));
  check('luca runtime loads & reports fixture error', r2.last && /malformed PAK/.test(r2.last.error || '') && /vendor\/engines\/luca\/noberu\.html/.test(r2.last.rtSrc || ''), r2.last && (r2.last.error || '').slice(0, 80));

  /* 3) Umineko Project：nscript 走 onscripter-ru 内核；假 en.file 预期在启动阶段报错退出 */
  console.log('import umineko:', await importZip('umineko.zip', '星灯物语Umineko'));
  const s3 = await openAndLaunch('星灯物语Umineko');
  console.log('umineko sheet:', JSON.stringify(s3));
  check('umineko detected under NScripter', s3.tags.some(t => t.includes('NScripter')), s3.tags.join(' | '));
  const r3 = await waitEnd(50);
  await api.shot('v6-03-umineko');
  console.log('umineko result:', JSON.stringify(r3.last));
  check('umineko routed to onscripter-ru & engine started', r3.last && /vendor\/engines\/onsru\/onscripter-ru\.html/.test(r3.last.rtSrc || '') && /Corrupt game data/i.test(r3.last.rtStatus || ''), (r3.last && r3.last.rtStatus || '').slice(0, 80));
  check('umineko fails with readable engine error (not overwritten)', r3.last && !!r3.last.error && /Corrupt game data/i.test(r3.last.error), (r3.last && r3.last.error || '').slice(0, 80));

  const logs = (await api.collectLogs()).filter(x => !x.includes('deprecated') && !/CONSOLE\[error\] (# |import )/.test(x));
  console.log('console lines kept:', logs.length);
  const failed = results.filter(r => !r[1]);
  console.log('SUMMARY', results.length - failed.length, '/', results.length, 'passed', failed.length ? ('FAILED: ' + failed.map(f => f[0]).join('; ')) : '');
}
