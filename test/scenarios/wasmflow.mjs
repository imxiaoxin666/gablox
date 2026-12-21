import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';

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
    for (let i = 0; i < 60; i++) {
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
        error: loading.classList.contains('error') ? (document.querySelector('#loadSub')?.textContent || '').slice(0, 140) : null,
        loadSub: (document.querySelector('#loadSub')?.textContent || '').slice(0, 110),
        bar: document.querySelector('#barName')?.textContent,
        chip: document.querySelector('#loadChip')?.textContent,
        isolated: window.crossOriginIsolated,
        frameIsolated: f && f.contentWindow ? f.contentWindow.crossOriginIsolated : null,
        rtSrc: rt ? rt.src.replace(location.origin, '').slice(0, 70) : null,
        rtStatus: st ? st.textContent : null,
        rtHidden: st ? st.classList.contains('hidden') : null,
        canvases: rd ? Array.from(rd.querySelectorAll('canvas')).map(c => [c.width, c.height]) : null,
        frameSrc: f ? f.src.replace(location.origin, '').slice(0, 80) : null
      });
    } catch (e) { return JSON.stringify({ crash: String(e) }); }
  })()`;

  async function launch(titlePart, shot, maxSec) {
    await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes(${JSON.stringify(titlePart)})).click()`);
    await api.sleep(600);
    const sheet = await api.eval(`JSON.stringify({ title: document.querySelector('.sheet-title')?.textContent, tags: Array.from(document.querySelectorAll('.sheet-tags .chip')).map(x => x.textContent.trim()), note: (document.querySelector('.sheet .notice')?.textContent || '').slice(0, 90) })`);
    await api.click('[data-action="launch"]');
    let last = null, blocked = false;
    const t0 = Date.now();
    while (Date.now() - t0 < maxSec * 1000) {
      const res = await Promise.race([api.eval(stateExpr), api.sleep(3000).then(() => 'TIMEOUT')]);
      if (res === 'TIMEOUT') { blocked = true; break; }
      last = JSON.parse(res);
      if (last.hidden || last.error) break;
      await api.sleep(500);
    }
    if (!blocked) {
      await api.sleep(1100);
      if (shot) await api.shot(shot);
      const fin = await Promise.race([api.eval(stateExpr), api.sleep(2500).then(() => 'TIMEOUT')]);
      if (fin !== 'TIMEOUT') last = JSON.parse(fin);
    }
    return { sheet, last, blocked };
  }

  await api.goto(base + 'index.html', 2400);

  /* import all three fixtures first */
  console.log('import nscript:', await importZip('nscript.zip', '星灯物语ONS'));
  console.log('import vnds:', await importZip('vnds.zip', '星灯物语VNDS'));
  console.log('import krkr:', await importZip('krkr-xp3.zip', '星灯物语KRKR'));
  console.log('import siglus:', await importZip('siglus.zip', '星灯物语Siglus'));
  console.log('import reallive:', await importZip('reallive.zip', '星灯物语RL'));

  /* 1) NScripter → OnscripterYuri */
  await gotoLibrary();
  const ns = await launch('星灯物语ONS', 'v5-01-nscript', 30);
  console.log('nscript sheet:', ns.sheet);
  console.log('nscript final:', JSON.stringify(ns.last));
  console.log('engines cached:', await api.eval(`(async () => { const c = await caches.open('galbox-shell-v3'); const ks = await c.keys(); return ks.map(k => k.url.replace(location.origin, '')).filter(u => u.includes('/engines/')).join(', '); })()`));

  /* 2) VNDS → VNDS-LOVE */
  await gotoLibrary();
  const vd = await launch('星灯物语VNDS', 'v5-02-vnds', 30);
  console.log('vnds sheet:', vd.sheet);
  console.log('vnds final:', JSON.stringify(vd.last));

  /* 3) KRKR → Kirikiroid2（最小合法 XP3：data.xp3 内 startup.tjs） */
  await gotoLibrary();
  const kk = await launch('星灯物语KRKR', 'v5-04-krkr', 45);
  console.log('krkr sheet:', kk.sheet);
  console.log('krkr final:', JSON.stringify(kk.last));
  console.log('krkr cached:', await api.eval(`(async () => { const c = await caches.open('galbox-shell-v3'); const ks = await c.keys(); return ks.map(k => k.url.replace(location.origin, '')).filter(u => u.includes('/engines/kirikiri/')).join(', '); })()`));

  /* 4) Siglus → siglus_rs（假 Scene.pck：只验证 识别 → 启动 → 内核 running，随后解析失败属预期） */
  await gotoLibrary();
  const sg = await launch('星灯物语Siglus', 'v5-05-siglus', 35);
  console.log('siglus sheet:', sg.sheet);
  console.log('siglus final:', JSON.stringify(sg.last));

  /* 5) RealLive → rlvm (最小夹具不被 rlvm 接受，预期报错/阻塞；用真实作品才会正常) */
  await gotoLibrary();
  const rl = await launch('星灯物语RL', 'v5-03-reallive', 12);
  console.log('reallive sheet:', rl.sheet);
  console.log('reallive final:', JSON.stringify(rl.last), 'blocked:', rl.blocked);

  await api.sleep(600);
  const logs = (await api.collectLogs()).filter(x => !x.includes('deprecated'));
  console.log('logs count:', logs.length);
  console.log('logs:\n  ' + logs.filter(x => /\[ons\]|vnds|siglus|kirikiri|krkr|rlvm|panick|PANIC|RuntimeError|harness/i.test(x)).slice(0, 30).join('\n  '));
}
