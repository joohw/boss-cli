#!/usr/bin/env node
import { connectBrowser } from '../browser/cdp_browser.js';
import { actOnNode, drag, readTree } from '../browser/tree.js';

const help = `Boss CLI · 本地 CDP 控制
  boss snapshot            读取当前窗口的操作树
  boss open <https-url>    在原窗口打开网址（支持 HTTP 和 HTTPS）
  boss click <ref>         点击节点
  boss drag <from> <to>    拖拽两个节点引用或两个视口坐标，如 "[100,80]" "[300,80]"
  boss fill <ref> <text>   替换输入内容
  boss press <key>         按键，如 Enter、Tab、Escape
  boss scroll <pixels>     垂直滚动，向上用负数

请先启动 Boss CLI 客户端。使用树中方括号内的引用，不含括号。
点击、拖拽和滚动会在普通网页上显示操作指针，手动鼠标不触发动效。`;

async function main([command, ...args]: string[]) {
  if (!command || ['help', '--help', '-h'].includes(command)) {
    console.log(help);
    return;
  }
  const arity = new Map([['snapshot', 0], ['open', 1], ['click', 1], ['drag', 2], ['fill', 2], ['press', 1], ['scroll', 1]]);
  if (arity.get(command) !== args.length) throw new Error('命令或参数错误。\n' + help);
  const [arg, value] = args;
  if (command === 'open' && !/^https?:\/\//i.test(arg)) throw new Error('仅支持 HTTP 或 HTTPS 网址。');
  if (command === 'scroll' && !/^-?\d+$/.test(arg)) throw new Error('滚动距离必须为整数。');

  const browser = await connectBrowser();
  try {
    switch (command) {
      case 'open':
        await browser.navigate(new URL(arg).href);
        break;
      case 'drag':
        await drag(browser, arg, value);
        break;
      case 'click':
      case 'fill':
        await actOnNode(browser, arg, value);
        break;
      case 'press':
        const keys: Record<string, number> = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Delete: 46, Home: 36, End: 35 };
        if (!Object.hasOwn(keys, arg)) throw new Error('支持的按键 ' + Object.keys(keys).join(', '));
        for (const type of ['keyDown', 'keyUp'] as const) {
          await browser.send('Input.dispatchKeyEvent', {
            type, key: arg, code: arg, windowsVirtualKeyCode: keys[arg],
            text: arg === 'Enter' && type === 'keyDown' ? '\r' : undefined,
          });
        }
        break;
      case 'scroll':
        const { cssVisualViewport } = await browser.send('Page.getLayoutMetrics');
        const point = { x: cssVisualViewport.clientWidth / 2, y: cssVisualViewport.clientHeight / 2 };
        await browser.showPointer({phase: 'move', target: point});
        await browser.showPointer({phase: 'scroll', deltaY: Number(arg)});
        await browser.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel', ...point,
          deltaX: 0, deltaY: Number(arg),
        });
        break;
    }
    console.log((await readTree(browser)).text);
  } finally {
    await browser.disconnect();
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error('[boss] ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});
