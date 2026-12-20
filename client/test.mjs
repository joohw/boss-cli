import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { cp, readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';

import path from 'node:path';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

// Test instrumentation connects only to the isolated page just created by launch().
async function inspectPage(page) {
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await once(socket, 'open');
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const callback = pending.get(message.id);
    if (!callback) return;
    pending.delete(message.id);
    if (message.error) callback.reject(new Error(message.error.message));
    else callback.resolve(message.result);
  };
  socket.onclose = () => {
    for (const callback of pending.values()) callback.reject(new Error('Test page closed'));
  };
  return {
    send(method, params) {
      return new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    disconnect() { socket.close(); },
  };
}

const root = path.resolve('.client-build/BossCLI');
const locales = await readdir(path.join(root, 'chrome-win64/locales'));
assert.ok(locales.includes('zh-CN.pak'));
for (const file of locales) assert.match(file, /^zh-CN(_(FEMININE|MASCULINE|NEUTER))?\.pak$/);
const home = 'https://boss-cli.com/skill';
assert.ok((await readFile('client/BossCLI.cs', 'utf8')).includes('string home = "' + home + '"'));
const profile = await mkdtemp(path.join(tmpdir(), 'boss-cli-test-'));
const runCli = async (...args) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path'));
  env.PATH = path.join(root, 'bin');
  return (await promisify(execFile)('boss.exe', args, { env, cwd: profile })).stdout;
};
assert.match(await runCli('help'), /Boss CLI · 本地 CDP 控制/);
await assert.rejects(runCli('invalid'), { code: 1, stderr: /命令或参数错误/ });
const server = createServer((_, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<title>Fixture</title><body style="height:4000px">
    <input aria-label="查询" value="old">
    <button onclick="this.textContent='完成'">提交</button>
    <button onmousedown="window.held=true">起点</button>
    <button onmousemove="if(window.held && event.buttons===1) window.moved=true"
      onmouseup="if(window.moved && !event.buttons) this.textContent='拖拽完成'">终点</button>
    <ul><li><a href="/a">甲</a><a href="/x">收藏</a></li>
        <li><a href="/b">乙</a><a href="/y">收藏</a></li></ul>
    <span>薪资待遇</span><input type="checkbox" aria-label="远程"></body>`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port;

async function launch(args, { port = 0, headless = true } = {}) {
  const processHandle = spawn(path.join(root, 'chrome-win64/chrome.exe'), [
    ...(headless ? ['--headless=new'] : []), '--lang=zh-CN', '--no-first-run', '--no-default-browser-check', '--disable-infobars', '--disable-features=NtpFooter',
    '--silent-debugger-extension-api', '--remote-debugging-port=' + port, '--user-data-dir=' + profile, ...args,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const timer = setTimeout(() => processHandle.kill(), 30000);
  const lines = createInterface({ input: processHandle.stderr });
  for await (const line of lines) {
    if (line.startsWith('DevTools listening on ')) {
      process.env.BOSS_CLI_REMOTE_DEBUGGING_PORT = new URL(line.split(' ').pop()).port;
      break;
    }
  }
  clearTimeout(timer);
  if (processHandle.exitCode !== null) throw new Error('Chrome startup failed');
  const origin = 'http://127.0.0.1:' + process.env.BOSS_CLI_REMOTE_DEBUGGING_PORT;
  const pages = async () => (await (await fetch(origin + '/json/list')).json()).filter(t => t.type === 'page');
  const deadline = Date.now() + 10000;
  const expected = args.includes('about:blank') ? 'about:blank' : home;
  let initialPages;
  while ((initialPages = await pages()).length !== 1 || initialPages[0].url !== expected) {
    if (Date.now() > deadline) {
      const current = await pages();
      const exit = once(processHandle, 'exit');
      processHandle.kill();
      await exit;
      throw new Error('Window startup timed out: ' + JSON.stringify(current));
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return {
    pages,
    initialPage: initialPages[0],
    async close() {
      const exit = once(processHandle, 'exit');
      if (args.includes('about:blank')) processHandle.kill();
      else {
        const client = await inspectPage(initialPages[0]);
        await client.send('Browser.close');
        client.disconnect();
      }
      await exit;
    },
  };
}

// Invoke the packaged launcher's entry after argument parsing, with the isolated test profile.
// Windows PowerShell loads the same .NET Framework assembly as the installed shortcut.
const relaunch = port => promisify(execFile)('powershell.exe', [
  '-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    $type = [Reflection.Assembly]::LoadFile("$env:TEST_ROOT\\BossCLI.exe").GetType('BossCLI')
    $method = $type.GetMethod('Launch', [Reflection.BindingFlags]'Static,NonPublic')
    $method.Invoke($null, @($env:TEST_ROOT, $env:TEST_PROFILE, [int]$env:TEST_PORT))
  `,
], { env: { ...process.env, TEST_ROOT: root, TEST_PROFILE: profile, TEST_PORT: String(port) } });

async function testRelaunch() {
  const reserved = createServer();
  await new Promise(resolve => reserved.listen(0, '127.0.0.1', resolve));
  const port = reserved.address().port;
  try {
    await assert.rejects(relaunch(port), new RegExp('127\\.0\\.0\\.1:' + port));
  } finally {
    await new Promise(resolve => reserved.close(resolve));
  }
  const browser = await launch(['--boss-cli-client', 'about:blank'], { port, headless: false });
  try {
    const client = await inspectPage(browser.initialPage);
    try {
      const { windowId } = await client.send('Browser.getWindowForTarget');
      await client.send('Target.createTarget', { url, background: true });
      const tabIds = async () => (await browser.pages()).map(p => p.id).sort();
      const before = await tabIds();
      assert.equal(before.length, 2);
      await client.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
      const state = async () => (await client.send('Browser.getWindowBounds', { windowId })).bounds.windowState;
      await assert.rejects(relaunch(server.address().port), /BOSS_CLI_REMOTE_DEBUGGING_PORT/);
      assert.equal(await state(), 'minimized');
      await relaunch(port);
      const deadline = Date.now() + 5000;
      while (await state() === 'minimized') {
        if (Date.now() > deadline) throw new Error('重复启动未恢复窗口');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.deepEqual(await tabIds(), before);
      assert.equal((await client.send('Browser.getWindowForTarget')).windowId, windowId);
      assert.equal((await client.send('Target.getTargetInfo')).targetInfo.url, 'about:blank');
      assert.equal((await client.send('Runtime.evaluate', { expression: 'document.visibilityState' })).result.value, 'visible');
      console.log('重复启动恢复原窗口、保留当前标签页、拒绝端口冲突通过');
    } finally {
      client.disconnect();
    }
  } finally {
    await browser.close();
  }
}

try {
  const bundled = path.join(root, 'extension');
  const moved = path.join(profile, 'updated-extension');
  await cp(bundled, moved, {recursive:true});
  const installed = await readdir(root);
  for (const name of ['cli', 'browser', 'update.mjs', 'package.json']) {
    assert.ok(!installed.includes(name), 'Unexpected legacy runtime file ' + name);
  }
  assert.equal(await runCli('--extension-resolve', path.join(profile, '测试 updates')), bundled);
  for (const run of ['首次启动', '复用配置']) {
    const browser = await launch(['--boss-cli-client', home, '--host-resolver-rules=MAP boss-cli.com ~NOTFOUND',
      ...(run === '复用配置' ? ['--disable-gpu'] : []),
      '--load-extension=' + (run === '首次启动' ? bundled : moved)]);
    try {
      const page = browser.initialPage;
      const client = await inspectPage(browser.initialPage);
      const evaluate = async expression => {
        const { result, exceptionDetails } = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        assert.equal(exceptionDetails, undefined);
        return result.value;
      };
      assert.equal(page.url, home);
      const before = await client.send('Browser.getWindowForTarget');
      const tree = await runCli('open', url);
      assert.match(await runCli('snapshot'), /提交/);
      assert.equal(tree.match(/"提交"/g)?.length, 1);
      const duplicates = [...tree.matchAll(/link \[(\d+)\] "收藏"/g)];
      assert.equal(duplicates.length, 2);
      assert.notEqual(duplicates[0][1], duplicates[1][1]);
      assert.match(tree, /\[\d+\] "薪资待遇"/);
      assert.match(tree, /"远程" checked=false/);
      assert.doesNotMatch(tree, /StaticText|ListMarker|readonly=false|listitem/);
      assert.equal((await client.send('Browser.getWindowForTarget')).windowId, before.windowId);
      assert.deepEqual((await browser.pages()).map(p => p.id), [page.id]);
      const input = tree.match(/textbox \[(\w+)\]/)?.[1];
      const button = tree.match(/button \[(\w+)\]/)?.[1];
      assert.ok(input && button, tree);
      assert.match(await runCli('fill', input, '新内容'), /新内容/);
      assert.doesNotMatch(await runCli('fill', input, ''), /新内容/);
      await runCli('press', 'Tab');
      const pointers = 'document.querySelectorAll("html > div[inert][aria-hidden=true]").length';
      assert.equal(await evaluate(pointers), run === '首次启动' ? 0 : 1);
      assert.match(await runCli('click', button), /完成/);
      assert.equal(await evaluate(pointers), 1);
      const source = tree.match(/button \[(\w+)\] "起点"/)?.[1];
      const target = tree.match(/button \[(\w+)\] "终点"/)?.[1];
      assert.ok(source && target, tree);
      await assert.rejects(runCli('drag', source, button), /引用已过期/);
      assert.equal(await evaluate('!!window.held'), false);
      assert.match(await runCli('drag', source, target), /拖拽完成/);
      await evaluate('window.held = window.moved = false');
      const points = await evaluate('Array.from(document.querySelectorAll("button")).slice(-2).map(el => { const r = el.getBoundingClientRect(); return JSON.stringify([r.x+r.width/2,r.y+r.height/2]); })');
      await assert.rejects(runCli('drag', points[0], '[-1,20]'), /超出视口/);
      assert.equal(await evaluate('window.held'), false);
      await runCli('drag', ...points);
      assert.equal(await evaluate('window.moved'), true);
      await runCli('scroll', '600');
      assert.ok(await evaluate('window.scrollY > 0'));
      await new Promise(resolve => setTimeout(resolve, 900));
      assert.equal(await evaluate(pointers), 1);
      await runCli('open', url);
      await assert.rejects(runCli('fill', input, '不应写入'), /引用已过期/);
      assert.match(await runCli('snapshot'), /old/);
      const tab = await client.send('Target.createTarget', { url: 'chrome://newtab/' });
      const deadline = Date.now() + 10000;
      while (!(await browser.pages()).some(t => t.id === tab.targetId && t.url === home)) {
        if (Date.now() > deadline) throw new Error('新标签页未跳转到 ' + home);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      await runCli('open', url + '/second');
      assert.match(await runCli('snapshot'), /\/second"/);
      assert.equal((await browser.pages()).length, 2);
      await client.send('Target.activateTarget', { targetId: page.id });
      assert.doesNotMatch(await runCli('snapshot'), /\/second"/);
      await client.send('Target.closeTarget', tab);
      client.disconnect();
      console.log(run + '、新标签页跳转、同窗口导航、跨进程节点操作通过');
    } finally {
      await browser.close();
    }
  }
  const ordinary = await launch(['about:blank']);
  try {
    await assert.rejects(runCli('snapshot'), /其他浏览器占用/);
    await assert.rejects(relaunch(process.env.BOSS_CLI_REMOTE_DEBUGGING_PORT), /--boss-cli-client/);
    assert.equal((await ordinary.pages()).length, 1);
  } finally {
    await ordinary.close();
  }
  await assert.rejects(runCli('snapshot'), /无法连接 Boss CLI/);
  console.log('普通浏览器和未启动场景均拒绝连接');
  await testRelaunch();
} finally {
  server.close();
  await rm(profile, { recursive: true, force: true });
}
