/* Minimal Chrome DevTools Protocol driver for visual + interaction tests (dev only) */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const ROOT = path.resolve(process.cwd(), '..');
const SHOTS = path.join(ROOT, 'shots');
const PROFILE = path.join(SHOTS, 'chrome-profile');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function withChrome(fn) {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.rmSync(PROFILE, { recursive: true, force: true });
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank'
  ], { stdio: 'ignore' });
  try {
    let target = null;
    for (let i = 0; i < 60 && !target; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
        const list = await r.json();
        target = list.find((t) => t.type === 'page');
      } catch (e) { /* retry */ }
      if (!target) await sleep(250);
    }
    if (!target) throw new Error('chrome did not start');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let seq = 0;
    const pending = new Map();
    const events = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      else events.push(m);
    };
    const send = (method, params = {}) => new Promise((res) => {
      const id = ++seq;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const logs = [];
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('DOM.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const api = {
      send, sleep,
      async viewport(width, height, dpr = 2) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: true });
      },
      async goto(url, wait = 1500) {
        await send('Page.navigate', { url });
        await sleep(wait);
      },
      async eval(expression) {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.result && r.result.exceptionDetails) {
          throw new Error('eval failed: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
        }
        return r.result && r.result.result ? r.result.result.value : undefined;
      },
      async click(selector) {
        const pos = await api.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; })()`);
        if (!pos) throw new Error('click: not found ' + selector);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
        await sleep(350);
      },
      async shot(name, fullPage = false) {
        let clip;
        if (fullPage) {
          const m = await send('Page.getLayoutMetrics');
          const cs = m.result.cssContentSize;
          clip = { x: 0, y: 0, width: cs.width, height: cs.height, scale: 1 };
        }
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: fullPage, ...(clip ? { clip } : {}) });
        const file = path.join(SHOTS, name + '.png');
        fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
        return file;
      },
      async setFiles(selector, files) {
        const doc = await send('DOM.getDocument', { depth: 1 });
        const q = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector });
        if (!q.result || !q.result.nodeId) throw new Error('setFiles: not found ' + selector);
        await send('DOM.setFileInputFiles', { files, nodeId: q.result.nodeId });
        await sleep(250);
      },
      async collectLogs() {
        for (const e of events.splice(0)) {
          if (e.method === 'Runtime.exceptionThrown') {
            logs.push('EXC ' + (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text));
          } else if (e.method === 'Runtime.consoleAPICalled') {
            logs.push('CONSOLE[' + e.params.type + '] ' + e.params.args.map((a) => a.value ?? a.description).join(' '));
          } else if (e.method === 'Log.entryAdded') {
            const en = e.params.entry;
            logs.push('LOG[' + en.level + '] ' + en.text + (en.url ? ' <' + en.url + '>' : ''));
          }
        }
        return logs.splice(0);
      }
    };
    return await fn(api);
  } finally {
    try { proc.kill(); } catch (e) { /* ignore */ }
  }
}

if (process.argv[1] && process.argv[1].endsWith('cdp.mjs')) {
  const scenario = process.argv[2];
  const mod = await import('./scenarios/' + scenario + '.mjs');
  await withChrome(mod.default);
}
