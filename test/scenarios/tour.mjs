/* 走查 v2：新首页 → 展示柜 → 作品详情 → 活动 → 设置 → 引擎与运行时 */
export default async function (api) {
  const base = 'http://127.0.0.1:8787/';
  await api.goto(base + 'index.html', 2600);
  await api.shot('v2-01-home');

  await api.click('.tab[data-tab="library"]');
  await api.sleep(600);
  await api.shot('v2-02-library');

  await api.click('.shelf-game');
  await api.sleep(650);
  await api.shot('v2-03-game-sheet');
  await api.eval(`document.querySelector('.sheet-backdrop').click()`);
  await api.sleep(300);

  await api.click('.tab[data-tab="activity"]');
  await api.sleep(600);
  await api.shot('v2-04-activity');

  await api.click('.tab[data-tab="settings"]');
  await api.sleep(600);
  await api.shot('v2-05-settings');

  await api.click('[data-action="open-engines"]');
  await api.sleep(700);
  await api.shot('v2-06-engines');

  console.log('eng cards:', await api.eval(`document.querySelectorAll('.eng-card').length`));
  console.log('logs:', (await api.collectLogs()).join(' | ') || 'none');
}
