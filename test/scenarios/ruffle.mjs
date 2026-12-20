export default async function (api) {
  await api.goto('http://127.0.0.1:8787/runner-flash.html?swf=' + encodeURIComponent('test/tmp/sample.swf'), 7000);
  const info = await api.eval(`(() => {
    const p = document.querySelector('#stage ruffle-player');
    if (!p) return 'no player';
    let inner = null;
    try { inner = p.ruffle(); } catch (e) {}
    const sr = p.shadowRoot ? p.shadowRoot.innerHTML.slice(0, 300) : null;
    return JSON.stringify({
      hasRuffle: typeof p.ruffle, keys: Object.keys(p).slice(0, 20),
      innerKeys: inner ? Object.keys(inner).slice(0, 20) : null,
      loaded: p.loaded, metadata: p.metadata || (inner && inner.metadata) ? true : false,
      shadow: sr, errHidden: document.querySelector('#flashError').classList.contains('hidden'),
      errText: document.querySelector('#flashErrorText').textContent
    });
  })()`);
  console.log('ruffle info:', info);
  console.log('logs:', (await api.collectLogs()).slice(-10).join(' | ') || 'none');
}
