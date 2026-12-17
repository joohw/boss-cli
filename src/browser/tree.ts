import { createHash } from 'node:crypto';
import type { Client } from './cdp_browser.js';

const wrappers = new Set(['generic', 'group', 'list', 'paragraph', 'section', 'none', 'LabelText']);
const noise = new Set(['InlineTextBox', 'LineBreak']);
const landmarks = new Set(['RootWebArea', 'main', 'navigation', 'banner', 'complementary', 'contentinfo', 'region', 'ListMarker']);
const states = new Set(['disabled', 'focused', 'checked', 'selected', 'expanded', 'readonly', 'required', 'pressed']);
const labels = new Set(['link', 'button', 'heading', 'tab', 'option', 'menuitem', 'checkbox', 'radio', 'switch']);

// kanzhun-mix uses U+E031..U+E03A for 0..9. Only convert salary runs, never raw node identity.
function salaryText(name: string) {
  return name.replace(/[\ue031-\ue03a]+(?:[.~-][\ue031-\ue03a]+)*(?:[kK千万]|元|薪)/gu,
    run => run.replace(/[\ue031-\ue03a]/gu, ch => String(ch.charCodeAt(0) - 0xe031)));
}

export async function readTree(client: Client) {
  const { frameTree: { frame } } = await client.send('Page.getFrameTree');
  const { nodes } = await client.send('Accessibility.getFullAXTree', { frameId: frame.id });
  if (!nodes.length) throw new Error('当前页面没有可访问性树。');
  const byId = new Map(nodes.map(node => [node.nodeId, node]));
  const refs = new Map<string, number>();
  const lines = ['URL ' + JSON.stringify(frame.url)];
  const boss = frame.url.startsWith('https://www.zhipin.com/');

  function visit(id: string, depth: number, parentLabel = '') {
    const node = byId.get(id);
    if (!node) return;
    const role: string = node.role?.value;
    const name = String(node.name?.value ?? '').trim();
    const children = node.childIds ?? [];
    if (noise.has(role) || (role === 'ListMarker' && !/\p{L}|\p{N}/u.test(name))) return;
    const text = role === 'StaticText';
    if (text && (!name || parentLabel === name)) return;
    const flags: string[] = [];
    for (const { name: key, value } of node.properties ?? []) {
      if (!states.has(key) || (role === 'RootWebArea' && key === 'focused')) continue;
      if (value.value === false && ['readonly', 'disabled', 'required', 'focused'].includes(key)) continue;
      flags.push(value.value === true ? key : key + '=' + value.value);
    }
    const anonymous = !name && !node.value && !flags.length;
    if (node.ignored || (anonymous && wrappers.has(role))) {
      for (const child of children) visit(child, depth, parentLabel);
      return;
    }
    if (role === 'listitem' && anonymous) {
      const first = lines.length;
      for (const child of children) visit(child, depth + 1);
      if (lines.length > first) lines[first] = '  '.repeat(depth) + '- ' + lines[first].trimStart();
      return;
    }
    const fields: string[] = text ? [] : [role];
    if (node.backendDOMNodeId && !landmarks.has(role) && !wrappers.has(role)) {
      // Decimal IDs cost fewer tokens than hex while keeping document and node checks.
      const ref = createHash('sha256').update(JSON.stringify([
        frame.loaderId, node.backendDOMNodeId, role, node.name?.value,
      ])).digest().readUIntBE(0, 6).toString();
      if (refs.has(ref)) throw new Error('重复节点引用 ' + ref);
      refs.set(ref, node.backendDOMNodeId);
      fields.push('[' + ref + ']');
    }
    if (name) fields.push(JSON.stringify(boss ? salaryText(name) : name));
    if (node.value) fields.push('value=' + JSON.stringify(node.value.value));
    lines.push('  '.repeat(depth) + fields.concat(flags).join(' '));

    // Only suppress text duplicated by its own semantic parent. Sibling controls remain distinct.
    const label = labels.has(role) ? name : '';
    const textOnly = label && children.length > 1 && children.every(child => byId.get(child)?.role?.value === 'StaticText');
    if (textOnly && children.map(child => byId.get(child)?.name?.value).join('').replace(/\s/g, '') === label.replace(/\s/g, '')) return;
    for (const child of children) visit(child, depth + 1, label);
  }
  visit(nodes[0].nodeId, 0);
  return { refs, text: lines.join('\n') };
}

const prepareElement = String.raw`function(mode) {
  const el = this.nodeType === 3 ? this.parentElement : this;
  if (!el?.isConnected || el.matches(':disabled, [aria-disabled=true]')) throw Error('节点失效或已禁用');
  if (mode !== "drag") el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  if (mode === "fill") {
    if (el.readOnly || !el.matches('textarea,input:not([type]),input:is([type=text],[type=search],[type=email],[type=tel],[type=url])')) {
      throw Error('需要可编辑的文本输入框');
    }
    el.focus();
    if (!el.matches(':focus')) throw Error('无法聚焦输入框');
    el.select();
    return;
  }
  const rect = el.getBoundingClientRect();
  if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight || !rect.width || !rect.height) throw Error("节点不在视口内");
  const x = (Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2;
  const y = (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2;
  if (!el.contains(el.getRootNode().elementFromPoint(x, y))) throw Error('目标不可见或被遮挡');
  return { x, y };
}`;

async function prepare(client: Client, refs: Map<string, number>, ref: string, mode: 'click' | 'fill' | 'drag') {
  const backendNodeId = refs.get(ref);
  if (!backendNodeId) throw new Error('节点不存在或引用已过期，请重新执行 boss snapshot。');
  const { object } = await client.send('DOM.resolveNode', { backendNodeId });
  const { result, exceptionDetails } = await client.send('Runtime.callFunctionOn', {
    objectId: object.objectId, functionDeclaration: prepareElement,
    arguments: [{ value: mode }], returnByValue: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value as { x: number; y: number };
}

async function dragEndpoints(client: Client, from: string, to: string) {
  if (from.startsWith('[') || to.startsWith('[')) {
    const { cssVisualViewport: viewport } = await client.send('Page.getLayoutMetrics');
    return [from, to].map(raw => {
      let point: unknown;
      try { point = JSON.parse(raw); }
      catch { throw new Error('拖拽需要两个 [x,y] 坐标'); }
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new Error('拖拽需要两个 [x,y] 坐标');
      }
      const [x, y] = point;
      if (x < 0 || y < 0 || x >= viewport.clientWidth || y >= viewport.clientHeight) {
        throw new Error('拖拽坐标超出视口 ' + raw);
      }
      return { x, y };
    });
  }
  const { refs } = await readTree(client);
  return Promise.all([from, to].map(ref => prepare(client, refs, ref, 'drag')));
}

export async function drag(client: Client, from: string, to: string) {
  const [start, end] = await dragEndpoints(client, from, to);
  const dx = end.x - start.x, dy = end.y - start.y;
  if (!dx && !dy) throw new Error('拖拽起点和终点相同');
  await client.showPointer({phase: 'move', target: start});
  const [fromNow, toNow] = await dragEndpoints(client, from, to);
  if (fromNow.x !== start.x || fromNow.y !== start.y || toNow.x !== end.x || toNow.y !== end.y) {
    throw new Error('拖拽目标在指针移动期间发生变化，请重新执行 boss snapshot。');
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...start });
  await client.showPointer({phase: 'press'});
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...start, button: 'left', buttons: 1, clickCount: 1 });
  let point = start;
  try {
    for (let i = 1; i <= 8; i++) {
      const next = { x: start.x + dx * i / 8, y: start.y + dy * i / 8 };
      await client.showPointer({phase: 'drag', origin: start, target: next, last: i === 8});
      point = next;
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point, button: 'left', buttons: 1 });
    }
  } finally {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
  }
}

export async function actOnNode(client: Client, ref: string, value?: string) {
  const point = await prepare(client, (await readTree(client)).refs, ref, value === undefined ? 'click' : 'fill');
  if (value !== undefined) {
    await client.send('Input.insertText', { text: value });
    return;
  }
  await client.showPointer({phase: 'move', target: point});
  const checked = await prepare(client, (await readTree(client)).refs, ref, 'click');
  if (checked.x !== point.x || checked.y !== point.y) {
    throw new Error('点击目标在指针移动期间发生变化，请重新执行 boss snapshot。');
  }
  await client.showPointer({phase: 'press'});
  for (const type of ['mousePressed', 'mouseReleased'] as const) {
    await client.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
}
