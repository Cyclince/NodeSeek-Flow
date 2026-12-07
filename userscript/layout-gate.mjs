// Hold the forum content while keeping the themed canvas visible.
export function holdInitialForumLayout(win) {
  const doc = win.document;
  const limit = 900;
  const style = doc.createElement('style');
  style.textContent = `
    @keyframes flow-layout-fallback {
      from { opacity: 0; visibility: hidden; }
      to { opacity: 1; visibility: visible; }
    }
    body:has(#nsk-head, #nsk-frame) {
      animation: flow-layout-fallback ${limit}ms step-end !important;
    }
  `;

  function attach() {
    const parent = doc.head || doc.documentElement;
    if (!parent) return false;
    parent.append(style);
    win.performance.mark('NodeSeek Flow: hold layout');
    return true;
  }

  const observer = new win.MutationObserver(() => {
    if (attach()) observer.disconnect();
  });
  const root = doc.documentElement;
  const nativeSheet = root && win.getComputedStyle(root)
    .getPropertyValue('--nodeseek-flow-safari-startup').trim() === 'active';
  if (nativeSheet) {
    const hidden = doc.body && win.getComputedStyle(doc.body).visibility === 'hidden';
    win.performance.mark(`NodeSeek Flow: Safari sheet${hidden ? ' holding' : ''}`);
  } else if (doc.readyState === 'loading' && !attach()) {
    observer.observe(doc, {childList: true});
  }
  const leaving = () => reveal('navigation');
  let timer = win.setTimeout(() => reveal('timeout'), limit);
  win.addEventListener('pagehide', leaving, {once: true});

  function reveal(reason = 'ready') {
    if (timer === null) return;
    win.clearTimeout(timer);
    timer = null;
    observer.disconnect();
    doc.documentElement?.setAttribute('data-flow-layout-ready', '');
    style.remove();
    win.removeEventListener('pagehide', leaving);
    win.performance.mark(`NodeSeek Flow: reveal (${reason})`);
  }

  return reveal;
}
