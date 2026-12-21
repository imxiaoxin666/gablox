/* 引擎适配 v3 冒烟：Ren'Py Web 导出包 + Monogatari 识别 / 导入 / 运行 + 引擎页汇总 */
import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';

  async function importZip(file, minCount) {
    await api.click('.tab[data-tab="library"]'); await api.sleep(400);
    await api.click('.act-icon.accent'); await api.sleep(400);
    await api.click('.import-opt[data-action="pick-zip"]');
    await api.setFiles('#fileZip', [file]);
    for (let i = 0; i < 80; i++) {
      const n = await api.eval(`document.querySelectorAll('.shelf-game').length`);
      if (n >= minCount) return n;
      await api.sleep(300);
    }
    return await api.eval(`document.querySelectorAll('.shelf-game').length`);
  }

  await api.goto(base + 'index.html', 2400);
  console.log('renpyweb imported, cards:', await importZip(path.join(tmp, 'renpyweb.zip'), 2));
  await api.sleep(800);
  console.log('groups:', await api.eval(`JSON.stringify(Array.from(document.querySelectorAll('.shelf-group')).map(g => [g.dataset.engine, Array.from(g.querySelectorAll('.shelf-title')).map(x => x.textContent)]))`));
  await api.shot('v4-01-library-renpyweb');

  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯Web')).click()`);
  await api.sleep(700);
  await api.shot('v4-02-renpyweb-sheet');
  console.log('sheet:', await api.eval(`JSON.stringify({ title: document.querySelector('.sheet-title')?.textContent, tags: Array.from(document.querySelectorAll('.sheet-tags .chip')).map(x => x.textContent.trim()), note: document.querySelector('.sheet .notice.info')?.textContent.slice(0, 70) })`));

  await api.click('[data-action="launch"]');
  let ready = false;
  for (let i = 0; i < 40; i++) {
    ready = await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; const v = d && d.querySelector('#v'); return !!(v && v.textContent.indexOf('RENPYWEB_') === 0 && v.textContent !== 'RENPYWEB_BOOT') && document.querySelector('#loading').classList.contains('hide'); } catch (e) { return false; } })()`);
    if (ready) break;
    await api.sleep(400);
  }
  console.log('renpyweb player:', await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; return JSON.stringify({ text: d.querySelector('#v')?.textContent, color: getComputedStyle(d.querySelector('#v')).color, isolated: window.crossOriginIsolated, frameIsolated: f.contentWindow.crossOriginIsolated, loadingHidden: document.querySelector('#loading').classList.contains('hide'), bar: document.querySelector('#barName')?.textContent, chip: document.querySelector('#loadChip')?.textContent, tip: document.querySelector('#loadTip')?.textContent.slice(0, 28) }); } catch (e) { return 'ERR ' + e.message; } })()`));
  await api.sleep(400);
  await api.shot('v4-03-renpyweb-player');

  await api.goto(base + 'index.html', 2200);
  console.log('monogatari imported, cards:', await importZip(path.join(tmp, 'monogatari.zip'), 3));
  await api.sleep(700);
  console.log('groups2:', await api.eval(`JSON.stringify(Array.from(document.querySelectorAll('.shelf-group')).map(g => [g.dataset.engine, Array.from(g.querySelectorAll('.shelf-title')).map(x => x.textContent)]))`));
  await api.shot('v4-04-library-mono');

  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯物语Mono')).click()`);
  await api.sleep(650);
  await api.click('[data-action="launch"]');
  let ready2 = false;
  for (let i = 0; i < 40; i++) {
    ready2 = await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; return !!(d && d.querySelector('#v') && d.querySelector('#v').textContent === 'MONOGATARI_OK') && document.querySelector('#loading').classList.contains('hide'); } catch (e) { return false; } })()`);
    if (ready2) break;
    await api.sleep(400);
  }
  console.log('monogatari player:', await api.eval(`(() => { try { const f = document.querySelector('#gameFrame'); const d = f.contentDocument; return JSON.stringify({ text: d.querySelector('#v')?.textContent, color: getComputedStyle(d.querySelector('#v')).color, isolated: window.crossOriginIsolated, bar: document.querySelector('#barName')?.textContent, chip: document.querySelector('#loadChip')?.textContent }); } catch (e) { return 'ERR ' + e.message; } })()`));
  await api.sleep(400);
  await api.shot('v4-05-mono-player');

  await api.goto(base + 'index.html', 2200);
  await api.click('[data-action="open-engines"]'); await api.sleep(700);
  console.log('engines summary:', await api.eval(`JSON.stringify({ big: document.querySelector('.eng-summary .act-big')?.textContent, legend: document.querySelector('.eng-legend')?.textContent.replace(/\\s+/g, ' ').trim(), groups: Array.from(document.querySelectorAll('.group-title')).map(x => x.textContent).slice(0, 4) })`));
  await api.shot('v4-06-engines');
  await api.eval(`document.querySelector('[data-action="eng-status"][data-status="beta"]')?.click()`); await api.sleep(450);
  console.log('beta filter:', await api.eval(`JSON.stringify(Array.from(document.querySelectorAll('.eng-name b')).map(x => x.textContent))`));
  await api.shot('v4-07-engines-beta');
  console.log('logs:', (await api.collectLogs()).filter(x => !x.includes('deprecated')).slice(-4).join(' | ') || 'none');
}
