export default async function (api) {
  await api.goto('http://127.0.0.1:8787/demo-game/index.html', 1600);
  await api.shot('05-demo-dusk');
  console.log('state0:', await api.eval(`JSON.stringify({scene: document.querySelector('#stage').className, text: document.querySelector('#text').textContent})`));

  // advance until first choice
  for (let i = 0; i < 20; i++) {
    const hasChoices = await api.eval(`document.querySelector('#choices').classList.contains('show')`);
    if (hasChoices) break;
    await api.click('#dialog');
    await api.sleep(260);
  }
  await api.sleep(500);
  await api.shot('06-demo-choices');
  console.log('state1:', await api.eval(`JSON.stringify({scene: document.querySelector('#stage').className, text: document.querySelector('#text').textContent, choices: document.querySelectorAll('.choice-btn').length})`));

  await api.click('.choice-btn');
  await api.sleep(500);
  // advance to roof (wait for scene-night)
  for (let i = 0; i < 30; i++) {
    const st = await api.eval(`document.querySelector('#stage').className`);
    if (st.includes('scene-night')) break;
    await api.click('#dialog');
    await api.sleep(250);
  }
  await api.sleep(1300);
  await api.shot('07-demo-night');
  // advance to second choice
  for (let i = 0; i < 30; i++) {
    const hasChoices = await api.eval(`document.querySelector('#choices').classList.contains('show')`);
    if (hasChoices) break;
    await api.click('#dialog');
    await api.sleep(250);
  }
  await api.sleep(500);
  await api.shot('08-demo-choice2');
  // choose lamp
  await api.click('.choice-btn');
  for (let i = 0; i < 30; i++) {
    const st = await api.eval(`document.querySelector('#stage').className`);
    if (st.includes('scene-warm')) break;
    await api.click('#dialog');
    await api.sleep(250);
  }
  await api.sleep(1400);
  await api.shot('09-demo-warm');
  // let ending come
  for (let i = 0; i < 13; i++) {
    const shown = await api.eval(`!document.querySelector('#ending').classList.contains('hidden')`);
    if (shown) break;
    await api.click('#dialog');
    await api.sleep(450);
  }
  await api.sleep(1300);
  await api.shot('10-demo-ending');
  console.log('state2:', await api.eval(`JSON.stringify({scene: document.querySelector('#stage').className, endingShown: !document.querySelector('#ending').classList.contains('hidden'), title: document.querySelector('#endTitle').textContent})`));
  console.log('logs:', (await api.collectLogs()).join(' | ') || 'none');
}
