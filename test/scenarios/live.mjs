/* 线上托管版冒烟测试：真实 HTTPS 链接（分享码门禁 + Service Worker + 跨源隔离 + Flash/Ruffle） */
import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const LIVE = 'https://galbox-pocket.app.workbuddy.host/?sharecode=7GJGLR2QRY';

  await api.goto(LIVE, 7000);
  console.log('first load:', await api.eval(`(async () => JSON.stringify({ title: document.title, hero: document.querySelector('.hero-title')?.textContent, controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller), isolated: window.crossOriginIsolated, sw: !!(await navigator.serviceWorker.getRegistration()) }))()`));

  await api.goto(LIVE, 4000);
  console.log('second load:', await api.eval(`JSON.stringify({ controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller), isolated: window.crossOriginIsolated, hero: document.querySelector('.hero-title')?.textContent, tabs: document.querySelectorAll('.tabbar .tab').length })`));
  await api.shot('live-01-home');

  await api.click('.tab[data-tab="library"]');
  await api.sleep(600);
  await api.click('.act-icon.accent');
  await api.sleep(450);
  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'flash.zip')]);
  let flashCard = false, count = 0;
  for (let i = 0; i < 80; i++) {
    count = await api.eval(`document.querySelectorAll('.shelf-game').length`);
    flashCard = await api.eval(`Array.from(document.querySelectorAll('.shelf-title')).some(x => x.textContent.includes('星灯夜话'))`);
    if (flashCard && count >= 2) break;
    await api.sleep(300);
  }
  console.log('flash imported:', flashCard, 'cards:', count);
  await api.sleep(700);
  await api.shot('live-02-library');

  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯夜话')).click()`);
  await api.sleep(700);
  await api.shot('live-03-flash-sheet');

  await api.click('[data-action="launch"]');
  let ready = false;
  for (let i = 0; i < 90; i++) {
    ready = await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; return !!(d && d.querySelector('ruffle-player')) && document.querySelector('#loading').classList.contains('hide'); } catch (e) { return false; } })()`);
    if (ready) break;
    await api.sleep(500);
  }
  await api.sleep(1500);
  await api.shot('live-04-flash-player');
  console.log('flash ready:', ready);
  console.log('flash player:', await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; const err = d && d.querySelector('#flashError'); return JSON.stringify({ url: location.href.replace(location.origin, ''), ruffle: !!(d && d.querySelector('ruffle-player')), errHidden: err ? err.classList.contains('hidden') : null, errText: d && d.querySelector('#flashErrorText')?.textContent, loadingHidden: document.querySelector('#loading').classList.contains('hide'), isolated: window.crossOriginIsolated, frameIsolated: f.contentWindow.crossOriginIsolated, bar: document.querySelector('#barName')?.textContent, chip: document.querySelector('#loadChip')?.textContent }); } catch (e) { return 'ERR ' + e.message; } })()`));
  console.log('cached:', await api.eval(`(async () => { const name = (await caches.keys()).find(k => k.indexOf('galbox-shell-') === 0); const c = await caches.open(name); const ks = await c.keys(); const f = await caches.open('galbox-files-v1'); const fk = await f.keys(); return JSON.stringify({ shell: ks.map(k => k.url.replace(location.origin, '')).filter(u => u.includes('ruffle') || u.endsWith('/sw.js')).length, shellKeys: ks.length, vg: fk.length }); })()`));
  const logs = (await api.collectLogs()).filter(x => !x.includes('GPU stall') && !x.includes('Ruffle instance created'));
  console.log('logs:', logs.slice(-6).join(' | ') || 'none');
}
