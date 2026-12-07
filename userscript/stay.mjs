// Stay 2.9 keeps a separate GM storage snapshot in each script instance.
// Use its content-world storage bridge with the same keys and script identity.
export function stayAdapter(gm, context, unregisterMenuCommand) {
  const storage = context?.browser?.storage;
  if (!storage?.local || !storage.onChanged || typeof context.uuid !== 'string') return gm;

  const scriptPrefix = `_${context.uuid}_`;
  const flowPrefix = `${scriptPrefix}nsf-us-v1:`;
  const storageKey = key => {
    if (!key.startsWith('nsf-us-v1:')) throw Error('NodeSeek Flow 存储键无效');
    return scriptPrefix + key;
  };
  const local = storage.local;
  const call = (method, ...args) => new Promise((resolve, reject) => {
    local[method](...args, result => {
      const error = context.browser.runtime.lastError;
      if (error) reject(Error(error.message));
      else resolve(result);
    });
  });
  const listeners = new Map();
  const changed = (changes, area) => {
    if (area !== 'local') return;
    for (const {key, callback} of listeners.values()) {
      const change = changes[storageKey(key)];
      if (change) callback(key, change.oldValue, change.newValue, true);
    }
  };
  let nextListener = 0;

  return {
    ...gm,
    lockSuffix: ':stay-visible:' + context.uuid,
    async getValue(key) {
      const name = storageKey(key);
      return (await call('get', name))[name];
    },
    setValue: (key, value) => call('set', {[storageKey(key)]: value}),
    deleteValue: key => call('remove', storageKey(key)),
    async listValues() {
      const keys = typeof local.getKeys === 'function'
        ? await call('getKeys')
        : Object.keys(await call('get', null));
      return keys.filter(key => key.startsWith(flowPrefix)).map(key => key.slice(scriptPrefix.length));
    },
    addValueChangeListener(key, callback) {
      if (listeners.size === 0) storage.onChanged.addListener(changed);
      const id = ++nextListener;
      listeners.set(id, {key, callback});
      return id;
    },
    removeValueChangeListener(id) {
      if (listeners.delete(id) && listeners.size === 0) storage.onChanged.removeListener(changed);
    },
    registerMenuCommand(title, callback, options) {
      // Stay unregisters by caption, not by the ID it returns from registration.
      if (options?.id !== undefined) unregisterMenuCommand(options.id);
      gm.registerMenuCommand(title, callback);
      return title;
    },
  };
}
