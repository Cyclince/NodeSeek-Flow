import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {stayAdapter} from '../userscript/stay.mjs';
import {stayNodeImageSession,userscriptStorage} from '../userscript/storage.mjs';
import {holdInitialForumLayout} from '../userscript/layout-gate.mjs';

export async function checkStayCompatibility() {
  const runtime = await readFile(new URL('../userscript/runtime.mjs', import.meta.url), 'utf8');
  const tabSource = runtime.slice(runtime.indexOf(' async function openTab('), runtime.indexOf(' async function target('));
  const openedTabs = new Map();
  const openedURLs = [];
  const openTab = runInNewContext(tabSource + '\nopenTab;', {
    realURL: value => value,
    URL, crypto: {randomUUID: () => 'open-ticket'}, numeric: () => 42,
    prefix: 'nsf-us-v1:', openedTabs,
    gm: {
      setValue: async () => {},
      openInTab: url => {openedURLs.push(url);},
    },
  });
  const opened = await openTab({url: 'https://www.nodeseek.com/?flow-userscript=nodeimage-connect#auth-ticket'}, 'watch-ticket');
  assert.equal(opened.id, 42);
  assert.equal(openedURLs.length, 1, 'Stay opened the authorization page even without returning a tab handle');
  assert.equal(openedTabs.size, 0, 'Tabs without a close handle use the normal peer fallback');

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

  const nodeImageBackground = await readFile(new URL('../src/nodeimage-background.js', import.meta.url), 'utf8');
  const connectPage = 'chrome-extension://nodeseek-flow-userscript/nodeimage-connect.html';
  const ticket = 'a'.repeat(36);
  const editor = {tab: {id: 1}, documentId: 'editor'};
  const helper = {tab: {id: 2}, documentId: 'helper', url: connectPage + '#' + ticket};
  const firstStore = userscriptStorage(first);
  const secondStore = userscriptStorage(second);
  const firstSession = stayNodeImageSession(firstStore.session, first);
  const secondSession = stayNodeImageSession(secondStore.session, second);
  let confirmed = true;
  let saved = 0;
  function broker(session) {
    return runInNewContext(nodeImageBackground + '\nniDispatch;', {
      indexedDB: {},
      nodeImageCredentialDB: () => ({}),
      nodeImageWorker: () => ({auto: async () => {saved++;}}),
      userTagsScope: async () => 'scope',
      confirmTagPreview: () => {},
      chrome: {
        storage: {session, local: {get: async () => ({})}},
        runtime: {getURL: () => connectPage},
        tabs: {
          create: async ({url}) => assert.equal(url, helper.url),
          sendMessage: async (tab, message, target) => {
            assert.equal(tab, editor.tab.id);
            assert.equal(target.documentId, editor.documentId);
            assert.equal(message.ticket, ticket);
            return {ok: confirmed};
          },
          update: async () => {
            assert.equal((await session.get('flowNiTicket')).flowNiTicket, undefined);
            return editor.tab;
          },
        },
      },
    });
  }
  await broker(firstSession)({type: 'nodeimage:connect', ticket, account: 'account'}, editor);
  firstStore.dispose();
  const authorize = broker(secondSession);
  confirmed = false;
  await assert.rejects(authorize({type: 'nodeimage:auto', ticket}, helper), /expired/);
  assert.equal(saved, 0);
  confirmed = true;
  assert.equal((await authorize({type: 'nodeimage:auto', ticket}, helper)).connected, true);
  await assert.rejects(authorize({type: 'nodeimage:return', ticket}, {...helper, documentId: 'other'}), /expired/);
  await authorize({type: 'nodeimage:return', ticket}, helper);
  await assert.rejects(authorize({type: 'nodeimage:auto', ticket}, helper), /expired/);
  assert.equal(saved, 1);
  await secondSession.set({flowNiTicket: {ticket, expires: Date.now() - 1}});
  await assert.rejects(authorize({type: 'nodeimage:auto', ticket}, helper), /expired/);
  secondStore.dispose();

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
  console.log('Stay storage, NodeImage authorization, menu and startup recovery checks passed.');
}
