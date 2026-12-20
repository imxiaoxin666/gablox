import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';
  await api.goto(base + 'index.html', 2300);
  await api.click('.tab[data-tab="library"]');
  await api.sleep(400);
  await api.click('.act-icon.accent');
  await api.sleep(450);
  await api.shot('11-import-sheet');

  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'tyrano-full.zip')]);
  let count = 0;
  for (let i = 0; i < 50; i++) {
    count = await api.eval(`document.querySelectorAll('.shelf-game').length`);
    if (count >= 2) break;
    await api.sleep(300);
  }
  console.log('shelf games after import:', count);
  await api.sleep(700);
  await api.shot('12-library-2');

  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯物语')).click()`);
  await api.sleep(650);
  await api.shot('13-sheet-tyrano');
  console.log('sheet:', await api.eval(`JSON.stringify({title: document.querySelector('.sheet-title').textContent, tags: Array.from(document.querySelectorAll('.sheet-tags .chip')).map(x=>x.textContent.trim())})`));

  await api.click('[data-action="launch"]');
  await api.sleep(3600);
  await api.shot('14-player-real');
  console.log('virtual game:', await api.eval(`(() => { const f = document.querySelector('#gameFrame'); try { const d = f.contentDocument; const v = d && d.querySelector('#v'); return JSON.stringify({ src: f.src, state: d && d.readyState, text: v && v.textContent, color: v && getComputedStyle(v).color, isolated: window.crossOriginIsolated, frameIsolated: f.contentWindow.crossOriginIsolated, loadingHidden: document.querySelector('#loading').classList.contains('hide') }); } catch(e) { return 'ERR ' + e.message; } })()`));

  await api.goto(base + 'index.html', 2000);
  await api.shot('15-home-with-resume');
  console.log('hero after resume:', await api.eval(`JSON.stringify({ title: document.querySelector('.hero-title')?.textContent, meta: document.querySelector('.hero-meta')?.textContent })`));

  await api.click('.tab[data-tab="library"]'); await api.sleep(400);
  await api.click('.act-icon.accent'); await api.sleep(350);
  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'krkr.zip')]);
  await api.sleep(1600);
  await api.shot('16-blocked-krkr');
  console.log('blocked:', await api.eval(`JSON.stringify({title: document.querySelector('.sheet .sheet-title')?.textContent, warn: document.querySelector('.sheet .notice.warn')?.textContent.slice(0, 80)})`));

  await api.click('.sheet [data-action="open-engines"]');
  await api.sleep(700);
  await api.shot('17-engines-page');
  console.log('engines page:', await api.eval(`JSON.stringify({ cards: document.querySelectorAll('.eng-card').length, plan: document.querySelectorAll('.plan-chip').length, summary: document.querySelector('.eng-summary .act-big')?.textContent })`));

  await api.click('.tab[data-tab="settings"]'); await api.sleep(900);
  await api.shot('18-settings');
  await api.click('[data-action="open-storage"]'); await api.sleep(900);
  console.log('storage sheet:', await api.eval(`document.querySelector('#stFoot').textContent`));
  await api.eval(`document.querySelector('.sheet-backdrop').click()`);
  await api.sleep(300);

  await api.click('.tab[data-tab="library"]'); await api.sleep(500);
  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯物语')).click()`);
  await api.sleep(550);
  await api.click('[data-action="ask-delete"]'); await api.sleep(250);
  await api.click('[data-action="ask-delete"]');
  await api.sleep(1000);
  console.log('after delete:', await api.eval(`(async () => { const c = await caches.open('galbox-files-v1'); const k = await c.keys(); return JSON.stringify({ games: Array.from(document.querySelectorAll('.shelf-title')).map(x=>x.textContent), cacheKeys: k.map(r=>r.url.replace(location.origin,'')) }); })()`));
  console.log('logs:', (await api.collectLogs()).join(' | ') || 'none');
}
