/* 播放器 v0.4 悬浮菜单冒烟：主面板 / 攻略 / 截图 / 其他 / 画面·操控·翻译·外置 / HUD / 错误报告 / 控制协议 / 退出 */
import path from 'path';
export default async function (api) {
  const tmp = path.resolve(process.cwd(), 'test/tmp');
  const base = 'http://127.0.0.1:8787/';
  const J = (o) => JSON.stringify(o);

  await api.goto(base + 'index.html', 2400);
  await api.click('.hero-play');
  for (let i = 0; i < 40; i++) {
    const ok = await api.eval(`document.querySelector('#loading').classList.contains('hide') && !document.querySelector('#fab').classList.contains('off')`);
    if (ok) break;
    await api.sleep(250);
  }
  await api.sleep(600);
  console.log('in-game:', await api.eval(`JSON.stringify({ url: location.pathname, fab: !document.querySelector('#fab').classList.contains('off'), overlayOpen: document.querySelector('#menuLayer').classList.contains('open'), bar: document.querySelector('#barName')?.textContent, loaded: document.querySelector('#loading').classList.contains('hide') })`));
  await api.shot('overlay-00-ingame');

  /* 打开主面板 */
  await api.click('#fab');
  await api.sleep(450);
  await api.shot('overlay-01-main');
  console.log('main panel:', await api.eval(`JSON.stringify({ open: document.querySelector('#menuLayer').classList.contains('open'), title: document.querySelector('#barName')?.textContent, engine: document.querySelector('#barEngine')?.textContent, tiles: Array.from(document.querySelectorAll('.grid8 .tile span')).map(x => x.textContent), head: Array.from(document.querySelectorAll('#panelMain .head-acts .hbtn')).map(b => b.getAttribute('aria-label')), rows: [document.querySelector('.rowbtn span')?.textContent, document.querySelector('.rowhud span')?.textContent], foot: Array.from(document.querySelectorAll('.foot2 .bigbtn')).map(b => b.textContent.trim()) })`));

  /* 存档 / 自动播放 控制协议 */
  await api.click('.tile[data-act="save"]');
  await api.sleep(500);
  console.log('save:', await api.eval(`(() => { try { const d = document.querySelector('#gameFrame').contentDocument; const raw = d.defaultView.localStorage.getItem('galbox.xingdeng.save.v1'); return JSON.stringify({ toast: document.querySelector('#toast').textContent, saved: !!raw, save: raw }); } catch (e) { return 'ERR ' + e.message; } })()`));
  await api.click('.tile[data-act="auto"]');
  await api.sleep(700);
  console.log('auto:', await api.eval(`JSON.stringify({ on: document.querySelector('.tile[data-act="auto"]').classList.contains('on'), toast: document.querySelector('#toast').textContent })`));
  await api.click('.tile[data-act="auto"]');
  await api.sleep(500);

  /* 性能 HUD */
  await api.click('#hudSwitch');
  await api.sleep(1300);
  console.log('hud:', await api.eval(`JSON.stringify({ on: document.querySelector('#hudSwitch').getAttribute('aria-checked'), hidden: document.querySelector('#hud').classList.contains('hidden'), fps: document.querySelector('#hudFps').textContent, time: document.querySelector('#hudTime').textContent })`));
  await api.eval(`document.querySelector('#menuBackdrop').click()`);
  await api.sleep(400);
  await api.shot('overlay-02-hud');

  /* 其他 */
  await api.click('#fab'); await api.sleep(400);
  await api.click('.bigbtn[data-act="more"]'); await api.sleep(450);
  await api.shot('overlay-03-more');
  console.log('more:', await api.eval(`JSON.stringify({ visible: !document.querySelector('#panelMore').classList.contains('hidden'), rows: Array.from(document.querySelectorAll('#panelMore .lrow')).map(r => r.querySelector('span').textContent + (r.querySelector('em') ? ':' + r.querySelector('em').textContent : '')), heads: Array.from(document.querySelectorAll('#panelMore .head-acts .hbtn')).map(b => b.getAttribute('aria-label')) })`));

  /* 画面设置 */
  await api.click('#panelMore .lrow[data-sub="display"]'); await api.sleep(450);
  await api.click('#subBody [data-fit="169"]'); await api.sleep(350);
  console.log('display:', await api.eval(`JSON.stringify({ title: document.querySelector('#subTitle').textContent, wrap: document.querySelector('#frameWrap').className, bright: document.querySelector('#setBright')?.value, wake: document.querySelector('#subBody .switch[data-set="wake"]')?.getAttribute('aria-checked') })`));
  await api.shot('overlay-04-display');
  await api.eval(`(() => { const b = document.querySelector('#setBright'); b.value = 115; b.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await api.sleep(300);
  console.log('brightness:', await api.eval(`JSON.stringify({ filter: document.querySelector('#frameWrap').style.filter, label: document.querySelector('#setBrightVal').textContent })`));
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(350);

  /* 操控设置：关闭「点击顶部唤出菜单」 */
  await api.click('#panelMore .lrow[data-sub="control"]'); await api.sleep(400);
  await api.eval(`document.querySelector('#subBody .switch[data-set="tapMenu"]').click()`); await api.sleep(300);
  console.log('control:', await api.eval(`JSON.stringify({ title: document.querySelector('#subTitle').textContent, tapMenu: document.querySelector('#subBody .switch[data-set="tapMenu"]').getAttribute('aria-checked'), haptic: document.querySelector('#subBody .switch[data-set="haptic"]').getAttribute('aria-checked') })`));
  await api.eval(`document.querySelector('#subBody .switch[data-set="tapMenu"]').click()`); await api.sleep(250);
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(350);

  /* 翻译 / 外置对话框 */
  await api.click('#panelMore .lrow[data-sub="translate"]'); await api.sleep(350);
  await api.eval(`document.querySelector('#subBody .switch[data-set="translate"]').click()`); await api.sleep(300);
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(300);
  await api.click('#panelMore .lrow[data-sub="external"]'); await api.sleep(350);
  await api.eval(`document.querySelector('#subBody .switch[data-set="external"]').click()`); await api.sleep(300);
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(350);
  console.log('values:', await api.eval(`JSON.stringify({ t: document.querySelector('#valTranslate').textContent, e: document.querySelector('#valExternal').textContent })`));

  /* 回主面板 → 攻略 */
  await api.click('#panelMore [data-act="back-main"]'); await api.sleep(350);
  await api.click('#panelMain [data-act="guide"]'); await api.sleep(450);
  await api.eval(`(() => { const t = document.querySelector('#guideText'); t.value = '第一章：一直选第一个选项 → Ending A「星灯」'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await api.sleep(650);
  await api.click('#subBody [data-act="save-guide"]'); await api.sleep(350);
  await api.shot('overlay-05-guide');
  console.log('guide:', await api.eval(`JSON.stringify({ title: document.querySelector('#subTitle').textContent, saved: localStorage.getItem('galbox.guide.v1.demo-sample'), toast: document.querySelector('#toast').textContent })`));

  /* 错误报告 */
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(300);
  await api.click('#panelMain [data-act="report"]'); await api.sleep(450);
  await api.shot('overlay-06-report');
  console.log('report:', await api.eval(`JSON.stringify({ title: document.querySelector('#subTitle').textContent, head: document.querySelector('#reportText').textContent.split('\\n').slice(0, 3), empty: document.querySelector('.report-empty')?.textContent })`));

  /* 截图（内置示例为 DOM 渲染 → 给出说明） */
  await api.click('#panelSub [data-act="sub-back"]'); await api.sleep(300);
  await api.click('#panelMain [data-act="shot"]'); await api.sleep(700);
  console.log('shot:', await api.eval(`JSON.stringify({ toast: document.querySelector('#toast').textContent, menuOpen: document.querySelector('#menuLayer').classList.contains('open') })`));

  /* 历史对话 + 后退 */
  await api.click('#fab'); await api.sleep(350);
  await api.click('.tile[data-act="history"]'); await api.sleep(650);
  console.log('history:', await api.eval(`(() => { try { const d = document.querySelector('#gameFrame').contentDocument; const box = d.querySelector('#historyBox'); return JSON.stringify({ menuOpen: document.querySelector('#menuLayer').classList.contains('open'), shown: box && !box.classList.contains('hidden'), count: box ? box.querySelectorAll('.hb-item').length : 0 }); } catch (e) { return 'ERR ' + e.message; } })()`));
  await api.shot('overlay-07-history');
  await api.eval(`(() => { try { document.querySelector('#gameFrame').contentDocument.querySelector('#hbClose').click(); } catch (e) {} })()`);
  await api.sleep(300);
  await api.click('#fab'); await api.sleep(350);
  await api.click('.tile[data-act="rewind"]'); await api.sleep(650);
  console.log('rewind:', await api.eval(`(() => { try { const d = document.querySelector('#gameFrame').contentDocument; return JSON.stringify({ text: d.querySelector('#text').textContent.slice(0, 16), toast: d.querySelector('#toast').textContent }); } catch (e) { return 'ERR ' + e.message; } })()`));

  /* 退出回游戏库（此时面板仍开着，直接点退出） */
  await api.click('.bigbtn[data-act="exit"]'); await api.sleep(1800);
  console.log('exit:', await api.eval(`JSON.stringify({ url: location.pathname + location.hash, tab: document.querySelector('.tab.active')?.dataset.tab, hasHero: !!document.querySelector('.hero'), hasTabs: !!document.querySelector('.tabbar') })`));

  /* 非协议引擎：给出“暂未接入”提示 */
  await api.click('.tab[data-tab="library"]'); await api.sleep(400);
  await api.click('.act-icon.accent'); await api.sleep(350);
  await api.click('.import-opt[data-action="pick-zip"]');
  await api.setFiles('#fileZip', [path.join(tmp, 'monogatari.zip')]);
  for (let i = 0; i < 60; i++) { const n = await api.eval(`document.querySelectorAll('.shelf-game').length`); if (n >= 2) break; await api.sleep(300); }
  await api.sleep(500);
  await api.eval(`Array.from(document.querySelectorAll('.shelf-game')).find(el => el.textContent.includes('星灯物语Mono')).click()`);
  await api.sleep(600);
  await api.click('[data-action="launch"]');
  for (let i = 0; i < 40; i++) { const ok = await api.eval(`document.querySelector('#loading').classList.contains('hide') && !document.querySelector('#fab').classList.contains('off')`); if (ok) break; await api.sleep(250); }
  await api.sleep(400);
  await api.click('#fab'); await api.sleep(350);
  await api.click('.tile[data-act="save"]'); await api.sleep(750);
  console.log('non-protocol save:', await api.eval(`JSON.stringify({ toast: document.querySelector('#toast').textContent, open: document.querySelector('#menuLayer').classList.contains('open') })`));
  await api.click('#panelMain [data-act="close"]'); await api.sleep(300);
  console.log('logs:', (await api.collectLogs()).filter(x => !x.includes('deprecated')).slice(-4).join(' | ') || 'none');
}
