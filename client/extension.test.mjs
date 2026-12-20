import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { matchRequest, requestPatterns } from '../extension/request-rules.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const extensionManifest = JSON.parse(await readFile(join(root, 'extension', 'manifest.json'), 'utf8'));
const pageGuard = await readFile(join(root, 'extension', 'page-guard.js'), 'utf8');

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function waitFor(predicate, attempts = 100) {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (predicate()) return resolve();
      if (--attempts === 0) return reject(new Error('condition was not met'));
      setImmediate(check);
    };
    check();
  });
}

test('request rules cover geek security assets and report endpoints', () => {
  assert.equal(
    matchRequest('https://www.zhipin.com/zhipin-security/web/geek/index.js'),
    'assets',
  );
  assert.equal(
    matchRequest('https://www.zhipin.com/zhipin-security/web/geek/aegis_bg.wasm'),
    'assets',
  );
  assert.equal(
    matchRequest('https://www.zhipin.com/zhipin-security/web/boss/index.js'),
    'assets',
  );
  assert.equal(
    matchRequest('https://static.zhipin.com/zhipin-boss/index/v11778/static/js/risk-detection.js'),
    'assets',
  );
  for (const url of [
    'https://logapi.zhipin.com/dap/api/json',
    'https://shink.zhipin.com/wapi/dapCommon/json',
    'https://apm-fe.zhipin.com/wapi/zpApm/httpMetrics/report',
    'https://warlock.zhipin.com/wapi/warlock/cross/event/visible/client/fetch',
  ]) {
    assert.equal(matchRequest(url), 'reports', url);
  }
  assert.ok(requestPatterns.some(
    ({ urlPattern }) => urlPattern === 'https://www.zhipin.com/zhipin-security/web/geek/*',
  ));
});

test('only the official landing page receives the client flag in its main world', async () => {
  const scripts = extensionManifest.content_scripts.filter(script => script.js.includes('landing.js'));
  assert.deepEqual(scripts, [{
    matches: ['https://boss-cli.com/*'], js: ['landing.js'], run_at: 'document_start', world: 'MAIN',
  }]);
  const { runInNewContext } = await import('node:vm');
  const window = {};
  runInNewContext(await readFile(join(root, 'extension/landing.js'), 'utf8'), { window });
  assert.deepEqual(Reflect.ownKeys(window), ['__BOSS_CLI__']);
  assert.deepEqual(Object.getOwnPropertyDescriptor(window, '__BOSS_CLI__'), {
    value: true, writable: false, enumerable: false, configurable: false,
  });
});

test('content guard is configured for hidden sibling frames', () => {
  const guard = extensionManifest.content_scripts[0];
  assert.equal(guard.all_frames, true);
  assert.equal(guard.match_about_blank, true);
  assert.equal(guard.match_origin_as_fallback, true);
});

test('debugger attaches before a guarded navigation commits', async () => {
  const listeners = {};
  const calls = [];
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
      onMessage: { addListener() {} },
      getURL: path => 'chrome-extension://test/' + path,
    },
    webNavigation: {
      onBeforeNavigate: { addListener(listener) { listeners.beforeNavigate = listener; } },
      onCommitted: { addListener(listener) { listeners.committed = listener; } },
    },
    debugger: {
      attach: async (target, version) => {
        calls.push({ kind: 'attach', tabId: target.tabId, version });
      },
      detach: async target => {
        calls.push({ kind: 'detach', tabId: target.tabId });
      },
      sendCommand: async (target, method, params) => {
        calls.push({ kind: 'send', tabId: target.tabId, method, params });
      },
      onEvent: { addListener() {} },
      onDetach: { addListener() {} },
    },
    tabs: {
      onRemoved: { addListener() {} },
      query: async () => [],
      get: async tabId => ({ id: tabId, url: 'https://www.zhipin.com/web/geek/jobs' }),
    },
  };

  await import('../extension/background.js');
  assert.equal(typeof listeners.beforeNavigate, 'function');
  listeners.beforeNavigate({
    tabId: 7,
    frameId: 0,
    url: 'https://www.zhipin.com/web/geek/jobs',
  });
  await waitFor(() => calls.some(
    call => call.kind === 'send' && call.method === 'Fetch.enable',
  ));
  const attach = calls.find(call => call.kind === 'attach');
  const fetch = calls.find(call => call.kind === 'send' && call.method === 'Fetch.enable');
  assert.deepEqual(attach, { kind: 'attach', tabId: 7, version: '1.3' });
  assert.ok(fetch.params.patterns.some(
    ({ urlPattern }) => urlPattern === 'https://www.zhipin.com/zhipin-security/web/geek/*',
  ));
});

test('page guard reaches about:blank, srcdoc and blob frames', {
  skip: process.platform !== 'win32' ? 'frame probe uses the Windows client Chrome' : false,
  timeout: 60000,
}, async t => {
  const chromePath = join(root, '.client-build', 'BossCLI', 'chrome-win64', 'chrome.exe');
  assert.ok(existsSync(chromePath), 'run pnpm run build:client before the extension test');

  const temp = await mkdtemp(join(tmpdir(), 'boss-guard-test-'));
  const profile = join(temp, 'profile');
  const extension = join(temp, 'extension');
  let chrome;
  let server;
  let socket;
  t.after(async () => {
    try { socket?.close(); } catch {}
    if (chrome && chrome.exitCode === null) {
      chrome.kill();
      await Promise.race([once(chrome, 'exit'), delay(3000)]);
    }
    server?.close();
    await delay(300);
    try {
      await rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch (error) {
      console.error('[extension test] temp cleanup failed:', error);
    }
  });

  const guardConfig = extensionManifest.content_scripts[0];
  const adaptedGuard = pageGuard.replace(
    /^([ \t]*)if \(self\.origin !== 'https:\/\/www\.zhipin\.com'\) return;\r?$/m,
    "$1if (!self.origin.startsWith('http://127.0.0.1')) return;",
  );
  assert.notEqual(adaptedGuard, pageGuard, 'page-guard origin check moved');
  await mkdir(extension);
  const pointer = extensionManifest.content_scripts.find(script => script.js.includes('pointer.js'));
  assert.equal(pointer.world, 'ISOLATED');
  await writeFile(join(extension, 'pointer.js'), await readFile(join(root, 'extension', 'pointer.js')));
  await writeFile(join(extension, 'page-guard.js'), adaptedGuard);
  await writeFile(join(extension, 'manifest.json'), JSON.stringify({
    manifest_version: 3,
    name: 'Boss guard test',
    permissions: ['storage'],
    version: '0.0.0',
    content_scripts: [{
      matches: ['http://127.0.0.1/*'],
      js: guardConfig.js,
      run_at: guardConfig.run_at,
      world: guardConfig.world,
      all_frames: guardConfig.all_frames,
      match_about_blank: guardConfig.match_about_blank,
      match_origin_as_fallback: guardConfig.match_origin_as_fallback,
    }, pointer],
  }));

  const html = `<!doctype html><meta charset="utf-8"><title>PROBE</title>
<script>
window.__probe = { top: { webdriver: navigator.webdriver } };
document.addEventListener('DOMContentLoaded', () => {
  const blank = document.createElement('iframe');
  document.body.appendChild(blank);
  const srcdoc = document.createElement('iframe');
  srcdoc.srcdoc = '<script>parent.__probe.srcdoc = { webdriver: navigator.webdriver };<\\/script>';
  document.body.appendChild(srcdoc);
  const blob = document.createElement('iframe');
  blob.src = URL.createObjectURL(new Blob(
    ['<script>parent.__probe.blob = { webdriver: navigator.webdriver };<\\/script>'],
    { type: 'text/html' },
  ));
  document.body.appendChild(blob);
  setTimeout(() => {
    window.__probe.blank = { webdriver: blank.contentWindow.navigator.webdriver };
    window.__probe.srcdocLate = { webdriver: srcdoc.contentWindow.navigator.webdriver };
    window.__probe.blobLate = { webdriver: blob.contentWindow.navigator.webdriver };
    document.title = 'DONE';
  }, 800);
});
</script><body></body>`;
  server = createServer((request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const fixture = 'http://127.0.0.1:' + server.address().port + '/fixture.html';

  chrome = spawn(chromePath, [
    '--headless=new',
    '--lang=zh-CN',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-infobars',
    '--enable-automation',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    '--disable-extensions-except=' + extension,
    '--load-extension=' + extension,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let browserSocket;
  const browserTimer = setTimeout(() => chrome.kill(), 30000);
  for await (const line of createInterface({ input: chrome.stderr })) {
    if (line.startsWith('DevTools listening on ')) {
      browserSocket = line.slice('DevTools listening on '.length).trim();
      break;
    }
  }
  clearTimeout(browserTimer);
  assert.ok(browserSocket, 'Chrome did not expose CDP');
  const cdpPort = new URL(browserSocket).port;

  let page;
  for (let attempt = 0; attempt < 100 && !page; attempt++) {
    const targets = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/list')).json();
    page = targets.find(target => target.type === 'page');
    if (!page) await delay(100);
  }
  assert.ok(page, 'page target missing');

  socket = new WebSocket(page.webSocketDebuggerUrl);
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) pending.get(message.id)?.(message);
  };
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, message => {
      if (message.error) reject(new Error(method + ': ' + message.error.message));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });

  try {
    const base = await send('Runtime.evaluate', {
      expression: 'navigator.webdriver',
      returnByValue: true,
    });
    assert.equal(base.exceptionDetails, undefined);
    assert.equal(base.result.value, true, '--enable-automation must expose navigator.webdriver');

    await send('Page.enable');
    await send('Page.navigate', { url: fixture });
    for (let attempt = 0; attempt < 100; attempt++) {
      const { result } = await send('Runtime.evaluate', {
        expression: 'location.href + "|" + document.title',
        returnByValue: true,
      });
      if (result.value === fixture + '|DONE') break;
      await delay(100);
    }
    const evaluated = await send('Runtime.evaluate', {
      expression: 'JSON.stringify(window.__probe)',
      returnByValue: true,
    });
    assert.equal(evaluated.exceptionDetails, undefined);
    const probe = JSON.parse(evaluated.result.value);
    for (const name of ['top', 'srcdoc', 'blob', 'blank', 'srcdocLate', 'blobLate']) {
      assert.equal(probe[name]?.webdriver, false, name + ' was not guarded');
    }
    await t.test('ordinary mouse input never creates an AI pointer', async () => {
      const evaluate = async expression => {
        const {result, exceptionDetails} = await send('Runtime.evaluate', {expression, returnByValue:true});
        assert.equal(exceptionDetails, undefined);
        return result.value;
      };
      await evaluate(`document.body.replaceChildren(document.createElement('button'));
        document.body.style.height = '3000px';
        const button = document.querySelector('button');
        button.style.cssText = 'width:300px;height:120px';
        button.onclick = () => button.textContent = 'clicked';`);
      const visible = '!!document.querySelector("html > div[inert][aria-hidden=true]")';
      const mouse = (type, x, buttons) => send('Input.dispatchMouseEvent',
        {type, x, y:50, button:'left', buttons, clickCount:1});
      await mouse('mousePressed', 40, 1);
      await mouse('mouseReleased', 40, 0);
      assert.equal(await evaluate(visible), false);
      assert.equal(await evaluate('button.textContent'), 'clicked');
      await mouse('mousePressed', 40, 1);
      await mouse('mouseMoved', 190, 1);
      await mouse('mouseReleased', 190, 0);
      assert.equal(await evaluate('document.elementFromPoint(190, 50) === button'), true);
      assert.equal(await evaluate(visible), false);
      await send('Input.dispatchMouseEvent', {type:'mouseWheel', x:80, y:50, deltaX:0, deltaY:160});
      await delay(120);
      assert.equal(await evaluate(visible), false);
      assert.equal(await evaluate('scrollY > 0'), true);
    });
  } finally {
    socket?.close();
  }
});
