import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';

  async function importZip(file, expect) {
    await api.click('.act-icon.accent');
    await api.sleep(350);
    await api.click('.import-opt[data-action="pick-zip"]');
    await api.setFiles('#fileZip', [file]);
    for (let i = 0; i < 70; i++) {
      const n = await api.eval(`document.querySelectorAll('.shelf-game').length`);
      if (n >= expect) return n;
      await api.sleep(250);
    }
    return await api.eval(`document.querySelectorAll('.shelf-game').length`);
  }

  await api.goto(base + 'index.html', 2400);
  await api.click('.tab[data-tab="library"]');
  await api.sleep(500);
  console.log('after tyrano import:', await importZip(path.join(tmp, 'tyrano-full.zip'), 2));
  await api.sleep(900);
  console.log('after flash import:', await importZip(path.join(tmp, 'flash.zip'), 3));
  await api.sleep(800);

  /* seed activity data relative to today */
  const seeded = await api.eval(`(async () => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('galbox', 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const all = await new Promise(res => { const q = db.transaction('games').objectStore('games').getAll(); q.onsuccess = () => res(q.result); });
    const pad = n => (n < 10 ? '0' : '') + n;
    const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const plan = { tyrano: 0.9, flash: 0.7, html5: 0.6 };
    await new Promise((res, rej) => {
      const tx = db.transaction('games', 'readwrite'); const st = tx.objectStore('games');
      all.forEach(g => {
        if (!(g.engine in plan)) return;
        const factor = plan[g.engine];
        g.daily = {}; g.sessionsByDay = {}; g.playtime = 0;
        for (let i = 45; i >= 0; i--) {
          const d = new Date(today); d.setDate(d.getDate() - i);
          const wave = Math.max(0, Math.sin((45 - i) / 6.2) * 55 + Math.sin((45 - i) / 2.1) * 14);
          if (wave < 6) continue;
          const ms = Math.round(wave * factor) * 60000;
          g.daily[key(d)] = ms; g.sessionsByDay[key(d)] = 1 + (Math.round(wave) % 3);
          g.playtime += ms;
        }
        g.lastPlayed = Date.now() - 3600 * 1000;
        if (g.engine === 'tyrano') g.status = 'completed';
        if (g.engine === 'html5') { g.favorite = true; g.status = 'playing'; }
        if (g.engine === 'flash') g.status = 'shelved';
        st.put(g);
      });
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    return all.length;
  })()`);
  console.log('seeded games:', seeded);

  /* home with 3 games + activity data */
  await api.goto(base + 'index.html', 2400);
  await api.shot('v3-01-home-multi');
  await api.eval(`document.querySelectorAll('.hero-dot')[1] && document.querySelectorAll('.hero-dot')[1].click()`);
  await api.sleep(700);
  await api.shot('v3-02-home-slide2');

  /* activity */
  await api.click('.tab[data-tab="activity"]');
  await api.sleep(800);
  await api.shot('v3-03-activity-month');
  console.log('activity month:', await api.eval(`JSON.stringify({ big: document.querySelector('.act-big')?.textContent, tiles: Array.from(document.querySelectorAll('.act-tile b') || []).map(x => x.textContent), delta: document.querySelector('.act-delta')?.textContent, bars: document.querySelectorAll('.hm-cell.lv1,.hm-cell.lv2,.hm-cell.lv3,.hm-cell.lv4').length, path: document.querySelector('.trend-svg path[stroke]') ? 'yes' : 'no' })`));
  await api.click('[data-action="act-range"][data-range="year"]');
  await api.sleep(700);
  await api.shot('v3-04-activity-year');
  console.log('activity year:', await api.eval(`JSON.stringify({ big: document.querySelector('.act-big')?.textContent, delta: document.querySelector('.act-delta')?.textContent })`));
  await api.click('[data-action="act-range"][data-range="week"]');
  await api.sleep(600);
  await api.shot('v3-05-activity-week');
  await api.click('[data-action="act-range"][data-range="all"]');
  await api.sleep(600);
  await api.shot('v3-06-activity-all');

  /* library: search, filter, sort, favorite, bulk select */
  await api.click('.tab[data-tab="library"]');
  await api.sleep(600);
  await api.shot('v3-07-library-multi');
  await api.eval(`(() => { const i = document.querySelector('#libSearch'); i.value = 'flash'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await api.sleep(400);
  console.log('search flash ->', await api.eval(`JSON.stringify(Array.from(document.querySelectorAll('.shelf-title')).map(x => x.textContent))`));
  await api.shot('v3-08-library-search');
  await api.click('.search-clear'); await api.sleep(300);
  await api.click('[data-action="lib-status"][data-status="completed"]'); await api.sleep(400);
  console.log('status completed ->', await api.eval(`JSON.stringify(Array.from(document.querySelectorAll('.shelf-title')).map(x => x.textContent))`));
  await api.click('[data-action="lib-status"][data-status="all"]'); await api.sleep(300);
  await api.click('[data-action="lib-filter"]'); await api.sleep(450);
  await api.shot('v3-09-filter-sheet');
  await api.click('[data-action="lib-sort-set"][data-sort="added"]'); await api.sleep(500);
  console.log('sorted by added:', await api.eval(`document.querySelector('.tool-sort span')?.textContent`));
  await api.click('[data-action="lib-select-toggle"]'); await api.sleep(350);
  await api.click('[data-action="lib-select-all"]'); await api.sleep(300);
  await api.shot('v3-10-library-select');
  console.log('select bar:', await api.eval(`document.querySelector('.select-bar span')?.textContent`));
  await api.click('[data-action="lib-select-toggle"]'); await api.sleep(300);

  /* home in-progress filter + favorite toggle */
  await api.click('.tab[data-tab="home"]'); await api.sleep(600);
  await api.click('[data-action="home-filter"]'); await api.sleep(500);
  console.log('home playing filter:', await api.eval(`JSON.stringify({ pill: document.querySelector('.hero-pill')?.textContent, dots: document.querySelectorAll('.hero-dot').length, title: document.querySelector('.hero-title')?.textContent })`));
  await api.shot('v3-11-home-playing');
  await api.click('[data-action="home-filter"]'); await api.sleep(400);

  /* settings: theme switching */
  await api.click('.tab[data-tab="settings"]'); await api.sleep(600);
  await api.click('[data-action="open-theme"]'); await api.sleep(450);
  await api.shot('v3-12-theme-sheet');
  await api.click('[data-action="set-theme"][data-theme="cyan"]'); await api.sleep(500);
  await api.eval(`document.querySelector('.sheet-backdrop').click()`); await api.sleep(300);
  await api.click('.tab[data-tab="activity"]'); await api.sleep(600);
  await api.shot('v3-13-activity-cyan');
  await api.click('.tab[data-tab="home"]'); await api.sleep(600);
  await api.shot('v3-14-home-cyan');
  console.log('theme:', await api.eval(`document.documentElement.dataset.theme`));

  /* engines page: search + filter + detail sheet */
  await api.click('[data-action="open-engines"]'); await api.sleep(600);
  await api.click('[data-action="eng-status"][data-status="next"]'); await api.sleep(400);
  await api.shot('v3-15-engines-next');
  console.log('next engines:', await api.eval(`Array.from(document.querySelectorAll('.eng-name b')).map(x => x.textContent).join(', ')`));
  await api.eval(`(() => { const i = document.querySelector('#engSearch'); i.value = 'rena'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await api.eval(`(() => { const i = document.querySelector('#engSearch'); i.value = 'ren'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await api.sleep(400);
  console.log('eng search ren:', await api.eval(`Array.from(document.querySelectorAll('.eng-name b')).map(x => x.textContent).join(', ')`));
  await api.click('[data-action="eng-status"][data-status="all"]'); await api.sleep(300);
  await api.click('.eng-card'); await api.sleep(500);
  await api.shot('v3-16-engine-sheet');
  console.log('logs:', (await api.collectLogs()).filter(x => !x.includes('deprecated')).slice(-6).join(' | ') || 'none');
}
