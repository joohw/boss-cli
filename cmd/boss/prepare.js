function(mode) {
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
}