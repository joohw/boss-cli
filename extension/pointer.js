(() => {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;contain:strict!important';
  const root = host.attachShadow({mode: 'closed'});
  function svg(parent, tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }

  const layer = svg(root, 'svg', {
    width: '100%', height: '100%', fill: 'none', stroke: '#fff',
    'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
  });
  const trail = svg(layer, 'path', {stroke: '#0d9488', 'stroke-width': 3, 'stroke-dasharray': '3 6'});
  const point = svg(layer, 'g', {});
  const pulse = svg(point, 'circle', {r: 16, fill: '#14b8a633', stroke: '#14b8a6'});
  const icon = svg(point, 'g', {filter: 'drop-shadow(0px 2px 2px #0006)'});
  const cursor = svg(icon, 'path', {fill: '#0d9488', d: 'M0 0 L7 24 L11 15 L21 13 Z'});
  const wheel = svg(icon, 'g', {});
  svg(wheel, 'circle', {r: 15, fill: '#0d9488'});
  svg(wheel, 'path', {d: 'M0 -7V7 M-6 1L0 7L6 1'});

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const position = ({x, y}) => 'translate(' + x + 'px,' + y + 'px)';
  let current;
  let timer;
  let ripple;
  let revision = 0;
  pulse.style.opacity = '0';
  wheel.style.display = 'none';

  function place(next) {
    current = next;
    if (!host.isConnected) document.documentElement.append(host);
    point.style.transform = position(next);
  }

  async function restore() {
    if (document.hidden) return;
    const id = ++revision;
    const {pointer: saved} = await chrome.storage.local.get('pointer');
    if (saved && id === revision) place({
      x: Math.min(saved.x, innerWidth - 1),
      y: Math.min(saved.y, innerHeight - 1),
    });
  }
  let ready = restore();
  document.addEventListener('visibilitychange', () => { ready = restore(); });

  async function travel(next, dragging) {
    const from = current ?? {x: innerWidth / 2, y: innerHeight / 2};
    const dx = next.x - from.x, dy = next.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance && !reduced.matches) {
      place(from);
      // A shallow quadratic arc for free motion. Drag segments stay on the actual path.
      const bend = dragging ? 0 : Math.min(0.32, 180 / distance);
      const cx = Math.max(0, Math.min(innerWidth - 1, from.x + dx / 2 + dy * bend));
      const cy = Math.max(0, Math.min(innerHeight - 1, from.y + dy / 2 - dx * bend));
      const steps = dragging ? 1 : 24;
      const frames = Array.from({length: steps + 1}, (_, i) => {
        const t = i / steps, u = 1 - t;
        return {transform: position({
          x: u*u*from.x + 2*u*t*cx + t*t*next.x,
          y: u*u*from.y + 2*u*t*cy + t*t*next.y,
        })};
      });
      const duration = dragging ? Math.min(95, 18 + distance * .45) : Math.min(850, 100 + distance * .72);
      const animation = point.animate(frames, {
        duration, easing: dragging ? 'linear' : 'cubic-bezier(.4,0,.2,1)',
      });
      await animation.finished;
    }
    place(next);
  }

  function resetFeedback() {
    clearTimeout(timer);
    ripple?.cancel();
    trail.removeAttribute('d');
    wheel.style.display = 'none';
    cursor.style.display = '';
  }

  // No DOM mouse listeners. The CLI waits for each movement in this isolated world.
  globalThis.showBossPointer = async ({phase, target, origin, deltaY, last}) => {
    await ready;
    ++revision;
    if (phase === 'move') {
      resetFeedback();
      await travel(target, false);
      await chrome.storage.local.set({pointer: target});
      return;
    }
    if (phase === 'drag') {
      await travel(target, true);
      trail.setAttribute('d', 'M' + origin.x + ' ' + origin.y + 'L' + target.x + ' ' + target.y);
      if (last) await chrome.storage.local.set({pointer: target});
      clearTimeout(timer);
      timer = setTimeout(resetFeedback, 600);
      return;
    }
    if (phase === 'scroll') {
      wheel.style.display = '';
      cursor.style.display = 'none';
      wheel.setAttribute('transform', deltaY < 0 ? 'rotate(180)' : 'rotate(0)');
    }
    if (!reduced.matches) {
      ripple = pulse.animate([
        {transform: 'scale(.35)', opacity: 1},
        {transform: 'scale(2.1)', opacity: 0},
      ], {duration: 520, easing: 'ease-out'});
      cursor.animate([{transform: 'scale(1)'}, {transform: 'scale(.68)'}, {transform: 'scale(1)'}],
        {duration: 240, easing: 'ease-in-out'});
    }
    timer = setTimeout(resetFeedback, 600);
  };
})();
