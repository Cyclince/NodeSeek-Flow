import assert from 'node:assert/strict';
import {stayAdapter} from '../userscript/stay.mjs';
import {holdInitialForumLayout} from '../userscript/layout-gate.mjs';

export async function checkStayCompatibility() {
  const values = {};
  const changes = new Set();
  const removedMenus = [];
  const context = {
    uuid: 'test-script',
    browser: {
      runtime: {lastError: null},
      storage: {
        local: {
          get(key, callback) {
            queueMicrotask(() => callback(key === null ? {...values} : {[key]: values[key]}));
          },
          set(patch, callback) {
            queueMicrotask(() => {
              const changed = {};
              for (const [key, newValue] of Object.entries(patch)) {
                changed[key] = {oldValue: values[key], newValue};
                values[key] = newValue;
              }
              for (const listener of changes) listener(changed, 'local');
              callback();
            });
          },
          remove(key, callback) {
            queueMicrotask(() => {
              delete values[key];
              callback();
            });
          },
        },
        onChanged: {
          addListener: listener => changes.add(listener),
          removeListener: listener => changes.delete(listener),
        },
      },
    },
  };
  const gm = {registerMenuCommand: () => 123};
  const first = stayAdapter(gm, context, title => removedMenus.push(title));
  const second = stayAdapter(gm, context, title => removedMenus.push(title));
  const notifications = [];
  const listener = second.addValueChangeListener('nsf-us-v1:local', (...args) => notifications.push(args));
  await first.setValue('nsf-us-v1:local', {theme: 'dark'});
  assert.deepEqual(await second.getValue('nsf-us-v1:local'), {theme: 'dark'}, 'Another Stay instance must read the completed write');
  assert.deepEqual(notifications, [['nsf-us-v1:local', undefined, {theme: 'dark'}, true]]);
  values._other_script_private = 'unrelated';
  assert.deepEqual(await first.listValues(), ['nsf-us-v1:local']);
  await assert.rejects(first.getValue('unrelated'), /存储键无效/);
  second.removeValueChangeListener(listener);
  assert.equal(changes.size, 0);
  await first.deleteValue('nsf-us-v1:local');
  assert.equal(await second.getValue('nsf-us-v1:local'), undefined);
  const title = first.registerMenuCommand('快捷设置', () => {});
  first.registerMenuCommand('快捷设置 🔴', () => {}, {id: title});
  assert.deepEqual(removedMenus, ['快捷设置']);
  assert.equal(stayAdapter(gm, null), gm);

  function gateFixture(nativeSheet, readyState = 'loading') {
    const attached = [];
    const marks = [];
    const timers = new Map();
    const events = new Map();
    const attributes = new Map();
    const root = {
      append: node => attached.push(node),
      setAttribute: (key, value) => attributes.set(key, value),
    };
    const body = {};
    let nextTimer = 0;
    const win = {
      document: {
        documentElement: root, head: root, body, readyState,
        createElement: () => ({remove() {attached.splice(attached.indexOf(this), 1);}}),
      },
      MutationObserver: class {observe() {} disconnect() {}},
      getComputedStyle: node => ({
        getPropertyValue: () => nativeSheet && node === root ? 'active' : '',
        visibility: nativeSheet && node === body ? 'hidden' : 'visible',
      }),
      performance: {mark: value => marks.push(value)},
      setTimeout: callback => {const id = ++nextTimer; timers.set(id, callback); return id;},
      clearTimeout: id => timers.delete(id),
      addEventListener: (key, callback) => events.set(key, callback),
      removeEventListener: key => events.delete(key),
    };
    return {win, attached, marks, timers, events, attributes};
  }

  const native = gateFixture(true);
  const reveal = holdInitialForumLayout(native.win);
  assert.equal(native.attached.length, 0, 'Native CSS must keep its original animation deadline');
  assert.deepEqual(native.marks, ['NodeSeek Flow: Safari sheet holding']);
  reveal();
  reveal();
  assert(native.attributes.has('data-flow-layout-ready'));
  assert.equal(native.timers.size, 0);
  assert.equal(native.events.size, 0);
  assert.equal(native.marks.filter(mark => mark.includes('reveal')).length, 1);

  const fallback = gateFixture(false);
  holdInitialForumLayout(fallback.win);
  assert.equal(fallback.attached.length, 1);
  [...fallback.timers.values()][0]();
  assert.equal(fallback.attached.length, 0);
  assert(fallback.attributes.has('data-flow-layout-ready'));
  assert(fallback.marks.includes('NodeSeek Flow: reveal (timeout)'));

  const complete = gateFixture(false, 'complete');
  holdInitialForumLayout(complete.win);
  assert.equal(complete.attached.length, 0, 'Late injection must avoid starting a new content hold');
  complete.events.get('pagehide')();
  assert.equal(complete.timers.size, 0);
  assert(complete.marks.includes('NodeSeek Flow: reveal (navigation)'));
  console.log('Stay storage, menu and startup recovery checks passed.');
}
