import {tagPerson, tagUserId} from './user-tags-core.mjs';

export const MESSAGE_CONTACTS_KEY = 'flowMessageContactsV1';

export function messageContactScope(sender, extensionId, account) {
  if (sender?.id !== extensionId || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || sender.tab.incognito || !tagUserId(account)) return null;
  try {
    const url = new URL(sender.url);
    if (!['https://www.nodeseek.com', 'https://nodeseek.com'].includes(url.origin) || !/^\/notification\/?$/.test(url.pathname) || url.username || url.password || (sender.origin && sender.origin !== url.origin)) return null;
    return `${url.origin}|${account}`;
  } catch { return null; }
}

function contactTime(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
}

export function messageContactsStore(storage) {
  let queue = Promise.resolve();
  async function run(action, scope, message) {
    const key = `${MESSAGE_CONTACTS_KEY}:${scope}`;
    const raw = (await storage.get(key))[key];
    const state = raw === undefined ? {version:1, revision:0, entries:[]} : raw;
    if (state?.version !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0 || !Array.isArray(state.entries)) throw Error('联系人数据格式未知');
    const entries = state.entries.map(entry => {
      const person = tagPerson(entry);
      if (!contactTime(entry.lastMessage) || !Number.isSafeInteger(entry.pin) || entry.pin < 0 || entry.pin > state.revision) throw Error('联系人数据异常');
      if (entry.note !== undefined && (typeof entry.note !== 'string' || entry.note.length > 80)) throw Error('备注数据异常');
      return {...person, lastMessage:entry.lastMessage, pin:entry.pin, ...(entry.note ? {note:entry.note} : {})};
    });
    const revision = state.revision + 1;
    if (action === 'get') return {revision:state.revision, entries};
    const person = tagPerson(message.person);
    if (person.uid === scope.split('|')[1] || !contactTime(message.person.lastMessage)) throw Error('联系人无效');
    if (action === 'note' && (person.uid === '5230' || typeof message.note !== 'string' || message.note.length > 80 || /[\u0000-\u001f\u007f]/.test(message.note))) throw Error('备注格式无效');
    if (action !== 'note' && action !== 'remember' && !(action === 'pin' && typeof message.pinned === 'boolean')) throw Error('操作无效');
    const prior = entries.find(entry => entry.uid === person.uid);
    if (!prior && action === 'pin' && !message.pinned) return {revision:state.revision, entries};
    if (action === 'note' && (message.previous ?? '') !== (prior?.note ?? '')) throw Error('备注已在其他页面修改');
    if (action === 'note' && !prior && !message.note.trim()) return {revision:state.revision, entries};
    const note = action === 'note' ? message.note.trim() : prior?.note;
    const next = {...person, ...(note ? {note} : {}), avatar:person.avatar || prior?.avatar || '', lastMessage:Math.max(prior?.lastMessage || 0, message.person.lastMessage), pin:prior?.pin || 0};
    if (action === 'pin') next.pin = message.pinned ? next.pin || revision : 0;
    if (prior && prior.note === next.note && Object.keys(next).every(k => prior[k] === next[k])) return {revision:state.revision, entries};
    if (!Number.isSafeInteger(revision) || (!prior && entries.length >= 5000)) throw Error('本地联系人数量已达上限');
    if (prior) entries[entries.indexOf(prior)] = next; else entries.push(next);
    await storage.set({[key]:{version:1, revision, entries}});
    return {revision, entries};
  }
  return {dispatch(action, scope, message) {
    const job = queue.then(() => run(action, scope, message));
    queue = job.catch(() => {});
    return job;
  }};
}
