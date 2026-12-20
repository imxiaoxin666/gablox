import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';
  await api.goto(base + 'index.html', 2400);
  await api.click('.tab[data-tab="library"]');
  await api.sleep(400);
  await api.click('.act-icon.accent');
  await api.sleep(400);
  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'flash.zip')]);

  let count = 0, flashCard = false;
  for (let i = 0; i < 60; i++) {
    count = await api.eval(`document.querySelectorAll('.shelf-game').length`);
    flashCard = await api.eval(`Array.from(document.querySelectorAll('.shelf-title')).some(x => x.textContent.includes('星灯夜话'))`);
    if (flashCard && count >= 2) break;
    await api.sleep(250);
  }
  console.log('flash imported:', flashCard, 'cards:', count);
  await api.sleep(700);
  await api.shot('v2-07-library-flash');

  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯夜话')).click()`);
  await api.sleep(650);
  await api.shot('v2-08-flash-sheet');
  console.log('flash sheet:', await api.eval(`JSON.stringify({ title: document.querySelector('.sheet-title').textContent, tags: Array.from(document.querySelectorAll('.sheet-tags .chip')).map(x => x.textContent.trim()), note: document.querySelector('.sheet .notice.info')?.textContent.slice(0, 60) })`));

  await api.click('[data-action="launch"]');
  let ready = false;
  for (let i = 0; i < 60; i++) {
    ready = await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; return !!(d && d.querySelector('ruffle-player')) && document.querySelector('#loading').classList.contains('hide'); } catch (e) { return false; } })()`);
    if (ready) break;
    await api.sleep(500);
  }
  console.log('flash ready:', ready);
  await api.sleep(1500);
  await api.shot('v2-09-flash-player');
  console.log('flash player:', await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; const err = d && d.querySelector('#flashError'); return JSON.stringify({ src: f.src.slice(0, 110), ruffle: !!(d && d.querySelector('ruffle-player')), errHidden: err ? err.classList.contains('hidden') : null, errText: d && d.querySelector('#flashErrorText')?.textContent, loadingHidden: document.querySelector('#loading').classList.contains('hide'), isolated: window.crossOriginIsolated, frameIsolated: f.contentWindow.crossOriginIsolated, bar: document.querySelector('#barName')?.textContent, chip: document.querySelector('#loadChip')?.textContent }); } catch (e) { return 'ERR ' + e.message; } })()`));
  console.log('cached ruffle:', await api.eval(`(async () => { const c = await caches.open('galbox-shell-v2'); const ks = await c.keys(); return ks.map(k => k.url.replace(location.origin, '')).filter(u => u.includes('ruffle')).join(', '); })()`));
  console.log('logs:', (await api.collectLogs()).filter(x => !x.includes('deprecated')).join(' | ') || 'none');
}
