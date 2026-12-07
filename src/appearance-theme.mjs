// Preserve native theme controls and persistence.
// Only explicit clicks may replace the stored Flow theme.

export function appearanceTheme(doc, {save, report = () => {}}) {
  const win = doc.defaultView;
  const selector = '#nsk-head .color-theme-switcher';
  let active = false, resolved = 'light', pending = null, saving = false;
  let internalClick = false, suspended = false, generation = 0, disconnected = false;
  const originals = new Map();
  const observer = new win.MutationObserver(() => syncNative());
  const nativeTheme = () => {
    try { return doc.cookie.match(/(?:^|;\s*)colorscheme=(light|dark)(?:;|$)/)?.[1]; }
    catch { return undefined; }
  };
  function set(node, name, value) {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
  function syncNative() {
    if (!active || suspended || !doc.body) return;
    const buttons = doc.querySelectorAll(selector);
    if (buttons.length !== 1) return;
    const button = buttons[0], theme = pending || resolved;
    const label = theme === 'dark' ? '切换为浅色主题' : '切换为深色主题';
    if (!originals.has(button)) originals.set(button, new Map(
      ['role', 'tabindex', 'aria-label', 'title'].map(name => [name, button.getAttribute(name)])));
    set(button, 'role', 'button'); set(button, 'tabindex', '0');
    set(button, 'aria-label', label); set(button, 'title', label);
    // Wait for native initialization before synchronizing the theme.

    if (!nativeTheme()) return;
    if (nativeTheme() !== theme) {
      internalClick = true;
      try { button.click(); } finally { internalClick = false; }
      // Do not fabricate native persistence when its listener is not ready.
      if (nativeTheme() !== theme) return;
    }
    // Correct late native persistence without another click or settings write.

    doc.body.classList.toggle('dark-layout', theme === 'dark');
    doc.body.classList.toggle('light-layout', theme === 'light');
    const use = button.querySelector('use');
    if (use) set(use, 'href', theme === 'dark' ? '#moon' : '#sun-one');
  }
  function restoreControls() {
    for (const [node, attrs] of originals) for (const [name, value] of attrs) {
      if (value === null) node.removeAttribute(name); else node.setAttribute(name, value);
    }
    originals.clear();
  }
  function observe() {
    observer.disconnect();
    if (!active || suspended) return;
    if (doc.body) observer.observe(doc.body, {attributes:true, attributeFilter:['class']});
    const header = doc.querySelector('#nsk-head');
    if (header) observer.observe(header, {childList:true, subtree:true, attributes:true, attributeFilter:['href']});
  }
  function paint() {
    if (!active || suspended) return;
    set(doc.documentElement, 'data-flow-style', pending || resolved);
    syncNative();
  }
  async function flush() {
    if (saving) return;
    // Keep native controls usable after extension disconnection.

    if (disconnected) { resolved = pending || resolved; pending = null; paint(); return; }
    saving = true;
    const token = generation;
    try {
      while (pending && active && !suspended && token === generation) {
        const theme = pending;
        await save(theme);
        if (token !== generation) break;
        if (pending === theme) pending = null;
        paint();
      }
    } catch (error) {
      if (token === generation) {
        if (/Extension context invalidated/i.test(String(error?.message))) {
          disconnected = true; resolved = pending || resolved; pending = null; paint();
          report('扩展已更新，主题切换仅在当前页生效；保存草稿并刷新页面后可恢复设置同步。');
        } else {
          pending = null; paint(); report('主题未保存：' + error.message);
        }
      }
    } finally { saving = false; }
  }
  function click(event) {
    if (!active || suspended || internalClick || !event.target?.closest?.(selector)) return;
    pending = (pending || resolved) === 'dark' ? 'light' : 'dark';
    // Let NS run its original click first; never cancel/replace that handler.
    win.queueMicrotask(() => { paint(); void flush(); });
  }
  function keydown(event) {
    const button = event.target?.closest?.(selector);
    if (!active || suspended || !button || !['Enter', ' '].includes(event.key) || event.repeat) return;
    if (button.matches('button,a[href],input')) return;
    event.preventDefault(); button.click();
  }
  doc.addEventListener('click', click, true);
  doc.addEventListener('keydown', keydown);
  win.addEventListener('load', syncNative);
  return {
    sync(settings, effectiveTheme) {
      suspended = false;
      const next = !!settings;
      if (active && !next) { generation++; pending = null; }
      active = next; if (!disconnected) resolved = effectiveTheme || 'light';
      if (active) paint(); else restoreControls();
      observe();
    },
    suspend() { suspended = true; generation++; pending = null; observer.disconnect(); },
    dispose() {
      this.suspend(); active = false; restoreControls();
      doc.removeEventListener('click', click, true);
      doc.removeEventListener('keydown', keydown);
      win.removeEventListener('load', syncNative);
    }
  };
}
